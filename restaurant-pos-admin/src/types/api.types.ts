export interface ApiSuccessResponse<T> {
  success: true;
  statusCode: number;
  message: string;
  data: T;
  timestamp: string;
  path: string;
  requestId?: string;
}

export interface ApiErrorDetail {
  field?: string;
  message: string;
}

export interface ApiErrorResponse {
  success: false;
  statusCode: number;
  error: string;
  message: string;
  details?: ApiErrorDetail[] | Record<string, unknown>;
  timestamp: string;
  path: string;
  requestId?: string;
}

export interface PaginationMeta {
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

export interface PaginatedResult<T> {
  items: T[];
  meta: PaginationMeta;
}

export interface FlatPaginatedResult<T> {
  items: T[];
  total: number;
  page: number;
  limit: number;
}

/**
 * Normalizes both backend pagination contracts (`{ items, meta }` and `{ items, total, page, limit }`)
 * into a standard `PaginatedResult<T>` for `DataTable`.
 */
export function normalizePaginatedResult<T>(
  raw: PaginatedResult<T> | FlatPaginatedResult<T>,
): PaginatedResult<T> {
  if ('meta' in raw && raw.meta) {
    return raw;
  }
  const flat = raw as FlatPaginatedResult<T>;
  const limit = Math.max(1, flat.limit || 20);
  const total = flat.total ?? flat.items.length;
  return {
    items: flat.items,
    meta: {
      total,
      page: flat.page ?? 1,
      limit,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    },
  };
}
