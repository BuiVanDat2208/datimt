import AsyncStorage from '@react-native-async-storage/async-storage';
import * as FileSystem from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import type {
  AppSettings,
  ExcelTemplate,
  FillMode,
  FolderInfo,
  FolderScanResult,
  QuickReportData,
  WorkbookPreview,
} from './types';

const SERVER_URL_KEY = 'scan2excel_server_url';
const DEFAULT_SERVER_URL = 'http://192.168.1.10:8000';

export async function getServerUrl(): Promise<string> {
  const saved = await AsyncStorage.getItem(SERVER_URL_KEY);
  return (saved || DEFAULT_SERVER_URL).replace(/\/+$/, '');
}

export async function setServerUrl(url: string): Promise<string> {
  const cleaned = url.trim().replace(/\/+$/, '');
  await AsyncStorage.setItem(SERVER_URL_KEY, cleaned);
  return cleaned;
}

async function apiFetch<T>(path: string, options?: RequestInit): Promise<T> {
  const base = await getServerUrl();
  const res = await fetch(`${base}${path}`, options);
  if (!res.ok) {
    let detail = `Lỗi máy chủ (${res.status})`;
    try {
      const data = await res.json();
      if (data?.detail) detail = data.detail;
    } catch {
      // ignore
    }
    throw new Error(detail);
  }
  return res.json() as Promise<T>;
}

export const mobileApi = {
  health: () =>
    apiFetch<{ status: string; lan_ips: string[]; ai_provider: string; has_active_key: boolean }>('/api/health'),

  getSettings: () => apiFetch<AppSettings>('/api/settings'),
  updateSettings: (body: Record<string, unknown>) =>
    apiFetch<{ ok: boolean; settings: AppSettings }>('/api/settings', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    }),

  listTemplates: () => apiFetch<ExcelTemplate[]>('/api/templates'),
  uploadTemplate: async (fileUri: string, fileName: string, name: string, fillMode: FillMode) => {
    const fd = new FormData();
    fd.append('file', {
      uri: fileUri,
      name: fileName || 'mau.xlsx',
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    } as unknown as Blob);
    fd.append('name', name);
    fd.append('recommended_fill_mode', fillMode);
    return apiFetch<ExcelTemplate>('/api/templates/upload', { method: 'POST', body: fd });
  },

  createTemplateFromImage: async (imageUri: string, name: string, enhance: boolean) => {
    const fd = new FormData();
    fd.append('file', {
      uri: imageUri,
      name: 'blank_form.jpg',
      type: 'image/jpeg',
    } as unknown as Blob);
    fd.append('name', name);
    fd.append('enhance', String(enhance));
    return apiFetch<ExcelTemplate>('/api/templates/from-image', { method: 'POST', body: fd });
  },

  previewTemplate: (id: string, sheet?: string) =>
    apiFetch<WorkbookPreview>(`/api/templates/${id}/preview${sheet ? `?sheet=${encodeURIComponent(sheet)}` : ''}`),

  quickScan: async (imageUri: string, enhance: boolean, demoMode: boolean) => {
    const fd = new FormData();
    fd.append('file', {
      uri: imageUri,
      name: 'scan.jpg',
      type: 'image/jpeg',
    } as unknown as Blob);
    fd.append('enhance', String(enhance));
    fd.append('demo_mode', String(demoMode));
    return apiFetch<{
      scan_id: string;
      title: string;
      extracted_report: QuickReportData;
      preview: WorkbookPreview;
      download_url: string;
    }>('/api/scan/quick', { method: 'POST', body: fd });
  },

  rebuildQuickScan: (scanId: string, extracted_report: QuickReportData) =>
    apiFetch<{ ok: boolean; preview: WorkbookPreview; download_url: string }>(
      `/api/quick-scans/${scanId}/rebuild`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ extracted_report }),
      }
    ),

  listFolders: () => apiFetch<FolderInfo[]>('/api/folders'),
  getFolder: (id: string) => apiFetch<FolderInfo>(`/api/folders/${id}`),
  createFolder: async (params: {
    name: string;
    description: string;
    fillMode: FillMode;
    templateId?: string;
    templateFile?: { uri: string; name: string } | null;
  }) => {
    const fd = new FormData();
    fd.append('name', params.name);
    fd.append('description', params.description);
    fd.append('fill_mode', params.fillMode);
    if (params.templateFile) {
      fd.append('template_file', {
        uri: params.templateFile.uri,
        name: params.templateFile.name || 'form.xlsx',
        type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      } as unknown as Blob);
    } else if (params.templateId) {
      fd.append('template_id', params.templateId);
    }
    return apiFetch<FolderInfo>('/api/folders', { method: 'POST', body: fd });
  },

  deleteFolder: (id: string) => apiFetch<{ ok: boolean }>(`/api/folders/${id}`, { method: 'DELETE' }),

  scanIntoFolder: async (
    folderId: string,
    imageUri: string,
    opts: { enhance: boolean; autoCommit: boolean; demoMode: boolean }
  ) => {
    const fd = new FormData();
    fd.append('file', {
      uri: imageUri,
      name: 'folder_scan.jpg',
      type: 'image/jpeg',
    } as unknown as Blob);
    fd.append('enhance', String(opts.enhance));
    fd.append('auto_commit', String(opts.autoCommit));
    fd.append('demo_mode', String(opts.demoMode));
    return apiFetch<FolderScanResult>(`/api/folders/${folderId}/scan`, { method: 'POST', body: fd });
  },

  commitFolderScan: (
    folderId: string,
    payload: {
      scan_id: string;
      sheet_label?: string;
      cell_updates: Record<string, string | number>;
      table_rows: Record<string, string | number>[];
    }
  ) =>
    apiFetch<{
      ok: boolean;
      fill_result: { sheet_name: string; sheet_names: string[]; updated_cells: number };
      preview: WorkbookPreview;
      download_url: string;
    }>(`/api/folders/${folderId}/commit`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }),

  previewFolderExcel: (folderId: string, sheet?: string) =>
    apiFetch<WorkbookPreview>(
      `/api/folders/${folderId}/excel/preview${sheet ? `?sheet=${encodeURIComponent(sheet)}` : ''}`
    ),
};

export async function downloadAndShareExcel(downloadPath: string, fileName: string): Promise<void> {
  const base = await getServerUrl();
  const cleanName = (fileName || 'bao_cao')
    .replace(/[^a-zA-Z0-9._-]/g, '_')
    .replace(/(\.xlsx)+$/i, '') + '.xlsx';
  const targetUri = `${FileSystem.cacheDirectory}${cleanName}`;
  const res = await FileSystem.downloadAsync(`${base}${downloadPath}`, targetUri);
  if (res.status !== 200) {
    throw new Error(`Không tải được file Excel (HTTP ${res.status})`);
  }
  const canShare = await Sharing.isAvailableAsync();
  if (!canShare) {
    throw new Error(`File đã lưu tại ${res.uri}`);
  }
  await Sharing.shareAsync(res.uri, {
    mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    dialogTitle: 'Mở hoặc chia sẻ báo cáo Excel',
    UTI: 'org.openxmlformats.spreadsheetml.sheet',
  });
}
