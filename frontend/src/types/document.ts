export interface PageMargins {
  top: number;
  bottom: number;
  left: number;
  right: number;
}

export interface PageSetup {
  paper_size: 'A4' | 'Letter' | 'Legal' | 'A5';
  width_mm: number;
  height_mm: number;
  orientation: 'portrait' | 'landscape';
  margins_mm: PageMargins;
  header_distance_mm: number;
  footer_distance_mm: number;
  columns: number;
  vertical_align: 'top' | 'middle' | 'bottom';
  page_color: string;
  page_border: string | null;
  different_first_page: boolean;
  different_odd_even: boolean;
  page_number_start: number;
}

export interface DocumentComment {
  id: string;
  author: string;
  content: string;
  anchor_text: string;
  anchor_id: string;
  resolved: boolean;
  created_at: string;
  updated_at: string;
}

export interface DocumentRecord {
  id: string;
  title: string;
  file_format: string;
  source_path: string | null;
  document_model: any;
  editor_content: any;
  page_setup: PageSetup;
  styles_config: Record<string, any>;
  word_count: number;
  char_count: number;
  paragraph_count: number;
  is_template: boolean;
  comments: DocumentComment[];
  created_at: string;
  updated_at: string;
  last_opened_at: string;
}

export interface DocumentSummary {
  id: string;
  title: string;
  file_format: string;
  word_count: number;
  char_count: number;
  paragraph_count: number;
  is_template: boolean;
  updated_at: string;
  last_opened_at: string;
}

export interface DocumentVersionItem {
  id: string;
  version_number: number;
  label: string;
  is_autosave: boolean;
  created_at: string;
}

export interface PdfTabState {
  pdfId: string;
  title: string;
  pageCount: number;
  currentPage: number;
  zoom: number;
}

export interface OpenTab {
  tabId: string;
  kind: 'document' | 'pdf';
  title: string;
  dirty: boolean;
  document?: DocumentRecord;
  pdf?: PdfTabState;
}

export type RibbonTabName =
  | 'File'
  | 'Home'
  | 'Insert'
  | 'Layout'
  | 'References'
  | 'Review'
  | 'View'
  | 'Help';

export type ViewMode = 'print' | 'web' | 'draft';

export interface SystemCapabilities {
  offline_mode: boolean;
  libreoffice_available: boolean;
  libreoffice_path: string | null;
  tesseract_available: boolean;
  tesseract_path: string | null;
  installed_fonts: string[];
}
