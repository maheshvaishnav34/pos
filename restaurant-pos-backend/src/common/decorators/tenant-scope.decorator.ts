import { SetMetadata } from '@nestjs/common';

export type TenantParamSource = 'params' | 'query' | 'body';

export interface TenantScopeMetadata {
  type: 'business' | 'outlet';
  source: TenantParamSource;
  key: string;
}

export const TENANT_SCOPE_KEY = 'tenant_scope_requirements';

export const RequireBusinessScope = (source: TenantParamSource = 'params', key = 'businessId') =>
  SetMetadata(TENANT_SCOPE_KEY, {
    type: 'business',
    source,
    key,
  } satisfies TenantScopeMetadata);

export const RequireOutletScope = (source: TenantParamSource = 'params', key = 'outletId') =>
  SetMetadata(TENANT_SCOPE_KEY, {
    type: 'outlet',
    source,
    key,
  } satisfies TenantScopeMetadata);
