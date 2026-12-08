import { PERMISSIONS, type PermissionCode } from '@/config/permissions.js';
import type { LucideIcon } from 'lucide-react';
import {
  BarChart3,
  Bell,
  Briefcase,
  Building2,
  ChefHat,
  CreditCard,
  Globe,
  HeartHandshake,
  KeyRound,
  Layers,
  LayoutDashboard,
  Package,
  Receipt,
  Settings,
  ShieldCheck,
  ShoppingBag,
  Store,
  Table2,
  UserCog,
  UtensilsCrossed,
  Wallet,
} from 'lucide-react';

export interface NavChildItem {
  label: string;
  to: string;
  requiredPermissions?: readonly PermissionCode[];
}

export interface NavItem {
  id: string;
  label: string;
  to: string;
  icon: LucideIcon;
  requiredPermissions?: readonly PermissionCode[];
  children?: NavChildItem[];
}

/**
 * Maps to implemented modules across Backend Steps 1-15.
 */
export const ADMIN_NAVIGATION: NavItem[] = [
  {
    id: 'dashboard',
    label: 'Dashboard',
    to: '/dashboard',
    icon: LayoutDashboard,
    requiredPermissions: [PERMISSIONS.DASHBOARD_VIEW],
  },
  {
    id: 'businesses',
    label: 'Businesses',
    to: '/businesses',
    icon: Building2,
    requiredPermissions: [PERMISSIONS.BUSINESSES_VIEW],
  },
  {
    id: 'outlets',
    label: 'Outlets',
    to: '/outlets',
    icon: Store,
    requiredPermissions: [PERMISSIONS.OUTLETS_VIEW],
  },
  {
    id: 'menu',
    label: 'Menu Studio',
    to: '/menu',
    icon: UtensilsCrossed,
    requiredPermissions: [PERMISSIONS.MENU_VIEW],
    children: [
      { label: 'Overview', to: '/menu' },
      { label: 'Categories', to: '/menu/categories' },
      { label: 'Items & Variants', to: '/menu/items' },
      { label: 'Modifiers & Combos', to: '/menu/modifiers' },
      { label: 'Pricing & Schedules', to: '/menu/pricing' },
      { label: 'Channels & Outlet Menus', to: '/menu/channels' },
      { label: 'Import & Export', to: '/menu/import-export' },
      { label: 'Versioning & Publish', to: '/menu/versions' },
    ],
  },
  {
    id: 'users',
    label: 'Users & Access',
    to: '/users',
    icon: UserCog,
    requiredPermissions: [PERMISSIONS.USERS_MANAGE],
  },
  {
    id: 'roles',
    label: 'Roles',
    to: '/roles',
    icon: ShieldCheck,
    requiredPermissions: [PERMISSIONS.ROLES_MANAGE],
  },
  {
    id: 'permissions',
    label: 'Permissions',
    to: '/permissions',
    icon: KeyRound,
    requiredPermissions: [PERMISSIONS.ROLES_MANAGE],
  },
  {
    id: 'kitchen',
    label: 'Kitchen & KDS',
    to: '/kitchen/stations',
    icon: ChefHat,
    requiredPermissions: [PERMISSIONS.KITCHEN_STATIONS_VIEW, PERMISSIONS.KITCHEN_VIEW_KOT],
    children: [
      {
        label: 'Kitchen Stations',
        to: '/kitchen/stations',
        requiredPermissions: [PERMISSIONS.KITCHEN_STATIONS_VIEW],
      },
      {
        label: 'Live KDS Wall',
        to: '/kitchen/display',
        requiredPermissions: [PERMISSIONS.KITCHEN_VIEW_KOT],
      },
    ],
  },
  {
    id: 'cashier',
    label: 'Cashier & Billing',
    to: '/cashier',
    icon: CreditCard,
    requiredPermissions: [
      PERMISSIONS.PAYMENTS_VIEW,
      PERMISSIONS.SHIFT_VIEW,
      PERMISSIONS.INVOICES_VIEW,
      PERMISSIONS.PAYMENTS_REFUND,
    ],
    children: [
      {
        label: 'Payment Terminal',
        to: '/cashier',
        requiredPermissions: [PERMISSIONS.PAYMENTS_VIEW],
      },
      {
        label: 'Cashier Shifts',
        to: '/cashier/shift',
        requiredPermissions: [PERMISSIONS.SHIFT_VIEW],
      },
      {
        label: 'Invoices',
        to: '/cashier/invoices',
        requiredPermissions: [PERMISSIONS.INVOICES_VIEW],
      },
      {
        label: 'Refunds',
        to: '/cashier/refunds',
        requiredPermissions: [PERMISSIONS.PAYMENTS_REFUND],
      },
    ],
  },
  {
    id: 'inventory',
    label: 'Inventory & PO',
    to: '/inventory/ingredients',
    icon: Package,
    requiredPermissions: [
      PERMISSIONS.INVENTORY_VIEW,
      PERMISSIONS.RECIPES_VIEW,
      PERMISSIONS.SUPPLIERS_VIEW,
      PERMISSIONS.PURCHASE_ORDERS_VIEW,
      PERMISSIONS.GRN_VIEW,
      PERMISSIONS.STOCK_ALERTS_VIEW,
    ],
    children: [
      {
        label: 'Ingredients & Stock',
        to: '/inventory/ingredients',
        requiredPermissions: [PERMISSIONS.INVENTORY_VIEW],
      },
      {
        label: 'Low Stock Alerts',
        to: '/inventory/alerts',
        requiredPermissions: [PERMISSIONS.STOCK_ALERTS_VIEW],
      },
      {
        label: 'Recipes & Costing',
        to: '/inventory/recipes',
        requiredPermissions: [PERMISSIONS.RECIPES_VIEW],
      },
      {
        label: 'Suppliers',
        to: '/inventory/suppliers',
        requiredPermissions: [PERMISSIONS.SUPPLIERS_VIEW],
      },
      {
        label: 'Purchase Orders',
        to: '/inventory/purchase-orders',
        requiredPermissions: [PERMISSIONS.PURCHASE_ORDERS_VIEW],
      },
      {
        label: 'Goods Receipt (GRN)',
        to: '/inventory/grn',
        requiredPermissions: [PERMISSIONS.GRN_VIEW],
      },
      {
        label: 'Central Kitchen & FIFO',
        to: '/inventory/central-kitchen',
        requiredPermissions: [PERMISSIONS.STOCK_REQUESTS_VIEW],
      },
    ],
  },
  {
    id: 'pos-orders',
    label: 'POS & Orders',
    to: '/pos',
    icon: Receipt,
    requiredPermissions: [PERMISSIONS.ORDERS_CREATE, PERMISSIONS.ORDERS_VIEW],
    children: [
      {
        label: 'POS Order Builder',
        to: '/pos',
        requiredPermissions: [PERMISSIONS.ORDERS_CREATE],
      },
      {
        label: 'Captain Tablet POS',
        to: '/captain',
        requiredPermissions: [PERMISSIONS.ORDERS_CREATE],
      },
      {
        label: 'Orders & Split/Hold',
        to: '/orders',
        requiredPermissions: [PERMISSIONS.ORDERS_VIEW],
      },
    ],
  },
  {
    id: 'tables',
    label: 'Tables & Floor',
    to: '/tables',
    icon: Table2,
    requiredPermissions: [PERMISSIONS.TABLES_VIEW, PERMISSIONS.RESERVATIONS_VIEW],
    children: [
      {
        label: 'Floor Plan & QR',
        to: '/tables',
        requiredPermissions: [PERMISSIONS.TABLES_VIEW],
      },
      {
        label: 'Reservations',
        to: '/tables/reservations',
        requiredPermissions: [PERMISSIONS.RESERVATIONS_VIEW],
      },
    ],
  },
  {
    id: 'online-orders',
    label: 'Online Orders',
    to: '/online-orders',
    icon: ShoppingBag,
    requiredPermissions: [PERMISSIONS.ONLINE_ORDERS_VIEW, PERMISSIONS.ONLINE_ORDERS_RECONCILE],
    children: [
      {
        label: 'Unified Inbox',
        to: '/online-orders',
        requiredPermissions: [PERMISSIONS.ONLINE_ORDERS_VIEW],
      },
      {
        label: 'Aggregator Payouts',
        to: '/online-orders/reconciliation',
        requiredPermissions: [PERMISSIONS.ONLINE_ORDERS_RECONCILE],
      },
    ],
  },
  {
    id: 'expenses',
    label: 'Expenses',
    to: '/expenses',
    icon: Wallet,
    requiredPermissions: [PERMISSIONS.EXPENSES_VIEW],
  },
  {
    id: 'crm',
    label: 'CRM & Loyalty',
    to: '/crm/customers',
    icon: HeartHandshake,
    requiredPermissions: [
      PERMISSIONS.CUSTOMERS_VIEW,
      PERMISSIONS.LOYALTY_VIEW,
      PERMISSIONS.COUPONS_VIEW,
      PERMISSIONS.FEEDBACK_VIEW,
    ],
    children: [
      {
        label: 'Customers',
        to: '/crm/customers',
        requiredPermissions: [PERMISSIONS.CUSTOMERS_VIEW],
      },
      {
        label: 'Loyalty Tiers',
        to: '/crm/loyalty',
        requiredPermissions: [PERMISSIONS.LOYALTY_VIEW],
      },
      {
        label: 'Promo Coupons',
        to: '/crm/coupons',
        requiredPermissions: [PERMISSIONS.COUPONS_VIEW],
      },
      {
        label: 'Guest Feedback',
        to: '/crm/feedback',
        requiredPermissions: [PERMISSIONS.FEEDBACK_VIEW],
      },
      {
        label: 'Labels & Campaigns',
        to: '/crm/campaigns',
        requiredPermissions: [PERMISSIONS.CAMPAIGNS_VIEW],
      },
    ],
  },
  {
    id: 'reports',
    label: 'Reports & Day-End',
    to: '/reports/sales',
    icon: BarChart3,
    requiredPermissions: [
      PERMISSIONS.REPORTS_SALES,
      PERMISSIONS.REPORTS_PAYMENTS,
      PERMISSIONS.REPORTS_INVENTORY,
      PERMISSIONS.REPORTS_CUSTOMERS,
      PERMISSIONS.REPORTS_STAFF_AUDIT,
      PERMISSIONS.REPORTS_FINANCE,
      PERMISSIONS.DAY_END_VIEW,
    ],
    children: [
      {
        label: 'Sales Analytics',
        to: '/reports/sales',
        requiredPermissions: [PERMISSIONS.REPORTS_SALES],
      },
      {
        label: 'Payments Mix',
        to: '/reports/payments',
        requiredPermissions: [PERMISSIONS.REPORTS_PAYMENTS],
      },
      {
        label: 'Inventory Valuation',
        to: '/reports/inventory',
        requiredPermissions: [PERMISSIONS.REPORTS_INVENTORY],
      },
      {
        label: 'Menu Engineering',
        to: '/reports/menu',
        requiredPermissions: [PERMISSIONS.REPORTS_SALES],
      },
      {
        label: 'Customer Cohorts',
        to: '/reports/customers',
        requiredPermissions: [PERMISSIONS.REPORTS_CUSTOMERS],
      },
      {
        label: 'Staff Attendance Audit',
        to: '/reports/staff',
        requiredPermissions: [PERMISSIONS.REPORTS_STAFF_AUDIT],
      },
      {
        label: 'Finance & Tax Summary',
        to: '/reports/finance',
        requiredPermissions: [PERMISSIONS.REPORTS_FINANCE],
      },
      {
        label: 'Day-End Close',
        to: '/reports/day-end',
        requiredPermissions: [PERMISSIONS.DAY_END_VIEW],
      },
    ],
  },
  {
    id: 'staff',
    label: 'Staff & HR',
    to: '/staff',
    icon: Briefcase,
    requiredPermissions: [PERMISSIONS.STAFF_VIEW, PERMISSIONS.STAFF_ATTENDANCE],
    children: [
      {
        label: 'Staff Directory',
        to: '/staff',
        requiredPermissions: [PERMISSIONS.STAFF_VIEW],
      },
      {
        label: 'Work Schedules',
        to: '/staff/schedules',
        requiredPermissions: [PERMISSIONS.STAFF_VIEW],
      },
      {
        label: 'Attendance',
        to: '/staff/attendance',
        requiredPermissions: [PERMISSIONS.STAFF_ATTENDANCE],
      },
      {
        label: 'Leave Requests',
        to: '/staff/leaves',
        requiredPermissions: [PERMISSIONS.STAFF_VIEW],
      },
    ],
  },
  {
    id: 'settings',
    label: 'Settings & Devices',
    to: '/settings/pos',
    icon: Settings,
    requiredPermissions: [PERMISSIONS.SETTINGS_VIEW, PERMISSIONS.INTEGRATIONS_VIEW],
    children: [
      {
        label: 'POS Configuration',
        to: '/settings/pos',
        requiredPermissions: [PERMISSIONS.SETTINGS_VIEW],
      },
      {
        label: 'Receipt Templates',
        to: '/settings/receipt',
        requiredPermissions: [PERMISSIONS.SETTINGS_VIEW],
      },
      {
        label: 'Tax Slabs',
        to: '/settings/tax',
        requiredPermissions: [PERMISSIONS.SETTINGS_VIEW],
      },
      {
        label: 'Hardware Devices',
        to: '/settings/devices',
        requiredPermissions: [PERMISSIONS.SETTINGS_VIEW],
      },
      {
        label: 'Integrations',
        to: '/settings/integrations',
        requiredPermissions: [PERMISSIONS.INTEGRATIONS_VIEW],
      },
      {
        label: 'Webhook Logs',
        to: '/settings/integrations/logs',
        requiredPermissions: [PERMISSIONS.INTEGRATIONS_VIEW],
      },
    ],
  },
  {
    id: 'consolidated',
    label: 'Multi-Outlet Rollup',
    to: '/consolidated',
    icon: Layers,
    requiredPermissions: [PERMISSIONS.CONSOLIDATED_VIEW],
  },
  {
    id: 'notifications',
    label: 'Notifications',
    to: '/notifications',
    icon: Bell,
    requiredPermissions: [PERMISSIONS.NOTIFICATIONS_VIEW],
  },
  {
    id: 'platform',
    label: 'Platform Admin',
    to: '/platform/tenants',
    icon: Globe,
    requiredPermissions: [PERMISSIONS.PLATFORM_ADMIN, PERMISSIONS.PLATFORM_SUBSCRIPTIONS],
    children: [
      {
        label: 'Tenant Businesses',
        to: '/platform/tenants',
        requiredPermissions: [PERMISSIONS.PLATFORM_ADMIN],
      },
      {
        label: 'Plans & Quotas',
        to: '/platform/plans',
        requiredPermissions: [PERMISSIONS.PLATFORM_SUBSCRIPTIONS],
      },
      {
        label: 'Health & Audit Logs',
        to: '/platform/audit',
        requiredPermissions: [PERMISSIONS.PLATFORM_ADMIN],
      },
    ],
  },
];
