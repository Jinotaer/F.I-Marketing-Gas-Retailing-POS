export type Role = 'owner' | 'staff_manager';

export type ProductCategory = 'medical_gas' | 'industrial_gas' | 'lpg' | 'cylinder_unit' | 'accessory';

export type TransactionKind = 'swap_refill' | 'new_tank_deposit' | 'rental' | 'accessory_sale';

export type PaymentMethod = 'cash' | 'cod' | 'bank_transfer' | 'e_wallet' | 'credit';

export type PaymentVerificationStatus = 'verified' | 'pending' | 'rejected';

export type OrderChannel = 'counter' | 'delivery' | 'phone';

export type OrderStatus = 'completed' | 'voided' | 'refunded';

export type CreditTerms = 'walk_in' | 'net_15' | 'net_30';

export interface User {
  id: string;
  name: string;
  username: string;
  password: string;
  role: Role;
  active: boolean;
}

export interface Shift {
  id: string;
  date: string; // YYYY-MM-DD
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
  unitLabel: string;
  costPrice: number;
  sellPrice: number;
  depositPrice: number;
  rentalPrice: number;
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
}

export interface StockMovement {
  id: string;
  timestamp: string;
  productId: string;
  productName: string;
  movementType:
    | 'sale_swap'
    | 'sale_new_tank'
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
  name: string;
  type: 'walk_in' | 'hospital' | 'clinic' | 'factory' | 'business';
  contactPerson: string;
  phone: string;
  address: string;
  creditTerms: CreditTerms;
  creditLimit: number;
  customPrices: Record<string, number>;
  scheduledWeeklyOrder?: Record<string, number>;
}

export interface OrderItem {
  productId: string;
  productName: string;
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
  clientSubmissionId?: string; // Idempotency key for offline POS sync
  receiptNumber: number;
  date: string; // YYYY-MM-DD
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
  paymentMethod: PaymentMethod;
  paymentStatus: 'paid' | 'pending_verification' | 'unpaid_credit';
  status: OrderStatus;
  voidOrRefundReason?: string;
  approvedBy?: string;
  tripId?: string;
  linkedCallId?: string;
}

export interface OfflineQueuedOrder {
  clientSubmissionId: string;
  queuedAt: string;
  customerId: string;
  customerName: string;
  channel: OrderChannel;
  items: OrderItem[];
  discount: number;
  paymentMethod: PaymentMethod;
  cashTendered?: number;
  referenceNo?: string;
  proofNote?: string;
  estimatedTotal: number;
  linkedCallId?: string;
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
  status: 'dispatched' | 'in_transit' | 'reconciled';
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
  description: string;
  amount: number;
  recordedBy: string;
  createdAt: string;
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
  currencySymbol: string;
  vatRate: number;
  vatEnabled: boolean;
  forecastSafetyBufferPct: number;
}

export interface PosStateData {
  users: User[];
  shifts: Shift[];
  products: Product[];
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
  dailyLocks: Record<string, DailyLock>;
  auditLogs: AuditLog[];
  receiptSeq: number;
  settings: PosSettings;
}
