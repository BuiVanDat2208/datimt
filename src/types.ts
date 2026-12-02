export type FillMode = 'duplicate_sheet' | 'fill_single_sheet' | 'append_rows';

export interface AppSettings {
  ai_provider: 'gemini' | 'openai';
  gemini_model: string;
  has_gemini_key: boolean;
  gemini_key_masked: string;
  openai_base_url: string;
  openai_model: string;
  has_openai_key: boolean;
  openai_key_masked: string;
  auto_enhance_image: boolean;
  auto_save_folder: boolean;
  ocr_extra_prompt: string;
}

export interface TemplateField {
  cell: string;
  label: string;
  kind: string;
}

export interface TemplateTable {
  header_row: number;
  start_row: number;
  end_row: number;
  columns: { col_letter: string; col_index: number; header: string }[];
}

export interface ExcelTemplate {
  id: string;
  name: string;
  description: string;
  recommended_fill_mode: FillMode;
  is_builtin: boolean;
  schema: {
    fields: TemplateField[];
    tables: TemplateTable[];
  };
}

export interface WorkbookPreview {
  sheets: string[];
  active_sheet: string;
  col_headers: string[];
  rows: string[][];
  total_rows: number;
  total_cols: number;
}

export interface QuickReportTable {
  title?: string;
  headers: string[];
  rows: (string | number)[][];
}

export interface UncertainField {
  field: string;
  value: string;
  confidence: string;
  reason: string;
}

export interface QuickReportData {
  title: string;
  subtitle?: string;
  metadata: { label: string; value: string }[];
  tables: QuickReportTable[];
  notes?: string;
  uncertain_fields?: UncertainField[];
}

export interface FolderInfo {
  id: string;
  name: string;
  description: string;
  template_name: string;
  fill_mode: FillMode;
  scan_count: number;
  master_filename: string;
  template_schema: {
    fields: TemplateField[];
    tables: TemplateTable[];
  };
  scans: {
    scan_id: string;
    created_at: string;
    sheet_name: string;
    updated_cells: number;
  }[];
}

export interface FolderScanResult {
  scan_id: string;
  folder_id: string;
  folder_name: string;
  template_name: string;
  fill_mode: FillMode;
  committed: boolean;
  extracted: {
    sheet_label?: string;
    cell_updates: Record<string, string | number>;
    table_rows: Record<string, string | number>[];
    field_details?: {
      label: string;
      cell: string;
      value: string | number;
      confidence: string;
      note?: string;
    }[];
    uncertain_fields?: UncertainField[];
  };
  fill_result?: {
    sheet_name: string;
    sheet_names: string[];
    updated_cells: number;
  };
  preview?: WorkbookPreview;
  download_url?: string;
}
