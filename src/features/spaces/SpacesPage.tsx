import * as React from 'react';
import {
  AlertTriangle,
  Archive,
  Check,
  CheckCircle2,
  Cylinder,
  FlaskConical,
  Package,
  Plus,
  Search,
  X,
} from 'lucide-react';
import type { Product, ProductCategory } from '@/types/pos';
import { usePosStore } from '@/store/usePosStore';
import { canRolePerform, getSpaceDiagnostics } from '@/lib/domain';
import { formatCurrency } from '@/lib/utils';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input, Select } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Alert } from '@/components/ui/alert';
import { Dialog } from '@/components/ui/dialog';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';

type SpaceFilter = 'all' | 'gases' | 'accessories' | 'alerts' | 'archived';

export function SpacesPage() {
  const {
    products,
    batches,
    stockAdjustmentRequests,
    settings,
    currentUser,
    updateProduct,
    addProduct,
    archiveOrDeleteProduct,
    submitStockAdjustmentRequest,
    reviewStockAdjustmentRequest,
    logRefillBatch,
  } = usePosStore();

  const [filter, setFilter] = React.useState<SpaceFilter>('all');
  const [searchQuery, setSearchQuery] = React.useState('');

  // Row-click Edit (Owner) or Adjustment Request (Staff) Modal
  const [selectedProd, setSelectedProd] = React.useState<Product | null>(null);
  const [fullQty, setFullQty] = React.useState(0);
  const [maxFull, setMaxFull] = React.useState(0);
  const [emptyQty, setEmptyQty] = React.useState(0);
  const [maxEmpty, setMaxEmpty] = React.useState(0);
  const [withCustQty, setWithCustQty] = React.useState(0);
  const [sellPrice, setSellPrice] = React.useState(0);
  const [vatExempt, setVatExempt] = React.useState(false);
  const [reason, setReason] = React.useState('');

  // Add Product Modal (Owner only)
  const [showAddProductModal, setShowAddProductModal] = React.useState(false);
  const [newName, setNewName] = React.useState('');
  const [newSku, setNewSku] = React.useState('');
  const [newCategory, setNewCategory] = React.useState<ProductCategory>('industrial_gas');
  const [newUnit, setNewUnit] = React.useState('50L Tank');
  const [newCost, setNewCost] = React.useState(400);
  const [newSell, setNewSell] = React.useState(700);
  const [newDeposit, setNewDeposit] = React.useState(5500);
  const [newRental, setNewRental] = React.useState(120);
  const [newTrackSpace, setNewTrackSpace] = React.useState(true);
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
  const cylinderProducts = activeProducts.filter((p) => p.trackCylinderSpace);
  const pendingRequests = stockAdjustmentRequests.filter((r) => r.status === 'pending');

  const totals = React.useMemo(() => {
    let full = 0;
    let maxF = 0;
    let empty = 0;
    let maxE = 0;
    let onTruck = 0;
    let withCust = 0;
    let alerts = 0;
    for (const p of cylinderProducts) {
      full += p.currentFullQty;
      maxF += p.maxFullCapacity;
      empty += p.currentEmptyQty;
      maxE += p.maxEmptyCapacity;
      onTruck += p.onTruckQty;
      withCust += p.withCustomerQty;
      const d = getSpaceDiagnostics(p);
      if (d.isEmptyOverflow || d.hasMissingTankAlert || d.isLowFullStock) alerts++;
    }
    return { full, maxF, empty, maxE, onTruck, withCust, alerts };
  }, [cylinderProducts]);

  const filteredProducts = React.useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const source = filter === 'archived' ? archivedProducts : activeProducts;
    return source.filter((p) => {
      if (filter === 'gases' && !p.trackCylinderSpace) return false;
      if (filter === 'accessories' && p.trackCylinderSpace) return false;
      if (filter === 'alerts') {
        const d = getSpaceDiagnostics(p);
        if (!d.isEmptyOverflow && !d.hasMissingTankAlert && !d.isLowFullStock) return false;
      }
      if (!q) return true;
      return p.name.toLowerCase().includes(q) || p.sku.toLowerCase().includes(q);
    });
  }, [activeProducts, archivedProducts, filter, searchQuery]);

  const openRowModal = (p: Product) => {
    setSelectedProd(p);
    setFullQty(p.currentFullQty);
    setMaxFull(p.maxFullCapacity);
    setEmptyQty(p.currentEmptyQty);
    setMaxEmpty(p.maxEmptyCapacity);
    setWithCustQty(p.withCustomerQty);
    setSellPrice(p.sellPrice);
    setVatExempt(p.vatExempt);
    setReason('');
  };

  const handleSaveRowModal = () => {
    if (!selectedProd) return;
    if (canManageProducts) {
      const res = updateProduct(
        selectedProd.id,
        {
          currentFullQty: fullQty,
          maxFullCapacity: maxFull,
          currentEmptyQty: emptyQty,
          maxEmptyCapacity: maxEmpty,
          withCustomerQty: withCustQty,
          sellPrice,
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
          ? { type: 'success', text: `Submitted count adjustment request for ${selectedProd.name} to Owner.` }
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
      unitLabel: newUnit,
      costPrice: newCost,
      sellPrice: newSell,
      depositPrice: newTrackSpace ? newDeposit : newSell,
      rentalPrice: newTrackSpace ? newRental : 0,
      isMedicalGrade: newMedical,
      vatExempt: newVatExempt,
      trackCylinderSpace: newTrackSpace,
      maxFullCapacity: newTrackSpace ? newMaxFull : 0,
      currentFullQty: newTrackSpace ? newInitFull : 0,
      maxEmptyCapacity: newTrackSpace ? newMaxEmpty : 0,
      currentEmptyQty: newTrackSpace ? newInitEmpty : 0,
      onTruckQty: 0,
      withCustomerQty: 0,
    });
    if (!res.ok) {
      setNotice({ type: 'error', text: res.error ?? 'Could not add product' });
      return;
    }
    setNotice({ type: 'success', text: `Added new product: ${res.data!.name}.` });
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
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-[22px] font-semibold tracking-tight">
            {canManageProducts ? 'Full & Empty Spaces' : 'Operational Stock & Count Requests'}
          </h1>
          <p className="text-xs text-muted-foreground mt-0.5">
            {canManageProducts
              ? 'Click any product row to edit counts, capacities, pricing, or archive. Approve Staff count requests below.'
              : 'View live stock availability. Click any cylinder row to submit a physical count adjustment request to the Owner.'}
          </p>
        </div>
        {canManageProducts && (
          <div className="flex items-center gap-2">
            <Button variant="outline" size="sm" onClick={() => setShowAddProductModal(true)}>
              <Plus className="h-4 w-4" />
              Add Product
            </Button>
            <Button size="sm" onClick={() => setShowBatchModal(true)}>
              <FlaskConical className="h-4 w-4" />
              Add Refill Batch
            </Button>
          </div>
        )}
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

      {/* Pending Staff Stock Adjustment Requests (Owner Approval Queue) */}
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

      {/* KPI Strip */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Total Full Stock</CardDescription>
            <CardTitle className="text-xl text-primary">
              {totals.full} / {totals.maxF}
            </CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-muted-foreground">Ready-to-sell full cylinders</CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Total Empty Space</CardDescription>
            <CardTitle className="text-xl">
              {totals.empty} / {totals.maxE}
            </CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-muted-foreground">Returned empties waiting for refill</CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Outside Depot</CardDescription>
            <CardTitle className="text-xl">
              {totals.onTruck} truck · {totals.withCust} cust
            </CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-muted-foreground">On delivery truck or customer loan</CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Space &amp; Stock Alerts</CardDescription>
            <CardTitle
              className={`text-xl ${
                totals.alerts > 0 ? 'text-amber-600 dark:text-amber-400' : 'text-emerald-600 dark:text-emerald-400'
              }`}
            >
              {totals.alerts === 0 ? 'All Balanced' : `${totals.alerts} Product(s)`}
            </CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-muted-foreground">Low stock, overflow, or missing tanks</CardContent>
        </Card>
      </div>

      {/* Clickable Inventory Table (Clean Counts, No Percentage Bars) */}
      <Card>
        <CardHeader className="pb-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-1.5">
              {(
                [
                  ['all', `Active (${activeProducts.length})`],
                  ['gases', `Gas Cylinders (${cylinderProducts.length})`],
                  ['accessories', `Accessories (${activeProducts.length - cylinderProducts.length})`],
                  ['alerts', `Alerts (${totals.alerts})`],
                  ...(canManageProducts ? ([['archived', `Archived (${archivedProducts.length})`]] as Array<[SpaceFilter, string]>) : []),
                ] as Array<[SpaceFilter, string]>
              ).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setFilter(key)}
                  className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${
                    filter === key
                      ? 'bg-primary text-primary-foreground'
                      : 'bg-muted/60 text-muted-foreground hover:text-foreground'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            <div className="relative w-64">
              <Search className="h-3.5 w-3.5 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2" />
              <Input
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Filter product or SKU..."
                className="pl-8 h-8 text-xs"
              />
            </div>
          </div>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Product</TableHead>
                <TableHead>Full Stock (Full / Max)</TableHead>
                <TableHead>Empty Space (Empty / Max)</TableHead>
                <TableHead>Outside Depot</TableHead>
                <TableHead className="text-right">Unit Price</TableHead>
                <TableHead className="text-right">Status</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filteredProducts.map((p) => {
                const diag = getSpaceDiagnostics(p);
                let statusBadge: { variant: 'success' | 'warning' | 'destructive' | 'secondary' | 'outline'; dot: string; label: string } = {
                  variant: 'success',
                  dot: 'bg-emerald-500',
                  label: 'Balanced',
                };
                if (p.status === 'archived') {
                  statusBadge = { variant: 'secondary', dot: 'bg-slate-400', label: 'Archived' };
                } else if (!p.trackCylinderSpace) {
                  statusBadge = { variant: 'outline', dot: 'bg-slate-400', label: 'Accessory' };
                } else if (diag.capacityUnconfigured) {
                  statusBadge = { variant: 'secondary', dot: 'bg-slate-400', label: 'Unconfigured' };
                } else if (diag.isEmptyOverflow) {
                  statusBadge = { variant: 'destructive', dot: 'bg-red-500', label: 'Empty Overflow' };
                } else if (diag.hasMissingTankAlert) {
                  statusBadge = { variant: 'destructive', dot: 'bg-red-500', label: `Missing: ${diag.missingTanks}` };
                } else if (diag.isLowFullStock) {
                  statusBadge = { variant: 'warning', dot: 'bg-amber-500', label: 'Low Stock' };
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
                    <TableCell>
                      <div className="flex items-center gap-2.5">
                        <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-border bg-muted/50 text-primary">
                          {p.trackCylinderSpace ? <Cylinder className="h-4 w-4" /> : <Package className="h-4 w-4" />}
                        </div>
                        <div>
                          <div className="font-semibold text-sm">{p.name}</div>
                          <div className="text-[11px] text-muted-foreground">
                            {p.sku} · {p.unitLabel}
                            {p.isMedicalGrade && ' · Medical'}
                            {p.vatExempt && ' · VAT-Ex'}
                          </div>
                        </div>
                      </div>
                    </TableCell>
                    <TableCell>
                      {p.trackCylinderSpace && !diag.capacityUnconfigured ? (
                        <span className={`text-sm font-semibold ${diag.isLowFullStock ? 'text-amber-600 dark:text-amber-400' : 'text-foreground'}`}>
                          {p.currentFullQty} / {p.maxFullCapacity}
                        </span>
                      ) : (
                        <span className="text-xs text-muted-foreground">{p.trackCylinderSpace ? '0 / 0' : 'Not tracked'}</span>
                      )}
                    </TableCell>
                    <TableCell>
                      {p.trackCylinderSpace && !diag.capacityUnconfigured ? (
                        <span className={`text-sm font-semibold ${diag.isEmptyOverflow ? 'text-destructive' : 'text-foreground'}`}>
                          {p.currentEmptyQty} / {p.maxEmptyCapacity}
                        </span>
                      ) : (
                        <span className="text-xs text-muted-foreground">{p.trackCylinderSpace ? '0 / 0' : '-'}</span>
                      )}
                    </TableCell>
                    <TableCell className="text-xs text-muted-foreground">
                      {p.trackCylinderSpace ? (
                        <span>
                          <strong>{p.onTruckQty}</strong> truck · <strong>{p.withCustomerQty}</strong> cust
                        </span>
                      ) : (
                        '-'
                      )}
                    </TableCell>
                    <TableCell className="text-right font-semibold text-sm">
                      {formatCurrency(p.sellPrice, settings.currencySymbol)}
                    </TableCell>
                    <TableCell className="text-right">
                      <Badge variant={statusBadge.variant}>
                        <span className={`h-1.5 w-1.5 rounded-full ${statusBadge.dot}`} />
                        {statusBadge.label}
                      </Badge>
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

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
                <TableHead>Product</TableHead>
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

      {/* Modal: Owner Edit OR Staff Count Adjustment Request */}
      <Dialog
        open={Boolean(selectedProd)}
        onOpenChange={(open) => {
          if (!open) setSelectedProd(null);
        }}
        title={
          canManageProducts
            ? `Edit Product & Spaces: ${selectedProd?.name ?? ''}`
            : `Submit Count Adjustment Request: ${selectedProd?.name ?? ''}`
        }
        description={
          canManageProducts
            ? 'Changes are logged in stock movements and the audit trail. Referenced products are archived instead of deleted.'
            : 'Enter your physical rack count. The Owner will review and approve the stock adjustment.'
        }
      >
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="text-xs font-medium block mb-1">
                {canManageProducts ? 'Current Full Stock' : 'Physical Full Count'}
              </label>
              <Input type="number" min={0} value={fullQty} onChange={(e) => setFullQty(Number(e.target.value) || 0)} />
            </div>
            <div>
              <label className="text-xs font-medium block mb-1">
                {canManageProducts ? 'Current Empty Space' : 'Physical Empty Count'}
              </label>
              <Input type="number" min={0} value={emptyQty} onChange={(e) => setEmptyQty(Number(e.target.value) || 0)} />
            </div>

            {canManageProducts && selectedProd?.trackCylinderSpace && (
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
                  <label className="text-xs font-medium block mb-1">Out With Customers</label>
                  <Input type="number" min={0} value={withCustQty} onChange={(e) => setWithCustQty(Number(e.target.value) || 0)} />
                </div>
              </>
            )}

            {canManageProducts && (
              <div>
                <label className="text-xs font-medium block mb-1">
                  Unit Sell Price ({settings.currencySymbol})
                </label>
                <Input type="number" min={0} value={sellPrice} onChange={(e) => setSellPrice(Number(e.target.value) || 0)} />
              </div>
            )}
          </div>

          {canManageProducts && (
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" checked={vatExempt} onChange={(e) => setVatExempt(e.target.checked)} />
              VAT-Exempt Product
            </label>
          )}

          <div>
            <label className="text-xs font-medium block mb-1">
              {canManageProducts ? 'Audit Note / Reason' : 'Reason for Count Adjustment (Required)'}
            </label>
            <Input
              placeholder="e.g., Physical end-of-shift cylinder rack count"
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

      {/* Modal: Add Product (Owner Only) */}
      <Dialog
        open={showAddProductModal}
        onOpenChange={setShowAddProductModal}
        title="Add New Gas or Accessory Product"
        className="max-w-xl"
      >
        <form onSubmit={handleAddProductSubmit} className="space-y-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="text-xs font-medium block mb-1">Product Name</label>
              <Input placeholder="e.g., Argon Gas (50L)" value={newName} onChange={(e) => setNewName(e.target.value)} required />
            </div>
            <div>
              <label className="text-xs font-medium block mb-1">SKU Code</label>
              <Input placeholder="e.g., IND-AR-50L" value={newSku} onChange={(e) => setNewSku(e.target.value)} />
            </div>
            <div>
              <label className="text-xs font-medium block mb-1">Category</label>
              <Select
                value={newCategory}
                onChange={(e) => {
                  const cat = e.target.value as ProductCategory;
                  setNewCategory(cat);
                  setNewTrackSpace(cat !== 'accessory');
                  setNewMedical(cat === 'medical_gas');
                  setNewVatExempt(cat === 'medical_gas');
                }}
              >
                <option value="medical_gas">Medical Gas</option>
                <option value="industrial_gas">Industrial Gas</option>
                <option value="lpg">LPG</option>
                <option value="cylinder_unit">Cylinder Unit</option>
                <option value="accessory">Accessory</option>
              </Select>
            </div>
            <div>
              <label className="text-xs font-medium block mb-1">Unit Label</label>
              <Input value={newUnit} onChange={(e) => setNewUnit(e.target.value)} required />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div>
              <label className="text-xs font-medium block mb-1">Cost</label>
              <Input type="number" min={0} value={newCost} onChange={(e) => setNewCost(Number(e.target.value) || 0)} />
            </div>
            <div>
              <label className="text-xs font-medium block mb-1">Sell</label>
              <Input type="number" min={0} value={newSell} onChange={(e) => setNewSell(Number(e.target.value) || 0)} required />
            </div>
            <div>
              <label className="text-xs font-medium block mb-1">Deposit</label>
              <Input type="number" min={0} value={newDeposit} onChange={(e) => setNewDeposit(Number(e.target.value) || 0)} disabled={!newTrackSpace} />
            </div>
            <div>
              <label className="text-xs font-medium block mb-1">Rental</label>
              <Input type="number" min={0} value={newRental} onChange={(e) => setNewRental(Number(e.target.value) || 0)} disabled={!newTrackSpace} />
            </div>
          </div>

          {newTrackSpace && (
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 border-t border-border pt-3">
              <div>
                <label className="text-xs font-medium block mb-1">Initial Full</label>
                <Input type="number" min={0} value={newInitFull} onChange={(e) => setNewInitFull(Number(e.target.value) || 0)} />
              </div>
              <div>
                <label className="text-xs font-medium block mb-1">Max Full</label>
                <Input type="number" min={0} value={newMaxFull} onChange={(e) => setNewMaxFull(Number(e.target.value) || 0)} />
              </div>
              <div>
                <label className="text-xs font-medium block mb-1">Initial Empty</label>
                <Input type="number" min={0} value={newInitEmpty} onChange={(e) => setNewInitEmpty(Number(e.target.value) || 0)} />
              </div>
              <div>
                <label className="text-xs font-medium block mb-1">Max Empty</label>
                <Input type="number" min={0} value={newMaxEmpty} onChange={(e) => setNewMaxEmpty(Number(e.target.value) || 0)} />
              </div>
            </div>
          )}

          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => setShowAddProductModal(false)}>Cancel</Button>
            <Button type="submit">Add Product</Button>
          </div>
        </form>
      </Dialog>

      {/* Modal: Add Refill Batch (Owner Only) */}
      <Dialog
        open={showBatchModal}
        onOpenChange={setShowBatchModal}
        title="Log Refill Intake & Medical Batch"
      >
        <form onSubmit={handleBatchSubmit} className="space-y-3">
          <div>
            <label className="text-xs font-medium block mb-1">Gas Product</label>
            <Select value={batchProductId} onChange={(e) => setBatchProductId(e.target.value)}>
              {cylinderProducts.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} (Empty: {p.currentEmptyQty})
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
