import * as React from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Cylinder,
  FlaskConical,
  Package,
  Plus,
  Search,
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

type SpaceFilter = 'all' | 'gases' | 'accessories' | 'alerts';

export function SpacesPage() {
  const {
    products,
    batches,
    settings,
    currentUser,
    updateProductSpaces,
    updateProductPricing,
    addProduct,
    logRefillBatch,
  } = usePosStore();

  const [filter, setFilter] = React.useState<SpaceFilter>('all');
  const [searchQuery, setSearchQuery] = React.useState('');

  // Row-click Edit Count / Pricing Modal
  const [editingProd, setEditingProd] = React.useState<Product | null>(null);
  const [fullQty, setFullQty] = React.useState(0);
  const [maxFull, setMaxFull] = React.useState(0);
  const [emptyQty, setEmptyQty] = React.useState(0);
  const [maxEmpty, setMaxEmpty] = React.useState(0);
  const [withCustQty, setWithCustQty] = React.useState(0);
  const [sellPrice, setSellPrice] = React.useState(0);
  const [vatExempt, setVatExempt] = React.useState(false);
  const [reason, setReason] = React.useState('');

  // Add Product Modal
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

  // Refill & Medical Batch Modal Form
  const [showBatchModal, setShowBatchModal] = React.useState(false);
  const [batchProductId, setBatchProductId] = React.useState('p_med_o2');
  const [batchQty, setBatchQty] = React.useState(6);
  const [batchLotNo, setBatchLotNo] = React.useState('');
  const [hydroExpiry, setHydroExpiry] = React.useState('2029-12-31');
  const [supplier, setSupplier] = React.useState('Luzon Cryogenic Gas Plant');

  const [notice, setNotice] = React.useState<{ type: 'success' | 'error'; text: string } | null>(
    null
  );

  const canLogBatch = currentUser ? canRolePerform(currentUser.role, 'spaces:log_refill_batch') : false;
  const canEditPrices = currentUser ? canRolePerform(currentUser.role, 'pos:edit_prices') : false;

  const cylinderProducts = products.filter((p) => p.trackCylinderSpace);

  // KPI Totals across cylinder products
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
    return products.filter((p) => {
      if (filter === 'gases' && !p.trackCylinderSpace) return false;
      if (filter === 'accessories' && p.trackCylinderSpace) return false;
      if (filter === 'alerts') {
        const d = getSpaceDiagnostics(p);
        if (!d.isEmptyOverflow && !d.hasMissingTankAlert && !d.isLowFullStock) return false;
      }
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        p.sku.toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q)
      );
    });
  }, [products, filter, searchQuery]);

  const openEditModal = (p: Product) => {
    setEditingProd(p);
    setFullQty(p.currentFullQty);
    setMaxFull(p.maxFullCapacity);
    setEmptyQty(p.currentEmptyQty);
    setMaxEmpty(p.maxEmptyCapacity);
    setWithCustQty(p.withCustomerQty);
    setSellPrice(p.sellPrice);
    setVatExempt(p.vatExempt);
    setReason('');
  };

  const handleSaveSpaces = () => {
    if (!editingProd) return;
    const res = updateProductSpaces(
      editingProd.id,
      {
        currentFullQty: fullQty,
        maxFullCapacity: maxFull,
        currentEmptyQty: emptyQty,
        maxEmptyCapacity: maxEmpty,
        withCustomerQty: withCustQty,
      },
      reason || 'Manual count adjustment'
    );
    if (canEditPrices && (sellPrice !== editingProd.sellPrice || vatExempt !== editingProd.vatExempt)) {
      updateProductPricing(editingProd.id, { sellPrice, vatExempt });
    }
    if (!res.ok) {
      setNotice({ type: 'error', text: res.error ?? 'Failed to update spaces' });
    } else {
      setNotice({ type: 'success', text: `Updated counts for ${editingProd.name}.` });
      setEditingProd(null);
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
      setNotice({ type: 'success', text: `Refill batch logged and Full/Empty spaces updated.` });
      setBatchLotNo('');
      setShowBatchModal(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-[22px] font-semibold tracking-tight">Full &amp; Empty Spaces</h1>
          <p className="text-xs text-muted-foreground mt-0.5">
            Click any product row to adjust Full Stock, Empty Space, capacities, or pricing.
          </p>
        </div>
        {canLogBatch && (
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

      {/* Compact Inventory KPI Strip */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Total Full Stock</CardDescription>
            <CardTitle className="text-xl text-primary">
              {totals.full} / {totals.maxF}
            </CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-muted-foreground">
            Ready-to-sell full cylinders in depot
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Total Empty Space</CardDescription>
            <CardTitle className="text-xl">
              {totals.empty} / {totals.maxE}
            </CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-muted-foreground">
            Returned empties waiting for refill
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>On Truck &amp; Customers</CardDescription>
            <CardTitle className="text-xl">
              {totals.onTruck} truck · {totals.withCust} cust
            </CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-muted-foreground">
            Cylinders currently outside warehouse
          </CardContent>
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
          <CardContent className="text-xs text-muted-foreground">
            Low stock, overflow, or missing tanks
          </CardContent>
        </Card>
      </div>

      {/* Main Clickable Full & Empty Spaces Table */}
      <Card>
        <CardHeader className="pb-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-1.5">
              {(
                [
                  ['all', `All (${products.length})`],
                  ['gases', `Gas Cylinders (${cylinderProducts.length})`],
                  ['accessories', `Accessories (${products.length - cylinderProducts.length})`],
                  ['alerts', `Alerts (${totals.alerts})`],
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
                if (!p.trackCylinderSpace) {
                  statusBadge = { variant: 'outline', dot: 'bg-slate-400', label: 'Accessory' };
                } else if (diag.capacityUnconfigured) {
                  statusBadge = { variant: 'secondary', dot: 'bg-slate-400', label: 'Unconfigured' };
                } else if (diag.isEmptyOverflow) {
                  statusBadge = { variant: 'destructive', dot: 'bg-red-500', label: 'Empty Overflow' };
                } else if (diag.hasMissingTankAlert) {
                  statusBadge = {
                    variant: 'destructive',
                    dot: 'bg-red-500',
                    label: `Missing: ${diag.missingTanks}`,
                  };
                } else if (diag.isLowFullStock) {
                  statusBadge = { variant: 'warning', dot: 'bg-amber-500', label: 'Low Stock' };
                }

                return (
                  <TableRow
                    key={p.id}
                    tabIndex={0}
                    role="button"
                    onClick={() => openEditModal(p)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        openEditModal(p);
                      }
                    }}
                    className="cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    <TableCell>
                      <div className="flex items-center gap-2.5">
                        <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-border bg-muted/50 text-primary">
                          {p.trackCylinderSpace ? (
                            <Cylinder className="h-4 w-4" />
                          ) : (
                            <Package className="h-4 w-4" />
                          )}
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
                        <span
                          className={`text-sm font-semibold ${
                            diag.isLowFullStock ? 'text-amber-600 dark:text-amber-400' : 'text-foreground'
                          }`}
                        >
                          {p.currentFullQty} / {p.maxFullCapacity}
                        </span>
                      ) : (
                        <span className="text-xs text-muted-foreground">
                          {p.trackCylinderSpace ? '0 / 0' : 'Not tracked'}
                        </span>
                      )}
                    </TableCell>

                    <TableCell>
                      {p.trackCylinderSpace && !diag.capacityUnconfigured ? (
                        <span
                          className={`text-sm font-semibold ${
                            diag.isEmptyOverflow ? 'text-destructive' : 'text-foreground'
                          }`}
                        >
                          {p.currentEmptyQty} / {p.maxEmptyCapacity}
                        </span>
                      ) : (
                        <span className="text-xs text-muted-foreground">
                          {p.trackCylinderSpace ? '0 / 0' : '-'}
                        </span>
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

              {filteredProducts.length === 0 && (
                <TableRow>
                  <TableCell colSpan={6} className="text-center text-xs text-muted-foreground py-8">
                    No products match this filter. Clear the search or click Add Product.
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      {/* Medical & Gas Refill Batch History */}
      <Card>
        <CardHeader className="pb-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <CardTitle className="text-base flex items-center gap-2">
                <FlaskConical className="h-4 w-4 text-primary" />
                Medical &amp; Gas Refill Batch History
              </CardTitle>
              <CardDescription>
                Traceability log for hospital audits, lot numbers, and hydro-test expiry dates.
              </CardDescription>
            </div>
            {canLogBatch && (
              <Button size="sm" variant="outline" onClick={() => setShowBatchModal(true)}>
                <Plus className="h-4 w-4" />
                Add Refill Batch
              </Button>
            )}
          </div>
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
                  <TableCell>
                    <Badge variant="success">+{b.quantityRefilled}</Badge>
                  </TableCell>
                  <TableCell className="font-mono text-xs">{b.batchLotNo}</TableCell>
                  <TableCell className="text-xs">{b.hydroTestExpiry || '-'}</TableCell>
                  <TableCell className="text-xs text-muted-foreground">{b.recordedBy}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      {/* Modal 1: Click-Row Manual Count & Space Settings */}
      <Dialog
        open={Boolean(editingProd)}
        onOpenChange={(open) => {
          if (!open) setEditingProd(null);
        }}
        title={`Edit Stock & Spaces: ${editingProd?.name ?? ''}`}
        description="Every manual count or price adjustment is permanently recorded in the Audit Log."
      >
        <div className="space-y-4">
          {editingProd?.trackCylinderSpace && (
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-xs font-medium block mb-1">Current Full Stock</label>
                <Input
                  type="number"
                  min={0}
                  value={fullQty}
                  onChange={(e) => setFullQty(Number(e.target.value) || 0)}
                />
              </div>
              <div>
                <label className="text-xs font-medium block mb-1">Max Full Capacity</label>
                <Input
                  type="number"
                  min={0}
                  value={maxFull}
                  onChange={(e) => setMaxFull(Number(e.target.value) || 0)}
                />
              </div>
              <div>
                <label className="text-xs font-medium block mb-1">Current Empty Space</label>
                <Input
                  type="number"
                  min={0}
                  value={emptyQty}
                  onChange={(e) => setEmptyQty(Number(e.target.value) || 0)}
                />
              </div>
              <div>
                <label className="text-xs font-medium block mb-1">Max Empty Capacity</label>
                <Input
                  type="number"
                  min={0}
                  value={maxEmpty}
                  onChange={(e) => setMaxEmpty(Number(e.target.value) || 0)}
                />
              </div>
              <div>
                <label className="text-xs font-medium block mb-1">Out With Customers</label>
                <Input
                  type="number"
                  min={0}
                  value={withCustQty}
                  onChange={(e) => setWithCustQty(Number(e.target.value) || 0)}
                />
              </div>
              {canEditPrices && (
                <div>
                  <label className="text-xs font-medium block mb-1">
                    Unit Sell Price ({settings.currencySymbol})
                  </label>
                  <Input
                    type="number"
                    min={0}
                    value={sellPrice}
                    onChange={(e) => setSellPrice(Number(e.target.value) || 0)}
                  />
                </div>
              )}
            </div>
          )}

          {!editingProd?.trackCylinderSpace && canEditPrices && (
            <div>
              <label className="text-xs font-medium block mb-1">
                Unit Sell Price ({settings.currencySymbol})
              </label>
              <Input
                type="number"
                min={0}
                value={sellPrice}
                onChange={(e) => setSellPrice(Number(e.target.value) || 0)}
              />
            </div>
          )}

          {canEditPrices && (
            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={vatExempt}
                onChange={(e) => setVatExempt(e.target.checked)}
              />
              VAT-Exempt Product (e.g., Medical Oxygen)
            </label>
          )}

          <div>
            <label className="text-xs font-medium block mb-1">Audit Note / Reason</label>
            <Input
              placeholder="e.g., Morning physical rack count check"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" onClick={() => setEditingProd(null)}>
              Cancel
            </Button>
            <Button onClick={handleSaveSpaces}>Save Changes</Button>
          </div>
        </div>
      </Dialog>

      {/* Modal 2: Add New Product */}
      <Dialog
        open={showAddProductModal}
        onOpenChange={setShowAddProductModal}
        title="Add New Gas or Accessory Product"
        description="Adds the product to both Manual POS and Full & Empty Spaces tracking."
        className="max-w-xl"
      >
        <form onSubmit={handleAddProductSubmit} className="space-y-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="text-xs font-medium block mb-1">Product Name</label>
              <Input
                placeholder="e.g., Argon Gas (50L)"
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                required
              />
            </div>
            <div>
              <label className="text-xs font-medium block mb-1">SKU Code</label>
              <Input
                placeholder="e.g., IND-AR-50L"
                value={newSku}
                onChange={(e) => setNewSku(e.target.value)}
              />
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
              <Input
                placeholder="e.g., 50L Tank, Set, Unit"
                value={newUnit}
                onChange={(e) => setNewUnit(e.target.value)}
                required
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div>
              <label className="text-xs font-medium block mb-1">Cost ({settings.currencySymbol})</label>
              <Input
                type="number"
                min={0}
                value={newCost}
                onChange={(e) => setNewCost(Number(e.target.value) || 0)}
              />
            </div>
            <div>
              <label className="text-xs font-medium block mb-1">Sell ({settings.currencySymbol})</label>
              <Input
                type="number"
                min={0}
                value={newSell}
                onChange={(e) => setNewSell(Number(e.target.value) || 0)}
                required
              />
            </div>
            <div>
              <label className="text-xs font-medium block mb-1">Deposit</label>
              <Input
                type="number"
                min={0}
                value={newDeposit}
                onChange={(e) => setNewDeposit(Number(e.target.value) || 0)}
                disabled={!newTrackSpace}
              />
            </div>
            <div>
              <label className="text-xs font-medium block mb-1">Rental</label>
              <Input
                type="number"
                min={0}
                value={newRental}
                onChange={(e) => setNewRental(Number(e.target.value) || 0)}
                disabled={!newTrackSpace}
              />
            </div>
          </div>

          <div className="flex flex-wrap gap-4 text-xs">
            <label className="flex items-center gap-1.5">
              <input
                type="checkbox"
                checked={newTrackSpace}
                onChange={(e) => setNewTrackSpace(e.target.checked)}
              />
              Track Full &amp; Empty Cylinder Space
            </label>
            <label className="flex items-center gap-1.5">
              <input
                type="checkbox"
                checked={newMedical}
                onChange={(e) => setNewMedical(e.target.checked)}
              />
              Medical Grade
            </label>
            <label className="flex items-center gap-1.5">
              <input
                type="checkbox"
                checked={newVatExempt}
                onChange={(e) => setNewVatExempt(e.target.checked)}
              />
              VAT-Exempt
            </label>
          </div>

          {newTrackSpace && (
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 border-t border-border pt-3">
              <div>
                <label className="text-xs font-medium block mb-1">Initial Full</label>
                <Input
                  type="number"
                  min={0}
                  value={newInitFull}
                  onChange={(e) => setNewInitFull(Number(e.target.value) || 0)}
                />
              </div>
              <div>
                <label className="text-xs font-medium block mb-1">Max Full</label>
                <Input
                  type="number"
                  min={0}
                  value={newMaxFull}
                  onChange={(e) => setNewMaxFull(Number(e.target.value) || 0)}
                />
              </div>
              <div>
                <label className="text-xs font-medium block mb-1">Initial Empty</label>
                <Input
                  type="number"
                  min={0}
                  value={newInitEmpty}
                  onChange={(e) => setNewInitEmpty(Number(e.target.value) || 0)}
                />
              </div>
              <div>
                <label className="text-xs font-medium block mb-1">Max Empty</label>
                <Input
                  type="number"
                  min={0}
                  value={newMaxEmpty}
                  onChange={(e) => setNewMaxEmpty(Number(e.target.value) || 0)}
                />
              </div>
            </div>
          )}

          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => setShowAddProductModal(false)}>
              Cancel
            </Button>
            <Button type="submit">Add Product</Button>
          </div>
        </form>
      </Dialog>

      {/* Modal 3: Add Refill Batch */}
      <Dialog
        open={showBatchModal}
        onOpenChange={setShowBatchModal}
        title="Log Refill Intake & Medical Batch"
        description="Converts returned empties back to Full Stock and records lot and hydro-test expiry."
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
              <Input
                type="number"
                min={1}
                value={batchQty}
                onChange={(e) => setBatchQty(Math.max(1, Number(e.target.value) || 1))}
              />
            </div>
            <div>
              <label className="text-xs font-medium block mb-1">Hydro-Test Expiry</label>
              <Input
                type="date"
                value={hydroExpiry}
                onChange={(e) => setHydroExpiry(e.target.value)}
              />
            </div>
          </div>
          <div>
            <label className="text-xs font-medium block mb-1">Refill Batch / Lot Number</label>
            <Input
              placeholder="e.g., MEDO2-2026-1221B"
              value={batchLotNo}
              onChange={(e) => setBatchLotNo(e.target.value)}
              required
            />
          </div>
          <div>
            <label className="text-xs font-medium block mb-1">Supplier</label>
            <Input value={supplier} onChange={(e) => setSupplier(e.target.value)} />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => setShowBatchModal(false)}>
              Cancel
            </Button>
            <Button type="submit">Save Refill Batch</Button>
          </div>
        </form>
      </Dialog>
    </div>
  );
}
