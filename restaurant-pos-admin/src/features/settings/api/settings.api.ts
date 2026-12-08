import { apiDelete, apiGet, apiPatch, apiPost } from '@/lib/api-client.js';
import { cleanQueryParams } from '@/lib/form-utils.js';
import {
  normalizePaginatedResult,
  type FlatPaginatedResult,
  type PaginatedResult,
} from '@/types/api.types.js';
import type {
  HardwareDevice,
  IntegrationConnector,
  PosConfiguration,
  ReceiptTemplate,
  TaxConfig,
  UpdatePosConfigurationPayload,
  UpsertDevicePayload,
  UpsertIntegrationPayload,
  UpsertReceiptTemplatePayload,
  UpsertTaxConfigPayload,
  WebhookEventLog,
} from '../types/settings.types.js';

function unwrapList<T>(raw: T[] | PaginatedResult<T> | FlatPaginatedResult<T>): T[] {
  if (Array.isArray(raw)) return raw;
  return normalizePaginatedResult(raw).items;
}

export const settingsApi = {
  // POS Config
  getPosConfig: (outletId: string) => apiGet<PosConfiguration>(`/outlets/${outletId}/settings/pos`),

  updatePosConfig: (outletId: string, payload: UpdatePosConfigurationPayload) =>
    apiPatch<PosConfiguration>(`/outlets/${outletId}/settings/pos`, payload),

  // Receipt Templates
  listReceiptTemplates: async (outletId: string): Promise<ReceiptTemplate[]> => {
    const raw = await apiGet<
      ReceiptTemplate[] | PaginatedResult<ReceiptTemplate> | FlatPaginatedResult<ReceiptTemplate>
    >(`/outlets/${outletId}/settings/receipt-templates`);
    return unwrapList(raw);
  },

  createReceiptTemplate: (outletId: string, payload: UpsertReceiptTemplatePayload) =>
    apiPost<ReceiptTemplate>(`/outlets/${outletId}/settings/receipt-templates`, payload),

  updateReceiptTemplate: (
    outletId: string,
    id: string,
    payload: Partial<UpsertReceiptTemplatePayload>,
  ) => apiPatch<ReceiptTemplate>(`/outlets/${outletId}/settings/receipt-templates/${id}`, payload),

  deleteReceiptTemplate: (outletId: string, id: string) =>
    apiDelete<{ deleted?: boolean }>(`/outlets/${outletId}/settings/receipt-templates/${id}`),

  // Tax Configuration
  listTaxConfigs: async (
    businessId: string,
    params: { isActive?: boolean; applicableTo?: string; page?: number; limit?: number } = {},
  ): Promise<PaginatedResult<TaxConfig>> => {
    const raw = await apiGet<
      TaxConfig[] | PaginatedResult<TaxConfig> | FlatPaginatedResult<TaxConfig>
    >(`/businesses/${businessId}/settings/tax`, { params: cleanQueryParams(params) });
    if (Array.isArray(raw)) {
      return {
        items: raw,
        meta: { page: 1, limit: raw.length || 20, total: raw.length, totalPages: 1 },
      };
    }
    return normalizePaginatedResult(raw);
  },

  createTaxConfig: (businessId: string, payload: UpsertTaxConfigPayload) =>
    apiPost<TaxConfig>(`/businesses/${businessId}/settings/tax`, payload),

  updateTaxConfig: (businessId: string, id: string, payload: Partial<UpsertTaxConfigPayload>) =>
    apiPatch<TaxConfig>(`/businesses/${businessId}/settings/tax/${id}`, payload),

  deleteTaxConfig: (businessId: string, id: string) =>
    apiDelete<{ deleted?: boolean }>(`/businesses/${businessId}/settings/tax/${id}`),

  // Hardware Devices
  listDevices: async (outletId: string): Promise<HardwareDevice[]> => {
    const raw = await apiGet<
      HardwareDevice[] | PaginatedResult<HardwareDevice> | FlatPaginatedResult<HardwareDevice>
    >(`/outlets/${outletId}/devices`);
    return unwrapList(raw);
  },

  createDevice: (outletId: string, payload: UpsertDevicePayload) =>
    apiPost<HardwareDevice>(`/outlets/${outletId}/devices`, payload),

  updateDevice: (outletId: string, id: string, payload: Partial<UpsertDevicePayload>) =>
    apiPatch<HardwareDevice>(`/outlets/${outletId}/devices/${id}`, payload),

  sendDeviceHeartbeat: (deviceId: string) =>
    apiPatch<HardwareDevice>(`/devices/${deviceId}/heartbeat`, {}),

  // Integrations & Webhooks
  listIntegrations: async (businessId: string): Promise<IntegrationConnector[]> => {
    const raw = await apiGet<
      | IntegrationConnector[]
      | PaginatedResult<IntegrationConnector>
      | FlatPaginatedResult<IntegrationConnector>
    >(`/businesses/${businessId}/integrations`);
    return unwrapList(raw);
  },

  createIntegration: (businessId: string, payload: UpsertIntegrationPayload) =>
    apiPost<IntegrationConnector>(`/businesses/${businessId}/integrations`, payload),

  updateIntegration: (businessId: string, id: string, payload: Partial<UpsertIntegrationPayload>) =>
    apiPatch<IntegrationConnector>(`/businesses/${businessId}/integrations/${id}`, payload),

  testIntegration: (connectorId: string) =>
    apiPatch<{ ok?: boolean; status?: string; message?: string; connector?: IntegrationConnector }>(
      `/integrations/${connectorId}/test`,
      {},
    ),

  listWebhookLogs: async (
    connectorId: string,
    params: { page?: number; limit?: number } = {},
  ): Promise<PaginatedResult<WebhookEventLog>> => {
    const raw = await apiGet<
      PaginatedResult<WebhookEventLog> | FlatPaginatedResult<WebhookEventLog>
    >(`/integrations/${connectorId}/webhook-logs`, { params: cleanQueryParams(params) });
    return normalizePaginatedResult(raw);
  },
};
