import { EmptyState } from './EmptyState.js';
import { Building2, Store } from 'lucide-react';

export function TenantScopeRequiredNotice({
  scope,
  moduleName,
}: {
  scope: 'outlet' | 'business';
  moduleName: string;
}) {
  if (scope === 'business') {
    return (
      <EmptyState
        icon={<Building2 className="size-6" aria-hidden="true" />}
        title="Select a Business to Continue"
        description={`Choose a specific business from the top bar switcher to load ${moduleName}.`}
      />
    );
  }
  return (
    <EmptyState
      icon={<Store className="size-6" aria-hidden="true" />}
      title="Select an Outlet to Continue"
      description={`Choose a specific outlet from the top bar switcher to operate ${moduleName}.`}
    />
  );
}
