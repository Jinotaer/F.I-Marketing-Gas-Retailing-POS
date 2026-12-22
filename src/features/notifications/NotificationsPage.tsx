import * as React from 'react';
import { Bell, CheckCheck, Send } from 'lucide-react';
import { usePosStore } from '@/store/usePosStore';
import { canRolePerform } from '@/lib/domain';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input, Textarea } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Dialog } from '@/components/ui/dialog';

export function NotificationsPage() {
  const {
    notifications,
    currentUser,
    sendOwnerNotice,
    markNotificationRead,
    markAllNotificationsRead,
  } = usePosStore();

  const [showSendModal, setShowSendModal] = React.useState(false);
  const [title, setTitle] = React.useState('');
  const [message, setMessage] = React.useState('');

  if (!currentUser) return null;

  const canSend = canRolePerform(currentUser.role, 'notifications:send_staff');
  const myNotifs = notifications.filter(
    (n) => n.recipientRole === currentUser.role || n.recipientRole === 'all'
  );
  const sentByOwner = canSend
    ? notifications.filter((n) => n.senderRole === 'owner' && n.recipientRole === 'staff_manager')
    : [];

  const handleSend = (e: React.FormEvent) => {
    e.preventDefault();
    const res = sendOwnerNotice(title, message);
    if (res.ok) {
      setTitle('');
      setMessage('');
      setShowSendModal(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-[22px] font-semibold tracking-tight">
            {canSend ? 'Notifications & Staff Notices' : 'Owner Notices'}
          </h1>
          <p className="text-xs text-muted-foreground mt-0.5">
            {canSend
              ? 'Automatic sales, stock, and adjustment alerts from Staff POS, plus outgoing announcements to Staff.'
              : 'Read operational announcements, delivery priorities, and stock approval updates from the Owner.'}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="outline" size="sm" onClick={markAllNotificationsRead}>
            <CheckCheck className="h-4 w-4" />
            Mark All Read
          </Button>
          {canSend && (
            <Button size="sm" onClick={() => setShowSendModal(true)}>
              <Send className="h-4 w-4" />
              Send Notice to Staff
            </Button>
          )}
        </div>
      </div>

      {/* Inbox */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base flex items-center gap-2">
            <Bell className="h-4 w-4 text-primary" />
            Inbox ({myNotifs.filter((n) => !n.read).length} Unread)
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-2.5">
          {myNotifs.map((n) => (
            <div
              key={n.id}
              onClick={() => markNotificationRead(n.id)}
              className={`cursor-pointer rounded-xl border p-4 transition-colors ${
                n.read
                  ? 'border-border bg-card'
                  : 'border-primary/40 bg-accent/40'
              }`}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  {!n.read && <span className="h-2 w-2 rounded-full bg-primary" />}
                  <span className="font-semibold text-sm">{n.title}</span>
                  <Badge variant="outline" className="text-[10px] capitalize">
                    {n.type.replace('_', ' ')}
                  </Badge>
                </div>
                <span className="text-xs text-muted-foreground">
                  {new Date(n.timestamp).toLocaleString()}
                </span>
              </div>
              <p className="text-xs text-muted-foreground mt-1.5">{n.message}</p>
              <div className="text-[11px] text-muted-foreground mt-2">From: {n.senderName}</div>
            </div>
          ))}
          {myNotifs.length === 0 && (
            <div className="rounded-xl border border-dashed border-border py-10 text-center text-xs text-muted-foreground">
              No notifications yet.
            </div>
          )}
        </CardContent>
      </Card>

      {/* Owner Sent History */}
      {canSend && sentByOwner.length > 0 && (
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-base">Sent to Staff POS</CardTitle>
            <CardDescription>Track whether the Staff Manager has read your announcements.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-2">
            {sentByOwner.map((n) => (
              <div
                key={n.id}
                className="flex items-center justify-between gap-3 rounded-lg border border-border px-3.5 py-2.5 text-xs"
              >
                <div>
                  <div className="font-semibold text-sm">{n.title}</div>
                  <div className="text-muted-foreground">{n.message}</div>
                </div>
                <Badge variant={n.read ? 'success' : 'warning'}>
                  {n.read ? 'Read by Staff' : 'Unread'}
                </Badge>
              </div>
            ))}
          </CardContent>
        </Card>
      )}

      {/* Send Notice Modal */}
      <Dialog
        open={showSendModal}
        onOpenChange={setShowSendModal}
        title="Send Notice to Staff POS"
        description="Appears immediately in the Staff Manager's Notices inbox."
      >
        <form onSubmit={handleSend} className="space-y-3">
          <div>
            <label className="text-xs font-medium block mb-1">Notice Title</label>
            <Input
              placeholder="e.g., Priority Hospital Delivery"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              required
            />
          </div>
          <div>
            <label className="text-xs font-medium block mb-1">Message / Instructions</label>
            <Textarea
              placeholder="Write instructions or follow-up reminders for the Staff Manager..."
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              required
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => setShowSendModal(false)}>
              Cancel
            </Button>
            <Button type="submit">
              <Send className="h-4 w-4" />
              Send Notice
            </Button>
          </div>
        </form>
      </Dialog>
    </div>
  );
}
