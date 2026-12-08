export interface MenuPaginationMeta {
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

export interface PaginatedMenuResult<T> {
  items: T[];
  meta: MenuPaginationMeta;
}

export interface MenuCsvExportResult {
  fileName: string;
  mimeType: string;
  rowCount: number;
  csvContent: string;
}
