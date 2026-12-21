export type Role = 'owner' | 'manager' | 'assistant' | 'on_call' | 'driver';

export type ProductCategory = 'medical_gas' | 'industrial_gas' | 'lpg' | 'cylinder_unit' | 'accessory';

export type TransactionKind = 'swap_refill' | 'new_tank_deposit' | 'rental' | 'accessory_sale';

export type PaymentMethod = 'cash' | 'cod' | 'bank_transfer' | 'e_wallet' | 'credit';

export type PaymentVerificationStatus = 'verified' | 'pending' | 'rejected';

export type OrderChannel = 'counter' | 'delivery';

export type OrderStatus = 'completed' | 'voided' | 'refunded';

export type CreditTerms = 'walk_in' | 'net_15' | 'net_30';

export interface User {
  id: string;
  name: string;
  role: Role;
  pin: string;
  active: boolean;
}

export interface OnCallSchedule {
  id: string;
  userId: string;
  date: string; // YYYY-MM-DD
  startTime: string; // HH:mm
  endTime: string; // HH:mm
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
  maxFullCapacity: number;
  currentFullQty: number;
  maxEmptyCapacity: number;
  currentEmptyQty: number;
  onTruckQty: number;
  withCustomerQty: number;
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
  customPrices: Record<string, number>; // productId -> unit price
  scheduledWeeklyOrder?: Record<string, number>; // productId -> typical weekly qty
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
}

export interface DeliveryStop {
  id: string;
  customerId: string;
  customerName: string;
  deliveredFull: Record<string, number>; // productId -> qty
  pickedUpEmpty: Record<string, number>; // productId -> qty
  customerSignature: string;
  paymentMethod: PaymentMethod;
  paymentAmount: number;
  paymentRef?: string;
  proofNote?: string;
  orderId?: string;
  recordedAt: string;
  recordedBy: string;
}

export interface DeliveryTrip {
  id: string;
  date: string; // YYYY-MM-DD
  driverId: string;
  driverName: string;
  truckPlate: string;
  loadedFull: Record<string, number>; // Morning manual load count
  stops: DeliveryStop[];
  returnedFullActual?: Record<string, number>; // Afternoon manual count
  returnedEmptyActual?: Record<string, number>; // Afternoon manual count
  status: 'loading' | 'in_transit' | 'reconciled';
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
  hydroTestExpiry: string; // YYYY-MM-DD
  supplier: string;
  recordedBy: string;
  createdAt: string;
}

export interface DailyExpense {
  id: string;
  date: string; // YYYY-MM-DD
  category: 'refill_cost' | 'wages_on_call' | 'truck_fuel' | 'truck_repairs' | 'other';
  description: string;
  amount: number;
  recordedBy: string;
  createdAt: string;
}

export interface DailyLock {
  date: string; // YYYY-MM-DD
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
  vatRate: number; // e.g., 0.12
  vatEnabled: boolean;
  forecastSafetyBufferPct: number; // e.g., 0.2
}

export interface PosStateData {
  users: User[];
  onCallSchedules: OnCallSchedule[];
  shifts: Shift[];
  products: Product[];
  customers: Customer[];
  orders: Order[];
  payments: PaymentRecord[];
  deliveries: DeliveryTrip[];
  batches: MedicalBatchNote[];
  expenses: DailyExpense[];
  dailyLocks: Record<string, DailyLock>;
  auditLogs: AuditLog[];
  receiptSeq: number;
  settings: PosSettings;
}

export interface PosDesktopApi {
  isElectron: true;
  redisHealth: () => Promise<{ connected: boolean; host: string; aofEnabled?: boolean; error?: string }>;
  loadState: () => Promise<Record<string, unknown> | null>;
  saveState: (state: Record<string, unknown>) => Promise<{ ok: boolean; error?: string }>;
  nextReceiptSeq: () => Promise<number | null>;
  printReceipt: () => Promise<{ ok: boolean; error?: string }>;
}

declare global {
  interface Window {
    posApi?: PosDesktopApi;
  }
}
