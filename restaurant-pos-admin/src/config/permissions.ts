/**
 * Exact mirror of backend `d:\petpooja\restaurant-pos-backend\src\modules\roles\constants\rbac-catalog.ts`
 */
export const SYSTEM_ROLE_CODES = {
  SUPER_ADMIN: 'SUPER_ADMIN',
  BUSINESS_OWNER: 'BUSINESS_OWNER',
  ADMIN: 'ADMIN',
  MANAGER: 'MANAGER',
  HEAD_CHEF: 'HEAD_CHEF',
  CHEF: 'CHEF',
  CASHIER: 'CASHIER',
  WAITER: 'WAITER',
  KITCHEN_STAFF: 'KITCHEN_STAFF',
  INVENTORY_MANAGER: 'INVENTORY_MANAGER',
  ACCOUNTANT: 'ACCOUNTANT',
} as const;

export type SystemRoleCode = (typeof SYSTEM_ROLE_CODES)[keyof typeof SYSTEM_ROLE_CODES];

export const PERMISSIONS = {
  // Core / Steps 1-5
  DASHBOARD_VIEW: 'dashboard.view',
  POS_VIEW: 'pos.view',
  POS_CREATE_ORDER: 'pos.create_order',
  POS_UPDATE_ORDER: 'pos.update_order',
  BILLING_VIEW: 'billing.view',
  BILLING_CREATE: 'billing.create',
  BILLING_REFUND: 'billing.refund',
  INVENTORY_VIEW: 'inventory.view',
  INVENTORY_MANAGE: 'inventory.manage',
  REPORTS_VIEW: 'reports.view',
  FINANCE_VIEW: 'finance.view',
  USERS_MANAGE: 'users.manage',
  ROLES_MANAGE: 'roles.manage',
  SETTINGS_MANAGE: 'settings.manage',
  BUSINESSES_VIEW: 'businesses.view',
  BUSINESSES_MANAGE: 'businesses.manage',
  OUTLETS_VIEW: 'outlets.view',
  OUTLETS_MANAGE: 'outlets.manage',
  MENU_VIEW: 'menu.view',
  MENU_MANAGE: 'menu.manage',
  MENU_PRICING_MANAGE: 'menu.pricing.manage',
  MENU_AVAILABILITY_MANAGE: 'menu.availability.manage',
  MENU_PUBLISH: 'menu.publish',

  // Step 6: Tables & Reservations
  TABLES_VIEW: 'tables.view',
  TABLES_MANAGE: 'tables.manage',
  TABLES_UPDATE_STATUS: 'tables.update_status',
  RESERVATIONS_VIEW: 'reservations.view',
  RESERVATIONS_MANAGE: 'reservations.manage',
  RESERVATIONS_CANCEL: 'reservations.cancel',

  // Step 7 & 8: Orders, KOT & Kitchen KDS
  ORDERS_VIEW: 'orders.view',
  ORDERS_CREATE: 'orders.create',
  ORDERS_UPDATE: 'orders.update',
  ORDERS_CANCEL: 'orders.cancel',
  ORDERS_VOID: 'orders.void',
  ORDERS_APPLY_DISCOUNT: 'orders.apply_discount',
  ORDERS_VIEW_ALL: 'orders.view_all',
  KITCHEN_VIEW_KOT: 'kitchen.view_kot',
  KITCHEN_MANAGE_KOT: 'kitchen.manage_kot',
  KITCHEN_STATIONS_MANAGE: 'kitchen.stations.manage',
  KITCHEN_STATIONS_VIEW: 'kitchen.stations.view',

  // Step 9: Payments, Invoices, Refunds & Shifts
  PAYMENTS_VIEW: 'payments.view',
  PAYMENTS_COLLECT: 'payments.collect',
  PAYMENTS_REFUND: 'payments.refund',
  PAYMENTS_REFUND_APPROVE: 'payments.refund.approve',
  INVOICES_VIEW: 'invoices.view',
  INVOICES_CANCEL: 'invoices.cancel',
  SHIFT_OPEN: 'shift.open',
  SHIFT_CLOSE: 'shift.close',
  SHIFT_VIEW: 'shift.view',

  // Step 10: Inventory, Recipes & Procurement
  INVENTORY_ADJUST: 'inventory.adjust',
  INVENTORY_TRANSFER: 'inventory.transfer',
  RECIPES_VIEW: 'recipes.view',
  RECIPES_MANAGE: 'recipes.manage',
  SUPPLIERS_VIEW: 'suppliers.view',
  SUPPLIERS_MANAGE: 'suppliers.manage',
  PURCHASE_ORDERS_VIEW: 'purchase_orders.view',
  PURCHASE_ORDERS_MANAGE: 'purchase_orders.manage',
  PURCHASE_ORDERS_APPROVE: 'purchase_orders.approve',
  GRN_VIEW: 'grn.view',
  GRN_MANAGE: 'grn.manage',
  STOCK_ALERTS_VIEW: 'stock_alerts.view',
  STOCK_ALERTS_ACKNOWLEDGE: 'stock_alerts.acknowledge',

  // Step 11: CRM, Loyalty, Coupons & Feedback
  CUSTOMERS_VIEW: 'customers.view',
  CUSTOMERS_MANAGE: 'customers.manage',
  CUSTOMERS_EXPORT: 'customers.export',
  LOYALTY_VIEW: 'loyalty.view',
  LOYALTY_MANAGE: 'loyalty.manage',
  COUPONS_VIEW: 'coupons.view',
  COUPONS_MANAGE: 'coupons.manage',
  FEEDBACK_VIEW: 'feedback.view',
  FEEDBACK_RESPOND: 'feedback.respond',

  // Step 12: Reports, Analytics & Day-End Close
  REPORTS_SALES: 'reports.sales',
  REPORTS_PAYMENTS: 'reports.payments',
  REPORTS_INVENTORY: 'reports.inventory',
  REPORTS_CUSTOMERS: 'reports.customers',
  REPORTS_STAFF_AUDIT: 'reports.staff_audit',
  REPORTS_FINANCE: 'reports.finance',
  REPORTS_EXPORT: 'reports.export',
  DAY_END_VIEW: 'day_end.view',
  DAY_END_CLOSE: 'day_end.close',
  DAY_END_LOCK: 'day_end.lock',
  DAY_END_REOPEN: 'day_end.reopen',

  // Step 13: Staff Management, Schedules, Attendance & Leaves
  STAFF_VIEW: 'staff.view',
  STAFF_MANAGE: 'staff.manage',
  STAFF_ATTENDANCE: 'staff.attendance',
  STAFF_LEAVES_MANAGE: 'staff.leaves.manage',

  // Step 14: Settings, Tax, Devices & Integrations
  SETTINGS_VIEW: 'settings.view',
  TAX_MANAGE: 'tax.manage',
  DEVICES_MANAGE: 'devices.manage',
  INTEGRATIONS_VIEW: 'integrations.view',
  INTEGRATIONS_MANAGE: 'integrations.manage',

  // Step 15: Multi-Outlet Consolidation, Notifications & Platform Admin
  PLATFORM_ADMIN: 'platform.admin',
  PLATFORM_SUBSCRIPTIONS: 'platform.subscriptions',
  NOTIFICATIONS_VIEW: 'notifications.view',
  NOTIFICATIONS_MANAGE: 'notifications.manage',
  CONSOLIDATED_VIEW: 'consolidated.view',

  // Extensions (Online Orders, Central Kitchen, CRM Campaigns, Expenses)
  ONLINE_ORDERS_VIEW: 'online_orders.view',
  ONLINE_ORDERS_MANAGE: 'online_orders.manage',
  ONLINE_ORDERS_RECONCILE: 'online_orders.reconcile',
  CENTRAL_KITCHEN_MANAGE: 'central_kitchen.manage',
  STOCK_REQUESTS_VIEW: 'stock_requests.view',
  STOCK_REQUESTS_APPROVE: 'stock_requests.approve',
  CAMPAIGNS_VIEW: 'campaigns.view',
  CAMPAIGNS_MANAGE: 'campaigns.manage',
  CUSTOMERS_MERGE: 'customers.merge',
  EXPENSES_VIEW: 'expenses.view',
  EXPENSES_MANAGE: 'expenses.manage',
  EXPENSES_APPROVE: 'expenses.approve',
} as const;

export type PermissionCode = (typeof PERMISSIONS)[keyof typeof PERMISSIONS];
