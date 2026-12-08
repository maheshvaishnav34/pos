import { apiDelete, apiGet, apiPatch, apiPost } from '@/lib/api-client.js';
import { cleanQueryParams } from '@/lib/form-utils.js';
import type { PaginatedResult } from '@/types/api.types.js';
import type {
  CreateStationPayload,
  KdsBootstrapResponse,
  KitchenStation,
  KOT,
  ListKotsParams,
  UpdateStationPayload,
} from '../types/kitchen.types.js';

export const kitchenApi = {
  getStations: (outletId: string) =>
    apiGet<KitchenStation[]>(`/outlets/${outletId}/kitchen/stations`),

  createStation: (outletId: string, payload: CreateStationPayload) =>
    apiPost<KitchenStation, CreateStationPayload>(`/outlets/${outletId}/kitchen/stations`, payload),

  updateStation: (outletId: string, id: string, payload: UpdateStationPayload) =>
    apiPatch<KitchenStation, UpdateStationPayload>(
      `/outlets/${outletId}/kitchen/stations/${id}`,
      payload,
    ),

  deleteStation: (outletId: string, id: string) =>
    apiDelete<{ deleted: true; id: string; outletId: string }>(
      `/outlets/${outletId}/kitchen/stations/${id}`,
    ),

  getKdsBootstrap: (outletId: string, stationCode?: string | null) =>
    apiGet<KdsBootstrapResponse>(`/outlets/${outletId}/kitchen/kds`, {
      params: cleanQueryParams({ stationCode: stationCode ?? undefined }),
    }),

  listKots: (outletId: string, params: ListKotsParams = {}) =>
    apiGet<PaginatedResult<KOT>>(`/outlets/${outletId}/kots`, {
      params: cleanQueryParams(params),
    }),

  acceptKot: (kotId: string) => apiPatch<KOT>(`/kots/${kotId}/accept`, {}),

  prepareKot: (kotId: string) => apiPatch<KOT>(`/kots/${kotId}/prepare`, {}),

  readyKot: (kotId: string) => apiPatch<KOT>(`/kots/${kotId}/ready`, {}),

  bumpKot: (kotId: string) => apiPatch<KOT>(`/kots/${kotId}/bump`, {}),

  rejectKot: (kotId: string, reason: string) =>
    apiPatch<KOT, { reason: string }>(`/kots/${kotId}/reject`, { reason }),

  refireKot: (kotId: string, payload: { stationCode?: string; itemIds?: string[] } = {}) =>
    apiPost<KOT, { stationCode?: string; itemIds?: string[] }>(`/kots/${kotId}/refire`, payload),
};
