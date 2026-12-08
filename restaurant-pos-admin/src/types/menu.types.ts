export type MenuRecordStatus = 'ACTIVE' | 'INACTIVE';
export type MenuItemType = 'VEG' | 'NON_VEG' | 'EGG' | 'VEGAN' | 'BEVERAGE' | 'COMBO' | 'OTHER';
export type MenuChannelType =
  'DINE_IN' | 'TAKEAWAY' | 'DELIVERY' | 'QR_ORDERING' | 'WEBSITE' | 'AGGREGATOR';
export type ComboSelectionMode = 'REQUIRED' | 'OPTIONAL';
export type MenuDayOfWeek =
  'MONDAY' | 'TUESDAY' | 'WEDNESDAY' | 'THURSDAY' | 'FRIDAY' | 'SATURDAY' | 'SUNDAY';
export type MenuScheduleType = 'AVAILABILITY' | 'PRICING';
export type MenuStockStatus = 'IN_STOCK' | 'LOW_STOCK' | 'SOLD_OUT';
export type MenuVersionStatus = 'DRAFT' | 'PUBLISHED' | 'ARCHIVED';
export type MenuPublishStatus =
  'PENDING' | 'IN_PROGRESS' | 'COMPLETED' | 'PARTIAL_FAILURE' | 'FAILED';
export type MenuPublishOutletStatus = 'PENDING' | 'SUCCESS' | 'FAILED' | 'SKIPPED';
export type MenuImportStatus = 'PREVIEWED' | 'COMPLETED' | 'FAILED';

export interface MenuCatalogOverview {
  businessId: string;
  categoriesCount: number;
  activeItemsCount: number;
  variantsCount: number;
  modifierGroupsCount: number;
  combosCount: number;
  channelsCount: number;
  activeSchedulesCount: number;
  latestPublishedVersion: {
    id: string;
    versionNumber: number;
    label: string | null;
    publishedAt: string | null;
  } | null;
}

export interface MenuCategory {
  id: string;
  businessId: string;
  parentId: string | null;
  name: string;
  description: string | null;
  image: string | null;
  sortOrder: number;
  status: MenuRecordStatus;
  itemsCount?: number;
  childrenCount?: number;
  createdAt: string;
  updatedAt: string;
}

export interface MenuItemVariantSummary {
  id: string;
  name: string;
  sku: string | null;
  price: string;
  isAvailable: boolean;
  sortOrder: number;
  status: MenuRecordStatus;
}

export interface MenuItem {
  id: string;
  businessId: string;
  categoryId: string;
  categoryName?: string;
  name: string;
  description: string | null;
  image: string | null;
  sku: string | null;
  shortCode: string | null;
  barcode: string | null;
  itemType: MenuItemType;
  basePrice: string;
  taxClassCode: string | null;
  sortOrder: number;
  status: MenuRecordStatus;
  prepSteps?: string | string[] | null;
  autoToggleByStock?: boolean;
  stockStatus?: MenuStockStatus;
  variants?: MenuItemVariantSummary[];
  createdAt: string;
  updatedAt: string;
}
