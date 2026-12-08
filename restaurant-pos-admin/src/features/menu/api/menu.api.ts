import { apiDelete, apiGet, apiGetBlob, apiPatch, apiPost, apiPut } from '@/lib/api-client.js';
import { cleanQueryParams } from '@/lib/form-utils.js';
import {
  normalizePaginatedResult,
  type FlatPaginatedResult,
  type PaginatedResult,
} from '@/types/api.types.js';
import type {
  MenuCatalogOverview,
  MenuCategory,
  MenuChannelType,
  MenuDayOfWeek,
  MenuItem,
  MenuItemType,
  MenuRecordStatus,
  MenuScheduleType,
  MenuVersionStatus,
} from '@/types/menu.types.js';

export interface ModifierOptionRecord {
  id: string;
  name: string;
  price: string;
  isDefault?: boolean;
  status: MenuRecordStatus;
}

export interface ModifierGroupRecord {
  id: string;
  businessId: string;
  name: string;
  minSelection: number;
  maxSelection: number;
  isRequired: boolean;
  status: MenuRecordStatus;
  options: ModifierOptionRecord[];
}

export interface ComboRecord {
  id: string;
  businessId: string;
  name: string;
  description?: string | null;
  price: string;
  status: MenuRecordStatus;
  items?: Array<{ id: string; menuItemId: string; quantity: number; menuItem?: { name: string } }>;
}

export interface MenuChannelRecord {
  id: string;
  businessId: string;
  name: string;
  channelType: MenuChannelType;
  status: MenuRecordStatus;
}

export interface MenuScheduleRecord {
  id: string;
  businessId: string;
  name: string;
  scheduleType: MenuScheduleType;
  daysOfWeek: MenuDayOfWeek[];
  startTime: string;
  endTime: string;
  isActive: boolean;
}

export interface MenuVersionRecord {
  id: string;
  businessId: string;
  versionNumber: number;
  label: string | null;
  changeSummary: string | null;
  status: MenuVersionStatus;
  publishedAt: string | null;
  createdAt: string;
}

function unwrapList<T>(raw: T[] | PaginatedResult<T> | FlatPaginatedResult<T>): T[] {
  if (Array.isArray(raw)) return raw;
  return normalizePaginatedResult(raw).items;
}

export const menuApi = {
  getSummary: (businessId: string) =>
    apiGet<MenuCatalogOverview>('/menu/summary', { params: { businessId } }),

  listCategories: async (
    businessId: string,
    params: { search?: string; page?: number; limit?: number } = {},
  ): Promise<PaginatedResult<MenuCategory>> => {
    const raw = await apiGet<
      MenuCategory[] | PaginatedResult<MenuCategory> | FlatPaginatedResult<MenuCategory>
    >('/menu/categories', { params: cleanQueryParams({ businessId, ...params }) });
    if (Array.isArray(raw)) {
      return {
        items: raw,
        meta: { page: 1, limit: raw.length || 50, total: raw.length, totalPages: 1 },
      };
    }
    return normalizePaginatedResult(raw);
  },

  createCategory: (payload: {
    businessId: string;
    name: string;
    description?: string;
    parentId?: string;
    sortOrder?: number;
  }) => apiPost<MenuCategory>('/menu/categories', payload),

  updateCategory: (
    id: string,
    payload: Partial<{
      name: string;
      description: string;
      status: MenuRecordStatus;
      sortOrder: number;
    }>,
  ) => apiPatch<MenuCategory>(`/menu/categories/${id}`, payload),

  deleteCategory: (id: string, businessId: string) =>
    apiDelete<{ deleted?: boolean }>(`/menu/categories/${id}`, { params: { businessId } }),

  reorderCategories: (businessId: string, orderedIds: string[]) =>
    apiPatch<{ reordered?: boolean }>('/menu/categories/reorder', { businessId, orderedIds }),

  listItems: async (
    businessId: string,
    params: {
      search?: string;
      categoryId?: string;
      itemType?: MenuItemType;
      status?: MenuRecordStatus;
      page?: number;
      limit?: number;
    } = {},
  ): Promise<PaginatedResult<MenuItem>> => {
    const raw = await apiGet<
      MenuItem[] | PaginatedResult<MenuItem> | FlatPaginatedResult<MenuItem>
    >('/menu/items', { params: cleanQueryParams({ businessId, ...params }) });
    if (Array.isArray(raw)) {
      return {
        items: raw,
        meta: { page: 1, limit: raw.length || 50, total: raw.length, totalPages: 1 },
      };
    }
    return normalizePaginatedResult(raw);
  },

  createItem: (payload: {
    businessId: string;
    categoryId: string;
    name: string;
    description?: string;
    sku?: string;
    shortCode?: string;
    barcode?: string;
    itemType: MenuItemType;
    basePrice: string;
    autoToggleByStock?: boolean;
    prepSteps?: string[];
  }) => apiPost<MenuItem>('/menu/items', payload),

  updateItem: (
    id: string,
    payload: Partial<{
      categoryId: string;
      name: string;
      description: string;
      sku: string;
      shortCode: string;
      itemType: MenuItemType;
      basePrice: string;
      status: MenuRecordStatus;
      autoToggleByStock: boolean;
      prepSteps: string[];
    }>,
  ) => apiPatch<MenuItem>(`/menu/items/${id}`, payload),

  deleteItem: (id: string, businessId: string) =>
    apiDelete<{ deleted?: boolean }>(`/menu/items/${id}`, { params: { businessId } }),

  updateItemAvailability: (
    id: string,
    payload: { businessId: string; outletId?: string; isManuallyEnabled: boolean; reason?: string },
  ) => apiPatch<unknown>(`/menu/items/${id}/availability`, payload),

  addVariant: (
    itemId: string,
    payload: { businessId: string; name: string; sku?: string; price: string },
  ) => apiPost<unknown>(`/menu/items/${itemId}/variants`, payload),

  deleteVariant: (variantId: string, businessId: string) =>
    apiDelete<unknown>(`/menu/variants/${variantId}`, { params: { businessId } }),

  listModifierGroups: async (businessId: string): Promise<ModifierGroupRecord[]> => {
    const raw = await apiGet<
      | ModifierGroupRecord[]
      | PaginatedResult<ModifierGroupRecord>
      | FlatPaginatedResult<ModifierGroupRecord>
    >('/menu/modifier-groups', { params: { businessId, limit: 100 } });
    return unwrapList(raw);
  },

  createModifierGroup: (payload: {
    businessId: string;
    name: string;
    minSelection?: number;
    maxSelection?: number;
    isRequired?: boolean;
  }) => apiPost<ModifierGroupRecord>('/menu/modifier-groups', payload),

  addModifierOption: (
    groupId: string,
    payload: { businessId: string; name: string; price: string },
  ) => apiPost<ModifierOptionRecord>(`/menu/modifier-groups/${groupId}/options`, payload),

  listCombos: async (businessId: string): Promise<ComboRecord[]> => {
    const raw = await apiGet<
      ComboRecord[] | PaginatedResult<ComboRecord> | FlatPaginatedResult<ComboRecord>
    >('/menu/combos', { params: { businessId, limit: 100 } });
    return unwrapList(raw);
  },

  createCombo: (payload: {
    businessId: string;
    name: string;
    description?: string;
    price: string;
    items: Array<{ menuItemId: string; quantity: number }>;
  }) => apiPost<ComboRecord>('/menu/combos', payload),

  listChannels: async (businessId: string): Promise<MenuChannelRecord[]> => {
    const raw = await apiGet<
      | MenuChannelRecord[]
      | PaginatedResult<MenuChannelRecord>
      | FlatPaginatedResult<MenuChannelRecord>
    >('/menu/channels', { params: { businessId } });
    return unwrapList(raw);
  },

  createChannel: (payload: { businessId: string; name: string; channelType: MenuChannelType }) =>
    apiPost<MenuChannelRecord>('/menu/channels', payload),

  getOutletMenu: (outletId: string) => apiGet<unknown>(`/outlets/${outletId}/menu`),

  updateOutletMenu: (outletId: string, payload: Record<string, unknown>) =>
    apiPut<unknown>(`/outlets/${outletId}/menu`, payload),

  listSchedules: async (businessId: string): Promise<MenuScheduleRecord[]> => {
    const raw = await apiGet<
      | MenuScheduleRecord[]
      | PaginatedResult<MenuScheduleRecord>
      | FlatPaginatedResult<MenuScheduleRecord>
    >('/menu/schedules', { params: { businessId } });
    return unwrapList(raw);
  },

  createSchedule: (payload: {
    businessId: string;
    name: string;
    scheduleType: MenuScheduleType;
    daysOfWeek: MenuDayOfWeek[];
    startTime: string;
    endTime: string;
  }) => apiPost<MenuScheduleRecord>('/menu/schedules', payload),

  deleteSchedule: (id: string, businessId: string) =>
    apiDelete<unknown>(`/menu/schedules/${id}`, { params: { businessId } }),

  createPriceRule: (payload: {
    businessId: string;
    menuItemId: string;
    channelId?: string;
    outletId?: string;
    price: string;
  }) => apiPost<unknown>('/menu/pricing', payload),

  previewImport: (payload: { businessId: string; format: 'JSON' | 'CSV'; content: string }) =>
    apiPost<{ jobId?: string; totalRows?: number; validRows?: number; errors?: unknown[] }>(
      '/menu/import/preview',
      payload,
    ),

  commitImport: (payload: { businessId: string; jobId: string }) =>
    apiPost<{ importedCount?: number }>('/menu/import/commit', payload),

  exportMenu: (businessId: string, format: 'JSON' | 'CSV' = 'CSV') =>
    apiGetBlob('/menu/export', { params: { businessId, format } }),

  listVersions: async (businessId: string): Promise<MenuVersionRecord[]> => {
    const raw = await apiGet<
      | MenuVersionRecord[]
      | PaginatedResult<MenuVersionRecord>
      | FlatPaginatedResult<MenuVersionRecord>
    >('/menu/versions', { params: { businessId } });
    return unwrapList(raw);
  },

  createVersion: (payload: { businessId: string; label?: string; changeSummary?: string }) =>
    apiPost<MenuVersionRecord>('/menu/versions', payload),

  publishMenu: (payload: { businessId: string; versionId?: string; outletIds: string[] }) =>
    apiPost<{ jobId?: string; status?: string }>('/menu/publish', payload),
};
