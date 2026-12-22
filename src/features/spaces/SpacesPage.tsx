import * as React from 'react';
import {
  AlertTriangle,
  Archive,
  Check,
  CheckCircle2,
  ChevronsUpDown,
  CircleDot,
  Cylinder,
  Download,
  FlaskConical,
  Layers,
  Pencil,
  Plus,
  QrCode,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import type { CylinderUnit, CylinderUnitStatus, Product, ProductCategory } from '@/types/pos';
import { usePosStore } from '@/store/usePosStore';
import { canRolePerform, CYLINDER_STATUS_META, getSpaceDiagnostics } from '@/lib/domain';
import { exportToCsv, formatCurrency, getTodayISO } from '@/lib/utils';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input, Select } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Alert } from '@/components/ui/alert';
import { Dialog } from '@/components/ui/dialog';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { TablePagination, usePagination } from '@/components/ui/table-pagination';
import { TableFilterPopover, type FilterAttributeDef } from '@/components/ui/table-filter-popover';

export function SpacesPage() {
  const {
    products,
    cylinderUnits,
    customers,
    orders,
    batches,
    stockAdjustmentRequests,
    settings,
    currentUser,
    updateProduct,
    addProduct,
    archiveOrDeleteProduct,
    addCylinderUnit,
    updateCylinderUnit,
    deleteCylinderUnit,
    submitStockAdjustmentRequest,
    reviewStockAdjustmentRequest,
    logRefillBatch,
  } = usePosStore();

  const [viewMode, setViewMode] = React.useState<'summary' | 'registry'>('summary');
  const [categoryFilter, setCategoryFilter] = React.useState<'all' | ProductCategory>('all');
  const [statusFilter, setStatusFilter] = React.useState<'all' | 'active' | 'alerts' | 'archived'>('all');
  const [searchQuery, setSearchQuery] = React.useState('');
  const [sort, setSort] = React.useState<{ key: 'name' | 'full' | 'price'; dir: 'asc' | 'desc' }>({
    key: 'name',
    dir: 'asc',
  });

  // Serial/QR Registry filters & modal state
  const [cylSearch, setCylSearch] = React.useState('');
  const [cylStatusFilter, setCylStatusFilter] = React.useState<'all' | CylinderUnitStatus>('all');
  const [cylProdFilter, setCylProdFilter] = React.useState('all');
  const [showCylModal, setShowCylModal] = React.useState(false);
  const [editingCyl, setEditingCyl] = React.useState<CylinderUnit | null>(null);
  const [cylSerial, setCylSerial] = React.useState('');
  const [cylProductId, setCylProductId] = React.useState('p_med_o2');
  const [cylStatus, setCylStatus] = React.useState<CylinderUnitStatus>('full');
  const [cylCustomerId, setCylCustomerId] = React.useState('');
  const [cylLastInsp, setCylLastInsp] = React.useState(getTodayISO());
  const [cylNextInsp, setCylNextInsp] = React.useState('2029-12-31');
  const [cylNotes, setCylNotes] = React.useState('');

  // Row-click Edit (Owner) or Adjustment Request (Staff) Modal (includes all 11 statuses)
  const [selectedProd, setSelectedProd] = React.useState<Product | null>(null);
  const [fullQty, setFullQty] = React.useState(0);
  const [maxFull, setMaxFull] = React.useState(0);
  const [emptyQty, setEmptyQty] = React.useState(0);
  const [maxEmpty, setMaxEmpty] = React.useState(0);
  const [withCustQty, setWithCustQty] = React.useState(0);
  const [reservedQty, setReservedQty] = React.useState(0);
  const [soldQty, setSoldQty] = React.useState(0);
  const [returnedQty, setReturnedQty] = React.useState(0);
  const [refillingQty, setRefillingQty] = React.useState(0);
  const [damagedQty, setDamagedQty] = React.useState(0);
  const [missingQty, setMissingQty] = React.useState(0);
  const [maintenanceQty, setMaintenanceQty] = React.useState(0);
  const [cylinderSize, setCylinderSize] = React.useState('50L');
  const [sellPrice, setSellPrice] = React.useState(0);
  const [purchasePrice, setPurchasePrice] = React.useState(0);
  const [rentalDepositPrice, setRentalDepositPrice] = React.useState(0);
  const [vatExempt, setVatExempt] = React.useState(false);
  const [reason, setReason] = React.useState('');

  // Add Gas Product Modal (Owner only)
  const [showAddProductModal, setShowAddProductModal] = React.useState(false);
  const [newName, setNewName] = React.useState('');
  const [newSku, setNewSku] = React.useState('');
  const [newCategory, setNewCategory] = React.useState<ProductCategory>('other_gas');
  const [newSize, setNewSize] = React.useState('50L');
  const [newCost, setNewCost] = React.useState(450);
  const [newSell, setNewSell] = React.useState(780);
  const [newPurchase, setNewPurchase] = React.useState(6000);
  const [newRental, setNewRental] = React.useState(1400);
  const [newMedical, setNewMedical] = React.useState(false);
  const [newVatExempt, setNewVatExempt] = React.useState(false);
  const [newMaxFull, setNewMaxFull] = React.useState(20);
  const [newInitFull, setNewInitFull] = React.useState(10);
  const [newMaxEmpty, setNewMaxEmpty] = React.useState(20);
  const [newInitEmpty, setNewInitEmpty] = React.useState(0);

  // Refill Batch Modal (Owner only)
  const [showBatchModal, setShowBatchModal] = React.useState(false);
  const [batchProductId, setBatchProductId] = React.useState('p_med_o2');
  const [batchQty, setBatchQty] = React.useState(6);
  const [batchLotNo, setBatchLotNo] = React.useState('');
  const [hydroExpiry, setHydroExpiry] = React.useState('2029-12-31');
  const [supplier, setSupplier] = React.useState('Luzon Cryogenic Gas Plant');

  const [notice, setNotice] = React.useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const canManageProducts = currentUser ? canRolePerform(currentUser.role, 'products:manage') : false;
  const canApproveAdj = currentUser ? canRolePerform(currentUser.role, 'spaces:approve_adjustments') : false;

  const activeProducts = products.filter((p) => p.status === 'active');
  const archivedProducts = products.filter((p) => p.status === 'archived');
  const pendingRequests = stockAdjustmentRequests.filter((r) => r.status === 'pending');

  // 30-day average daily velocity per product
  const avgDailyByProduct = React.useMemo(() => {
    const map: Record<string, number> = {};
    const completed = orders.filter((o) => o.status === 'completed');
    const uniqueDays = Math.max(1, new Set(completed.map((o) => o.date)).size);
    for (const o of completed) {
      for (const item of o.items) {
        map[item.productId] = (map[item.productId] ?? 0) + item.quantity;
      }
    }
    const out: Record<string, number> = {};
    for (const [pid, qty] of Object.entries(map)) {
      out[pid] = Number((qty / uniqueDays).toFixed(1));
    }
    return out;
  }, [orders]);

  const filterAttributes: FilterAttributeDef[] = React.useMemo(
    () => [
      {
        id: 'category',
        label: 'Gas Category',
        icon: Layers,
        options: [
          { value: 'medical_oxygen', label: 'Medical Oxygen', dotColor: 'bg-[#06B2BC]' },
          { value: 'industrial_oxygen', label: 'Industrial Oxygen', dotColor: 'bg-[#0684C6]' },
          { value: 'other_gas', label: 'Other Gas Products', dotColor: 'bg-[#073972]' },
        ],
      },
      {
        id: 'status',
        label: 'Stock Status',
        icon: CircleDot,
        options: [
          { value: 'active', label: 'Active', dotColor: 'bg-emerald-500' },
          { value: 'alerts', label: 'Low Stock / Alerts', dotColor: 'bg-amber-500' },
          ...(canManageProducts
            ? [{ value: 'archived', label: 'Archived', dotColor: 'bg-slate-400' }]
            : []),
        ],
      },
    ],
    [canManageProducts]
  );

  const filteredProducts = React.useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const source = statusFilter === 'archived' ? archivedProducts : activeProducts;
    const list = source.filter((p) => {
      if (categoryFilter !== 'all' && p.category !== categoryFilter) return false;
      if (statusFilter === 'alerts') {
        const d = getSpaceDiagnostics(p);
        if (!d.isEmptyOverflow && !d.hasMissingTankAlert && !d.isLowFullStock) return false;
      }
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        p.sku.toLowerCase().includes(q) ||
        p.cylinderSize.toLowerCase().includes(q)
      );
    });
    return [...list].sort((a, b) => {
      let cmp = 0;
      if (sort.key === 'name') cmp = a.name.localeCompare(b.name);
      else if (sort.key === 'full') cmp = a.currentFullQty - b.currentFullQty;
      else cmp = a.sellPrice - b.sellPrice;
      return sort.dir === 'asc' ? cmp : -cmp;
    });
  }, [activeProducts, archivedProducts, categoryFilter, statusFilter, searchQuery, sort]);

  const pagination = usePagination(filteredProducts, 10);

  const cylFilterAttributes: FilterAttributeDef[] = React.useMemo(
    () => [
      {
        id: 'status',
        label: 'Cylinder Status',
        icon: CircleDot,
        options: (Object.keys(CYLINDER_STATUS_META) as CylinderUnitStatus[]).map((k) => ({
          value: k,
          label: CYLINDER_STATUS_META[k].label,
          dotColor: CYLINDER_STATUS_META[k].dot,
        })),
      },
      {
        id: 'product',
        label: 'Gas Product',
        icon: Cylinder,
        options: activeProducts.map((p) => ({ value: p.id, label: `${p.name} (${p.cylinderSize})` })),
      },
    ],
    [activeProducts]
  );

  const filteredCylinders = React.useMemo(() => {
    const q = cylSearch.trim().toLowerCase();
    return cylinderUnits.filter((c) => {
      if (cylStatusFilter !== 'all' && c.status !== cylStatusFilter) return false;
      if (cylProdFilter !== 'all' && c.productId !== cylProdFilter) return false;
      if (!q) return true;
      return (
        c.serialNo.toLowerCase().includes(q) ||
        c.productName.toLowerCase().includes(q) ||
        (c.customerName ?? '').toLowerCase().includes(q) ||
        (c.notes ?? '').toLowerCase().includes(q)
      );
    });
  }, [cylinderUnits, cylSearch, cylStatusFilter, cylProdFilter]);

  const cylPagination = usePagination(filteredCylinders, 10);
  const todayIso = getTodayISO();

  const openAddCylModal = () => {
    setEditingCyl(null);
    setCylSerial('');
    setCylProductId(activeProducts[0]?.id ?? 'p_med_o2');
    setCylStatus('full');
    setCylCustomerId('');
    setCylLastInsp(todayIso);
    setCylNextInsp('2029-12-31');
    setCylNotes('');
    setShowCylModal(true);
  };

  const openEditCylModal = (c: CylinderUnit) => {
    setEditingCyl(c);
    setCylSerial(c.serialNo);
    setCylProductId(c.productId);
    setCylStatus(c.status);
    setCylCustomerId(c.customerId ?? '');
    setCylLastInsp(c.lastInspectionDate);
    setCylNextInsp(c.nextInspectionDate);
    setCylNotes(c.notes ?? '');
    setShowCylModal(true);
  };

  const handleSaveCylModal = (e: React.FormEvent) => {
    e.preventDefault();
    const prod = products.find((p) => p.id === cylProductId) ?? products[0];
    const cust = customers.find((c) => c.id === cylCustomerId);
    if (editingCyl) {
      const res = updateCylinderUnit(editingCyl.id, {
        productId: prod.id,
        productName: prod.name,
        cylinderSize: prod.cylinderSize,
        status: cylStatus,
        customerId: cust?.id,
        customerName: cust?.name,
        lastInspectionDate: cylLastInsp,
        nextInspectionDate: cylNextInsp,
        notes: cylNotes.trim() || undefined,
      });
      if (res.ok) {
        setNotice({ type: 'success', text: `Updated cylinder ${editingCyl.serialNo}.` });
        setShowCylModal(false);
      } else {
        setNotice({ type: 'error', text: res.error ?? 'Could not update cylinder.' });
      }
      return;
    }
    const res = addCylinderUnit({
      serialNo: cylSerial,
      productId: prod.id,
      productName: prod.name,
      cylinderSize: prod.cylinderSize,
      status: cylStatus,
      customerId: cust?.id,
      customerName: cust?.name,
      lastInspectionDate: cylLastInsp,
      nextInspectionDate: cylNextInsp,
      notes: cylNotes.trim() || undefined,
    });
    if (res.ok) {
      setNotice({ type: 'success', text: `Registered cylinder ${res.data?.serialNo}.` });
      setShowCylModal(false);
    } else {
      setNotice({ type: 'error', text: res.error ?? 'Could not register cylinder.' });
    }
  };

  const handleExportInventoryCsv = () => {
    if (viewMode === 'registry') {
      exportToCsv(
        `fi-marketing-cylinders-${todayIso}.csv`,
        ['Serial / QR #', 'Gas Product', 'Size', 'Status', 'Assigned Customer', 'Last Inspection', 'Next Inspection', 'Notes'],
        filteredCylinders.map((c) => [
          c.serialNo,
          c.productName,
          c.cylinderSize,
          CYLINDER_STATUS_META[c.status].label,
          c.customerName ?? 'Depot',
          c.lastInspectionDate,
          c.nextInspectionDate,
          c.notes ?? '',
        ])
      );
      return;
    }
    exportToCsv(
      `fi-marketing-inventory-${todayIso}.csv`,
      ['SKU', 'Gas Product', 'Size', 'Full', 'Max Full', 'Empty', 'Max Empty', 'In Transit', 'Borrowed', 'Reserved', 'Damaged', 'Missing', 'Maintenance', 'Unit Price'],
      filteredProducts.map((p) => [
        p.sku,
        p.name,
        p.cylinderSize,
        p.currentFullQty,
        p.maxFullCapacity,
        p.currentEmptyQty,
        p.maxEmptyCapacity,
        p.onTruckQty,
        p.withCustomerQty,
        p.reservedQty ?? 0,
        p.damagedQty ?? 0,
        p.missingQty ?? 0,
        p.maintenanceQty ?? 0,
        p.sellPrice,
      ])
    );
  };

  const toggleSort = (key: 'name' | 'full' | 'price') => {
    setSort((prev) =>
      prev.key === key ? { key, dir: prev.dir === 'asc' ? 'desc' : 'asc' } : { key, dir: 'asc' }
    );
  };

  const openRowModal = (p: Product) => {
    setSelectedProd(p);
    setFullQty(p.currentFullQty);
    setMaxFull(p.maxFullCapacity);
    setEmptyQty(p.currentEmptyQty);
    setMaxEmpty(p.maxEmptyCapacity);
    setWithCustQty(p.withCustomerQty);
    setReservedQty(p.reservedQty ?? 0);
    setSoldQty(p.soldQty ?? 0);
    setReturnedQty(p.returnedQty ?? 0);
    setRefillingQty(p.refillingQty ?? 0);
    setDamagedQty(p.damagedQty ?? 0);
    setMissingQty(p.missingQty ?? 0);
    setMaintenanceQty(p.maintenanceQty ?? 0);
    setCylinderSize(p.cylinderSize);
    setSellPrice(p.sellPrice);
    setPurchasePrice(p.purchasePrice);
    setRentalDepositPrice(p.rentalDepositPrice);
    setVatExempt(p.vatExempt);
    setReason('');
  };

  const handleSaveRowModal = () => {
    if (!selectedProd) return;
    if (canManageProducts) {
      const res = updateProduct(
        selectedProd.id,
        {
          cylinderSize,
          unitLabel: `${cylinderSize} Tank`,
          currentFullQty: fullQty,
          maxFullCapacity: maxFull,
          currentEmptyQty: emptyQty,
          maxEmptyCapacity: maxEmpty,
          withCustomerQty: withCustQty,
          reservedQty,
          soldQty,
          returnedQty,
          refillingQty,
          damagedQty,
          missingQty,
          maintenanceQty,
          sellPrice,
          purchasePrice,
          rentalDepositPrice,
          vatExempt,
        },
        reason || 'Owner manual adjustment'
      );
      setNotice(
        res.ok
          ? { type: 'success', text: `Updated ${selectedProd.name}.` }
          : { type: 'error', text: res.error ?? 'Update failed' }
      );
      if (res.ok) setSelectedProd(null);
    } else {
      const res = submitStockAdjustmentRequest({
        productId: selectedProd.id,
        proposedFullQty: fullQty,
        proposedEmptyQty: emptyQty,
        reason,
      });
      setNotice(
        res.ok
          ? { type: 'success', text: `Submitted count request for ${selectedProd.name} to Owner.` }
          : { type: 'error', text: res.error ?? 'Request failed' }
      );
      if (res.ok) setSelectedProd(null);
    }
  };

  const handleArchiveProduct = () => {
    if (!selectedProd) return;
    const res = archiveOrDeleteProduct(selectedProd.id);
    if (res.ok) {
      setNotice({
        type: 'success',
        text: res.data?.archived
          ? `${selectedProd.name} was archived (preserved for sales history).`
          : `${selectedProd.name} was deleted.`,
      });
      setSelectedProd(null);
    }
  };

  const handleAddProductSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const res = addProduct({
      name: newName,
      sku: newSku,
      category: newCategory,
      cylinderSize: newSize.trim() || '50L',
      unitLabel: `${newSize.trim() || '50L'} Tank`,
      costPrice: newCost,
      sellPrice: newSell,
      purchasePrice: newPurchase,
      rentalDepositPrice: newRental,
      isMedicalGrade: newMedical,
      vatExempt: newVatExempt,
      trackCylinderSpace: true,
      maxFullCapacity: newMaxFull,
      currentFullQty: newInitFull,
      maxEmptyCapacity: newMaxEmpty,
      currentEmptyQty: newInitEmpty,
      onTruckQty: 0,
      withCustomerQty: 0,
    });
    if (!res.ok) {
      setNotice({ type: 'error', text: res.error ?? 'Could not add gas product' });
      return;
    }
    setNotice({ type: 'success', text: `Added gas product: ${res.data!.name}.` });
    setNewName('');
    setNewSku('');
    setShowAddProductModal(false);
  };

  const handleBatchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const res = logRefillBatch({
      productId: batchProductId,
      quantityRefilled: batchQty,
      batchLotNo,
      hydroTestExpiry: hydroExpiry,
      supplier,
    });
    if (!res.ok) {
      setNotice({ type: 'error', text: res.error ?? 'Could not log batch' });
    } else {
      setNotice({ type: 'success', text: 'Refill batch logged and Full/Empty spaces updated.' });
      setBatchLotNo('');
      setShowBatchModal(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-[22px] font-semibold tracking-tight">
            {canManageProducts ? 'Products & Inventory' : 'Gas Stock & Count Requests'}
          </h1>
          <p className="text-xs text-muted-foreground mt-0.5">
            Medical Oxygen, Industrial Oxygen, and Other Gas cylinders. Click any row to edit counts, sizes, and pricing.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Select
            aria-label="Inventory view"
            value={viewMode}
            onChange={(e) => setViewMode(e.target.value as 'summary' | 'registry')}
            className="h-9 w-52 text-xs font-medium"
          >
            <option value="summary">Gas Stock Summary ({activeProducts.length})</option>
            <option value="registry">Cylinder Serial Registry ({cylinderUnits.length})</option>
          </Select>
          <Button variant="outline" size="sm" onClick={handleExportInventoryCsv}>
            <Download className="h-4 w-4" />
            Export CSV
          </Button>
          {canManageProducts && viewMode === 'summary' && (
            <>
              <Button variant="outline" size="sm" onClick={() => setShowBatchModal(true)}>
                <FlaskConical className="h-4 w-4" />
                Add Refill Batch
              </Button>
              <Button size="sm" onClick={() => setShowAddProductModal(true)}>
                <Plus className="h-4 w-4" />
                Add Gas Product
              </Button>
            </>
          )}
          {canManageProducts && viewMode === 'registry' && (
            <Button size="sm" onClick={openAddCylModal}>
              <QrCode className="h-4 w-4" />
              Register Cylinder
            </Button>
          )}
        </div>
      </div>

      {notice && (
        <Alert variant={notice.type === 'error' ? 'destructive' : 'success'}>
          {notice.type === 'error' ? (
            <AlertTriangle className="h-4 w-4 mt-0.5 shrink-0" />
          ) : (
            <CheckCircle2 className="h-4 w-4 mt-0.5 shrink-0" />
          )}
          <div>{notice.text}</div>
        </Alert>
      )}

      {/* Pending Staff Count Requests */}
      {pendingRequests.length > 0 && (
        <Card className="border-amber-300 dark:border-amber-900/60">
          <CardHeader className="pb-3">
            <CardTitle className="text-base">
              Pending Stock Adjustment Requests ({pendingRequests.length})
            </CardTitle>
            <CardDescription>
              Staff Manager submitted physical count discrepancies. Only the Owner can approve manual stock edits.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-2.5">
            {pendingRequests.map((req) => (
              <div
                key={req.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-muted/40 p-3.5 text-xs"
              >
                <div className="space-y-0.5">
                  <div className="font-semibold text-sm">{req.productName}</div>
                  <div>
                    Full: <strong>{req.currentFullQty} → {req.proposedFullQty}</strong> · Empty:{' '}
                    <strong>{req.currentEmptyQty} → {req.proposedEmptyQty}</strong>
                  </div>
                  <div className="text-muted-foreground">
                    Requested by {req.requestedBy}: &ldquo;{req.reason}&rdquo;
                  </div>
                </div>
                {canApproveAdj ? (
                  <div className="flex items-center gap-2">
                    <Button
                      size="sm"
                      onClick={() => {
                        reviewStockAdjustmentRequest(req.id, 'approved');
                        setNotice({ type: 'success', text: `Approved stock adjustment for ${req.productName}.` });
                      }}
                    >
                      <Check className="h-3.5 w-3.5" />
                      Approve
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => {
                        reviewStockAdjustmentRequest(req.id, 'rejected');
                        setNotice({ type: 'success', text: `Rejected stock adjustment for ${req.productName}.` });
                      }}
                    >
                      <X className="h-3.5 w-3.5" />
                      Reject
                    </Button>
                  </div>
                ) : (
                  <Badge variant="warning">Awaiting Owner Approval</Badge>
                )}
              </div>
            ))}
          </CardContent>
        </Card>
      )}

      {/* VIEW 1: GAS STOCK SUMMARY TABLE */}
      {viewMode === 'summary' && (
      <div className="rounded-xl border border-border bg-card">
        <div className="flex flex-wrap items-center justify-between gap-2.5 border-b border-border px-4 py-3">
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative w-64">
              <Search className="h-3.5 w-3.5 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search gas products..."
                className="h-9 w-full rounded-lg border border-border bg-background pl-9 pr-3 text-xs text-foreground placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/30"
              />
            </div>
            <TableFilterPopover
              attributes={filterAttributes}
              values={{ category: categoryFilter, status: statusFilter }}
              onChange={(attrId, val) => {
                if (attrId === 'category') setCategoryFilter(val as 'all' | ProductCategory);
                else if (attrId === 'status') {
                  setStatusFilter(val as 'all' | 'active' | 'alerts' | 'archived');
                }
              }}
              onClearAll={() => {
                setCategoryFilter('all');
                setStatusFilter('all');
              }}
            />
          </div>
          <span className="text-xs text-muted-foreground">
            Click any row to edit cylinder stock &amp; pricing
          </span>
        </div>

        <Table>
          <TableHeader>
            <TableRow className="hover:bg-transparent">
              <TableHead className="pl-4">SKU</TableHead>
              <TableHead>
                <button
                  type="button"
                  onClick={() => toggleSort('name')}
                  className="inline-flex items-center gap-1 hover:text-foreground transition-colors"
                >
                  Gas Product
                  <ChevronsUpDown className="h-3.5 w-3.5 opacity-60" />
                </button>
              </TableHead>
              <TableHead>Size</TableHead>
              <TableHead>
                <button
                  type="button"
                  onClick={() => toggleSort('full')}
                  className="inline-flex items-center gap-1 hover:text-foreground transition-colors"
                >
                  Full Tanks
                  <ChevronsUpDown className="h-3.5 w-3.5 opacity-60" />
                </button>
              </TableHead>
              <TableHead>Empty Tanks</TableHead>
              <TableHead className="text-right">
                <button
                  type="button"
                  onClick={() => toggleSort('price')}
                  className="inline-flex items-center gap-1 hover:text-foreground transition-colors ml-auto"
                >
                  Unit Price
                  <ChevronsUpDown className="h-3.5 w-3.5 opacity-60" />
                </button>
              </TableHead>
              <TableHead className="text-right">Avg. Sales / Day</TableHead>
              <TableHead className="text-right pr-4">Status</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {pagination.paginatedItems.map((p) => {
              const diag = getSpaceDiagnostics(p);
              let statusBadge = { dot: 'bg-emerald-500', label: 'Balanced' };
              if (p.status === 'archived') {
                statusBadge = { dot: 'bg-slate-400', label: 'Archived' };
              } else if (diag.isEmptyOverflow) {
                statusBadge = { dot: 'bg-rose-500', label: 'Empty Overflow' };
              } else if (diag.hasMissingTankAlert) {
                statusBadge = { dot: 'bg-rose-500', label: `Missing: ${diag.missingTanks}` };
              } else if (diag.isLowFullStock) {
                statusBadge = { dot: 'bg-amber-500', label: 'Low Stock' };
              }

              return (
                <TableRow
                  key={p.id}
                  tabIndex={0}
                  role="button"
                  onClick={() => openRowModal(p)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      openRowModal(p);
                    }
                  }}
                  className="cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <TableCell className="pl-4 text-xs text-muted-foreground tabular-nums">
                    {p.sku}
                  </TableCell>
                  <TableCell>
                    <div className="flex items-center gap-2.5">
                      <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-border bg-muted/40 text-primary">
                        <Cylinder className="h-4 w-4" />
                      </div>
                      <div>
                        <div className="font-medium text-sm text-foreground">{p.name}</div>
                        <div className="text-[11px] text-muted-foreground">
                          {p.isMedicalGrade ? 'Medical Grade' : 'Industrial / Gas'}
                          {p.vatExempt ? ' · VAT-Exempt' : ' · VATable'}
                        </div>
                      </div>
                    </div>
                  </TableCell>
                  <TableCell className="text-xs text-muted-foreground">{p.cylinderSize}</TableCell>
                  <TableCell className="tabular-nums">
                    <span
                      className={`text-sm font-semibold ${
                        diag.isLowFullStock
                          ? 'text-amber-600 dark:text-amber-400'
                          : 'text-foreground'
                      }`}
                    >
                      {p.currentFullQty} / {p.maxFullCapacity}
                    </span>
                  </TableCell>
                  <TableCell className="tabular-nums">
                    <span
                      className={`text-sm font-semibold ${
                        diag.isEmptyOverflow ? 'text-destructive' : 'text-foreground'
                      }`}
                    >
                      {p.currentEmptyQty} / {p.maxEmptyCapacity}
                    </span>
                  </TableCell>
                  <TableCell className="text-right font-semibold text-sm tabular-nums">
                    {formatCurrency(p.sellPrice, settings.currencySymbol)}
                  </TableCell>
                  <TableCell className="text-right text-xs text-muted-foreground tabular-nums">
                    {avgDailyByProduct[p.id] ?? 0} / day
                  </TableCell>
                  <TableCell className="text-right pr-4">
                    <span className="inline-flex items-center gap-1.5 rounded-md border border-border bg-background px-2.5 py-0.5 text-xs font-medium text-foreground whitespace-nowrap">
                      <span className={`h-1.5 w-1.5 rounded-full ${statusBadge.dot}`} />
                      {statusBadge.label}
                    </span>
                  </TableCell>
                </TableRow>
              );
            })}
            {pagination.paginatedItems.length === 0 && (
              <TableRow className="hover:bg-transparent">
                <TableCell colSpan={8} className="text-center text-sm text-muted-foreground py-10">
                  No gas products match your current filter.
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>

        <TablePagination
          page={pagination.page}
          pageSize={pagination.pageSize}
          totalItems={pagination.totalItems}
          itemLabel="gas products"
          onPageChange={pagination.setPage}
          className="rounded-b-xl"
        />
      </div>
      )}

      {/* VIEW 2: CYLINDER SERIAL / QR / BARCODE REGISTRY (11 Statuses) */}
      {viewMode === 'registry' && (
        <div className="rounded-xl border border-border bg-card">
          <div className="flex flex-wrap items-center justify-between gap-2.5 border-b border-border px-4 py-3">
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative w-72">
                <Search className="h-3.5 w-3.5 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={cylSearch}
                  onChange={(e) => setCylSearch(e.target.value)}
                  placeholder="Scan barcode / search serial #, customer..."
                  className="h-9 w-full rounded-lg border border-border bg-background pl-9 pr-3 text-xs text-foreground placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/30"
                />
              </div>
              <TableFilterPopover
                attributes={cylFilterAttributes}
                values={{ status: cylStatusFilter, product: cylProdFilter }}
                onChange={(attrId, val) => {
                  if (attrId === 'status') setCylStatusFilter(val as 'all' | CylinderUnitStatus);
                  else if (attrId === 'product') setCylProdFilter(val);
                }}
                onClearAll={() => {
                  setCylStatusFilter('all');
                  setCylProdFilter('all');
                }}
              />
            </div>
            <span className="text-xs text-muted-foreground">
              Tracks all 11 cylinder statuses &amp; hydro-test inspection dates
            </span>
          </div>

          <Table>
            <TableHeader>
              <TableRow className="hover:bg-transparent">
                <TableHead className="pl-4">Serial / QR #</TableHead>
                <TableHead>Gas Product</TableHead>
                <TableHead>Size</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Assigned / Location</TableHead>
                <TableHead>Next Inspection</TableHead>
                <TableHead className="text-right pr-4">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {cylPagination.paginatedItems.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={7} className="text-center py-10 text-sm text-muted-foreground">
                    No serialized cylinders match your filter.
                  </TableCell>
                </TableRow>
              ) : (
                cylPagination.paginatedItems.map((c) => {
                  const meta = CYLINDER_STATUS_META[c.status];
                  const overdueInsp = c.nextInspectionDate < todayIso;
                  return (
                    <TableRow key={c.id}>
                      <TableCell className="pl-4 font-mono text-xs font-semibold">
                        {c.serialNo}
                      </TableCell>
                      <TableCell className="font-medium text-sm">{c.productName}</TableCell>
                      <TableCell className="text-xs text-muted-foreground">{c.cylinderSize}</TableCell>
                      <TableCell>
                        <span className="inline-flex items-center gap-1.5 rounded-md border border-border bg-background px-2.5 py-0.5 text-xs font-medium text-foreground whitespace-nowrap">
                          <span className={`h-1.5 w-1.5 rounded-full ${meta.dot}`} />
                          {meta.label}
                        </span>
                      </TableCell>
                      <TableCell className="text-xs text-muted-foreground">
                        {c.customerName || 'Main Depot'}
                      </TableCell>
                      <TableCell className="text-xs tabular-nums">
                        <span className={overdueInsp ? 'text-destructive font-semibold' : 'text-muted-foreground'}>
                          {c.nextInspectionDate}
                          {overdueInsp ? ' (Overdue)' : ''}
                        </span>
                      </TableCell>
                      <TableCell className="text-right pr-4 space-x-2 whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => openEditCylModal(c)}
                          className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline"
                        >
                          <Pencil className="h-3 w-3" />
                          Edit
                        </button>
                        {canManageProducts && (
                          <button
                            type="button"
                            onClick={() => {
                              if (window.confirm(`Delete cylinder ${c.serialNo}?`)) {
                                deleteCylinderUnit(c.id);
                              }
                            }}
                            className="inline-flex items-center gap-1 text-xs font-medium text-destructive hover:underline"
                          >
                            <Trash2 className="h-3 w-3" />
                          </button>
                        )}
                      </TableCell>
                    </TableRow>
                  );
                })
              )}
            </TableBody>
          </Table>

          <TablePagination
            page={cylPagination.page}
            pageSize={cylPagination.pageSize}
            totalItems={cylPagination.totalItems}
            itemLabel="cylinders"
            onPageChange={cylPagination.setPage}
            className="rounded-b-xl"
          />
        </div>
      )}

      {/* Medical & Gas Refill Batch History */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base flex items-center gap-2">
            <FlaskConical className="h-4 w-4 text-primary" />
            Medical &amp; Gas Refill Batch History
          </CardTitle>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Date</TableHead>
                <TableHead>Gas Product</TableHead>
                <TableHead>Qty</TableHead>
                <TableHead>Batch / Lot No.</TableHead>
                <TableHead>Hydro-Test Exp.</TableHead>
                <TableHead>Logged By</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {batches.map((b) => (
                <TableRow key={b.id}>
                  <TableCell className="text-xs">{b.date}</TableCell>
                  <TableCell className="font-medium">{b.productName}</TableCell>
                  <TableCell><Badge variant="success">+{b.quantityRefilled}</Badge></TableCell>
                  <TableCell className="font-mono text-xs">{b.batchLotNo}</TableCell>
                  <TableCell className="text-xs">{b.hydroTestExpiry || '-'}</TableCell>
                  <TableCell className="text-xs text-muted-foreground">{b.recordedBy}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      {/* Modal 1: Click-Row Edit (Owner) or Adjustment Request (Staff) */}
      <Dialog
        open={Boolean(selectedProd)}
        onOpenChange={(open) => {
          if (!open) setSelectedProd(null);
        }}
        title={
          canManageProducts
            ? `Edit Gas Product & Spaces: ${selectedProd?.name ?? ''}`
            : `Submit Count Adjustment Request: ${selectedProd?.name ?? ''}`
        }
        className="max-w-xl"
      >
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="text-xs font-medium block mb-1">
                {canManageProducts ? 'Quantity of Full Tanks' : 'Physical Full Tanks'}
              </label>
              <Input type="number" min={0} value={fullQty} onChange={(e) => setFullQty(Number(e.target.value) || 0)} />
            </div>
            <div>
              <label className="text-xs font-medium block mb-1">
                {canManageProducts ? 'Quantity of Empty Tanks' : 'Physical Empty Tanks'}
              </label>
              <Input type="number" min={0} value={emptyQty} onChange={(e) => setEmptyQty(Number(e.target.value) || 0)} />
            </div>

            {canManageProducts && (
              <>
                <div>
                  <label className="text-xs font-medium block mb-1">Max Full Capacity</label>
                  <Input type="number" min={0} value={maxFull} onChange={(e) => setMaxFull(Number(e.target.value) || 0)} />
                </div>
                <div>
                  <label className="text-xs font-medium block mb-1">Max Empty Capacity</label>
                  <Input type="number" min={0} value={maxEmpty} onChange={(e) => setMaxEmpty(Number(e.target.value) || 0)} />
                </div>
                <div>
                  <label className="text-xs font-medium block mb-1">Cylinder Size</label>
                  <Input value={cylinderSize} onChange={(e) => setCylinderSize(e.target.value)} />
                </div>
                <div>
                  <label className="text-xs font-medium block mb-1">Out With Customers</label>
                  <Input type="number" min={0} value={withCustQty} onChange={(e) => setWithCustQty(Number(e.target.value) || 0)} />
                </div>
                <div>
                  <label className="text-xs font-medium block mb-1">Refill / Exchange Price ({settings.currencySymbol})</label>
                  <Input type="number" min={0} value={sellPrice} onChange={(e) => setSellPrice(Number(e.target.value) || 0)} />
                </div>
                <div>
                  <label className="text-xs font-medium block mb-1">Cylinder Purchase Price ({settings.currencySymbol})</label>
                  <Input type="number" min={0} value={purchasePrice} onChange={(e) => setPurchasePrice(Number(e.target.value) || 0)} />
                </div>
                <div>
                  <label className="text-xs font-medium block mb-1">Rental / Deposit Fee ({settings.currencySymbol})</label>
                  <Input type="number" min={0} value={rentalDepositPrice} onChange={(e) => setRentalDepositPrice(Number(e.target.value) || 0)} />
                </div>
              </>
            )}
          </div>

          {canManageProducts && (
            <div className="rounded-xl border border-border bg-muted/25 p-3 space-y-2.5">
              <div className="text-xs font-semibold text-foreground">
                Extended Cylinder Status Breakdown (11-Status Inventory)
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                <div>
                  <label className="text-[11px] text-muted-foreground block mb-1">Reserved</label>
                  <Input type="number" min={0} value={reservedQty} onChange={(e) => setReservedQty(Number(e.target.value) || 0)} className="h-8 text-xs" />
                </div>
                <div>
                  <label className="text-[11px] text-muted-foreground block mb-1">Sold</label>
                  <Input type="number" min={0} value={soldQty} onChange={(e) => setSoldQty(Number(e.target.value) || 0)} className="h-8 text-xs" />
                </div>
                <div>
                  <label className="text-[11px] text-muted-foreground block mb-1">Returned</label>
                  <Input type="number" min={0} value={returnedQty} onChange={(e) => setReturnedQty(Number(e.target.value) || 0)} className="h-8 text-xs" />
                </div>
                <div>
                  <label className="text-[11px] text-muted-foreground block mb-1">Refilling</label>
                  <Input type="number" min={0} value={refillingQty} onChange={(e) => setRefillingQty(Number(e.target.value) || 0)} className="h-8 text-xs" />
                </div>
                <div>
                  <label className="text-[11px] text-muted-foreground block mb-1">Damaged</label>
                  <Input type="number" min={0} value={damagedQty} onChange={(e) => setDamagedQty(Number(e.target.value) || 0)} className="h-8 text-xs" />
                </div>
                <div>
                  <label className="text-[11px] text-muted-foreground block mb-1">Missing</label>
                  <Input type="number" min={0} value={missingQty} onChange={(e) => setMissingQty(Number(e.target.value) || 0)} className="h-8 text-xs" />
                </div>
                <div>
                  <label className="text-[11px] text-muted-foreground block mb-1">Maintenance</label>
                  <Input type="number" min={0} value={maintenanceQty} onChange={(e) => setMaintenanceQty(Number(e.target.value) || 0)} className="h-8 text-xs" />
                </div>
              </div>
            </div>
          )}

          {canManageProducts && (
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" checked={vatExempt} onChange={(e) => setVatExempt(e.target.checked)} />
              VAT-Exempt Gas Product (Medical Oxygen)
            </label>
          )}

          <div>
            <label className="text-xs font-medium block mb-1">
              {canManageProducts ? 'Audit Note / Reason' : 'Reason for Count Adjustment (Required)'}
            </label>
            <Input
              placeholder="e.g., Physical rack count check"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
            />
          </div>

          <div className="flex items-center justify-between pt-2">
            {canManageProducts && selectedProd?.status === 'active' ? (
              <Button type="button" variant="ghost" className="text-destructive" onClick={handleArchiveProduct}>
                <Archive className="h-4 w-4" />
                Archive / Delete
              </Button>
            ) : (
              <div />
            )}
            <div className="flex gap-2">
              <Button variant="outline" onClick={() => setSelectedProd(null)}>Cancel</Button>
              <Button onClick={handleSaveRowModal}>
                {canManageProducts ? 'Save Changes' : 'Submit to Owner'}
              </Button>
            </div>
          </div>
        </div>
      </Dialog>

      {/* Modal 4: Register / Edit Serialized Cylinder */}
      <Dialog
        open={showCylModal}
        onOpenChange={(open) => {
          setShowCylModal(open);
          if (!open) setEditingCyl(null);
        }}
        title={editingCyl ? `Edit Cylinder: ${editingCyl.serialNo}` : 'Register Serialized Cylinder'}
        description="Assign a unique serial number, QR code, or barcode and track its status & hydro-test schedule."
      >
        <form onSubmit={handleSaveCylModal} className="space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="text-xs font-medium block mb-1">Serial / QR / Barcode *</label>
              <Input
                value={cylSerial}
                onChange={(e) => setCylSerial(e.target.value)}
                placeholder="e.g., FIM-MO2-00105"
                disabled={Boolean(editingCyl)}
                required
              />
            </div>
            <div>
              <label className="text-xs font-medium block mb-1">Gas Product</label>
              <Select value={cylProductId} onChange={(e) => setCylProductId(e.target.value)}>
                {activeProducts.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} ({p.cylinderSize})
                  </option>
                ))}
              </Select>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="text-xs font-medium block mb-1">Cylinder Status (11 Statuses)</label>
              <Select
                value={cylStatus}
                onChange={(e) => setCylStatus(e.target.value as CylinderUnitStatus)}
              >
                {(Object.keys(CYLINDER_STATUS_META) as CylinderUnitStatus[]).map((k) => (
                  <option key={k} value={k}>
                    {CYLINDER_STATUS_META[k].label}
                  </option>
                ))}
              </Select>
            </div>
            <div>
              <label className="text-xs font-medium block mb-1">Assigned Customer (optional)</label>
              <Select value={cylCustomerId} onChange={(e) => setCylCustomerId(e.target.value)}>
                <option value="">Main Depot / Unassigned</option>
                {customers
                  .filter((c) => c.type !== 'walk_in')
                  .map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
              </Select>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="text-xs font-medium block mb-1">Last Hydro-Test</label>
              <Input type="date" value={cylLastInsp} onChange={(e) => setCylLastInsp(e.target.value)} />
            </div>
            <div>
              <label className="text-xs font-medium block mb-1">Next Inspection Due</label>
              <Input type="date" value={cylNextInsp} onChange={(e) => setCylNextInsp(e.target.value)} />
            </div>
          </div>
          <div>
            <label className="text-xs font-medium block mb-1">Notes</label>
            <Input value={cylNotes} onChange={(e) => setCylNotes(e.target.value)} placeholder="Valve check, condition, location notes" />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => setShowCylModal(false)}>
              Cancel
            </Button>
            <Button type="submit">{editingCyl ? 'Save Changes' : 'Register Cylinder'}</Button>
          </div>
        </form>
      </Dialog>

      {/* Modal 2: Add Gas Product (Strictly Gas Products Only) */}
      <Dialog
        open={showAddProductModal}
        onOpenChange={setShowAddProductModal}
        title="Add Gas Product"
        description="Configure Medical Oxygen, Industrial Oxygen, or Other Gas cylinder sizes, capacities, and pricing."
        className="max-w-xl"
      >
        <form onSubmit={handleAddProductSubmit} className="space-y-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="text-xs font-medium block mb-1">Gas Product Name</label>
              <Input placeholder="e.g., Acetylene Gas" value={newName} onChange={(e) => setNewName(e.target.value)} required />
            </div>
            <div>
              <label className="text-xs font-medium block mb-1">SKU Code</label>
              <Input placeholder="e.g., GAS-AC-40L" value={newSku} onChange={(e) => setNewSku(e.target.value)} />
            </div>
            <div>
              <label className="text-xs font-medium block mb-1">Gas Category</label>
              <Select
                value={newCategory}
                onChange={(e) => {
                  const cat = e.target.value as ProductCategory;
                  setNewCategory(cat);
                  setNewMedical(cat === 'medical_oxygen');
                  setNewVatExempt(cat === 'medical_oxygen');
                }}
              >
                <option value="medical_oxygen">Medical Oxygen</option>
                <option value="industrial_oxygen">Industrial Oxygen</option>
                <option value="other_gas">Other Available Gas</option>
              </Select>
            </div>
            <div>
              <label className="text-xs font-medium block mb-1">Cylinder Size</label>
              <Input placeholder="e.g., 50L, 10L, 25kg, 50kg" value={newSize} onChange={(e) => setNewSize(e.target.value)} required />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div>
              <label className="text-xs font-medium block mb-1">Cost ({settings.currencySymbol})</label>
              <Input type="number" min={0} value={newCost} onChange={(e) => setNewCost(Number(e.target.value) || 0)} />
            </div>
            <div>
              <label className="text-xs font-medium block mb-1">Refill / Exch.</label>
              <Input type="number" min={0} value={newSell} onChange={(e) => setNewSell(Number(e.target.value) || 0)} required />
            </div>
            <div>
              <label className="text-xs font-medium block mb-1">Cyl. Purchase</label>
              <Input type="number" min={0} value={newPurchase} onChange={(e) => setNewPurchase(Number(e.target.value) || 0)} />
            </div>
            <div>
              <label className="text-xs font-medium block mb-1">Rental / Dep.</label>
              <Input type="number" min={0} value={newRental} onChange={(e) => setNewRental(Number(e.target.value) || 0)} />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 border-t border-border pt-3">
            <div>
              <label className="text-xs font-medium block mb-1">Full Tanks</label>
              <Input type="number" min={0} value={newInitFull} onChange={(e) => setNewInitFull(Number(e.target.value) || 0)} />
            </div>
            <div>
              <label className="text-xs font-medium block mb-1">Max Full Cap.</label>
              <Input type="number" min={0} value={newMaxFull} onChange={(e) => setNewMaxFull(Number(e.target.value) || 0)} />
            </div>
            <div>
              <label className="text-xs font-medium block mb-1">Empty Tanks</label>
              <Input type="number" min={0} value={newInitEmpty} onChange={(e) => setNewInitEmpty(Number(e.target.value) || 0)} />
            </div>
            <div>
              <label className="text-xs font-medium block mb-1">Max Empty Cap.</label>
              <Input type="number" min={0} value={newMaxEmpty} onChange={(e) => setNewMaxEmpty(Number(e.target.value) || 0)} />
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => setShowAddProductModal(false)}>Cancel</Button>
            <Button type="submit">Add Gas Product</Button>
          </div>
        </form>
      </Dialog>

      {/* Modal 3: Add Refill Batch */}
      <Dialog open={showBatchModal} onOpenChange={setShowBatchModal} title="Log Refill Intake & Medical Batch">
        <form onSubmit={handleBatchSubmit} className="space-y-3">
          <div>
            <label className="text-xs font-medium block mb-1">Gas Product</label>
            <Select value={batchProductId} onChange={(e) => setBatchProductId(e.target.value)}>
              {activeProducts.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} ({p.cylinderSize} · Empty: {p.currentEmptyQty})
                </option>
              ))}
            </Select>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="text-xs font-medium block mb-1">Qty Refilled</label>
              <Input type="number" min={1} value={batchQty} onChange={(e) => setBatchQty(Math.max(1, Number(e.target.value) || 1))} />
            </div>
            <div>
              <label className="text-xs font-medium block mb-1">Hydro-Test Expiry</label>
              <Input type="date" value={hydroExpiry} onChange={(e) => setHydroExpiry(e.target.value)} />
            </div>
          </div>
          <div>
            <label className="text-xs font-medium block mb-1">Batch / Lot Number</label>
            <Input value={batchLotNo} onChange={(e) => setBatchLotNo(e.target.value)} required />
          </div>
          <div>
            <label className="text-xs font-medium block mb-1">Supplier</label>
            <Input value={supplier} onChange={(e) => setSupplier(e.target.value)} />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => setShowBatchModal(false)}>Cancel</Button>
            <Button type="submit">Save Refill Batch</Button>
          </div>
        </form>
      </Dialog>
    </div>
  );
}
