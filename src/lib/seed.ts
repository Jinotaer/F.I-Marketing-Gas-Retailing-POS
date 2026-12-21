import type { Order, PaymentRecord, PosStateData } from '@/types/pos';
import { addDaysISO, getTodayISO } from './utils';

export function createSeedState(today = getTodayISO()): PosStateData {
  const users: PosStateData['users'] = [
    { id: 'u_owner', name: 'Felix Ignacio', role: 'owner', pin: '1111', active: true },
    { id: 'u_mgr', name: 'Maria Santos', role: 'manager', pin: '2222', active: true },
    { id: 'u_asst', name: 'Carlo Reyes', role: 'assistant', pin: '3333', active: true },
    { id: 'u_oc1', name: 'Benjie Cruz', role: 'on_call', pin: '4444', active: true },
    { id: 'u_oc2', name: 'Tina Lopez', role: 'on_call', pin: '5555', active: true },
    { id: 'u_drv', name: 'Rico Dalisay', role: 'driver', pin: '6666', active: true },
  ];

  const onCallSchedules: PosStateData['onCallSchedules'] = [
    {
      id: 'sch_1',
      userId: 'u_oc1',
      date: today,
      startTime: '00:00',
      endTime: '23:59',
      active: true,
    },
    {
      id: 'sch_2',
      userId: 'u_oc2',
      date: addDaysISO(today, -1),
      startTime: '08:00',
      endTime: '17:00',
      active: true,
    },
  ];

  const products: PosStateData['products'] = [
    {
      id: 'p_med_o2',
      sku: 'MED-O2-50L',
      name: 'Medical Oxygen',
      category: 'medical_gas',
      unitLabel: '50L Tank',
      costPrice: 420,
      sellPrice: 750,
      depositPrice: 6500,
      rentalPrice: 150,
      isMedicalGrade: true,
      vatExempt: true,
      trackCylinderSpace: true,
      maxFullCapacity: 24,
      currentFullQty: 24,
      maxEmptyCapacity: 24,
      currentEmptyQty: 0,
      onTruckQty: 0,
      withCustomerQty: 0,
    },
    {
      id: 'p_ind_o2',
      sku: 'IND-O2-50L',
      name: 'Industrial Oxygen',
      category: 'industrial_gas',
      unitLabel: '50L Tank',
      costPrice: 360,
      sellPrice: 640,
      depositPrice: 5800,
      rentalPrice: 120,
      isMedicalGrade: false,
      vatExempt: false,
      trackCylinderSpace: true,
      maxFullCapacity: 24,
      currentFullQty: 5,
      maxEmptyCapacity: 24,
      currentEmptyQty: 0,
      onTruckQty: 14,
      withCustomerQty: 2,
    },
    {
      id: 'p_n2',
      sku: 'IND-N2-50L',
      name: 'Nitrogen (N2)',
      category: 'industrial_gas',
      unitLabel: '50L Tank',
      costPrice: 510,
      sellPrice: 880,
      depositPrice: 6200,
      rentalPrice: 140,
      isMedicalGrade: false,
      vatExempt: false,
      trackCylinderSpace: true,
      maxFullCapacity: 20,
      currentFullQty: 14,
      maxEmptyCapacity: 20,
      currentEmptyQty: 6,
      onTruckQty: 0,
      withCustomerQty: 0,
    },
    {
      id: 'p_co2',
      sku: 'IND-CO2-25K',
      name: 'Carbon Dioxide (CO2)',
      category: 'industrial_gas',
      unitLabel: '25kg Tank',
      costPrice: 540,
      sellPrice: 920,
      depositPrice: 5500,
      rentalPrice: 130,
      isMedicalGrade: false,
      vatExempt: false,
      trackCylinderSpace: true,
      maxFullCapacity: 16,
      currentFullQty: 10,
      maxEmptyCapacity: 16,
      currentEmptyQty: 6,
      onTruckQty: 0,
      withCustomerQty: 0,
    },
    {
      id: 'p_lpg',
      sku: 'LPG-50KG',
      name: 'Industrial LPG (50kg)',
      category: 'lpg',
      unitLabel: '50kg Tank',
      costPrice: 3250,
      sellPrice: 3850,
      depositPrice: 4500,
      rentalPrice: 200,
      isMedicalGrade: false,
      vatExempt: false,
      trackCylinderSpace: true,
      maxFullCapacity: 18,
      currentFullQty: 12,
      maxEmptyCapacity: 18,
      currentEmptyQty: 6,
      onTruckQty: 0,
      withCustomerQty: 0,
    },
    {
      id: 'p_cyl_gen',
      sku: 'CYL-UNIT',
      name: 'Cylinder (Generic / Unit)',
      category: 'cylinder_unit',
      unitLabel: 'Unit',
      costPrice: 4200,
      sellPrice: 5800,
      depositPrice: 5800,
      rentalPrice: 150,
      isMedicalGrade: false,
      vatExempt: false,
      trackCylinderSpace: true,
      maxFullCapacity: 0,
      currentFullQty: 0,
      maxEmptyCapacity: 0,
      currentEmptyQty: 0,
      onTruckQty: 0,
      withCustomerQty: 0,
    },
    {
      id: 'p_reg_med',
      sku: 'ACC-REG-MED',
      name: 'Medical O2 Regulator + Humidifier',
      category: 'accessory',
      unitLabel: 'Set',
      costPrice: 1150,
      sellPrice: 1850,
      depositPrice: 1850,
      rentalPrice: 0,
      isMedicalGrade: true,
      vatExempt: true,
      trackCylinderSpace: false,
      maxFullCapacity: 0,
      currentFullQty: 0,
      maxEmptyCapacity: 0,
      currentEmptyQty: 0,
      onTruckQty: 0,
      withCustomerQty: 0,
    },
    {
      id: 'p_reg_ind',
      sku: 'ACC-REG-IND',
      name: 'Heavy-Duty Welding Regulator',
      category: 'accessory',
      unitLabel: 'Unit',
      costPrice: 950,
      sellPrice: 1550,
      depositPrice: 1550,
      rentalPrice: 0,
      isMedicalGrade: false,
      vatExempt: false,
      trackCylinderSpace: false,
      maxFullCapacity: 0,
      currentFullQty: 0,
      maxEmptyCapacity: 0,
      currentEmptyQty: 0,
      onTruckQty: 0,
      withCustomerQty: 0,
    },
  ];

  const customers: PosStateData['customers'] = [
    {
      id: 'c_walkin',
      name: 'Walk-In Customer',
      type: 'walk_in',
      contactPerson: 'Counter Sale',
      phone: '-',
      address: 'Store Counter',
      creditTerms: 'walk_in',
      creditLimit: 0,
      customPrices: {},
    },
    {
      id: 'c_hosp_1',
      name: "St. Jude Regional Medical Center",
      type: 'hospital',
      contactPerson: 'Engr. Lorna Velasco',
      phone: '0917-555-0142',
      address: '120 National Hwy, North District',
      creditTerms: 'net_30',
      creditLimit: 250000,
      customPrices: { p_med_o2: 690, p_reg_med: 1700 },
      scheduledWeeklyOrder: { p_med_o2: 24, p_n2: 4 },
    },
    {
      id: 'c_clinic_1',
      name: 'Metro Care Polyclinic',
      type: 'clinic',
      contactPerson: 'Dr. Paolo Mendoza',
      phone: '0918-555-0198',
      address: '45 Rizal Ave, Downtown',
      creditTerms: 'net_15',
      creditLimit: 90000,
      customPrices: { p_med_o2: 710 },
      scheduledWeeklyOrder: { p_med_o2: 10 },
    },
    {
      id: 'c_factory_1',
      name: 'Apex Steel & Fabrication Corp.',
      type: 'factory',
      contactPerson: 'Foreman Jun Bautista',
      phone: '0917-555-0277',
      address: 'Industrial Park Lot 8, East Zone',
      creditTerms: 'net_30',
      creditLimit: 180000,
      customPrices: { p_ind_o2: 600, p_co2: 870, p_n2: 830 },
      scheduledWeeklyOrder: { p_ind_o2: 18, p_co2: 8, p_n2: 6 },
    },
    {
      id: 'c_biz_1',
      name: 'Valley Cold Storage & Foods',
      type: 'business',
      contactPerson: 'Ms. Grace Villanueva',
      phone: '0920-555-0311',
      address: '88 Commerce Blvd, South Pier',
      creditTerms: 'net_15',
      creditLimit: 120000,
      customPrices: { p_lpg: 3720, p_co2: 890 },
      scheduledWeeklyOrder: { p_lpg: 8, p_co2: 4 },
    },
  ];

  // Generate 20 days of historical orders for Owner Dashboard & Forecasting
  const orders: Order[] = [];
  const payments: PaymentRecord[] = [];
  let seq = 1001;

  for (let offset = 20; offset >= 1; offset--) {
    const date = addDaysISO(today, -offset);
    const isWeekday = (20 - offset) % 7 !== 0;

    // 1. Walk-in counter order
    const medQty = isWeekday ? 4 + (offset % 3) : 2;
    const indQty = isWeekday ? 3 + (offset % 4) : 1;
    const walkSubtotal = medQty * 750 + indQty * 640;
    const walkVat = Number((indQty * 640 * 0.12).toFixed(2));
    const walkGrand = Number((walkSubtotal + walkVat).toFixed(2));
    const walkId = `ord_seed_${seq}`;

    orders.push({
      id: walkId,
      receiptNumber: seq,
      date,
      createdAt: `${date}T10:15:00`,
      createdBy: 'u_asst',
      customerId: 'c_walkin',
      customerName: 'Walk-In Customer',
      channel: 'counter',
      items: [
        {
          productId: 'p_med_o2',
          productName: 'Medical Oxygen',
          kind: 'swap_refill',
          quantity: medQty,
          unitPrice: 750,
          unitCost: 420,
          vatExempt: true,
          lineTotal: medQty * 750,
        },
        {
          productId: 'p_ind_o2',
          productName: 'Industrial Oxygen',
          kind: 'swap_refill',
          quantity: indQty,
          unitPrice: 640,
          unitCost: 360,
          vatExempt: false,
          lineTotal: indQty * 640,
        },
      ],
      totalItemsSold: medQty + indQty,
      subtotal: walkSubtotal,
      discount: 0,
      vatAmount: walkVat,
      grandTotal: walkGrand,
      paymentMethod: 'cash',
      paymentStatus: 'paid',
      status: 'completed',
    });

    payments.push({
      id: `pay_seed_${seq}`,
      orderId: walkId,
      receiptNumber: seq,
      customerId: 'c_walkin',
      method: 'cash',
      amount: walkGrand,
      cashTendered: Math.ceil(walkGrand / 100) * 100,
      changeDue: Number((Math.ceil(walkGrand / 100) * 100 - walkGrand).toFixed(2)),
      verificationStatus: 'verified',
      verifiedBy: 'u_mgr',
      verifiedAt: `${date}T10:15:00`,
      createdAt: `${date}T10:15:00`,
      createdBy: 'u_asst',
    });
    seq++;

    // 2. B2B delivery order every 2 days
    if (offset % 2 === 0) {
      const isHospital = offset % 4 === 0;
      const cust = isHospital ? customers[1] : customers[3];
      const qty = isHospital ? 8 : 6;
      const prodId = isHospital ? 'p_med_o2' : 'p_ind_o2';
      const prodName = isHospital ? 'Medical Oxygen' : 'Industrial Oxygen';
      const unitPrice = isHospital ? 690 : 600;
      const unitCost = isHospital ? 420 : 360;
      const vatExempt = isHospital;
      const sub = qty * unitPrice;
      const vat = vatExempt ? 0 : Number((sub * 0.12).toFixed(2));
      const grand = Number((sub + vat).toFixed(2));
      const b2bId = `ord_seed_${seq}`;
      const isPaidOld = offset > 6;

      orders.push({
        id: b2bId,
        receiptNumber: seq,
        date,
        createdAt: `${date}T14:30:00`,
        createdBy: 'u_mgr',
        customerId: cust.id,
        customerName: cust.name,
        channel: 'delivery',
        items: [
          {
            productId: prodId,
            productName: prodName,
            kind: 'swap_refill',
            quantity: qty,
            unitPrice,
            unitCost,
            vatExempt,
            lineTotal: sub,
          },
        ],
        totalItemsSold: qty,
        subtotal: sub,
        discount: 0,
        vatAmount: vat,
        grandTotal: grand,
        paymentMethod: isPaidOld ? 'bank_transfer' : 'credit',
        paymentStatus: isPaidOld ? 'paid' : 'unpaid_credit',
        status: 'completed',
      });

      if (isPaidOld) {
        payments.push({
          id: `pay_seed_${seq}`,
          orderId: b2bId,
          receiptNumber: seq,
          customerId: cust.id,
          method: 'bank_transfer',
          amount: grand,
          referenceNo: `BDO-${seq}942`,
          proofNote: 'Bank transfer slip verified',
          verificationStatus: 'verified',
          verifiedBy: 'u_owner',
          verifiedAt: `${date}T17:10:00`,
          createdAt: `${date}T14:30:00`,
          createdBy: 'u_mgr',
        });
      }
      seq++;
    }
  }

  // Add 1 pending bank transfer from today for Owner/Manager verification queue
  const pendingOrderId = `ord_seed_${seq}`;
  orders.push({
    id: pendingOrderId,
    receiptNumber: seq,
    date: today,
    createdAt: `${today}T09:20:00`,
    createdBy: 'u_asst',
    customerId: 'c_clinic_1',
    customerName: 'Metro Care Polyclinic',
    channel: 'counter',
    items: [
      {
        productId: 'p_med_o2',
        productName: 'Medical Oxygen',
        kind: 'swap_refill',
        quantity: 4,
        unitPrice: 710,
        unitCost: 420,
        vatExempt: true,
        lineTotal: 2840,
      },
    ],
    totalItemsSold: 4,
    subtotal: 2840,
    discount: 0,
    vatAmount: 0,
    grandTotal: 2840,
    paymentMethod: 'bank_transfer',
    paymentStatus: 'pending_verification',
    status: 'completed',
  });
  payments.push({
    id: `pay_seed_${seq}`,
    orderId: pendingOrderId,
    receiptNumber: seq,
    customerId: 'c_clinic_1',
    method: 'bank_transfer',
    amount: 2840,
    referenceNo: 'GCASH-88349210',
    proofNote: 'Screenshot sent via Viber — awaiting Owner/Manager confirmation',
    verificationStatus: 'pending',
    createdAt: `${today}T09:20:00`,
    createdBy: 'u_asst',
  });
  seq++;

  const expenses: PosStateData['expenses'] = [
    {
      id: 'exp_1',
      date: addDaysISO(today, -1),
      category: 'truck_fuel',
      description: 'Diesel refill for Delivery Truck (ABC-4821)',
      amount: 1850,
      recordedBy: 'u_mgr',
      createdAt: `${addDaysISO(today, -1)}T16:40:00`,
    },
    {
      id: 'exp_2',
      date: addDaysISO(today, -1),
      category: 'wages_on_call',
      description: 'On-Call Staff shift pay (Benjie Cruz)',
      amount: 750,
      recordedBy: 'u_mgr',
      createdAt: `${addDaysISO(today, -1)}T17:00:00`,
    },
    {
      id: 'exp_3',
      date: addDaysISO(today, -4),
      category: 'truck_repairs',
      description: 'Rear brake pad replacement & tire check',
      amount: 2400,
      recordedBy: 'u_owner',
      createdAt: `${addDaysISO(today, -4)}T15:10:00`,
    },
    {
      id: 'exp_4',
      date: today,
      category: 'truck_fuel',
      description: 'Morning diesel top-up',
      amount: 1200,
      recordedBy: 'u_mgr',
      createdAt: `${today}T07:45:00`,
    },
  ];

  const deliveries: PosStateData['deliveries'] = [
    {
      id: 'trip_today_1',
      date: today,
      driverId: 'u_drv',
      driverName: 'Rico Dalisay',
      truckPlate: 'ABC-4821',
      loadedFull: {
        p_ind_o2: 14,
        p_med_o2: 6,
      },
      stops: [
        {
          id: 'stop_1',
          customerId: 'c_factory_1',
          customerName: 'Apex Steel & Fabrication Corp.',
          deliveredFull: { p_ind_o2: 8 },
          pickedUpEmpty: { p_ind_o2: 8 },
          customerSignature: 'Signed: J. Bautista',
          paymentMethod: 'credit',
          paymentAmount: 5376,
          proofNote: 'Delivery Receipt #DR-2041 signed at gate',
          recordedAt: `${today}T10:05:00`,
          recordedBy: 'u_drv',
        },
      ],
      status: 'in_transit',
      createdAt: `${today}T07:30:00`,
      createdBy: 'u_mgr',
    },
  ];

  const batches: PosStateData['batches'] = [
    {
      id: 'batch_1',
      date: addDaysISO(today, -2),
      productId: 'p_med_o2',
      productName: 'Medical Oxygen',
      quantityRefilled: 24,
      batchLotNo: 'MEDO2-2026-1219A',
      hydroTestExpiry: '2029-12-01',
      supplier: 'Luzon Cryogenic Gas Plant',
      recordedBy: 'u_mgr',
      createdAt: `${addDaysISO(today, -2)}T08:15:00`,
    },
  ];

  const yesterday = addDaysISO(today, -1);
  const dailyLocks: PosStateData['dailyLocks'] = {
    [yesterday]: {
      date: yesterday,
      lockedBy: 'Felix Ignacio',
      lockedAt: `${yesterday}T18:30:00`,
      grossSales: 8254.4,
      netIncome: 2514.4,
      cashCollected: 8254.4,
      unpaidCredit: 0,
      totalItemsSold: 9,
      notes: 'Cash drawer balanced; all truck empties verified.',
    },
  };

  const shifts: PosStateData['shifts'] = [
    {
      id: 'shift_today',
      date: today,
      openedBy: 'Maria Santos',
      openedAt: `${today}T07:30:00`,
      openingFloat: 5000,
      expectedCash: 5000,
      bankDepositLogged: 0,
      status: 'open',
    },
  ];

  const auditLogs: PosStateData['auditLogs'] = [
    {
      id: 'aud_1',
      timestamp: `${yesterday}T18:30:00`,
      userId: 'u_owner',
      userName: 'Felix Ignacio',
      role: 'owner',
      action: 'LOCK_DAY',
      entityType: 'daily_lock',
      entityId: yesterday,
      details: `Locked daily records for ${yesterday}. Gross Sales ₱8,254.40.`,
    },
    {
      id: 'aud_2',
      timestamp: `${today}T07:30:00`,
      userId: 'u_mgr',
      userName: 'Maria Santos',
      role: 'manager',
      action: 'OPEN_SHIFT',
      entityType: 'shift',
      entityId: 'shift_today',
      details: 'Opened morning shift with ₱5,000.00 float.',
    },
    {
      id: 'aud_3',
      timestamp: `${today}T07:35:00`,
      userId: 'u_mgr',
      userName: 'Maria Santos',
      role: 'manager',
      action: 'LOAD_TRUCK',
      entityType: 'delivery_trip',
      entityId: 'trip_today_1',
      details: 'Morning truck load recorded for Rico Dalisay (ABC-4821): 14 Industrial O2, 6 Medical O2.',
    },
  ];

  return {
    users,
    onCallSchedules,
    shifts,
    products,
    customers,
    orders,
    payments,
    deliveries,
    batches,
    expenses,
    dailyLocks,
    auditLogs,
    receiptSeq: seq,
    settings: {
      companyName: 'F.I Marketing Gas & Delivery',
      branchAddress: 'Industrial & Medical Gas Depot — Main Branch',
      currencySymbol: '₱',
      vatRate: 0.12,
      vatEnabled: true,
      forecastSafetyBufferPct: 0.2,
    },
  };
}
