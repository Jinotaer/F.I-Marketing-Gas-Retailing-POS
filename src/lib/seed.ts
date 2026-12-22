import type { Order, PaymentRecord, PosStateData } from '@/types/pos';
import { addDaysISO, getTodayISO } from './utils';

export function createSeedState(today = getTodayISO()): PosStateData {
  // Exactly 2 authorized human user accounts per v4.0
  const users: PosStateData['users'] = [
    {
      id: 'u_owner',
      name: 'Felix Ignacio',
      username: 'owner@fimarketing.ph',
      password: 'owner123',
      role: 'owner',
      active: true,
    },
    {
      id: 'u_staff',
      name: 'Maria Santos',
      username: 'staff@fimarketing.ph',
      password: 'staff123',
      role: 'staff_manager',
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
      status: 'active',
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
      status: 'active',
      maxFullCapacity: 24,
      currentFullQty: 5,
      maxEmptyCapacity: 24,
      currentEmptyQty: 0,
      onTruckQty: 14,
      withCustomerQty: 2,
    },
    {
      id: 'p_cyl_gen',
      sku: 'CYL-50L',
      name: 'Cylinder (New / Empty Unit)',
      category: 'cylinder_unit',
      unitLabel: '50L Unit',
      costPrice: 4200,
      sellPrice: 5800,
      depositPrice: 5800,
      rentalPrice: 150,
      isMedicalGrade: false,
      vatExempt: false,
      trackCylinderSpace: true,
      status: 'active',
      maxFullCapacity: 15,
      currentFullQty: 9,
      maxEmptyCapacity: 15,
      currentEmptyQty: 6,
      onTruckQty: 0,
      withCustomerQty: 0,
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
      status: 'active',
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
      status: 'active',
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
      status: 'active',
      maxFullCapacity: 18,
      currentFullQty: 12,
      maxEmptyCapacity: 18,
      currentEmptyQty: 6,
      onTruckQty: 0,
      withCustomerQty: 0,
    },
    {
      id: 'p_reg_med',
      sku: 'ACC-REG-MED',
      name: 'Medical O2 Regulator',
      category: 'accessory',
      unitLabel: 'Set',
      costPrice: 1150,
      sellPrice: 1850,
      depositPrice: 1850,
      rentalPrice: 0,
      isMedicalGrade: true,
      vatExempt: true,
      trackCylinderSpace: false,
      status: 'active',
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
      name: 'St. Jude Regional Medical Center',
      type: 'hospital',
      contactPerson: 'Engr. Lorna Velasco',
      phone: '0917-555-0142',
      address: '120 National Hwy, Quezon City',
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
      address: '45 Rizal Ave, Manila',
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
      address: 'Industrial Park Lot 8, Pasig',
      creditTerms: 'net_30',
      creditLimit: 180000,
      customPrices: { p_ind_o2: 600, p_co2: 870, p_n2: 830 },
      scheduledWeeklyOrder: { p_ind_o2: 18, p_co2: 8, p_n2: 6 },
    },
  ];

  // Historical orders (20 days)
  const orders: Order[] = [];
  const payments: PaymentRecord[] = [];
  let seq = 1001;

  for (let offset = 20; offset >= 1; offset--) {
    const date = addDaysISO(today, -offset);
    const isWeekday = (20 - offset) % 7 !== 0;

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
      createdBy: 'u_staff',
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
      verifiedBy: 'u_owner',
      verifiedAt: `${date}T10:15:00`,
      createdAt: `${date}T10:15:00`,
      createdBy: 'u_staff',
    });
    seq++;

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
        createdBy: 'u_staff',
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
          createdBy: 'u_staff',
        });
      }
      seq++;
    }
  }

  // Pending bank transfer for Owner verification
  const pendingOrderId = `ord_seed_${seq}`;
  orders.push({
    id: pendingOrderId,
    receiptNumber: seq,
    date: today,
    createdAt: `${today}T09:20:00`,
    createdBy: 'u_staff',
    customerId: 'c_clinic_1',
    customerName: 'Metro Care Polyclinic',
    channel: 'phone',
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
    proofNote: 'Screenshot received via Viber. Awaiting Owner verification.',
    verificationStatus: 'pending',
    createdAt: `${today}T09:20:00`,
    createdBy: 'u_staff',
  });
  seq++;

  const nowIso = new Date().toISOString();
  const trucks: PosStateData['trucks'] = [
    {
      id: 'trk_1',
      plateNumber: 'ABC-4821',
      label: 'Isuzu Elf Delivery Truck #1',
      trackerId: 'GPS-FI-001',
      driverLabel: 'Rico Dalisay (Truck Driver)',
      active: true,
    },
  ];

  // Live GPS breadcrumbs around Metro Manila (Depot -> Pasig Industrial Park)
  const gpsLocations: PosStateData['gpsLocations'] = [
    {
      id: 'gps_1',
      truckId: 'trk_1',
      lat: 14.6185,
      lng: 121.0321,
      speedKph: 36,
      headingLabel: 'Eastbound along Ortigas Ave',
      timestamp: new Date(Date.now() - 12 * 60000).toISOString(),
    },
    {
      id: 'gps_2',
      truckId: 'trk_1',
      lat: 14.5992,
      lng: 121.0554,
      speedKph: 28,
      headingLabel: 'Approaching Pasig Industrial Park',
      timestamp: new Date(Date.now() - 2 * 60000).toISOString(),
    },
  ];

  const deliveries: PosStateData['deliveries'] = [
    {
      id: 'trip_today_1',
      date: today,
      truckId: 'trk_1',
      truckPlate: 'ABC-4821',
      driverName: 'Rico Dalisay',
      destinationName: 'Apex Steel & Fabrication Corp.',
      destinationLat: 14.5868,
      destinationLng: 121.0742,
      loadedFull: { p_ind_o2: 14, p_med_o2: 6 },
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
          recordedBy: 'u_staff',
        },
      ],
      status: 'in_transit',
      createdAt: `${today}T07:30:00`,
      createdBy: 'u_owner',
    },
  ];

  const callLogs: PosStateData['callLogs'] = [
    {
      id: 'call_1',
      timestamp: new Date(Date.now() - 25 * 60000).toISOString(),
      callerName: 'Engr. Lorna Velasco (St. Jude Medical)',
      phone: '0917-555-0142',
      customerId: 'c_hosp_1',
      handledBy: 'Maria Santos',
      direction: 'incoming',
      status: 'follow_up',
      requestedItems: '10x Medical Oxygen 50L refill for afternoon run',
      notes: 'Requested delivery before 4:00 PM at ER oxygen bay.',
    },
    {
      id: 'call_2',
      timestamp: new Date(Date.now() - 55 * 60000).toISOString(),
      callerName: 'Unknown Clinic Inquiry',
      phone: '0919-555-0881',
      handledBy: 'Missed Call',
      direction: 'incoming',
      status: 'missed',
      requestedItems: 'Callback needed',
      notes: 'Missed during morning truck load-out.',
    },
  ];

  const notifications: PosStateData['notifications'] = [
    {
      id: 'notif_1',
      timestamp: `${today}T09:20:00`,
      senderName: 'Maria Santos',
      senderRole: 'staff_manager',
      recipientRole: 'owner',
      type: 'sale',
      title: `New Sale Confirmed: Receipt #${seq - 1}`,
      message: 'Metro Care Polyclinic: 4x Medical Oxygen (₱2,840.00, Bank Transfer Pending).',
      read: false,
      entityId: pendingOrderId,
    },
    {
      id: 'notif_2',
      timestamp: `${today}T08:10:00`,
      senderName: 'System Alert',
      senderRole: 'system',
      recipientRole: 'owner',
      type: 'stock_alert',
      title: 'Low Full Stock: Industrial Oxygen',
      message: 'Industrial Oxygen full stock is down to 5 / 24 (14 on truck, 3 unaccounted).',
      read: false,
      entityId: 'p_ind_o2',
    },
    {
      id: 'notif_3',
      timestamp: `${today}T08:00:00`,
      senderName: 'Felix Ignacio',
      senderRole: 'owner',
      recipientRole: 'staff_manager',
      type: 'owner_notice',
      title: 'Priority Afternoon Hospital Run',
      message: 'Please prioritize St. Jude Medical Center medical oxygen order once truck ABC-4821 returns.',
      read: false,
    },
  ];

  const stockAdjustmentRequests: PosStateData['stockAdjustmentRequests'] = [
    {
      id: 'adj_1',
      productId: 'p_ind_o2',
      productName: 'Industrial Oxygen',
      requestedBy: 'Maria Santos',
      requestedAt: `${today}T08:45:00`,
      currentFullQty: 5,
      proposedFullQty: 5,
      currentEmptyQty: 0,
      proposedEmptyQty: 3,
      reason: 'Found 3 empty Industrial O2 cylinders behind rear loading rack.',
      status: 'pending',
    },
  ];

  const stockMovements: PosStateData['stockMovements'] = [
    {
      id: 'mov_1',
      timestamp: `${today}T07:35:00`,
      productId: 'p_ind_o2',
      productName: 'Industrial Oxygen',
      movementType: 'truck_load',
      fullDelta: -14,
      emptyDelta: 0,
      source: 'Morning Dispatch ABC-4821',
      referenceId: 'trip_today_1',
      recordedBy: 'Maria Santos',
    },
  ];

  const expenses: PosStateData['expenses'] = [
    {
      id: 'exp_1',
      date: addDaysISO(today, -1),
      category: 'truck_fuel',
      description: 'Diesel refill for Delivery Truck (ABC-4821)',
      amount: 1850,
      recordedBy: 'Felix Ignacio',
      createdAt: `${addDaysISO(today, -1)}T16:40:00`,
    },
    {
      id: 'exp_2',
      date: addDaysISO(today, -4),
      category: 'truck_repairs',
      description: 'Rear brake pad replacement & tire check',
      amount: 2400,
      recordedBy: 'Felix Ignacio',
      createdAt: `${addDaysISO(today, -4)}T15:10:00`,
    },
    {
      id: 'exp_3',
      date: today,
      category: 'truck_fuel',
      description: 'Morning diesel top-up',
      amount: 1200,
      recordedBy: 'Felix Ignacio',
      createdAt: `${today}T07:45:00`,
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
      recordedBy: 'Felix Ignacio',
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
      timestamp: nowIso,
      userId: 'u_staff',
      userName: 'Maria Santos',
      role: 'staff_manager',
      action: 'OPEN_SHIFT',
      entityType: 'shift',
      entityId: 'shift_today',
      details: 'Opened morning POS shift with ₱5,000.00 float.',
    },
  ];

  return {
    users,
    shifts,
    products,
    stockMovements,
    stockAdjustmentRequests,
    customers,
    orders,
    offlineQueue: [],
    payments,
    trucks,
    gpsLocations,
    deliveries,
    batches,
    callLogs,
    notifications,
    expenses,
    dailyLocks,
    auditLogs,
    receiptSeq: seq,
    settings: {
      companyName: 'F.I Marketing / Gas Retailing',
      branchAddress: 'Industrial & Medical Gas Depot, Main Branch',
      currencySymbol: '₱',
      vatRate: 0.12,
      vatEnabled: true,
      forecastSafetyBufferPct: 0.2,
    },
  };
}
