import { PermissionGate } from '@/components/guards/PermissionGate.js';
import { ProtectedRoute } from '@/components/guards/ProtectedRoute.js';
import { PublicOnlyRoute } from '@/components/guards/PublicOnlyRoute.js';
import { AdminLayout } from '@/components/layout/AdminLayout.js';
import { AuthLayout } from '@/components/layout/AuthLayout.js';
import { PERMISSIONS } from '@/config/permissions.js';
import {
  CashierTerminalPage,
  InvoiceDetailPage,
  InvoicesListPage,
  RefundManagementPage,
  ShiftManagementPage,
} from '@/features/payments/index.js';
import {
  CampaignsTagsPage,
  CouponsPage,
  CustomerDetailPage,
  CustomersPage,
  FeedbackPage,
  LoyaltyTiersPage,
} from '@/features/crm/index.js';
import { ExpensesPage } from '@/features/expenses/index.js';
import {
  CentralKitchenPage,
  GrnPage,
  IngredientsPage,
  PurchaseOrdersPage,
  RecipesPage,
  StockAlertsPage,
  SuppliersPage,
} from '@/features/inventory/index.js';
import {
  CategoriesPage,
  ChannelsOutletMenuPage,
  ItemsPage,
  MenuImportExportPage,
  MenuOverviewPage,
  MenuVersionsPage,
  ModifiersCombosPage,
  PricingSchedulesPage,
} from '@/features/menu/index.js';
import { OnlineOrdersPage, OnlineReconciliationPage } from '@/features/online-orders/index.js';
import { CaptainMobilePosPage, OrdersListPage, PosTerminalPage } from '@/features/orders/index.js';
import { DigitalReceiptPage, QrOrderPage } from '@/features/qr/index.js';
import { ReservationsPage, TablesFloorPage } from '@/features/tables/index.js';
import { KitchenDisplayPage, KitchenStationsPage } from '@/features/kitchen/index.js';
import {
  ConsolidatedDashboardPage,
  NotificationsPage,
  PlatformAuditPage,
  SubscriptionPlansPage,
  TenantManagementPage,
} from '@/features/platform/index.js';
import {
  CustomerReportPage,
  DayEndClosePage,
  FinanceReportPage,
  InventoryReportPage,
  MenuReportPage,
  PaymentReportPage,
  SalesReportPage,
  StaffReportPage,
} from '@/features/reports/index.js';
import {
  DevicesPage,
  IntegrationsPage,
  PosConfigPage,
  ReceiptTemplatePage,
  TaxConfigPage,
  WebhookLogsPage,
} from '@/features/settings/index.js';
import {
  AttendancePage,
  LeavesPage,
  StaffDetailPage,
  StaffListPage,
  WorkSchedulePage,
} from '@/features/staff/index.js';
import {
  ForgotPasswordPage,
  LoginPage,
  ProfileSecurityPage,
  ResetPasswordPage,
} from '@/features/auth/index.js';
import { BusinessDetailPage, BusinessesListPage } from '@/features/businesses/index.js';
import { DashboardPage } from '@/features/dashboard/index.js';
import { OutletDetailPage, OutletsListPage } from '@/features/outlets/index.js';
import { PermissionsPage, RolesPage } from '@/features/roles-permissions/index.js';
import { UserDetailPage, UsersListPage } from '@/features/users/index.js';
import { createBrowserRouter, Navigate } from 'react-router';

export const appRouter = createBrowserRouter([
  {
    path: '/',
    element: <Navigate to="/dashboard" replace />,
  },
  {
    element: (
      <PublicOnlyRoute>
        <AuthLayout />
      </PublicOnlyRoute>
    ),
    children: [
      {
        path: '/login',
        element: <LoginPage />,
      },
      {
        path: '/forgot-password',
        element: <ForgotPasswordPage />,
      },
      {
        path: '/reset-password',
        element: <ResetPasswordPage />,
      },
    ],
  },
  {
    element: (
      <ProtectedRoute>
        <AdminLayout />
      </ProtectedRoute>
    ),
    children: [
      {
        path: '/dashboard',
        element: (
          <PermissionGate routeLevel permissions={[PERMISSIONS.DASHBOARD_VIEW]}>
            <DashboardPage />
          </PermissionGate>
        ),
      },
      {
        path: '/businesses',
        element: (
          <PermissionGate routeLevel permissions={[PERMISSIONS.BUSINESSES_VIEW]}>
            <BusinessesListPage />
          </PermissionGate>
        ),
      },
      {
        path: '/businesses/:id',
        element: (
          <PermissionGate routeLevel permissions={[PERMISSIONS.BUSINESSES_VIEW]}>
            <BusinessDetailPage />
          </PermissionGate>
        ),
      },
      {
        path: '/outlets',
        element: (
          <PermissionGate routeLevel permissions={[PERMISSIONS.OUTLETS_VIEW]}>
            <OutletsListPage />
          </PermissionGate>
        ),
      },
      {
        path: '/outlets/:id',
        element: (
          <PermissionGate routeLevel permissions={[PERMISSIONS.OUTLETS_VIEW]}>
            <OutletDetailPage />
          </PermissionGate>
        ),
      },
      {
        path: '/menu',
        element: (
          <PermissionGate routeLevel permissions={[PERMISSIONS.MENU_VIEW]}>
            <MenuOverviewPage />
          </PermissionGate>
        ),
      },
      {
        path: '/menu/categories',
        element: (
          <PermissionGate routeLevel permissions={[PERMISSIONS.MENU_VIEW]}>
            <CategoriesPage />
          </PermissionGate>
        ),
      },
      {
        path: '/menu/items',
        element: (
          <PermissionGate routeLevel permissions={[PERMISSIONS.MENU_VIEW]}>
            <ItemsPage />
          </PermissionGate>
        ),
      },
      {
        path: '/menu/modifiers',
        element: (
          <PermissionGate routeLevel permissions={[PERMISSIONS.MENU_VIEW]}>
            <ModifiersCombosPage />
          </PermissionGate>
        ),
      },
      {
        path: '/menu/pricing',
        element: (
          <PermissionGate routeLevel permissions={[PERMISSIONS.MENU_VIEW]}>
            <PricingSchedulesPage />
          </PermissionGate>
        ),
      },
      {
        path: '/menu/channels',
        element: (
          <PermissionGate routeLevel permissions={[PERMISSIONS.MENU_VIEW]}>
            <ChannelsOutletMenuPage />
          </PermissionGate>
        ),
      },
      {
        path: '/menu/import-export',
        element: (
          <PermissionGate routeLevel permissions={[PERMISSIONS.MENU_VIEW]}>
            <MenuImportExportPage />
          </PermissionGate>
        ),
      },
      {
        path: '/menu/versions',
        element: (
          <PermissionGate routeLevel permissions={[PERMISSIONS.MENU_VIEW]}>
            <MenuVersionsPage />
          </PermissionGate>
        ),
      },
      {
        path: '/tables',
        element: (
          <PermissionGate routeLevel permissions={[PERMISSIONS.TABLES_VIEW]}>
            <TablesFloorPage />
          </PermissionGate>
        ),
      },
      {
        path: '/tables/reservations',
        element: (
          <PermissionGate routeLevel permissions={[PERMISSIONS.RESERVATIONS_VIEW]}>
            <ReservationsPage />
          </PermissionGate>
        ),
      },
      {
        path: '/pos',
        element: (
          <PermissionGate routeLevel permissions={[PERMISSIONS.ORDERS_CREATE]}>
            <PosTerminalPage />
          </PermissionGate>
        ),
      },
      {
        path: '/captain',
        element: (
          <PermissionGate routeLevel permissions={[PERMISSIONS.ORDERS_CREATE]}>
            <CaptainMobilePosPage />
          </PermissionGate>
        ),
      },
      {
        path: '/orders',
        element: (
          <PermissionGate routeLevel permissions={[PERMISSIONS.ORDERS_VIEW]}>
            <OrdersListPage />
          </PermissionGate>
        ),
      },
      {
        path: '/online-orders',
        element: (
          <PermissionGate routeLevel permissions={[PERMISSIONS.ONLINE_ORDERS_VIEW]}>
            <OnlineOrdersPage />
          </PermissionGate>
        ),
      },
      {
        path: '/online-orders/reconciliation',
        element: (
          <PermissionGate routeLevel permissions={[PERMISSIONS.ONLINE_ORDERS_RECONCILE]}>
            <OnlineReconciliationPage />
          </PermissionGate>
        ),
      },
      {
        path: '/users',
        element: (
          <PermissionGate routeLevel permissions={[PERMISSIONS.USERS_MANAGE]}>
            <UsersListPage />
          </PermissionGate>
        ),
      },
      {
        path: '/users/:id',
        element: (
          <PermissionGate routeLevel permissions={[PERMISSIONS.USERS_MANAGE]}>
            <UserDetailPage />
          </PermissionGate>
        ),
      },
      {
        path: '/roles',
        element: (
          <PermissionGate routeLevel permissions={[PERMISSIONS.ROLES_MANAGE]}>
            <RolesPage />
          </PermissionGate>
        ),
      },
      {
        path: '/permissions',
        element: (
          <PermissionGate routeLevel permissions={[PERMISSIONS.ROLES_MANAGE]}>
            <PermissionsPage />
          </PermissionGate>
        ),
      },
      // Step 7: Kitchen Stations (Fullscreen KDS is mounted outside AdminLayout below)
      {
        path: '/kitchen/stations',
        element: (
          <PermissionGate routeLevel permissions={[PERMISSIONS.KITCHEN_STATIONS_VIEW]}>
            <KitchenStationsPage />
          </PermissionGate>
        ),
      },
      // Step 8: Payments, Shifts, Invoices & Refunds
      {
        path: '/cashier',
        element: (
          <PermissionGate routeLevel permissions={[PERMISSIONS.PAYMENTS_VIEW]}>
            <CashierTerminalPage />
          </PermissionGate>
        ),
      },
      {
        path: '/cashier/shift',
        element: (
          <PermissionGate routeLevel permissions={[PERMISSIONS.SHIFT_VIEW]}>
            <ShiftManagementPage />
          </PermissionGate>
        ),
      },
      {
        path: '/cashier/invoices',
        element: (
          <PermissionGate routeLevel permissions={[PERMISSIONS.INVOICES_VIEW]}>
            <InvoicesListPage />
          </PermissionGate>
        ),
      },
      {
        path: '/cashier/invoices/:id',
        element: (
          <PermissionGate routeLevel permissions={[PERMISSIONS.INVOICES_VIEW]}>
            <InvoiceDetailPage />
          </PermissionGate>
        ),
      },
      {
        path: '/cashier/refunds',
        element: (
          <PermissionGate routeLevel permissions={[PERMISSIONS.PAYMENTS_REFUND]}>
            <RefundManagementPage />
          </PermissionGate>
        ),
      },
      // Step 9: Inventory, Recipes & Procurement
      {
        path: '/inventory/ingredients',
        element: (
          <PermissionGate routeLevel permissions={[PERMISSIONS.INVENTORY_VIEW]}>
            <IngredientsPage />
          </PermissionGate>
        ),
      },
      {
        path: '/inventory/alerts',
        element: (
          <PermissionGate routeLevel permissions={[PERMISSIONS.STOCK_ALERTS_VIEW]}>
            <StockAlertsPage />
          </PermissionGate>
        ),
      },
      {
        path: '/inventory/recipes',
        element: (
          <PermissionGate routeLevel permissions={[PERMISSIONS.RECIPES_VIEW]}>
            <RecipesPage />
          </PermissionGate>
        ),
      },
      {
        path: '/inventory/suppliers',
        element: (
          <PermissionGate routeLevel permissions={[PERMISSIONS.SUPPLIERS_VIEW]}>
            <SuppliersPage />
          </PermissionGate>
        ),
      },
      {
        path: '/inventory/purchase-orders',
        element: (
          <PermissionGate routeLevel permissions={[PERMISSIONS.PURCHASE_ORDERS_VIEW]}>
            <PurchaseOrdersPage />
          </PermissionGate>
        ),
      },
      {
        path: '/inventory/grn',
        element: (
          <PermissionGate routeLevel permissions={[PERMISSIONS.GRN_VIEW]}>
            <GrnPage />
          </PermissionGate>
        ),
      },
      // Step 10: CRM, Loyalty, Coupons & Feedback
      {
        path: '/crm/customers',
        element: (
          <PermissionGate routeLevel permissions={[PERMISSIONS.CUSTOMERS_VIEW]}>
            <CustomersPage />
          </PermissionGate>
        ),
      },
      {
        path: '/crm/customers/:id',
        element: (
          <PermissionGate routeLevel permissions={[PERMISSIONS.CUSTOMERS_VIEW]}>
            <CustomerDetailPage />
          </PermissionGate>
        ),
      },
      {
        path: '/crm/loyalty',
        element: (
          <PermissionGate routeLevel permissions={[PERMISSIONS.LOYALTY_VIEW]}>
            <LoyaltyTiersPage />
          </PermissionGate>
        ),
      },
      {
        path: '/crm/coupons',
        element: (
          <PermissionGate routeLevel permissions={[PERMISSIONS.COUPONS_VIEW]}>
            <CouponsPage />
          </PermissionGate>
        ),
      },
      {
        path: '/crm/feedback',
        element: (
          <PermissionGate routeLevel permissions={[PERMISSIONS.FEEDBACK_VIEW]}>
            <FeedbackPage />
          </PermissionGate>
        ),
      },
      // Step 11: Reports & Day-End Close
      {
        path: '/reports/sales',
        element: (
          <PermissionGate routeLevel permissions={[PERMISSIONS.REPORTS_SALES]}>
            <SalesReportPage />
          </PermissionGate>
        ),
      },
      {
        path: '/reports/payments',
        element: (
          <PermissionGate routeLevel permissions={[PERMISSIONS.REPORTS_PAYMENTS]}>
            <PaymentReportPage />
          </PermissionGate>
        ),
      },
      {
        path: '/reports/inventory',
        element: (
          <PermissionGate routeLevel permissions={[PERMISSIONS.REPORTS_INVENTORY]}>
            <InventoryReportPage />
          </PermissionGate>
        ),
      },
      {
        path: '/reports/menu',
        element: (
          <PermissionGate routeLevel permissions={[PERMISSIONS.REPORTS_SALES]}>
            <MenuReportPage />
          </PermissionGate>
        ),
      },
      {
        path: '/reports/customers',
        element: (
          <PermissionGate routeLevel permissions={[PERMISSIONS.REPORTS_CUSTOMERS]}>
            <CustomerReportPage />
          </PermissionGate>
        ),
      },
      {
        path: '/reports/staff',
        element: (
          <PermissionGate routeLevel permissions={[PERMISSIONS.REPORTS_STAFF_AUDIT]}>
            <StaffReportPage />
          </PermissionGate>
        ),
      },
      {
        path: '/reports/finance',
        element: (
          <PermissionGate routeLevel permissions={[PERMISSIONS.REPORTS_FINANCE]}>
            <FinanceReportPage />
          </PermissionGate>
        ),
      },
      {
        path: '/reports/day-end',
        element: (
          <PermissionGate routeLevel permissions={[PERMISSIONS.DAY_END_VIEW]}>
            <DayEndClosePage />
          </PermissionGate>
        ),
      },
      // Step 12: Staff Management, Schedules, Attendance & Leaves
      {
        path: '/staff',
        element: (
          <PermissionGate routeLevel permissions={[PERMISSIONS.STAFF_VIEW]}>
            <StaffListPage />
          </PermissionGate>
        ),
      },
      {
        path: '/staff/:id',
        element: (
          <PermissionGate routeLevel permissions={[PERMISSIONS.STAFF_VIEW]}>
            <StaffDetailPage />
          </PermissionGate>
        ),
      },
      {
        path: '/staff/schedules',
        element: (
          <PermissionGate routeLevel permissions={[PERMISSIONS.STAFF_VIEW]}>
            <WorkSchedulePage />
          </PermissionGate>
        ),
      },
      {
        path: '/staff/attendance',
        element: (
          <PermissionGate routeLevel permissions={[PERMISSIONS.STAFF_ATTENDANCE]}>
            <AttendancePage />
          </PermissionGate>
        ),
      },
      {
        path: '/staff/leaves',
        element: (
          <PermissionGate routeLevel permissions={[PERMISSIONS.STAFF_VIEW]}>
            <LeavesPage />
          </PermissionGate>
        ),
      },
      // Step 13: Settings, Tax, Devices & Integrations
      {
        path: '/settings/pos',
        element: (
          <PermissionGate routeLevel permissions={[PERMISSIONS.SETTINGS_VIEW]}>
            <PosConfigPage />
          </PermissionGate>
        ),
      },
      {
        path: '/settings/receipt',
        element: (
          <PermissionGate routeLevel permissions={[PERMISSIONS.SETTINGS_VIEW]}>
            <ReceiptTemplatePage />
          </PermissionGate>
        ),
      },
      {
        path: '/settings/tax',
        element: (
          <PermissionGate routeLevel permissions={[PERMISSIONS.SETTINGS_VIEW]}>
            <TaxConfigPage />
          </PermissionGate>
        ),
      },
      {
        path: '/settings/devices',
        element: (
          <PermissionGate routeLevel permissions={[PERMISSIONS.SETTINGS_VIEW]}>
            <DevicesPage />
          </PermissionGate>
        ),
      },
      {
        path: '/settings/integrations',
        element: (
          <PermissionGate routeLevel permissions={[PERMISSIONS.INTEGRATIONS_VIEW]}>
            <IntegrationsPage />
          </PermissionGate>
        ),
      },
      {
        path: '/settings/integrations/logs',
        element: (
          <PermissionGate routeLevel permissions={[PERMISSIONS.INTEGRATIONS_VIEW]}>
            <WebhookLogsPage />
          </PermissionGate>
        ),
      },
      {
        path: '/settings/integrations/:connectorId/logs',
        element: (
          <PermissionGate routeLevel permissions={[PERMISSIONS.INTEGRATIONS_VIEW]}>
            <WebhookLogsPage />
          </PermissionGate>
        ),
      },
      // Step 14: Notifications, Consolidated Rollup & Platform Admin
      {
        path: '/notifications',
        element: (
          <PermissionGate routeLevel permissions={[PERMISSIONS.NOTIFICATIONS_VIEW]}>
            <NotificationsPage />
          </PermissionGate>
        ),
      },
      {
        path: '/consolidated',
        element: (
          <PermissionGate routeLevel permissions={[PERMISSIONS.CONSOLIDATED_VIEW]}>
            <ConsolidatedDashboardPage />
          </PermissionGate>
        ),
      },
      {
        path: '/platform/tenants',
        element: (
          <PermissionGate routeLevel permissions={[PERMISSIONS.PLATFORM_ADMIN]}>
            <TenantManagementPage />
          </PermissionGate>
        ),
      },
      {
        path: '/platform/plans',
        element: (
          <PermissionGate routeLevel permissions={[PERMISSIONS.PLATFORM_SUBSCRIPTIONS]}>
            <SubscriptionPlansPage />
          </PermissionGate>
        ),
      },
      {
        path: '/platform/audit',
        element: (
          <PermissionGate routeLevel permissions={[PERMISSIONS.PLATFORM_ADMIN]}>
            <PlatformAuditPage />
          </PermissionGate>
        ),
      },
      {
        path: '/inventory/central-kitchen',
        element: (
          <PermissionGate routeLevel permissions={[PERMISSIONS.STOCK_REQUESTS_VIEW]}>
            <CentralKitchenPage />
          </PermissionGate>
        ),
      },
      {
        path: '/crm/campaigns',
        element: (
          <PermissionGate routeLevel permissions={[PERMISSIONS.CAMPAIGNS_VIEW]}>
            <CampaignsTagsPage />
          </PermissionGate>
        ),
      },
      {
        path: '/expenses',
        element: (
          <PermissionGate routeLevel permissions={[PERMISSIONS.EXPENSES_VIEW]}>
            <ExpensesPage />
          </PermissionGate>
        ),
      },
      {
        path: '/profile',
        element: <ProfileSecurityPage />,
      },
    ],
  },
  {
    path: '/qr/:outletCode/:tableCode',
    element: <QrOrderPage />,
  },
  {
    path: '/receipt/:invoiceId',
    element: <DigitalReceiptPage />,
  },
  {
    path: '/kitchen/display',
    element: (
      <ProtectedRoute>
        <PermissionGate routeLevel permissions={[PERMISSIONS.KITCHEN_VIEW_KOT]}>
          <KitchenDisplayPage />
        </PermissionGate>
      </ProtectedRoute>
    ),
  },
  {
    path: '*',
    element: (
      <div className="flex min-h-screen flex-col items-center justify-center p-6 text-center">
        <h1 className="text-3xl font-bold">404 — Page Not Found</h1>
        <p className="mt-2 text-sm text-[var(--ink-muted)]">
          The requested admin route does not exist.
        </p>
      </div>
    ),
  },
]);
