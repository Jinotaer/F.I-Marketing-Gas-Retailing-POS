import * as React from 'react';
import { AlertTriangle, CheckCircle2, ClipboardCheck, Plus, Truck } from 'lucide-react';
import type { PaymentMethod } from '@/types/pos';
import { usePosStore } from '@/store/usePosStore';
import { canRolePerform, reconcileDeliveryTrip } from '@/lib/domain';
import { formatCurrency } from '@/lib/utils';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input, Select } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Alert } from '@/components/ui/alert';
import { Dialog } from '@/components/ui/dialog';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';

export function DeliveryPage() {
  const {
    deliveries,
    products,
    customers,
    users,
    settings,
    currentUser,
    createDeliveryTrip,
    recordDeliveryStop,
    reconcileTrip,
  } = usePosStore();

  const cylinderProducts = products.filter((p) => p.trackCylinderSpace && p.maxFullCapacity > 0);
  const drivers = users.filter((u) => u.role === 'driver');
  const b2bCustomers = customers.filter((c) => c.type !== 'walk_in');

  const [selectedTripId, setSelectedTripId] = React.useState(deliveries[0]?.id ?? '');
  const activeTrip = deliveries.find((t) => t.id === selectedTripId) ?? deliveries[0];

  // Modals
  const [showLoadModal, setShowLoadModal] = React.useState(false);
  const [showStopModal, setShowStopModal] = React.useState(false);

  // Morning Load Form
  const [truckPlate, setTruckPlate] = React.useState('ABC-4821');
  const [driverId, setDriverId] = React.useState(drivers[0]?.id ?? 'u_drv');
  const [loadCounts, setLoadCounts] = React.useState<Record<string, number>>({});

  // Delivery Stop Form
  const [stopCustomerId, setStopCustomerId] = React.useState(b2bCustomers[0]?.id ?? 'c_hosp_1');
  const [stopDelivered, setStopDelivered] = React.useState<Record<string, number>>({});
  const [stopEmptyPicked, setStopEmptyPicked] = React.useState<Record<string, number>>({});
  const [signature, setSignature] = React.useState('');
  const [stopPayMethod, setStopPayMethod] = React.useState<PaymentMethod>('credit');
  const [stopPayAmount, setStopPayAmount] = React.useState(0);
  const [stopPayRef, setStopPayRef] = React.useState('');

  // Afternoon Reconciliation Form
  const [retFull, setRetFull] = React.useState<Record<string, number>>({});
  const [retEmpty, setRetEmpty] = React.useState<Record<string, number>>({});

  const [notice, setNotice] = React.useState<{ type: 'success' | 'error'; text: string } | null>(
    null
  );

  const canLoad = currentUser ? canRolePerform(currentUser.role, 'delivery:load_truck') : false;
  const canRecordStop = currentUser
    ? canRolePerform(currentUser.role, 'delivery:record_stop')
    : false;
  const canReconcile = currentUser ? canRolePerform(currentUser.role, 'delivery:reconcile') : false;

  const reconciliationRows = activeTrip ? reconcileDeliveryTrip(activeTrip, products) : [];

  const handleCreateTrip = (e: React.FormEvent) => {
    e.preventDefault();
    const res = createDeliveryTrip({ driverId, truckPlate, loadedFull: loadCounts });
    if (!res.ok) {
      setNotice({ type: 'error', text: res.error ?? 'Could not create trip' });
    } else {
      setNotice({ type: 'success', text: `Morning truck load recorded for ${truckPlate}.` });
      setLoadCounts({});
      setShowLoadModal(false);
      if (res.data) setSelectedTripId(res.data.id);
    }
  };

  const handleRecordStop = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeTrip) return;
    const cust = customers.find((c) => c.id === stopCustomerId);
    const res = recordDeliveryStop(activeTrip.id, {
      customerId: stopCustomerId,
      customerName: cust?.name ?? stopCustomerId,
      deliveredFull: stopDelivered,
      pickedUpEmpty: stopEmptyPicked,
      customerSignature: signature.trim() || 'Signed on Delivery Sheet',
      paymentMethod: stopPayMethod,
      paymentAmount: stopPayAmount,
      paymentRef: stopPayRef.trim() || undefined,
    });
    if (!res.ok) {
      setNotice({ type: 'error', text: res.error ?? 'Could not record stop' });
    } else {
      setNotice({ type: 'success', text: `Delivery stop recorded for ${cust?.name}.` });
      setStopDelivered({});
      setStopEmptyPicked({});
      setSignature('');
      setStopPayAmount(0);
      setStopPayRef('');
      setShowStopModal(false);
    }
  };

  const handleReconcile = () => {
    if (!activeTrip) return;
    const fullMap: Record<string, number> = {};
    const emptyMap: Record<string, number> = {};
    for (const row of reconciliationRows) {
      fullMap[row.productId] = retFull[row.productId] ?? row.expectedFullLeft;
      emptyMap[row.productId] = retEmpty[row.productId] ?? row.pickedUpEmpty;
    }
    const res = reconcileTrip(activeTrip.id, fullMap, emptyMap);
    if (!res.ok) {
      setNotice({ type: 'error', text: res.error ?? 'Reconciliation failed' });
    } else {
      setNotice({
        type: 'success',
        text: `Trip ${activeTrip.truckPlate} reconciled. Remaining full and returned empties checked into warehouse.`,
      });
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-[22px] font-semibold tracking-tight">Truck Deliveries</h1>
          <p className="text-xs text-muted-foreground mt-0.5">
            Record morning truck load-outs, customer drop-offs, empty pickups, and end-of-day truck reconciliation.
          </p>
        </div>
        <div className="flex items-center gap-2">
          {canLoad && (
            <Button variant="outline" size="sm" onClick={() => setShowLoadModal(true)}>
              <Truck className="h-4 w-4" />
              Add Morning Load
            </Button>
          )}
          {activeTrip && activeTrip.status !== 'reconciled' && canRecordStop && (
            <Button size="sm" onClick={() => setShowStopModal(true)}>
              <Plus className="h-4 w-4" />
              Add Delivery Stop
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

      {/* Trip Selector Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5">
          <span className="text-sm font-medium text-muted-foreground">Trip Sheet:</span>
          <Select
            value={activeTrip?.id ?? ''}
            onChange={(e) => setSelectedTripId(e.target.value)}
            className="w-72"
            aria-label="Select delivery trip"
          >
            {deliveries.map((t) => (
              <option key={t.id} value={t.id}>
                {t.date} · {t.truckPlate} ({t.driverName}) [{t.status.toUpperCase()}]
              </option>
            ))}
          </Select>
          {activeTrip && (
            <Badge variant={activeTrip.status === 'reconciled' ? 'success' : 'info'}>
              {activeTrip.status.replace('_', ' ').toUpperCase()}
            </Badge>
          )}
        </div>
      </div>

      {/* Delivery Stops Table */}
      <Card>
        <CardHeader className="pb-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <CardTitle className="text-base">Delivery Stops &amp; Empty Pickups</CardTitle>
              <CardDescription>
                Recorded drop-offs, picked-up empties, customer signatures, and payment proofs.
              </CardDescription>
            </div>
            {activeTrip && activeTrip.status !== 'reconciled' && canRecordStop && (
              <Button size="sm" variant="outline" onClick={() => setShowStopModal(true)}>
                <Plus className="h-4 w-4" />
                Record Stop
              </Button>
            )}
          </div>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Customer</TableHead>
                <TableHead>Delivered Full</TableHead>
                <TableHead>Picked-Up Empty</TableHead>
                <TableHead>Signature</TableHead>
                <TableHead>Payment</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {activeTrip?.stops.map((st) => (
                <TableRow key={st.id}>
                  <TableCell className="font-medium">{st.customerName}</TableCell>
                  <TableCell className="text-xs">
                    {Object.entries(st.deliveredFull)
                      .filter(([, q]) => q > 0)
                      .map(([pid, q]) => `${products.find((p) => p.id === pid)?.name}: ${q}`)
                      .join(', ') || '-'}
                  </TableCell>
                  <TableCell className="text-xs">
                    {Object.entries(st.pickedUpEmpty)
                      .filter(([, q]) => q > 0)
                      .map(([pid, q]) => `${products.find((p) => p.id === pid)?.name}: ${q}`)
                      .join(', ') || '-'}
                  </TableCell>
                  <TableCell className="text-xs">{st.customerSignature}</TableCell>
                  <TableCell className="text-xs">
                    <Badge variant="outline">{st.paymentMethod.toUpperCase()}</Badge>{' '}
                    {st.paymentAmount > 0 && formatCurrency(st.paymentAmount, settings.currencySymbol)}
                    {st.paymentRef && (
                      <div className="text-[10px] text-muted-foreground">Ref: {st.paymentRef}</div>
                    )}
                  </TableCell>
                </TableRow>
              ))}
              {(!activeTrip || activeTrip.stops.length === 0) && (
                <TableRow>
                  <TableCell colSpan={5} className="text-center text-muted-foreground py-6">
                    No delivery stops recorded yet. Click Add Delivery Stop to log a customer drop-off.
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      {/* End-of-Day Truck Reconciliation */}
      {activeTrip && (
        <Card>
          <CardHeader className="pb-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <CardTitle className="text-base flex items-center gap-2">
                  <ClipboardCheck className="h-4 w-4 text-primary" />
                  End-of-Day Truck Check &amp; Reconciliation
                </CardTitle>
                <CardDescription>
                  Loaded Full - Delivered Full = Expected Full Left · Picked-Up Empty = Expected
                  Empty Returned
                </CardDescription>
              </div>
              {activeTrip.status !== 'reconciled' && canReconcile && (
                <Button onClick={handleReconcile}>Finalize &amp; Check In Truck</Button>
              )}
            </div>
          </CardHeader>
          <CardContent>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Product</TableHead>
                  <TableHead className="text-right">Loaded Full</TableHead>
                  <TableHead className="text-right">Delivered Full</TableHead>
                  <TableHead className="text-right">Expected Full Left</TableHead>
                  <TableHead className="text-right">Actual Full Returned</TableHead>
                  <TableHead className="text-right">Full Variance</TableHead>
                  <TableHead className="text-right">Picked-Up Empty</TableHead>
                  <TableHead className="text-right">Actual Empty Returned</TableHead>
                  <TableHead className="text-right">Empty Variance</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {reconciliationRows.map((row) => {
                  const actualFull =
                    activeTrip.status === 'reconciled'
                      ? row.actualFullReturned
                      : (retFull[row.productId] ?? row.expectedFullLeft);
                  const actualEmpty =
                    activeTrip.status === 'reconciled'
                      ? row.actualEmptyReturned
                      : (retEmpty[row.productId] ?? row.pickedUpEmpty);
                  const fVar = actualFull - row.expectedFullLeft;
                  const eVar = actualEmpty - row.pickedUpEmpty;

                  return (
                    <TableRow key={row.productId}>
                      <TableCell className="font-medium">{row.productName}</TableCell>
                      <TableCell className="text-right">{row.loadedFull}</TableCell>
                      <TableCell className="text-right">{row.deliveredFull}</TableCell>
                      <TableCell className="text-right font-semibold">{row.expectedFullLeft}</TableCell>
                      <TableCell className="text-right">
                        {activeTrip.status === 'reconciled' ? (
                          actualFull
                        ) : (
                          <Input
                            type="number"
                            min={0}
                            value={actualFull}
                            onChange={(e) =>
                              setRetFull((prev) => ({
                                ...prev,
                                [row.productId]: Math.max(0, Number(e.target.value) || 0),
                              }))
                            }
                            className="h-8 w-20 ml-auto text-right"
                          />
                        )}
                      </TableCell>
                      <TableCell className="text-right">
                        <Badge variant={fVar === 0 ? 'success' : 'destructive'}>
                          {fVar === 0 ? 'Balanced' : fVar > 0 ? `+${fVar} Over` : `${fVar} Short`}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-right font-semibold">{row.pickedUpEmpty}</TableCell>
                      <TableCell className="text-right">
                        {activeTrip.status === 'reconciled' ? (
                          actualEmpty
                        ) : (
                          <Input
                            type="number"
                            min={0}
                            value={actualEmpty}
                            onChange={(e) =>
                              setRetEmpty((prev) => ({
                                ...prev,
                                [row.productId]: Math.max(0, Number(e.target.value) || 0),
                              }))
                            }
                            className="h-8 w-20 ml-auto text-right"
                          />
                        )}
                      </TableCell>
                      <TableCell className="text-right">
                        <Badge variant={eVar === 0 ? 'success' : 'destructive'}>
                          {eVar === 0 ? 'Balanced' : eVar > 0 ? `+${eVar} Over` : `${eVar} Short`}
                        </Badge>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      )}

      {/* Modal 1: Add Morning Truck Load */}
      <Dialog
        open={showLoadModal}
        onOpenChange={setShowLoadModal}
        title="Morning Truck Load Count"
        description="Enter full tanks loaded onto the truck. Deducts warehouse Full Stock automatically."
      >
        <form onSubmit={handleCreateTrip} className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="text-xs font-medium block mb-1">Driver</label>
              <Select value={driverId} onChange={(e) => setDriverId(e.target.value)}>
                {drivers.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name}
                  </option>
                ))}
              </Select>
            </div>
            <div>
              <label className="text-xs font-medium block mb-1">Truck Plate</label>
              <Input value={truckPlate} onChange={(e) => setTruckPlate(e.target.value)} required />
            </div>
          </div>

          <div className="space-y-2 border-t pt-3">
            {cylinderProducts.map((p) => (
              <div key={p.id} className="flex items-center justify-between gap-2 text-sm">
                <div>
                  <div className="font-medium">{p.name}</div>
                  <div className="text-[11px] text-muted-foreground">
                    Avail Full: {p.currentFullQty} / {p.maxFullCapacity}
                  </div>
                </div>
                <Input
                  type="number"
                  min={0}
                  max={p.currentFullQty}
                  value={loadCounts[p.id] ?? 0}
                  onChange={(e) =>
                    setLoadCounts((prev) => ({
                      ...prev,
                      [p.id]: Math.max(0, Number(e.target.value) || 0),
                    }))
                  }
                  className="w-20 text-center"
                />
              </div>
            ))}
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => setShowLoadModal(false)}>
              Cancel
            </Button>
            <Button type="submit">Dispatch Load Sheet</Button>
          </div>
        </form>
      </Dialog>

      {/* Modal 2: Record Delivery Stop */}
      <Dialog
        open={showStopModal}
        onOpenChange={setShowStopModal}
        title="Record Delivery Stop & Empty Pickup"
        description="Log full tanks delivered, empty tanks picked up, customer signature, and payment proof."
        className="max-w-xl"
      >
        {activeTrip && (
          <form onSubmit={handleRecordStop} className="space-y-4">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="text-xs font-medium block mb-1">Hospital / Company</label>
                <Select
                  value={stopCustomerId}
                  onChange={(e) => setStopCustomerId(e.target.value)}
                >
                  {b2bCustomers.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </Select>
              </div>
              <div>
                <label className="text-xs font-medium block mb-1">Customer Signature / Name</label>
                <Input
                  placeholder="e.g., Signed: Engr. L. Velasco"
                  value={signature}
                  onChange={(e) => setSignature(e.target.value)}
                  required
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {Object.keys(activeTrip.loadedFull).map((pid) => {
                const prod = products.find((p) => p.id === pid);
                return (
                  <div key={pid} className="rounded-lg bg-muted/40 border border-border p-2.5 space-y-1.5">
                    <div className="text-xs font-semibold">{prod?.name ?? pid}</div>
                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label className="text-[10px] text-muted-foreground block">
                          Full Delivered
                        </label>
                        <Input
                          type="number"
                          min={0}
                          value={stopDelivered[pid] ?? 0}
                          onChange={(e) =>
                            setStopDelivered((prev) => ({
                              ...prev,
                              [pid]: Math.max(0, Number(e.target.value) || 0),
                            }))
                          }
                          className="h-8"
                        />
                      </div>
                      <div>
                        <label className="text-[10px] text-muted-foreground block">
                          Empty Picked Up
                        </label>
                        <Input
                          type="number"
                          min={0}
                          value={stopEmptyPicked[pid] ?? 0}
                          onChange={(e) =>
                            setStopEmptyPicked((prev) => ({
                              ...prev,
                              [pid]: Math.max(0, Number(e.target.value) || 0),
                            }))
                          }
                          className="h-8"
                        />
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div>
                <label className="text-xs font-medium block mb-1">Payment Type</label>
                <Select
                  value={stopPayMethod}
                  onChange={(e) => setStopPayMethod(e.target.value as PaymentMethod)}
                >
                  <option value="credit">B2B Credit (Net 15/30)</option>
                  <option value="cod">COD (Proof Required)</option>
                  <option value="bank_transfer">Bank Transfer (Ref Required)</option>
                  <option value="e_wallet">E-Wallet (Ref Required)</option>
                </Select>
              </div>
              <div>
                <label className="text-xs font-medium block mb-1">
                  Amount ({settings.currencySymbol})
                </label>
                <Input
                  type="number"
                  min={0}
                  value={stopPayAmount || ''}
                  onChange={(e) => setStopPayAmount(Number(e.target.value) || 0)}
                />
              </div>
              <div>
                <label className="text-xs font-medium block mb-1">Payment Proof / Ref No.</label>
                <Input
                  placeholder="Receipt / Transfer Ref"
                  value={stopPayRef}
                  onChange={(e) => setStopPayRef(e.target.value)}
                />
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="outline" onClick={() => setShowStopModal(false)}>
                Cancel
              </Button>
              <Button type="submit">Save Delivery Stop</Button>
            </div>
          </form>
        )}
      </Dialog>
    </div>
  );
}
