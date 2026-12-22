import * as React from 'react';
import { AlertTriangle, CheckCircle2, ClipboardCheck, MapPin, Plus, Truck } from 'lucide-react';
import type { DeliveryTrip, PaymentMethod } from '@/types/pos';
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
import { TruckGpsMap } from './TruckGpsMap';

export function DeliveryPage() {
  const {
    deliveries,
    trucks,
    gpsLocations,
    products,
    customers,
    settings,
    currentUser,
    dispatchDeliveryTrip,
    recordDeliveryStop,
    reconcileTrip,
    updateDeliveryStatus,
    simulateTruckGpsMove,
    setTruckGpsStaleDemo,
  } = usePosStore();

  const cylinderProducts = products.filter(
    (p) => p.status === 'active' && p.trackCylinderSpace && p.maxFullCapacity > 0
  );
  const b2bCustomers = customers.filter((c) => c.type !== 'walk_in');

  const [selectedTripId, setSelectedTripId] = React.useState(deliveries[0]?.id ?? '');
  const [selectedTruckId, setSelectedTruckId] = React.useState(trucks[0]?.id ?? 'trk_1');
  const activeTrip = deliveries.find((t) => t.id === selectedTripId) ?? deliveries[0];
  const primaryTruck = trucks.find((t) => t.id === selectedTruckId) ?? trucks[0];
  const truckGpsHistory = gpsLocations.filter((g) => g.truckId === primaryTruck?.id);

  // Modals
  const [showDispatchModal, setShowDispatchModal] = React.useState(false);
  const [showStopModal, setShowStopModal] = React.useState(false);

  // Dispatch Form (Owner)
  const [truckId, setTruckId] = React.useState(primaryTruck?.id ?? 'trk_1');
  const [destinationName, setDestinationName] = React.useState('St. Jude Regional Medical Center');
  const [loadCounts, setLoadCounts] = React.useState<Record<string, number>>({});

  // Delivery Stop Form (Owner or Staff Manager)
  const [stopCustomerId, setStopCustomerId] = React.useState(b2bCustomers[0]?.id ?? 'c_hosp_1');
  const [stopDelivered, setStopDelivered] = React.useState<Record<string, number>>({});
  const [stopEmptyPicked, setStopEmptyPicked] = React.useState<Record<string, number>>({});
  const [signature, setSignature] = React.useState('');
  const [proofPhotoName, setProofPhotoName] = React.useState('');
  const [stopPayMethod, setStopPayMethod] = React.useState<PaymentMethod>('credit');
  const [stopPayAmount, setStopPayAmount] = React.useState(0);
  const [stopPayRef, setStopPayRef] = React.useState('');

  // Afternoon Reconciliation
  const [retFull, setRetFull] = React.useState<Record<string, number>>({});
  const [retEmpty, setRetEmpty] = React.useState<Record<string, number>>({});
  const [notice, setNotice] = React.useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const canDispatch = currentUser ? canRolePerform(currentUser.role, 'delivery:dispatch') : false;
  const canRecordStop = currentUser ? canRolePerform(currentUser.role, 'delivery:record_counts') : false;
  const canReconcile = currentUser ? canRolePerform(currentUser.role, 'delivery:reconcile') : false;
  const canViewGps = currentUser ? canRolePerform(currentUser.role, 'gps:view_map') : false;

  const [reviewOpen, setReviewOpen] = React.useState(false);
  const tripOpen = activeTrip && !['completed', 'reconciled', 'cancelled'].includes(activeTrip.status);
  const finalized = activeTrip?.status === 'reconciled';
  const reconciliationRows = activeTrip ? reconcileDeliveryTrip(activeTrip, products) : [];

  const countsReady = reconciliationRows.length > 0 && reconciliationRows.every(({ productId }) =>
    [retFull[productId], retEmpty[productId]].every((count) => Number.isSafeInteger(count) && count >= 0)
  );

  const selectTrip = (id: string) => {
    setSelectedTripId(id);
    setRetFull({});
    setRetEmpty({});
    setReviewOpen(false);
  };

  const handleDispatchTrip = (e: React.FormEvent) => {
    e.preventDefault();
    const res = dispatchDeliveryTrip({
      truckId,
      destinationName,
      destinationLat: 14.624 + (Math.random() - 0.5) * 0.04,
      destinationLng: 121.052 + (Math.random() - 0.5) * 0.04,
      loadedFull: loadCounts,
    });
    if (!res.ok) {
      setNotice({ type: 'error', text: res.error ?? 'Could not dispatch trip' });
    } else {
      setNotice({ type: 'success', text: `Dispatched delivery trip to ${destinationName}.` });
      setLoadCounts({});
      setShowDispatchModal(false);
      if (res.data) selectTrip(res.data.id);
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
      proofPhotoName: proofPhotoName || undefined,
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
      setProofPhotoName('');
      setStopPayAmount(0);
      setStopPayRef('');
      setShowStopModal(false);
    }
  };

  const handleReconcile = () => {
    if (!activeTrip) return;
    const res = reconcileTrip(activeTrip.id, retFull, retEmpty);
    setReviewOpen(false);
    if (!res.ok) {
      setNotice({ type: 'error', text: res.error ?? 'Reconciliation failed' });
    } else {
      setNotice({
        type: 'success',
        text: `Trip ${activeTrip.truckPlate} reconciled. Inventory updated.`,
      });
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-[22px] font-semibold tracking-tight">
            {canViewGps ? 'Truck GPS & Deliveries' : 'Truck Delivery Sheet'}
          </h1>
          <p className="text-xs text-muted-foreground mt-0.5">
            {canViewGps
              ? 'Monitor real-time truck GPS location, dispatch deliveries, and reconcile full and empty tank returns.'
              : 'Record delivery drop-offs, empty cylinder pickups, and customer signatures from the truck sheet.'}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {canDispatch && (
            <Button variant="outline" size="sm" onClick={() => setShowDispatchModal(true)}>
              <Truck className="h-4 w-4" />
              Dispatch Truck
            </Button>
          )}
          {tripOpen && canRecordStop && (
            <Button size="sm" onClick={() => setShowStopModal(true)}>
              <Plus className="h-4 w-4" />
              Record Delivery Stop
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

      {/* Owner Live GPS Map Card (Multi-Truck Fleet Selector + Location History) */}
      {canViewGps && primaryTruck && (
        <Card>
          <CardHeader className="pb-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <CardTitle className="text-base flex items-center gap-2">
                  <MapPin className="h-4 w-4 text-primary" />
                  Live Truck GPS Map ({primaryTruck.plateNumber} · Tracker {primaryTruck.trackerId})
                </CardTitle>
                <CardDescription>
                  Multi-truck real-time GPS monitor with route history.
                </CardDescription>
              </div>
              <Select
                aria-label="Select truck to track"
                value={selectedTruckId}
                onChange={(e) => setSelectedTruckId(e.target.value)}
                className="h-9 w-64 text-xs font-medium"
              >
                {trucks.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.plateNumber} · {t.label}
                  </option>
                ))}
              </Select>
            </div>
          </CardHeader>
          <CardContent className="space-y-4">
            <TruckGpsMap
              truck={primaryTruck}
              gpsHistory={truckGpsHistory}
              activeTrip={
                tripOpen && activeTrip.truckId === primaryTruck.id
                  ? activeTrip
                  : undefined
              }
              onSimulateMove={() => simulateTruckGpsMove(primaryTruck.id)}
              onSimulateStale={(mins) => setTruckGpsStaleDemo(primaryTruck.id, mins)}
            />
            {truckGpsHistory.length > 0 && (
              <div className="rounded-xl border border-border bg-muted/20 p-3 space-y-1.5">
                <div className="text-xs font-semibold text-foreground">
                  Recent Location History ({truckGpsHistory.length} pings)
                </div>
                <div className="divide-y divide-border/60 text-xs">
                  {[...truckGpsHistory].reverse().slice(0, 4).map((g) => (
                    <div key={g.id} className="flex flex-wrap items-center justify-between gap-2 py-1.5">
                      <span className="font-medium text-foreground">{g.headingLabel}</span>
                      <span className="text-muted-foreground tabular-nums">
                        {g.lat.toFixed(4)}, {g.lng.toFixed(4)} · {g.speedKph} km/h ·{' '}
                        {new Date(g.timestamp).toLocaleTimeString()}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {/* Trip Selector & Status Lifecycle */}
      <div className="flex flex-wrap items-center gap-2.5">
        <span className="text-sm font-medium text-muted-foreground">Trip Sheet:</span>
        <Select
          value={activeTrip?.id ?? ''}
          onChange={(e) => {
            selectTrip(e.target.value);
            setNotice(null);
          }}
          className="w-full sm:w-80"
          aria-label="Select delivery trip"
        >
          {deliveries.map((t) => (
            <option key={t.id} value={t.id}>
              {t.date} · {t.truckPlate} → {t.destinationName} [{t.status.toUpperCase()}]
            </option>
          ))}
        </Select>
        {activeTrip && (
          <Select
            aria-label="Delivery trip status"
            value={activeTrip.status}
            disabled={finalized}
            onChange={(e) => {
              const status = e.target.value as DeliveryTrip['status'];
              const result = updateDeliveryStatus(activeTrip.id, status);
              if (!result.ok) {
                setNotice({ type: 'error', text: result.error ?? 'Could not update trip.' });
                return;
              }
              setNotice({
                type: 'success',
                text: status === 'completed'
                  ? 'Trip completed. Return counts still need review.'
                  : `Trip status updated to ${status.replace('_', ' ')}.`,
              });
            }}
            className="h-9 w-44 text-xs font-medium"
          >
            <option value="pending">Pending</option>
            <option value="dispatched">Dispatched</option>
            <option value="in_transit">Ongoing (In Transit)</option>
            <option value="completed">Completed</option>
            {finalized && <option value="reconciled">Reconciled</option>}
            <option value="cancelled">Cancelled</option>
          </Select>
        )}
      </div>

      {/* Delivery Stops Table */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base">Delivery Stops &amp; Empty Pickups</CardTitle>
          <CardDescription>
            Staff Manager enters driver delivery sheet outcomes; no separate driver login is needed.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Customer</TableHead>
                <TableHead>Delivered Full</TableHead>
                <TableHead>Picked-Up Empty</TableHead>
                <TableHead>Signature / Proof</TableHead>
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
                  </TableCell>
                </TableRow>
              ))}
              {(!activeTrip || activeTrip.stops.length === 0) && (
                <TableRow>
                  <TableCell colSpan={5} className="text-center text-xs text-muted-foreground py-6">
                    No delivery stops recorded yet for this trip.
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      {/* Reconciliation Table */}
      {activeTrip && (
        <Card>
          <CardHeader className="pb-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <CardTitle className="text-base flex items-center gap-2">
                  <ClipboardCheck className="h-4 w-4 text-primary" />
                  Return Reconciliation Check
                </CardTitle>
                <CardDescription>
                  {finalized
                    ? `Reconciled by ${activeTrip.reconciledBy ?? 'Owner'}.`
                    : 'Enter counted full and empty cylinders for each product, including zero.'}
                </CardDescription>
              </div>
              {!finalized && canReconcile && (
                <Button disabled={!countsReady} onClick={() => setReviewOpen(true)}>Review returns</Button>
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
                  <TableHead className="text-right">Expected Left</TableHead>
                  <TableHead className="text-right">Actual Returned</TableHead>
                  <TableHead className="text-right">Full Variance</TableHead>
                  <TableHead className="text-right">Collected Empty</TableHead>
                  <TableHead className="text-right">Returned Empty</TableHead>
                  <TableHead className="text-right">Empty Variance</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {reconciliationRows.map((row) => {
                  const actualFull = finalized ? row.actualFullReturned : retFull[row.productId];
                  const actualEmpty = finalized ? row.actualEmptyReturned : retEmpty[row.productId];
                  const fVar = actualFull - row.expectedFullLeft;
                  const eVar = actualEmpty - row.pickedUpEmpty;

                  return (
                    <TableRow key={row.productId}>
                      <TableCell className="font-medium">{row.productName}</TableCell>
                      <TableCell className="text-right">{row.loadedFull}</TableCell>
                      <TableCell className="text-right">{row.deliveredFull}</TableCell>
                      <TableCell className="text-right font-semibold">{row.expectedFullLeft}</TableCell>
                      <TableCell className="text-right">
                        {finalized || !canReconcile ? (
                          actualFull ?? '—'
                        ) : (
                          <Input
                            type="number"
                            min={0}
                            aria-label={`Returned full for ${row.productName}`}
                            value={actualFull ?? ''}
                            onChange={(event) => {
                              const count = event.currentTarget.valueAsNumber;
                              const next = { ...retFull };
                              if (Number.isNaN(count)) delete next[row.productId];
                              else next[row.productId] = count;
                              setRetFull(next);
                            }}
                            className="h-8 w-20 ml-auto text-right"
                          />
                        )}
                      </TableCell>
                      <TableCell className="text-right">
                        {actualFull === undefined ? '—' : (
                          <Badge variant={fVar === 0 ? 'success' : 'destructive'}>
                            {fVar === 0 ? 'Balanced' : fVar > 0 ? `+${fVar}` : `${fVar}`}
                          </Badge>
                        )}
                      </TableCell>
                      <TableCell className="text-right font-semibold">{row.pickedUpEmpty}</TableCell>
                      <TableCell className="text-right">
                        {finalized || !canReconcile ? (
                          actualEmpty ?? '—'
                        ) : (
                          <Input
                            type="number"
                            min={0}
                            aria-label={`Returned empty for ${row.productName}`}
                            value={actualEmpty ?? ''}
                            onChange={(event) => {
                              const count = event.currentTarget.valueAsNumber;
                              const next = { ...retEmpty };
                              if (Number.isNaN(count)) delete next[row.productId];
                              else next[row.productId] = count;
                              setRetEmpty(next);
                            }}
                            className="h-8 w-20 ml-auto text-right"
                          />
                        )}
                      </TableCell>
                      <TableCell className="text-right">
                        {actualEmpty === undefined ? '—' : (
                          <Badge variant={eVar === 0 ? 'success' : 'destructive'}>
                            {eVar === 0 ? 'Balanced' : eVar > 0 ? `+${eVar}` : `${eVar}`}
                          </Badge>
                        )}
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      )}

      {/* Owner Dispatch Modal */}
      {activeTrip && (
        <Dialog
          open={reviewOpen}
          onOpenChange={setReviewOpen}
          title={`Review returns · ${activeTrip.truckPlate}`}
          description={`${activeTrip.destinationName} · Confirming updates stock and locks these counts.`}
        >
          <div className="space-y-3">
            {reconciliationRows.map((row) => (
              <div key={row.productId} className="rounded-lg border p-3 text-sm">
                <strong>{row.productName}</strong>
                <p>Loaded {row.loadedFull} · Delivered {row.deliveredFull}</p>
                <p className={retFull[row.productId] !== row.expectedFullLeft ? 'font-semibold text-destructive' : ''}>
                  Full returned {retFull[row.productId]} · Expected {row.expectedFullLeft}
                </p>
                <p className={retEmpty[row.productId] !== row.pickedUpEmpty ? 'font-semibold text-destructive' : ''}>
                  Empty returned {retEmpty[row.productId]} · Collected {row.pickedUpEmpty}
                </p>
              </div>
            ))}
            <div className="flex flex-wrap justify-end gap-2">
              <Button variant="outline" onClick={() => setReviewOpen(false)}>Back</Button>
              <Button disabled={!countsReady} onClick={handleReconcile}>Finalize &amp; Reconcile Returns</Button>
            </div>
          </div>
        </Dialog>
      )}

      <Dialog
        open={showDispatchModal}
        onOpenChange={setShowDispatchModal}
        title="Dispatch Delivery Truck"
        description="Assign destination and full cylinder load counts. Deducts warehouse Full Stock once."
      >
        <form onSubmit={handleDispatchTrip} className="space-y-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="text-xs font-medium block mb-1">Truck</label>
              <Select value={truckId} onChange={(e) => setTruckId(e.target.value)}>
                {trucks.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.plateNumber} ({t.label})
                  </option>
                ))}
              </Select>
            </div>
            <div>
              <label className="text-xs font-medium block mb-1">Primary Destination</label>
              <Input
                value={destinationName}
                onChange={(e) => setDestinationName(e.target.value)}
                required
              />
            </div>
          </div>

          <div className="space-y-2 border-t border-border pt-3">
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
            <Button type="button" variant="outline" onClick={() => setShowDispatchModal(false)}>
              Cancel
            </Button>
            <Button type="submit">Dispatch Truck</Button>
          </div>
        </form>
      </Dialog>

      {/* Record Delivery Stop Modal */}
      <Dialog
        open={showStopModal}
        onOpenChange={setShowStopModal}
        title="Record Delivery Stop & Empty Pickup"
        className="max-w-xl"
      >
        {activeTrip && (
          <form onSubmit={handleRecordStop} className="space-y-4">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="text-xs font-medium block mb-1">Customer</label>
                <Select value={stopCustomerId} onChange={(e) => setStopCustomerId(e.target.value)}>
                  {b2bCustomers.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </Select>
              </div>
              <div>
                <label className="text-xs font-medium block mb-1">Customer Signature / Proof</label>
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
                        <label className="text-[10px] text-muted-foreground block">Full Delivered</label>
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
                        <label className="text-[10px] text-muted-foreground block">Empty Picked Up</label>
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
                <label className="text-xs font-medium block mb-1">Payment</label>
                <Select
                  value={stopPayMethod}
                  onChange={(e) => setStopPayMethod(e.target.value as PaymentMethod)}
                >
                  <option value="credit">B2B Credit</option>
                  <option value="cod">COD</option>
                  <option value="bank_transfer">Bank Transfer</option>
                  <option value="e_wallet">E-Wallet</option>
                </Select>
              </div>
              <div>
                <label className="text-xs font-medium block mb-1">Amount ({settings.currencySymbol})</label>
                <Input
                  type="number"
                  min={0}
                  value={stopPayAmount || ''}
                  onChange={(e) => setStopPayAmount(Number(e.target.value) || 0)}
                />
              </div>
              <div>
                <label className="text-xs font-medium block mb-1">Ref / Proof No.</label>
                <Input
                  placeholder="Receipt / Ref"
                  value={stopPayRef}
                  onChange={(e) => setStopPayRef(e.target.value)}
                />
              </div>
            </div>

            <div>
              <label className="text-xs font-medium block mb-1">
                Delivery Confirmation Photo (optional)
              </label>
              <input
                type="file"
                accept="image/*"
                onChange={(e) => setProofPhotoName(e.target.files?.[0]?.name ?? '')}
                className="block w-full text-xs text-muted-foreground file:mr-3 file:rounded-lg file:border file:border-border file:bg-muted/60 file:px-3 file:py-1.5 file:text-xs file:font-medium"
              />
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
