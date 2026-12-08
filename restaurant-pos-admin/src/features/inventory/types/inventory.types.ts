export type IngredientUnit =
  'KG' | 'GRAM' | 'LITRE' | 'ML' | 'PIECE' | 'DOZEN' | 'PACKET' | 'BOX' | 'BOTTLE' | 'OTHER';

export type StockMovementType =
  | 'PURCHASE'
  | 'SALE_DEDUCTION'
  | 'MANUAL_ADJUSTMENT'
  | 'WASTAGE'
  | 'TRANSFER_IN'
  | 'TRANSFER_OUT'
  | 'OPENING'
  | 'RETURN_TO_SUPPLIER'
  | 'STAFF_MEAL'
  | 'COMPLIMENTARY';

export type PurchaseOrderStatus =
  'DRAFT' | 'SUBMITTED' | 'APPROVED' | 'PARTIALLY_RECEIVED' | 'RECEIVED' | 'CANCELLED';

export type GrnStatus = 'DRAFT' | 'CONFIRMED' | 'DISCREPANCY';
export type QualityStatus = 'ACCEPTED' | 'REJECTED' | 'PARTIAL';
export type StockAlertType = 'LOW_STOCK' | 'OUT_OF_STOCK' | 'EXPIRY_SOON';

export interface IngredientRecord {
  id: string;
  businessId: string;
  name: string;
  code: string;
  description: string | null;
  unit: IngredientUnit;
  categoryCode: string | null;
  reorderLevel: string;
  reorderQty: string;
  standardCost: string;
  isActive: boolean;
  createdAt: string;
}

export interface StockBalanceRecord {
  id: string;
  outletId: string;
  ingredientId: string;
  currentQty: string;
  avgCost: string;
  ingredient: IngredientRecord;
  updatedAt: string;
}

export interface StockLedgerEntry {
  id: string;
  outletId: string;
  ingredientId: string;
  movementType: StockMovementType;
  qty: string;
  unitCost: string;
  totalCost: string;
  balanceAfter?: string;
  batchNumber: string | null;
  notes: string | null;
  performedAt: string;
  ingredient?: { id: string; name: string; code: string; unit: IngredientUnit };
}

export interface StockAlertRecord {
  id: string;
  outletId: string;
  ingredientId: string;
  alertType: StockAlertType;
  currentQty: string;
  thresholdQty: string;
  isAcknowledged: boolean;
  acknowledgedAt: string | null;
  createdAt: string;
  ingredient?: { name: string; code: string; unit: IngredientUnit };
}

export interface RecipeLineCost {
  ingredientId: string;
  name: string;
  quantity: string;
  unit: IngredientUnit;
  yieldPercent: string;
  wastagePercent: string;
  effectiveQty: string;
  standardCostPerUnit: string;
  lineCost: string;
}

export interface RecipeCostResponse {
  menuItemId: string;
  totalCost: string;
  lines: RecipeLineCost[];
}

export interface SupplierRecord {
  id: string;
  businessId: string;
  name: string;
  code: string;
  contactName: string | null;
  email: string | null;
  phone: string | null;
  address: string | null;
  gstin: string | null;
  paymentTerms: string | null;
  isActive: boolean;
  createdAt: string;
}

export interface PurchaseOrderItemRecord {
  id: string;
  ingredientId: string;
  orderedQty: string;
  receivedQty: string;
  unit: IngredientUnit;
  unitCost: string;
  totalCost: string;
  ingredient?: { id: string; name: string; code: string; unit: IngredientUnit };
}

export interface PurchaseOrderRecord {
  id: string;
  outletId: string;
  supplierId: string;
  poNumber: string;
  status: PurchaseOrderStatus;
  totalAmount: string;
  expectedDate: string | null;
  notes: string | null;
  supplier?: SupplierRecord;
  items?: PurchaseOrderItemRecord[];
  createdAt: string;
}

export interface GrnItemRecord {
  id: string;
  purchaseOrderItemId: string;
  ingredientId: string;
  receivedQty: string;
  unit: IngredientUnit;
  unitCost: string;
  totalCost: string;
  batchNumber: string | null;
  expiryDate: string | null;
  qualityStatus: QualityStatus;
  ingredient?: { id: string; name: string; code: string; unit: IngredientUnit };
}

export interface GrnRecord {
  id: string;
  outletId: string;
  purchaseOrderId: string;
  grnNumber: string;
  status: GrnStatus;
  notes: string | null;
  receivedAt: string | null;
  purchaseOrder?: PurchaseOrderRecord;
  items?: GrnItemRecord[];
  createdAt: string;
}
