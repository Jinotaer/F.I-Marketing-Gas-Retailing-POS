import * as React from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  KeyRound,
  Lock,
  RefreshCw,
  ShieldAlert,
} from 'lucide-react';
import { usePosStore } from '@/store/usePosStore';
import { canRolePerform, findReceiptGaps } from '@/lib/domain';
import { formatCurrency, getTodayISO } from '@/lib/utils';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Alert } from '@/components/ui/alert';
import { Dialog } from '@/components/ui/dialog';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';

export function DailyCloseAndAuditPage() {
  const {
    shifts,
    orders,
    dailyLocks,
    users,
    auditLogs,
    settings,
    currentUser,
    openShift,
    closeShift,
    lockDay,
    resetStaffPassword,
    resetDemoData,
  } = usePosStore();

  const today = getTodayISO();
  const openShiftObj = shifts.find((s) => s.status === 'open');
  const isTodayLocked = Boolean(dailyLocks[today]);
  const canLock = currentUser ? canRolePerform(currentUser.role, 'day:lock') : false;
  const canAudit = currentUser ? canRolePerform(currentUser.role, 'audit:view') : false;
  const canManageSettings = currentUser ? canRolePerform(currentUser.role, 'settings:manage') : false;

  const [showShiftModal, setShowShiftModal] = React.useState(false);
  const [showLockModal, setShowLockModal] = React.useState(false);
  const [showResetModal, setShowResetModal] = React.useState(false);

  const [openingFloat, setOpeningFloat] = React.useState(5000);
  const [actualCash, setActualCash] = React.useState(openShiftObj?.expectedCash ?? 5000);
  const [bankDeposit, setBankDeposit] = React.useState(0);
  const [lockNotes, setLockNotes] = React.useState('');
  const [newStaffPass, setNewStaffPass] = React.useState('');
  const [notice, setNotice] = React.useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const receiptGaps = findReceiptGaps(orders);
  const staffAccount = users.find((u) => u.role === 'staff_manager');

  const handleOpenShift = (e: React.FormEvent) => {
    e.preventDefault();
    const res = openShift(openingFloat);
    setNotice(
      res.ok
        ? { type: 'success', text: 'Shift opened successfully.' }
        : { type: 'error', text: res.error ?? 'Could not open shift' }
    );
    if (res.ok) setShowShiftModal(false);
  };

  const handleCloseShift = (e: React.FormEvent) => {
    e.preventDefault();
    if (!openShiftObj) return;
    const res = closeShift(openShiftObj.id, actualCash, bankDeposit);
    setNotice(
      res.ok
        ? { type: 'success', text: 'Shift closed and cash variance logged.' }
        : { type: 'error', text: res.error ?? 'Could not close shift' }
    );
    if (res.ok) setShowShiftModal(false);
  };

  const handleLockDay = (e: React.FormEvent) => {
    e.preventDefault();
    const res = lockDay(today, lockNotes);
    setNotice(
      res.ok
        ? { type: 'success', text: `Daily records for ${today} are now permanently LOCKED.` }
        : { type: 'error', text: res.error ?? 'Could not lock day' }
    );
    if (res.ok) {
      setLockNotes('');
      setShowLockModal(false);
    }
  };

  const handleResetStaffPass = (e: React.FormEvent) => {
    e.preventDefault();
    const res = resetStaffPassword(newStaffPass);
    setNotice(
      res.ok
        ? { type: 'success', text: 'Staff Manager password updated.' }
        : { type: 'error', text: res.error ?? 'Could not update password' }
    );
    if (res.ok) {
      setNewStaffPass('');
      setShowResetModal(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-[22px] font-semibold tracking-tight">
            {canAudit ? 'Daily Close, Credentials & Audit' : 'Shift Cash Reconciliation'}
          </h1>
          <p className="text-xs text-muted-foreground mt-0.5">
            {canAudit
              ? 'Reconcile cash shifts, lock daily records, manage Staff Manager credentials, and inspect the audit trail.'
              : 'Open or close your POS shift and record actual counted cash drawer totals.'}
          </p>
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

      {canAudit && (
        receiptGaps.length > 0 ? (
          <Alert variant="destructive">
            <ShieldAlert className="h-4 w-4 mt-0.5 shrink-0" />
            <div>
              <strong>Sequential Receipt Gap Alert!</strong> Missing receipt number(s):{' '}
              {receiptGaps.map((n) => `#${n}`).join(', ')}.
            </div>
          </Alert>
        ) : (
          <Alert variant="success">
            <CheckCircle2 className="h-4 w-4 mt-0.5 shrink-0" />
            <div>
              <strong>Sequential Receipt Integrity Verified:</strong> Zero skipped receipt numbers across{' '}
              {orders.length} receipts.
            </div>
          </Alert>
        )
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Cash Shift Card */}
        <Card className={canLock ? 'lg:col-span-6' : 'lg:col-span-12'}>
          <CardHeader className="pb-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <CardTitle className="text-base">Cash Shift &amp; Bank Deposit</CardTitle>
                <CardDescription>
                  Track opening float, expected drawer cash, actual count, and deposits.
                </CardDescription>
              </div>
              <Button
                size="sm"
                onClick={() => {
                  setActualCash(openShiftObj?.expectedCash ?? 5000);
                  setShowShiftModal(true);
                }}
              >
                {openShiftObj ? 'Close Shift' : 'Open Shift'}
              </Button>
            </div>
          </CardHeader>
          <CardContent>
            {openShiftObj ? (
              <div className="grid grid-cols-2 gap-3 rounded-xl bg-muted/40 border border-border p-3.5 text-sm">
                <div>
                  <div className="text-xs text-muted-foreground">Opening Float</div>
                  <div className="text-lg font-bold mt-0.5">
                    {formatCurrency(openShiftObj.openingFloat, settings.currencySymbol)}
                  </div>
                </div>
                <div>
                  <div className="text-xs text-muted-foreground">Expected Cash in Drawer</div>
                  <div className="text-lg font-bold text-primary mt-0.5">
                    {formatCurrency(openShiftObj.expectedCash, settings.currencySymbol)}
                  </div>
                </div>
              </div>
            ) : (
              <div className="rounded-xl border border-dashed border-border p-4 text-center text-xs text-muted-foreground">
                No active shift open. Click Open Shift to begin cash tracking.
              </div>
            )}
          </CardContent>
        </Card>

        {/* Owner Daily Lock */}
        {canLock && (
          <Card className="lg:col-span-6">
            <CardHeader className="pb-3">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <CardTitle className="text-base flex items-center gap-2">
                    <Lock className="h-4 w-4 text-primary" />
                    Owner Daily Lock ({today})
                  </CardTitle>
                  <CardDescription>
                    Locked days cannot be silently edited. Fixes require an Owner Void/Refund.
                  </CardDescription>
                </div>
                {!isTodayLocked && (
                  <Button size="sm" variant="destructive" onClick={() => setShowLockModal(true)}>
                    <Lock className="h-3.5 w-3.5" />
                    Lock Day
                  </Button>
                )}
              </div>
            </CardHeader>
            <CardContent className="space-y-3">
              {isTodayLocked && (
                <Alert variant="info">
                  <Lock className="h-4 w-4 mt-0.5 shrink-0" />
                  <div>
                    Today ({today}) was locked by <strong>{dailyLocks[today].lockedBy}</strong>.
                  </div>
                </Alert>
              )}
              <div className="space-y-1.5">
                <div className="text-xs font-semibold text-muted-foreground">Locked History</div>
                {Object.values(dailyLocks).map((lk) => (
                  <div
                    key={lk.date}
                    className="flex items-center justify-between text-xs rounded-lg border border-border px-3 py-2"
                  >
                    <span>
                      <strong>{lk.date}</strong> · Locked by {lk.lockedBy}
                    </span>
                    <span className="font-semibold">
                      Gross {formatCurrency(lk.grossSales, settings.currencySymbol)}
                    </span>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>
        )}
      </div>

      {/* Owner Staff Access & Credential Control */}
      {canManageSettings && staffAccount && (
        <Card>
          <CardHeader className="pb-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <CardTitle className="text-base flex items-center gap-2">
                  <KeyRound className="h-4 w-4 text-primary" />
                  Staff Manager Account Control (2-Account System)
                </CardTitle>
                <CardDescription>
                  Account: <strong>{staffAccount.name}</strong> ({staffAccount.username}) · Status:{' '}
                  {staffAccount.active ? 'Active' : 'Disabled'}
                </CardDescription>
              </div>
              <Button size="sm" variant="outline" onClick={() => setShowResetModal(true)}>
                Reset Staff Password
              </Button>
            </div>
          </CardHeader>
        </Card>
      )}

      {/* Immutable Audit Log */}
      {canAudit && (
        <Card>
          <CardHeader className="pb-3">
            <div className="flex items-center justify-between">
              <div>
                <CardTitle className="text-base">Immutable Audit Trail</CardTitle>
                <CardDescription>Every login, sale, stock approval, notice, and lock is recorded.</CardDescription>
              </div>
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  if (window.confirm('Reset all local demo data back to initial v4.0 seed?')) {
                    resetDemoData();
                  }
                }}
              >
                <RefreshCw className="h-3.5 w-3.5" />
                Reset Demo Data
              </Button>
            </div>
          </CardHeader>
          <CardContent>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Timestamp</TableHead>
                  <TableHead>User</TableHead>
                  <TableHead>Action</TableHead>
                  <TableHead>Details</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {auditLogs.slice(0, 25).map((log) => (
                  <TableRow key={log.id}>
                    <TableCell className="text-xs font-mono text-muted-foreground whitespace-nowrap">
                      {new Date(log.timestamp).toLocaleString()}
                    </TableCell>
                    <TableCell className="text-xs font-medium">
                      {log.userName} <span className="text-muted-foreground">({log.role})</span>
                    </TableCell>
                    <TableCell>
                      <Badge variant="outline" className="font-mono text-[10px]">
                        {log.action}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-xs">{log.details}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      )}

      {/* Modal: Open/Close Shift */}
      <Dialog
        open={showShiftModal}
        onOpenChange={setShowShiftModal}
        title={openShiftObj ? 'Close Active Shift' : 'Open New Shift'}
      >
        {openShiftObj ? (
          <form onSubmit={handleCloseShift} className="space-y-3">
            <div className="rounded-lg border border-border bg-muted/40 p-3 flex justify-between text-sm">
              <span className="text-muted-foreground">Expected Cash</span>
              <span className="font-bold text-primary">
                {formatCurrency(openShiftObj.expectedCash, settings.currencySymbol)}
              </span>
            </div>
            <div>
              <label className="text-xs font-medium block mb-1">Actual Cash Counted</label>
              <Input type="number" value={actualCash} onChange={(e) => setActualCash(Number(e.target.value) || 0)} required />
            </div>
            <div>
              <label className="text-xs font-medium block mb-1">Bank Deposit Logged</label>
              <Input type="number" value={bankDeposit} onChange={(e) => setBankDeposit(Number(e.target.value) || 0)} />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="outline" onClick={() => setShowShiftModal(false)}>Cancel</Button>
              <Button type="submit">Confirm Close Shift</Button>
            </div>
          </form>
        ) : (
          <form onSubmit={handleOpenShift} className="space-y-3">
            <div>
              <label className="text-xs font-medium block mb-1">Opening Cash Float ({settings.currencySymbol})</label>
              <Input type="number" value={openingFloat} onChange={(e) => setOpeningFloat(Number(e.target.value) || 0)} required />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="outline" onClick={() => setShowShiftModal(false)}>Cancel</Button>
              <Button type="submit">Open Shift</Button>
            </div>
          </form>
        )}
      </Dialog>

      {/* Modal: Lock Day */}
      <Dialog open={showLockModal} onOpenChange={setShowLockModal} title={`Lock Daily Records (${today})`}>
        <form onSubmit={handleLockDay} className="space-y-3">
          <div>
            <label className="text-xs font-medium block mb-1">Closing Notes (Optional)</label>
            <Input value={lockNotes} onChange={(e) => setLockNotes(e.target.value)} />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => setShowLockModal(false)}>Cancel</Button>
            <Button type="submit" variant="destructive">Confirm Lock Day</Button>
          </div>
        </form>
      </Dialog>

      {/* Modal: Reset Staff Manager Password */}
      <Dialog open={showResetModal} onOpenChange={setShowResetModal} title="Reset Staff Manager Password">
        <form onSubmit={handleResetStaffPass} className="space-y-3">
          <div>
            <label className="text-xs font-medium block mb-1">New Password (min 6 chars)</label>
            <Input
              type="password"
              value={newStaffPass}
              onChange={(e) => setNewStaffPass(e.target.value)}
              minLength={6}
              required
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => setShowResetModal(false)}>Cancel</Button>
            <Button type="submit">Update Password</Button>
          </div>
        </form>
      </Dialog>
    </div>
  );
}
