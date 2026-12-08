export const queryKeys = {
  health: ['health'] as const,
  auth: {
    me: ['auth', 'me'] as const,
  },
  dashboard: {
    all: ['dashboard'] as const,
    summary: (filters: Record<string, unknown>) => ['dashboard', 'summary', filters] as const,
    sales: (filters: Record<string, unknown>) => ['dashboard', 'sales', filters] as const,
    orders: (filters: Record<string, unknown>) => ['dashboard', 'orders', filters] as const,
    revenue: (filters: Record<string, unknown>) => ['dashboard', 'revenue', filters] as const,
    outlets: (filters: Record<string, unknown>) => ['dashboard', 'outlets', filters] as const,
    recentOrders: (filters: Record<string, unknown>) =>
      ['dashboard', 'recent-orders', filters] as const,
    topProducts: (filters: Record<string, unknown>) =>
      ['dashboard', 'top-products', filters] as const,
    comparison: (filters: Record<string, unknown>) => ['dashboard', 'comparison', filters] as const,
  },
  businesses: {
    all: ['businesses'] as const,
    list: (filters: Record<string, unknown>) => ['businesses', 'list', filters] as const,
    detail: (id: string) => ['businesses', 'detail', id] as const,
    settings: (id: string) => ['businesses', 'settings', id] as const,
    users: (id: string, filters?: Record<string, unknown>) =>
      filters
        ? (['businesses', 'users', id, filters] as const)
        : (['businesses', 'users', id] as const),
  },
  outlets: {
    all: ['outlets'] as const,
    list: (filters: Record<string, unknown>) => ['outlets', 'list', filters] as const,
    detail: (id: string) => ['outlets', 'detail', id] as const,
    settings: (id: string) => ['outlets', 'settings', id] as const,
    users: (id: string, filters?: Record<string, unknown>) =>
      filters ? (['outlets', 'users', id, filters] as const) : (['outlets', 'users', id] as const),
  },
  users: {
    all: ['users'] as const,
    list: (filters: Record<string, unknown>) => ['users', 'list', filters] as const,
    detail: (id: string) => ['users', 'detail', id] as const,
  },
  roles: {
    all: ['roles'] as const,
    list: (filters: Record<string, unknown>) => ['roles', 'list', filters] as const,
    detail: (id: string) => ['roles', 'detail', id] as const,
  },
  permissions: {
    all: ['permissions'] as const,
    list: (filters: Record<string, unknown>) => ['permissions', 'list', filters] as const,
  },
  menu: {
    all: ['menu'] as const,
    summary: (businessId?: string) => ['menu', 'summary', businessId] as const,
    categories: (filters: Record<string, unknown>) => ['menu', 'categories', filters] as const,
    items: (filters: Record<string, unknown>) => ['menu', 'items', filters] as const,
    modifiers: (filters: Record<string, unknown>) => ['menu', 'modifiers', filters] as const,
    combos: (filters: Record<string, unknown>) => ['menu', 'combos', filters] as const,
    channels: (businessId?: string) => ['menu', 'channels', businessId] as const,
    schedules: (filters: Record<string, unknown>) => ['menu', 'schedules', filters] as const,
    outletMenu: (outletId: string, filters: Record<string, unknown>) =>
      ['menu', 'outlet-menu', outletId, filters] as const,
    versions: (businessId?: string) => ['menu', 'versions', businessId] as const,
  },
  kitchen: {
    all: ['kitchen'] as const,
    stations: (outletId: string) => ['kitchen', 'stations', outletId] as const,
    kds: (outletId: string, stationCode?: string | null) =>
      ['kitchen', 'kds', outletId, stationCode ?? null] as const,
    kots: (outletId: string, filters: Record<string, unknown>) =>
      ['kitchen', 'kots', outletId, filters] as const,
  },
  payments: {
    all: ['payments'] as const,
    orders: (outletId: string, filters: Record<string, unknown>) =>
      ['payments', 'orders', outletId, filters] as const,
    list: (outletId: string, filters: Record<string, unknown>) =>
      ['payments', 'list', outletId, filters] as const,
    orderPayments: (orderId: string) => ['payments', 'order', orderId] as const,
    invoices: (outletId: string, filters: Record<string, unknown>) =>
      ['payments', 'invoices', outletId, filters] as const,
    invoiceDetail: (id: string) => ['payments', 'invoice', id] as const,
    refunds: (outletId: string, filters: Record<string, unknown>) =>
      ['payments', 'refunds', outletId, filters] as const,
    currentShift: (outletId: string) => ['payments', 'shift-current', outletId] as const,
    shifts: (outletId: string, filters: Record<string, unknown>) =>
      ['payments', 'shifts', outletId, filters] as const,
  },
  inventory: {
    all: ['inventory'] as const,
    ingredients: (businessId: string, filters: Record<string, unknown>) =>
      ['inventory', 'ingredients', businessId, filters] as const,
    stock: (outletId: string, filters: Record<string, unknown>) =>
      ['inventory', 'stock', outletId, filters] as const,
    ledger: (outletId: string, filters: Record<string, unknown>) =>
      ['inventory', 'ledger', outletId, filters] as const,
    alerts: (outletId: string) => ['inventory', 'alerts', outletId] as const,
    recipe: (businessId: string, menuItemId: string) =>
      ['inventory', 'recipe', businessId, menuItemId] as const,
    recipeCost: (businessId: string, menuItemId: string) =>
      ['inventory', 'recipe-cost', businessId, menuItemId] as const,
    suppliers: (businessId: string, filters: Record<string, unknown>) =>
      ['inventory', 'suppliers', businessId, filters] as const,
    purchaseOrders: (outletId: string, filters: Record<string, unknown>) =>
      ['inventory', 'po', outletId, filters] as const,
    grns: (outletId: string, filters: Record<string, unknown>) =>
      ['inventory', 'grn', outletId, filters] as const,
  },
  crm: {
    all: ['crm'] as const,
    customers: (businessId: string, filters: Record<string, unknown>) =>
      ['crm', 'customers', businessId, filters] as const,
    customerDetail: (businessId: string, id: string) =>
      ['crm', 'customer', businessId, id] as const,
    customerLoyalty: (customerId: string, page: number) =>
      ['crm', 'loyalty', customerId, page] as const,
    customerOrders: (customerId: string) => ['crm', 'customer-orders', customerId] as const,
    tiers: (businessId: string) => ['crm', 'tiers', businessId] as const,
    coupons: (businessId: string, filters: Record<string, unknown>) =>
      ['crm', 'coupons', businessId, filters] as const,
    feedback: (outletId: string, filters: Record<string, unknown>) =>
      ['crm', 'feedback', outletId, filters] as const,
  },
  reports: {
    all: ['reports'] as const,
    data: (outletId: string, section: string, params: Record<string, unknown>) =>
      ['reports', outletId, section, params] as const,
    exports: (outletId: string) => ['reports', 'exports', outletId] as const,
    dayEndCurrent: (outletId: string) => ['reports', 'day-end-current', outletId] as const,
    dayEndHistory: (outletId: string, page: number) =>
      ['reports', 'day-end-history', outletId, page] as const,
  },
  staff: {
    all: ['staff'] as const,
    list: (outletId: string, filters: Record<string, unknown>) =>
      ['staff', 'list', outletId, filters] as const,
    detail: (id: string) => ['staff', 'detail', id] as const,
    schedules: (outletId: string) => ['staff', 'schedules', outletId] as const,
    attendance: (outletId: string, filters: Record<string, unknown>) =>
      ['staff', 'attendance', outletId, filters] as const,
    attendanceSummary: (outletId: string, from: string, to: string) =>
      ['staff', 'attendance-summary', outletId, from, to] as const,
    leaves: (staffId: string) => ['staff', 'leaves', staffId] as const,
  },
  settings: {
    all: ['settings'] as const,
    pos: (outletId: string) => ['settings', 'pos', outletId] as const,
    receiptTemplates: (outletId: string) => ['settings', 'receipt', outletId] as const,
    tax: (businessId: string, filters: Record<string, unknown>) =>
      ['settings', 'tax', businessId, filters] as const,
    devices: (outletId: string) => ['settings', 'devices', outletId] as const,
    integrations: (businessId: string) => ['settings', 'integrations', businessId] as const,
    webhookLogs: (connectorId: string, page: number) =>
      ['settings', 'webhook-logs', connectorId, page] as const,
  },
  notifications: {
    all: ['notifications'] as const,
    inbox: (filters: Record<string, unknown>) => ['notifications', 'inbox', filters] as const,
  },
  consolidated: {
    all: ['consolidated'] as const,
    sales: (businessId: string, filters: Record<string, unknown>) =>
      ['consolidated', 'sales', businessId, filters] as const,
    orders: (businessId: string, filters: Record<string, unknown>) =>
      ['consolidated', 'orders', businessId, filters] as const,
    payments: (businessId: string, filters: Record<string, unknown>) =>
      ['consolidated', 'payments', businessId, filters] as const,
    inventory: (businessId: string, filters: Record<string, unknown>) =>
      ['consolidated', 'inventory', businessId, filters] as const,
    staff: (businessId: string, filters: Record<string, unknown>) =>
      ['consolidated', 'staff', businessId, filters] as const,
    comparison: (businessId: string, filters: Record<string, unknown>) =>
      ['consolidated', 'comparison', businessId, filters] as const,
  },
  platform: {
    all: ['platform'] as const,
    tenants: (filters: Record<string, unknown>) => ['platform', 'tenants', filters] as const,
    plans: (filters: Record<string, unknown>) => ['platform', 'plans', filters] as const,
    subscriptions: (filters: Record<string, unknown>) =>
      ['platform', 'subscriptions', filters] as const,
    health: ['platform', 'health'] as const,
    auditLogs: (filters: Record<string, unknown>) => ['platform', 'audit-logs', filters] as const,
  },
  tables: {
    all: ['tables'] as const,
    sections: (outletId: string) => ['tables', 'sections', outletId] as const,
    list: (outletId: string) => ['tables', 'list', outletId] as const,
    reservations: (outletId: string, filters: Record<string, unknown>) =>
      ['tables', 'reservations', outletId, filters] as const,
    waitlist: (outletId: string) => ['tables', 'waitlist', outletId] as const,
  },
  orders: {
    all: ['orders'] as const,
    list: (outletId: string, filters: Record<string, unknown>) =>
      ['orders', 'list', outletId, filters] as const,
    detail: (outletId: string, orderId: string) => ['orders', 'detail', outletId, orderId] as const,
  },
  onlineOrders: {
    all: ['online-orders'] as const,
    list: (outletId: string, filters: Record<string, unknown>) =>
      ['online-orders', 'list', outletId, filters] as const,
    reconciliation: (businessId: string, filters: Record<string, unknown>) =>
      ['online-orders', 'reconciliation', businessId, filters] as const,
  },
  centralKitchen: {
    all: ['central-kitchen'] as const,
    requests: (outletId: string, filters: Record<string, unknown>) =>
      ['central-kitchen', 'requests', outletId, filters] as const,
    subRecipes: (businessId: string) => ['central-kitchen', 'sub-recipes', businessId] as const,
    batches: (outletId: string) => ['central-kitchen', 'batches', outletId] as const,
  },
  expenses: {
    all: ['expenses'] as const,
    categories: (businessId: string) => ['expenses', 'categories', businessId] as const,
    list: (outletId: string, filters: Record<string, unknown>) =>
      ['expenses', 'list', outletId, filters] as const,
  },
};
