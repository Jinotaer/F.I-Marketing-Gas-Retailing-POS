export type Role = 'owner' | 'staff_manager';

export type ProductCategory = 'medical_oxygen' | 'industrial_oxygen' | 'other_gas';

export type TransactionKind =
  | 'cylinder_exchange'
  | 'cylinder_refill'
  | 'cylinder_purchase'
  | 'cylinder_rental_deposit';

export type PaymentMethod =
  | 'cash'
  | 'gcash'
  | 'maya'
  | 'bank_transfer'
  | 'card'
  | 'check'
  | 'e_wallet'
  | 'cod'
  | 'credit';

export type PaymentVerificationStatus = 'verified' | 'pending' | 'rejected';

export type OrderChannel = 'counter' | 'delivery' | 'phone';

export type OrderStatus = 'draft' | 'pending_approval' | 'completed' | 'voided' | 'refunded';

export type CylinderUnitStatus =
  | 'full'
  | 'empty'
  | 'reserved'
  | 'sold'
  | 'borrowed'
  | 'returned'
  | 'refilling'
  | 'in_transit'
  | 'damaged'
  | 'missing'
  | 'maintenance';

export interface SplitPaymentEntry {
  method: Exclude<PaymentMethod, 'credit'>;
  amount: number;
  accountId?: string;
  referenceNo?: string;
}

export interface PurchaseOrderInfo {
  poNumber: string;
  poFileName?: string;
  authorizedRep: string;
  billingAddress: string;
  dueDate: string;
}

export interface DiscountInfo {
  mode: 'fixed' | 'percent';
  value: number;
  amount: number;
  reason?: string;
  preset?: 'none' | 'bulk' | 'special_customer';
  exceededStaffLimit?: boolean;
  approvedBy?: string;
}

export interface CylinderUnit {
  id: string;
  serialNo: string;
  productId: string;
  productName: string;
  cylinderSize: string;
  status: CylinderUnitStatus;
  customerId?: string;
  customerName?: string;
  lastInspectionDate: string;
  nextInspectionDate: string;
  notes?: string;
}

export type CreditTerms = 'walk_in' | 'net_15' | 'net_30';

export type ModulePermissionKey =
  | 'dashboard:view'
  | 'pos:open'
  | 'pos:draft'
  | 'pos:discount'
  | 'pos:offline_sync'
  | 'sales:view'
  | 'sales:create'
  | 'sales:edit'
  | 'sales:void'
  | 'sales:return'
  | 'purchases:view'
  | 'purchases:create'
  | 'purchases:edit'
  | 'purchases:void'
  | 'expenses:view'
  | 'expenses:create'
  | 'expenses:edit'
  | 'expenses:void'
  | 'inventory:view'
  | 'inventory:create'
  | 'inventory:edit'
  | 'inventory:archive'
  | 'inventory:adjust'
  | 'delivery:view'
  | 'delivery:dispatch'
  | 'delivery:record_counts'
  | 'delivery:reconcile'
  | 'delivery:gps_map'
  | 'accounts:view'
  | 'accounts:record'
  | 'accounts:correct'
  | 'accounts:transfer'
  | 'reports:view'
  | 'reports:export'
  | 'reports:forecast'
  | 'targets:view'
  | 'targets:manage'
  | 'budgets:view'
  | 'budgets:manage'
  | 'contacts:view'
  | 'contacts:manage'
  | 'contacts:verify_payments'
  | 'categories:view'
  | 'categories:manage'
  | 'units:view'
  | 'units:manage'
  | 'calls:manage'
  | 'notifications:view'
  | 'notifications:send'
  | 'shift:manage'
  | 'users:manage'
  | 'audit:view'
  | 'day:lock'
  | 'settings:manage';

export interface CustomRole {
  id: string;
  name: string;
  isSystem: boolean;
  permissions: ModulePermissionKey[];
}

export interface UserInvitation {
  id: string;
  email: string;
  roleId: string;
  roleName: string;
  status: 'pending' | 'accepted' | 'revoked';
  token: string;
  createdAt: string;
  expiresAt: string;
}

export interface User {
  id: string;
  name: string;
  username: string;
  password: string;
  role: Role;
  roleId?: string;
  active: boolean;
}

export interface Shift {
  id: string;
  date: string;
  openedBy: string;
  openedAt: string;
  closedBy?: string;
  closedAt?: string;
  openingFloat: number;
  expectedCash: number;
  actualCash?: number;
  variance?: number;
  bankDepositLogged: number;
  status: 'open' | 'closed';
}

export interface Product {
  id: string;
  sku: string;
  name: string;
  category: ProductCategory;
  cylinderSize: string; // e.g., "50L", "25kg", "50kg", "10L"
  unitLabel: string; // e.g., "50L Tank"
  costPrice: number;
  sellPrice: number; // Price per unit (Refill / Exchange)
  purchasePrice: number; // Outright Cylinder Purchase price
  rentalDepositPrice: number; // Cylinder Rental or Deposit fee
  isMedicalGrade: boolean;
  vatExempt: boolean;
  trackCylinderSpace: boolean;
  status: 'active' | 'archived';
  maxFullCapacity: number;
  currentFullQty: number;
  maxEmptyCapacity: number;
  currentEmptyQty: number;
  onTruckQty: number;
  withCustomerQty: number;
  reservedQty?: number;
  soldQty?: number;
  returnedQty?: number;
  refillingQty?: number;
  damagedQty?: number;
  missingQty?: number;
  maintenanceQty?: number;
}

export interface StockMovement {
  id: string;
  timestamp: string;
  productId: string;
  productName: string;
  movementType:
    | 'sale_exchange'
    | 'sale_refill'
    | 'sale_purchase'
    | 'sale_rental'
    | 'void_restore'
    | 'refill_batch'
    | 'truck_load'
    | 'truck_return'
    | 'owner_adjustment';
  fullDelta: number;
  emptyDelta: number;
  source: string;
  referenceId?: string;
  recordedBy: string;
}

export interface StockAdjustmentRequest {
  id: string;
  productId: string;
  productName: string;
  requestedBy: string;
  requestedAt: string;
  currentFullQty: number;
  proposedFullQty: number;
  currentEmptyQty: number;
  proposedEmptyQty: number;
  reason: string;
  status: 'pending' | 'approved' | 'rejected';
  reviewedBy?: string;
  reviewedAt?: string;
}

export interface Customer {
  id: string;
  customerCode?: string;
  name: string;
  businessName?: string;
  contactRole?: 'customer' | 'supplier' | 'both';
  type: 'walk_in' | 'hospital' | 'clinic' | 'factory' | 'business' | 'supplier' | 'retailer';
  contactPerson: string;
  phone: string;
  email?: string;
  address: string;
  notes?: string;
  creditTerms: CreditTerms;
  creditLimit: number;
  borrowedCylinders?: number;
  customPrices: Record<string, number>;
  scheduledWeeklyOrder?: Record<string, number>;
}

export interface OrderItem {
  productId: string;
  productName: string;
  cylinderSize: string;
  kind: TransactionKind;
  quantity: number;
  unitPrice: number;
  unitCost: number;
  vatExempt: boolean;
  lineTotal: number;
}

export interface PaymentRecord {
  id: string;
  orderId: string;
  receiptNumber: number;
  customerId: string;
  method: PaymentMethod;
  accountId?: string;
  amount: number;
  cashTendered?: number;
  changeDue?: number;
  referenceNo?: string;
  proofNote?: string;
  verificationStatus: PaymentVerificationStatus;
  verifiedBy?: string;
  verifiedAt?: string;
  createdAt: string;
  createdBy: string;
}

export interface Order {
  id: string;
  clientSubmissionId?: string;
  receiptNumber: number;
  date: string;
  createdAt: string;
  createdBy: string;
  customerId: string;
  customerName: string;
  channel: OrderChannel;
  items: OrderItem[];
  totalItemsSold: number;
  subtotal: number;
  discount: number;
  vatAmount: number;
  grandTotal: number;
  amountPaid: number;
  draftPartialAmount?: number;
  paymentMethod: PaymentMethod;
  paymentStatus: 'paid' | 'partially_paid' | 'pending_verification' | 'unpaid_credit';
  splitPayments?: SplitPaymentEntry[];
  purchaseOrder?: PurchaseOrderInfo;
  discountInfo?: DiscountInfo;
  dueDate?: string;
  status: OrderStatus;
  approvalReason?: string;
  voidOrRefundReason?: string;
  approvedBy?: string;
  tripId?: string;
  linkedCallId?: string;
}

export interface CreateOrderInput {
  clientSubmissionId?: string;
  resumingDraftId?: string;
  customerId: string;
  customerNameOverride?: string;
  channel: OrderChannel;
  items: OrderItem[];
  discount: number;
  paymentMethod: PaymentMethod;
  splitPayments?: SplitPaymentEntry[];
  partialAmountPaid?: number;
  purchaseOrder?: PurchaseOrderInfo;
  discountInfo?: DiscountInfo;
  dueDate?: string;
  pendingApproval?: boolean;
  approvalReason?: string;
  cashTendered?: number;
  referenceNo?: string;
  proofNote?: string;
  tripId?: string;
  linkedCallId?: string;
  asDraft?: boolean;
  accountId?: string;
}

export interface OfflineQueuedOrder extends CreateOrderInput {
  clientSubmissionId: string;
  queuedAt: string;
  customerName: string;
  estimatedTotal: number;
}

export interface Truck {
  id: string;
  plateNumber: string;
  label: string;
  trackerId: string;
  driverLabel: string;
  active: boolean;
}

export interface GpsLocation {
  id: string;
  truckId: string;
  lat: number;
  lng: number;
  speedKph: number;
  headingLabel: string;
  timestamp: string;
}

export interface DeliveryStop {
  id: string;
  customerId: string;
  customerName: string;
  deliveredFull: Record<string, number>;
  pickedUpEmpty: Record<string, number>;
  customerSignature: string;
  proofPhotoName?: string;
  paymentMethod: PaymentMethod;
  paymentAmount: number;
  paymentRef?: string;
  proofNote?: string;
  recordedAt: string;
  recordedBy: string;
}

export interface DeliveryTrip {
  id: string;
  date: string;
  truckId: string;
  truckPlate: string;
  driverName: string;
  destinationName: string;
  destinationLat: number;
  destinationLng: number;
  loadedFull: Record<string, number>;
  stops: DeliveryStop[];
  returnedFullActual?: Record<string, number>;
  returnedEmptyActual?: Record<string, number>;
  status: 'pending' | 'dispatched' | 'in_transit' | 'completed' | 'reconciled' | 'cancelled';
  createdAt: string;
  createdBy: string;
  reconciledAt?: string;
  reconciledBy?: string;
}

export interface MedicalBatchNote {
  id: string;
  date: string;
  productId: string;
  productName: string;
  quantityRefilled: number;
  batchLotNo: string;
  hydroTestExpiry: string;
  supplier: string;
  recordedBy: string;
  createdAt: string;
}

export interface CallLog {
  id: string;
  timestamp: string;
  callerName: string;
  phone: string;
  customerId?: string;
  handledBy: string;
  direction: 'incoming' | 'outgoing';
  status: 'answered' | 'missed' | 'follow_up' | 'converted';
  requestedItems: string;
  notes: string;
  linkedOrderId?: string;
}

export interface AppNotification {
  id: string;
  timestamp: string;
  senderName: string;
  senderRole: Role | 'system';
  recipientRole: Role | 'all';
  type: 'sale' | 'stock_alert' | 'adjustment_request' | 'gps_alert' | 'owner_notice';
  title: string;
  message: string;
  read: boolean;
  entityId?: string;
}

export interface DailyExpense {
  id: string;
  date: string;
  category: 'refill_cost' | 'wages' | 'truck_fuel' | 'truck_repairs' | 'other';
  categoryName?: string;
  description: string;
  amount: number;
  amountPaid?: number;
  paymentStatus: 'paid' | 'partially_paid' | 'unpaid';
  paymentMethod?: 'cash' | 'bank_transfer' | 'e_wallet';
  accountId?: string;
  notes?: string;
  receiptName?: string;
  recordedBy: string;
  createdAt: string;
}

export interface PurchaseRecord {
  id: string;
  date: string;
  supplierName: string;
  productId: string;
  productName: string;
  quantity: number;
  unitCost: number;
  totalCost: number;
  amountPaid: number;
  paymentStatus: 'paid' | 'partially_paid' | 'unpaid';
  accountId: string;
  status: 'received' | 'pending';
  referenceNo?: string;
  notes?: string;
  recordedBy: string;
  createdAt: string;
}

export interface CustomUnit {
  id: string;
  name: string;
  shortCode: string;
  scope: 'global' | 'custom';
  status: 'active' | 'archived';
  description: string;
}

export interface MoneyAccount {
  id: string;
  name: string;
  type: 'cash' | 'bank' | 'e_wallet';
  institution?: string;
  accountNumber?: string;
  currency?: string;
  balance: number;
  isDefault?: boolean;
  active: boolean;
}

export interface MoneyMovement {
  id: string;
  timestamp: string;
  accountId: string;
  accountName: string;
  movementType: 'payment' | 'money_in' | 'money_out' | 'transfer' | 'set_balance';
  amount: number; // positive = inflow, negative = outflow
  reference: string;
  recordedBy: string;
}

export interface SalesTarget {
  id: string;
  title: string;
  period: string;
  metric: 'revenue' | 'units';
  targetAmount: number;
  notes?: string;
}

export type MonthlyTargetMetricKey =
  | 'sales'
  | 'order_count'
  | 'avg_order_value'
  | 'estimated_profit'
  | 'profit_margin'
  | 'money_balance';

export interface MonthlyTargetMetricConfig {
  enabled: boolean;
  mode: 'value' | 'pct_increase';
  targetValue: number; // direct value or percentage increase depending on mode
}

export interface MonthlyTargetPlan {
  id: string;
  period: string; // YYYY-MM
  month: number; // 1..12
  year: number;
  metrics: Record<MonthlyTargetMetricKey, MonthlyTargetMetricConfig>;
  updatedAt: string;
}

export interface ExpenseBudget {
  id: string;
  category: DailyExpense['category'];
  label: string;
  period: string;
  monthlyLimit: number;
}

export interface CategoryBudgetAllocation {
  categoryId: string;
  categoryName: string;
  kind: 'expenses' | 'purchases';
  amount: number;
}

export interface MonthlyBudget {
  id: string;
  period: string; // YYYY-MM
  month: number; // 1..12
  year: number;
  overallExpenseBudget: number | null;
  overallPurchaseBudget: number | null;
  categoryAllocations: CategoryBudgetAllocation[];
  updatedAt: string;
}

export interface BusinessCategory {
  id: string;
  name: string;
  kind: 'sales' | 'purchases' | 'expenses' | 'money_in' | 'money_out' | 'products';
  status: 'active' | 'archived';
  description: string;
}

export interface DailyLock {
  date: string;
  lockedBy: string;
  lockedAt: string;
  grossSales: number;
  netIncome: number;
  cashCollected: number;
  unpaidCredit: number;
  totalItemsSold: number;
  notes?: string;
}

export interface AuditLog {
  id: string;
  timestamp: string;
  userId: string;
  userName: string;
  role: Role;
  action: string;
  entityType: string;
  entityId?: string;
  details: string;
}

export interface PosSettings {
  companyName: string;
  branchAddress: string;
  email: string;
  phone: string;
  currencySymbol: string;
  vatRate: number;
  vatEnabled: boolean;
  forecastSafetyBufferPct: number;
}

export interface PosStateData {
  users: User[];
  customRoles: CustomRole[];
  invitations: UserInvitation[];
  shifts: Shift[];
  products: Product[];
  cylinderUnits: CylinderUnit[];
  stockMovements: StockMovement[];
  stockAdjustmentRequests: StockAdjustmentRequest[];
  customers: Customer[];
  orders: Order[];
  offlineQueue: OfflineQueuedOrder[];
  payments: PaymentRecord[];
  trucks: Truck[];
  gpsLocations: GpsLocation[];
  deliveries: DeliveryTrip[];
  batches: MedicalBatchNote[];
  callLogs: CallLog[];
  notifications: AppNotification[];
  expenses: DailyExpense[];
  purchases: PurchaseRecord[];
  customUnits: CustomUnit[];
  moneyAccounts: MoneyAccount[];
  moneyMovements: MoneyMovement[];
  salesTargets: SalesTarget[];
  monthlyTargetPlans: MonthlyTargetPlan[];
  expenseBudgets: ExpenseBudget[];
  monthlyBudgets: MonthlyBudget[];
  businessCategories: BusinessCategory[];
  dailyLocks: Record<string, DailyLock>;
  auditLogs: AuditLog[];
  receiptSeq: number;
  settings: PosSettings;
}
