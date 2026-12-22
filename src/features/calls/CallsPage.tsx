import * as React from 'react';
import { CheckCircle2, Phone, PhoneCall, PhoneIncoming, PhoneMissed, Plus } from 'lucide-react';
import type { CallLog } from '@/types/pos';
import { usePosStore } from '@/store/usePosStore';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input, Select, Textarea } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Dialog } from '@/components/ui/dialog';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';

export function CallsPage() {
  const { callLogs, customers, logCall, updateCallStatus } = usePosStore();

  const [filter, setFilter] = React.useState<'all' | CallLog['status']>('all');
  const [showLogModal, setShowLogModal] = React.useState(false);

  const [callerName, setCallerName] = React.useState('');
  const [phone, setPhone] = React.useState('');
  const [customerId, setCustomerId] = React.useState('');
  const [status, setStatus] = React.useState<CallLog['status']>('answered');
  const [requestedItems, setRequestedItems] = React.useState('');
  const [notes, setNotes] = React.useState('');

  const filtered = callLogs.filter((c) => (filter === 'all' ? true : c.status === filter));
  const missedCount = callLogs.filter((c) => c.status === 'missed').length;
  const followUpCount = callLogs.filter((c) => c.status === 'follow_up').length;

  const handleCreateCall = (e: React.FormEvent) => {
    e.preventDefault();
    const res = logCall({
      callerName: callerName.trim(),
      phone: phone.trim(),
      customerId: customerId || undefined,
      direction: 'incoming',
      status,
      requestedItems: requestedItems.trim() || 'General inquiry',
      notes: notes.trim(),
    });
    if (res.ok) {
      setCallerName('');
      setPhone('');
      setCustomerId('');
      setRequestedItems('');
      setNotes('');
      setShowLogModal(false);
    }
  };

  const simulateIncoming = () => {
    logCall({
      callerName: 'St. Jude Regional Medical Center',
      phone: '0917-555-0142',
      customerId: 'c_hosp_1',
      direction: 'incoming',
      status: 'follow_up',
      requestedItems: '6x Medical Oxygen 50L urgent refill',
      notes: 'Simulated incoming business call via telephony bridge.',
    });
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-[22px] font-semibold tracking-tight">Customer Calls &amp; Inquiries</h1>
          <p className="text-xs text-muted-foreground mt-0.5">
            Shared call log between Owner Web Dashboard and Staff POS. Track missed calls, inquiries, and follow-ups.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="outline" size="sm" onClick={simulateIncoming}>
            <PhoneIncoming className="h-4 w-4" />
            Simulate Call
          </Button>
          <Button size="sm" onClick={() => setShowLogModal(true)}>
            <Plus className="h-4 w-4" />
            Log Call
          </Button>
        </div>
      </div>

      {/* Summary Strip */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Total Logged Calls</CardDescription>
            <CardTitle className="text-xl">{callLogs.length}</CardTitle>
          </CardHeader>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Missed Calls (Needs Callback)</CardDescription>
            <CardTitle className={`text-xl ${missedCount > 0 ? 'text-destructive' : ''}`}>
              {missedCount}
            </CardTitle>
          </CardHeader>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Open Follow-Ups</CardDescription>
            <CardTitle className="text-xl text-amber-600 dark:text-amber-400">
              {followUpCount}
            </CardTitle>
          </CardHeader>
        </Card>
      </div>

      {/* Shared Call Log Table */}
      <Card>
        <CardHeader className="pb-3">
          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                ['all', 'All Calls'],
                ['missed', 'Missed'],
                ['follow_up', 'Follow-Up'],
                ['answered', 'Answered'],
                ['converted', 'Converted to Order'],
              ] as Array<['all' | CallLog['status'], string]>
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
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Time</TableHead>
                <TableHead>Caller &amp; Phone</TableHead>
                <TableHead>Requested Items &amp; Notes</TableHead>
                <TableHead>Handled By</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filtered.map((c) => (
                <TableRow key={c.id}>
                  <TableCell className="text-xs text-muted-foreground whitespace-nowrap">
                    {new Date(c.timestamp).toLocaleString()}
                  </TableCell>
                  <TableCell>
                    <div className="font-medium text-sm">{c.callerName}</div>
                    <a
                      href={`tel:${c.phone}`}
                      className="inline-flex items-center gap-1 text-xs text-primary hover:underline"
                    >
                      <PhoneCall className="h-3 w-3" />
                      {c.phone}
                    </a>
                  </TableCell>
                  <TableCell className="text-xs max-w-sm">
                    <div className="font-medium text-foreground">{c.requestedItems}</div>
                    {c.notes && <div className="text-muted-foreground mt-0.5">{c.notes}</div>}
                  </TableCell>
                  <TableCell className="text-xs text-muted-foreground">{c.handledBy}</TableCell>
                  <TableCell>
                    <Badge
                      variant={
                        c.status === 'missed'
                          ? 'destructive'
                          : c.status === 'follow_up'
                          ? 'warning'
                          : c.status === 'converted'
                          ? 'success'
                          : 'secondary'
                      }
                    >
                      {c.status === 'missed' && <PhoneMissed className="h-3 w-3" />}
                      {c.status === 'converted' && <CheckCircle2 className="h-3 w-3" />}
                      {c.status.replace('_', ' ')}
                    </Badge>
                  </TableCell>
                  <TableCell className="text-right space-x-1">
                    {c.status !== 'answered' && c.status !== 'converted' && (
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => updateCallStatus(c.id, 'answered')}
                      >
                        Mark Answered
                      </Button>
                    )}
                    {c.status !== 'converted' && (
                      <Button
                        size="sm"
                        onClick={() => updateCallStatus(c.id, 'converted')}
                      >
                        Mark Ordered
                      </Button>
                    )}
                  </TableCell>
                </TableRow>
              ))}
              {filtered.length === 0 && (
                <TableRow>
                  <TableCell colSpan={6} className="text-center text-xs text-muted-foreground py-8">
                    No calls in this category.
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      {/* Log Call Modal */}
      <Dialog
        open={showLogModal}
        onOpenChange={setShowLogModal}
        title="Log Customer Call"
        description="Shared immediately between Owner Web Dashboard and Staff POS."
      >
        <form onSubmit={handleCreateCall} className="space-y-3">
          <div>
            <label className="text-xs font-medium block mb-1">Link Registered Customer (Optional)</label>
            <Select
              value={customerId}
              onChange={(e) => {
                setCustomerId(e.target.value);
                const c = customers.find((x) => x.id === e.target.value);
                if (c) {
                  setCallerName(c.name);
                  setPhone(c.phone);
                }
              }}
            >
              <option value="">Walk-in / New Caller</option>
              {customers
                .filter((c) => c.type !== 'walk_in')
                .map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name} ({c.phone})
                  </option>
                ))}
            </Select>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="text-xs font-medium block mb-1">Caller Name</label>
              <Input value={callerName} onChange={(e) => setCallerName(e.target.value)} required />
            </div>
            <div>
              <label className="text-xs font-medium block mb-1">Phone Number</label>
              <Input value={phone} onChange={(e) => setPhone(e.target.value)} required />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="text-xs font-medium block mb-1">Call Status</label>
              <Select value={status} onChange={(e) => setStatus(e.target.value as CallLog['status'])}>
                <option value="answered">Answered</option>
                <option value="follow_up">Follow-Up Needed</option>
                <option value="missed">Missed Call</option>
              </Select>
            </div>
            <div>
              <label className="text-xs font-medium block mb-1">Requested Gas / Items</label>
              <Input
                placeholder="e.g., 5x Medical O2 50L"
                value={requestedItems}
                onChange={(e) => setRequestedItems(e.target.value)}
              />
            </div>
          </div>
          <div>
            <label className="text-xs font-medium block mb-1">Notes</label>
            <Textarea
              placeholder="Delivery time, special instructions, or callback notes..."
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => setShowLogModal(false)}>
              Cancel
            </Button>
            <Button type="submit">
              <Phone className="h-4 w-4" />
              Save Call Log
            </Button>
          </div>
        </form>
      </Dialog>
    </div>
  );
}
