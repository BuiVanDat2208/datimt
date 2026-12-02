import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Modal,
  ScrollView,
  Switch,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as DocumentPicker from 'expo-document-picker';
import * as ImagePicker from 'expo-image-picker';
import { downloadAndShareExcel, mobileApi } from '../api';
import { WorkbookPreviewView } from '../components/WorkbookPreviewView';
import { COLORS, commonStyles } from '../theme';
import type { ExcelTemplate, FillMode, FolderInfo, FolderScanResult, WorkbookPreview } from '../types';

interface Props {
  defaultEnhance: boolean;
  defaultAutoSaveFolder: boolean;
  onGoSettings: () => void;
}

export const FoldersScreen: React.FC<Props> = ({
  defaultEnhance,
  defaultAutoSaveFolder,
  onGoSettings,
}) => {
  const [folders, setFolders] = useState<FolderInfo[]>([]);
  const [templates, setTemplates] = useState<ExcelTemplate[]>([]);
  const [activeFolder, setActiveFolder] = useState<FolderInfo | null>(null);
  const [excelPreview, setExcelPreview] = useState<WorkbookPreview | null>(null);

  // Create modal
  const [showCreate, setShowCreate] = useState(false);
  const [newName, setNewName] = useState('');
  const [formSource, setFormSource] = useState<'library' | 'upload'>('library');
  const [selectedTplId, setSelectedTplId] = useState('');
  const [pickedFile, setPickedFile] = useState<{ uri: string; name: string } | null>(null);
  const [fillMode, setFillMode] = useState<FillMode>('duplicate_sheet');
  const [creating, setCreating] = useState(false);

  // Folder scan state
  const [autoCommit, setAutoCommit] = useState(defaultAutoSaveFolder);
  const [scanning, setScanning] = useState(false);
  const [committing, setCommitting] = useState(false);
  const [pendingScan, setPendingScan] = useState<FolderScanResult | null>(null);
  const [editSheetLabel, setEditSheetLabel] = useState('');
  const [editCells, setEditCells] = useState<Record<string, string>>({});
  const [editRows, setEditRows] = useState<Record<string, string>[]>([]);
  const [statusMsg, setStatusMsg] = useState('');

  const loadAll = async () => {
    try {
      const [fl, tl] = await Promise.all([mobileApi.listFolders(), mobileApi.listTemplates()]);
      setFolders(fl);
      setTemplates(tl);
      if (tl.length > 0 && !selectedTplId) {
        setSelectedTplId(tl[0].id);
        setFillMode(tl[0].recommended_fill_mode || 'duplicate_sheet');
      }
    } catch {
      // ignore initial offline error
    }
  };

  useEffect(() => {
    loadAll();
  }, []);

  const openFolder = async (folderId: string) => {
    setStatusMsg('');
    setPendingScan(null);
    const [f, pv] = await Promise.all([mobileApi.getFolder(folderId), mobileApi.previewFolderExcel(folderId)]);
    setActiveFolder(f);
    setExcelPreview(pv);
  };

  const pickXlsxFromFiles = async () => {
    const res = await DocumentPicker.getDocumentAsync({
      type: [
        'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        'application/octet-stream',
      ],
      copyToCacheDirectory: true,
    });
    if (!res.canceled && res.assets[0]) {
      setPickedFile({ uri: res.assets[0].uri, name: res.assets[0].name });
    }
  };

  const handleCreate = async () => {
    if (!newName.trim()) {
      Alert.alert('Thiếu tên', 'Vui lòng nhập tên thư mục.');
      return;
    }
    if (formSource === 'library' && !selectedTplId) {
      Alert.alert('Chưa chọn form Excel', 'Khi tạo thư mục bắt buộc phải chọn form báo cáo Excel.');
      return;
    }
    if (formSource === 'upload' && !pickedFile) {
      Alert.alert('Chưa chọn file .xlsx', 'Vui lòng chọn file form báo cáo Excel từ iPhone.');
      return;
    }

    setCreating(true);
    try {
      const created = await mobileApi.createFolder({
        name: newName.trim(),
        description: '',
        fillMode,
        templateId: formSource === 'library' ? selectedTplId : undefined,
        templateFile: formSource === 'upload' ? pickedFile : null,
      });
      setShowCreate(false);
      setNewName('');
      setPickedFile(null);
      await loadAll();
      await openFolder(created.id);
    } catch (err) {
      Alert.alert('Lỗi tạo thư mục', (err as Error).message);
    } finally {
      setCreating(false);
    }
  };

  const scanImageIntoFolder = async (mode: 'camera' | 'gallery' | 'demo') => {
    if (!activeFolder) return;
    let uri = 'demo://image';
    if (mode === 'camera') {
      const perm = await ImagePicker.requestCameraPermissionsAsync();
      if (!perm.granted) {
        Alert.alert('Cần quyền Camera', 'Vui lòng cấp quyền Camera.');
        return;
      }
      const res = await ImagePicker.launchCameraAsync({ mediaTypes: ['images'], quality: 0.92 });
      if (res.canceled || !res.assets[0]) return;
      uri = res.assets[0].uri;
    } else if (mode === 'gallery') {
      const res = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.92 });
      if (res.canceled || !res.assets[0]) return;
      uri = res.assets[0].uri;
    }

    setScanning(true);
    setStatusMsg('');
    setPendingScan(null);
    try {
      const res = await mobileApi.scanIntoFolder(activeFolder.id, uri, {
        enhance: defaultEnhance,
        autoCommit,
        demoMode: mode === 'demo',
      });
      if (res.committed) {
        setStatusMsg(
          `Đã điền & lưu mặc định vào "${activeFolder.master_filename}" (Sheet: ${res.fill_result?.sheet_name})!`
        );
        if (res.preview) setExcelPreview(res.preview);
        setActiveFolder(await mobileApi.getFolder(activeFolder.id));
        await loadAll();
      } else {
        setPendingScan(res);
        setEditSheetLabel(res.extracted.sheet_label || `Phieu_${activeFolder.scan_count + 1}`);
        const cellMap: Record<string, string> = {};
        for (const [k, v] of Object.entries(res.extracted.cell_updates || {})) {
          cellMap[k] = String(v ?? '');
        }
        setEditCells(cellMap);
        setEditRows(
          (res.extracted.table_rows || []).map((row) => {
            const out: Record<string, string> = {};
            for (const [k, v] of Object.entries(row)) out[k] = String(v ?? '');
            return out;
          })
        );
      }
    } catch (err) {
      const msg = (err as Error).message;
      Alert.alert('Lỗi quét ảnh', msg);
      if (msg.includes('API Key')) onGoSettings();
    } finally {
      setScanning(false);
    }
  };

  const handleCommit = async () => {
    if (!activeFolder || !pendingScan) return;
    setCommitting(true);
    try {
      const res = await mobileApi.commitFolderScan(activeFolder.id, {
        scan_id: pendingScan.scan_id,
        sheet_label: editSheetLabel,
        cell_updates: editCells,
        table_rows: editRows,
      });
      setPendingScan(null);
      setExcelPreview(res.preview);
      setStatusMsg(
        `Đã lưu ${res.fill_result.updated_cells} thông số vào "${activeFolder.master_filename}" và căn chỉnh Excel!`
      );
      setActiveFolder(await mobileApi.getFolder(activeFolder.id));
      await loadAll();
    } catch (err) {
      Alert.alert('Lỗi ghi Excel', (err as Error).message);
    } finally {
      setCommitting(false);
    }
  };

  const labelForCell = (coord: string) => {
    const f = activeFolder?.template_schema?.fields?.find((i) => i.cell === coord);
    return f ? `${f.label} (${coord})` : `Ô ${coord}`;
  };

  if (activeFolder) {
    return (
      <ScrollView contentContainerStyle={{ padding: 14, paddingBottom: 32 }}>
        <View style={[commonStyles.rowBetween, { marginBottom: 12 }]}>
          <TouchableOpacity
            style={[commonStyles.btn, commonStyles.btnSecondary, { minHeight: 38 }]}
            onPress={() => {
              setActiveFolder(null);
              setExcelPreview(null);
              setPendingScan(null);
            }}
          >
            <Ionicons name="arrow-back" size={16} color={COLORS.text} />
            <Text style={commonStyles.btnTextDark}>Thư mục</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[commonStyles.btn, commonStyles.btnExcel, { minHeight: 38 }]}
            onPress={() =>
              downloadAndShareExcel(`/api/folders/${activeFolder.id}/excel/download`, activeFolder.master_filename)
            }
          >
            <Ionicons name="share-outline" size={16} color="#fff" />
            <Text style={commonStyles.btnTextLight}>Xuất {activeFolder.master_filename}</Text>
          </TouchableOpacity>
        </View>

        <View style={commonStyles.card}>
          <Text style={commonStyles.cardTitle}>{activeFolder.name}</Text>
          <Text style={commonStyles.muted}>
            Form gắn theo thư mục: <Text style={{ fontWeight: '700' }}>{activeFolder.template_name}</Text>
          </Text>
          <Text style={[commonStyles.muted, { marginTop: 4 }]}>
            Mọi ảnh chụp trong thư mục này mặc định lưu vào: <Text style={{ fontWeight: '700' }}>{activeFolder.master_filename}</Text>
          </Text>

          <View style={[commonStyles.rowBetween, { marginTop: 12 }]}>
            <Text style={{ fontSize: 13, fontWeight: '600', color: COLORS.text, flex: 1 }}>
              Tự động lưu thẳng vào Excel (1 chạm)
            </Text>
            <Switch value={autoCommit} onValueChange={setAutoCommit} />
          </View>
        </View>

        <View style={commonStyles.card}>
          <Text style={commonStyles.cardTitle}>Chụp phiếu lưu vào thư mục</Text>
          <View style={[commonStyles.row, { marginTop: 6 }]}>
            <TouchableOpacity
              style={[commonStyles.btn, commonStyles.btnPrimary, { flex: 1 }]}
              onPress={() => scanImageIntoFolder('camera')}
              disabled={scanning}
            >
              {scanning ? <ActivityIndicator color="#fff" /> : <Ionicons name="camera" size={18} color="#fff" />}
              <Text style={commonStyles.btnTextLight}>Chụp ảnh</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[commonStyles.btn, commonStyles.btnSecondary, { flex: 1 }]}
              onPress={() => scanImageIntoFolder('gallery')}
              disabled={scanning}
            >
              <Ionicons name="images" size={18} color={COLORS.text} />
              <Text style={commonStyles.btnTextDark}>Thư viện</Text>
            </TouchableOpacity>
          </View>
          <TouchableOpacity
            style={[commonStyles.btn, commonStyles.btnAmber, { marginTop: 8 }]}
            onPress={() => scanImageIntoFolder('demo')}
            disabled={scanning}
          >
            <Ionicons name="flash" size={16} color={COLORS.amber} />
            <Text style={{ color: COLORS.amber, fontWeight: '700', fontSize: 13 }}>
              Chạy thử Demo điền form thư mục
            </Text>
          </TouchableOpacity>
        </View>

        {statusMsg ? (
          <View style={commonStyles.bannerSuccess}>
            <Text style={{ color: COLORS.excel, fontSize: 13, fontWeight: '600' }}>{statusMsg}</Text>
          </View>
        ) : null}

        {pendingScan && (
          <View style={[commonStyles.card, { borderColor: COLORS.primary, borderWidth: 2 }]}>
            <Text style={commonStyles.cardTitle}>Kiểm tra thông số trước khi lưu</Text>
            {activeFolder.fill_mode === 'duplicate_sheet' && (
              <>
                <Text style={commonStyles.label}>Tên Sheet mới trong file Excel</Text>
                <TextInput
                  style={commonStyles.input}
                  value={editSheetLabel}
                  onChangeText={setEditSheetLabel}
                />
              </>
            )}

            {Object.entries(editCells).map(([coord, val]) => (
              <View key={coord}>
                <Text style={commonStyles.label}>{labelForCell(coord)}</Text>
                <TextInput
                  style={commonStyles.input}
                  value={val}
                  onChangeText={(t) => setEditCells({ ...editCells, [coord]: t })}
                />
              </View>
            ))}

            <View style={[commonStyles.row, { marginTop: 12 }]}>
              <TouchableOpacity
                style={[commonStyles.btn, commonStyles.btnSecondary]}
                onPress={() => setPendingScan(null)}
              >
                <Text style={commonStyles.btnTextDark}>Hủy</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[commonStyles.btn, commonStyles.btnExcel, { flex: 1 }]}
                onPress={handleCommit}
                disabled={committing}
              >
                <Text style={commonStyles.btnTextLight}>
                  {committing ? 'Đang lưu & căn chỉnh...' : `Lưu vào ${activeFolder.master_filename}`}
                </Text>
              </TouchableOpacity>
            </View>
          </View>
        )}

        {excelPreview && (
          <View style={commonStyles.card}>
            <Text style={commonStyles.cardTitle}>File Excel: {activeFolder.master_filename}</Text>
            <WorkbookPreviewView
              preview={excelPreview}
              onSelectSheet={async (s) => {
                const pv = await mobileApi.previewFolderExcel(activeFolder.id, s);
                setExcelPreview(pv);
              }}
            />
          </View>
        )}
      </ScrollView>
    );
  }

  return (
    <ScrollView contentContainerStyle={{ padding: 14, paddingBottom: 32 }}>
      <View style={commonStyles.bannerInfo}>
        <Text style={{ color: COLORS.primary, fontSize: 13, lineHeight: 19 }}>
          <Text style={{ fontWeight: '700' }}>Thư mục theo Form Excel: </Text>
          Khi tạo thư mục mới, app bắt buộc chọn form báo cáo Excel. Mọi ảnh chụp trong thư mục đó mặc định lưu dồn về đúng 1 file Excel và tự động căn chỉnh.
        </Text>
      </View>

      <TouchableOpacity
        style={[commonStyles.btn, commonStyles.btnPrimary, { marginBottom: 12 }]}
        onPress={() => setShowCreate(true)}
      >
        <Ionicons name="folder-open" size={18} color="#fff" />
        <Text style={commonStyles.btnTextLight}>Tạo thư mục mới (chọn Form Excel)</Text>
      </TouchableOpacity>

      {folders.map((f) => (
        <View key={f.id} style={commonStyles.card}>
          <View style={commonStyles.rowBetween}>
            <View style={{ flex: 1 }}>
              <Text style={commonStyles.cardTitle}>{f.name}</Text>
              <Text style={commonStyles.muted}>
                Form: {f.template_name} • {f.scan_count} phiếu đã lưu
              </Text>
            </View>
          </View>
          <View style={[commonStyles.row, { marginTop: 10 }]}>
            <TouchableOpacity
              style={[commonStyles.btn, commonStyles.btnPrimary, { flex: 1, minHeight: 38 }]}
              onPress={() => openFolder(f.id)}
            >
              <Text style={commonStyles.btnTextLight}>Mở & Chụp ảnh</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[commonStyles.btn, commonStyles.btnExcel, { minHeight: 38 }]}
              onPress={() => downloadAndShareExcel(`/api/folders/${f.id}/excel/download`, f.master_filename)}
            >
              <Ionicons name="share-outline" size={15} color="#fff" />
              <Text style={commonStyles.btnTextLight}>.xlsx</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[commonStyles.btn, commonStyles.btnDanger, { minHeight: 38 }]}
              onPress={async () => {
                await mobileApi.deleteFolder(f.id);
                await loadAll();
              }}
            >
              <Ionicons name="trash" size={15} color={COLORS.danger} />
            </TouchableOpacity>
          </View>
        </View>
      ))}

      <Modal visible={showCreate} animationType="slide" transparent>
        <View style={{ flex: 1, backgroundColor: 'rgba(15,23,42,0.55)', justifyContent: 'flex-end' }}>
          <View style={{ backgroundColor: '#fff', borderTopLeftRadius: 20, borderTopRightRadius: 20, padding: 18, maxHeight: '88%' }}>
            <ScrollView>
              <View style={commonStyles.rowBetween}>
                <Text style={commonStyles.cardTitle}>Tạo thư mục & Chọn Form Excel</Text>
                <TouchableOpacity onPress={() => setShowCreate(false)}>
                  <Text style={{ color: COLORS.primary, fontWeight: '700' }}>Đóng</Text>
                </TouchableOpacity>
              </View>

              <Text style={commonStyles.label}>1. Tên thư mục *</Text>
              <TextInput
                style={commonStyles.input}
                placeholder="VD: Kiểm kho tháng 12"
                value={newName}
                onChangeText={setNewName}
              />

              <Text style={commonStyles.label}>2. Chọn Form Báo Cáo Excel *</Text>
              <View style={[commonStyles.row, { marginBottom: 8 }]}>
                <TouchableOpacity
                  style={[
                    commonStyles.btn,
                    formSource === 'library' ? commonStyles.btnPrimary : commonStyles.btnSecondary,
                    { flex: 1, minHeight: 38 },
                  ]}
                  onPress={() => setFormSource('library')}
                >
                  <Text style={formSource === 'library' ? commonStyles.btnTextLight : commonStyles.btnTextDark}>
                    Mẫu có sẵn
                  </Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[
                    commonStyles.btn,
                    formSource === 'upload' ? commonStyles.btnPrimary : commonStyles.btnSecondary,
                    { flex: 1, minHeight: 38 },
                  ]}
                  onPress={() => setFormSource('upload')}
                >
                  <Text style={formSource === 'upload' ? commonStyles.btnTextLight : commonStyles.btnTextDark}>
                    Chọn file .xlsx
                  </Text>
                </TouchableOpacity>
              </View>

              {formSource === 'library' ? (
                <View style={{ gap: 6 }}>
                  {templates.map((t) => {
                    const selected = selectedTplId === t.id;
                    return (
                      <TouchableOpacity
                        key={t.id}
                        onPress={() => {
                          setSelectedTplId(t.id);
                          setFillMode(t.recommended_fill_mode);
                        }}
                        style={{
                          padding: 10,
                          borderRadius: 10,
                          borderWidth: 1.5,
                          borderColor: selected ? COLORS.primary : COLORS.border,
                          backgroundColor: selected ? COLORS.primaryLight : COLORS.surfaceAlt,
                        }}
                      >
                        <Text style={{ fontWeight: '700', color: COLORS.text }}>{t.name}</Text>
                        <Text style={{ fontSize: 12, color: COLORS.muted }}>{t.description}</Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>
              ) : (
                <TouchableOpacity
                  style={[commonStyles.btn, commonStyles.btnSecondary]}
                  onPress={pickXlsxFromFiles}
                >
                  <Ionicons name="document" size={16} color={COLORS.primary} />
                  <Text style={commonStyles.btnTextDark}>
                    {pickedFile ? `Đã chọn: ${pickedFile.name}` : 'Chọn file .xlsx từ Tệp iPhone'}
                  </Text>
                </TouchableOpacity>
              )}

              <Text style={commonStyles.label}>3. Kiểu điền dữ liệu vào Excel</Text>
              {(
                [
                  ['duplicate_sheet', 'Phiếu cố định: Mỗi ảnh 1 Sheet mới trong cùng file'],
                  ['fill_single_sheet', 'Phiếu cố định: Điền trực tiếp lên 1 Sheet'],
                  ['append_rows', 'Bảng danh sách: Nối thêm dòng mới'],
                ] as [FillMode, string][]
              ).map(([modeKey, lbl]) => {
                const active = fillMode === modeKey;
                return (
                  <TouchableOpacity
                    key={modeKey}
                    onPress={() => setFillMode(modeKey)}
                    style={{
                      padding: 10,
                      borderRadius: 10,
                      borderWidth: 1,
                      borderColor: active ? COLORS.excel : COLORS.border,
                      backgroundColor: active ? COLORS.excelLight : COLORS.surfaceAlt,
                      marginBottom: 6,
                    }}
                  >
                    <Text style={{ fontSize: 13, fontWeight: active ? '700' : '500', color: COLORS.text }}>
                      {lbl}
                    </Text>
                  </TouchableOpacity>
                );
              })}

              <TouchableOpacity
                style={[commonStyles.btn, commonStyles.btnExcel, { marginTop: 12 }]}
                onPress={handleCreate}
                disabled={creating}
              >
                <Text style={commonStyles.btnTextLight}>
                  {creating ? 'Đang tạo thư mục...' : 'Xác nhận Tạo thư mục'}
                </Text>
              </TouchableOpacity>
            </ScrollView>
          </View>
        </View>
      </Modal>
    </ScrollView>
  );
};
