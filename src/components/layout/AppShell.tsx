import * as React from 'react';
import {
  BarChart3,
  Bell,
  Building2,
  Cylinder,
  LogOut,
  MapPin,
  Moon,
  PanelLeftClose,
  PanelLeftOpen,
  Phone,
  RefreshCw,
  Search,
  ShieldAlert,
  ShoppingCart,
  Sun,
  TrendingUp,
  Wifi,
  WifiOff,
} from 'lucide-react';
import logoImg from '@/assets/logo.png';
import { usePosStore } from '@/store/usePosStore';
import {
  canRolePerform,
  findReceiptGaps,
  getRoleLabel,
  getSpaceDiagnostics,
  type PermissionAction,
} from '@/lib/domain';
import { cn, getTodayISO } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';

export type NavTab =
  | 'dashboard'
  | 'pos'
  | 'spaces'
  | 'delivery'
  | 'calls'
  | 'b2b'
  | 'notifications'
  | 'forecast'
  | 'security';

interface NavItem {
  id: NavTab;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  permission?: PermissionAction;
}

const OWNER_NAV_ITEMS: NavItem[] = [
  { id: 'dashboard', label: 'Sales Dashboard', icon: BarChart3, permission: 'reports:view_owner' },
  { id: 'spaces', label: 'Full & Empty Spaces', icon: Cylinder, permission: 'spaces:view' },
  { id: 'delivery', label: 'Truck GPS & Deliveries', icon: MapPin, permission: 'delivery:view' },
  { id: 'calls', label: 'Customer Calls', icon: Phone, permission: 'calls:manage' },
  { id: 'b2b', label: 'B2B Billing & Proofs', icon: Building2, permission: 'b2b:view' },
  { id: 'notifications', label: 'Notifications', icon: Bell },
  { id: 'forecast', label: 'Sales Forecast', icon: TrendingUp, permission: 'forecast:view' },
  { id: 'security', label: 'Daily Close & Audit', icon: ShieldAlert, permission: 'shift:open_close' },
];

const STAFF_NAV_ITEMS: NavItem[] = [
  { id: 'pos', label: 'POS Checkout', icon: ShoppingCart },
  { id: 'spaces', label: 'Stock & Requests', icon: Cylinder },
  { id: 'delivery', label: 'Truck Sheet', icon: MapPin },
  { id: 'calls', label: 'Calls', icon: Phone },
  { id: 'notifications', label: 'Notices', icon: Bell },
  { id: 'security', label: 'Shift Close', icon: ShieldAlert },
];

interface AppShellProps {
  activeTab: NavTab;
  onSelectTab: (tab: NavTab) => void;
  children: React.ReactNode;
}

export function AppShell({ activeTab, onSelectTab, children }: AppShellProps) {
  const {
    currentUser,
    logout,
    products,
    payments,
    orders,
    dailyLocks,
    shifts,
    notifications,
    callLogs,
    stockAdjustmentRequests,
    isOnline,
    setOnlineStatus,
    offlineQueue,
    syncOfflineQueue,
    settings,
  } = usePosStore();

  const [collapsed, setCollapsed] = React.useState(() => {
    if (typeof window === 'undefined') return false;
    return window.localStorage.getItem('fi_pos_sidebar_collapsed') === 'true';
  });
  const [navQuery, setNavQuery] = React.useState('');
  const [darkMode, setDarkMode] = React.useState(() => {
    if (typeof window === 'undefined') return false;
    return window.localStorage.getItem('fi_pos_theme') === 'dark';
  });
  const searchRef = React.useRef<HTMLInputElement>(null);

  React.useEffect(() => {
    document.documentElement.classList.toggle('dark', darkMode);
    window.localStorage.setItem('fi_pos_theme', darkMode ? 'dark' : 'light');
  }, [darkMode]);

  React.useEffect(() => {
    window.localStorage.setItem('fi_pos_sidebar_collapsed', String(collapsed));
  }, [collapsed]);

  React.useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'b') {
        e.preventDefault();
        setCollapsed((c) => !c);
        return;
      }
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setCollapsed(false);
        window.setTimeout(() => searchRef.current?.focus(), 50);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  if (!currentUser) return null;

  const isOwner = currentUser.role === 'owner';
  const today = getTodayISO();
  const isTodayLocked = Boolean(dailyLocks[today]);
  const openShift = shifts.find((s) => s.status === 'open');

  const spaceAlerts = products
    .filter((p) => p.status === 'active')
    .reduce((count, p) => {
      const diag = getSpaceDiagnostics(p);
      return count + (diag.isEmptyOverflow ? 1 : 0) + (diag.hasMissingTankAlert ? 1 : 0);
    }, 0);
  const pendingAdjustments = stockAdjustmentRequests.filter((r) => r.status === 'pending').length;
  const pendingProofs = payments.filter((p) => p.verificationStatus === 'pending').length;
  const missedCalls = callLogs.filter((c) => c.status === 'missed').length;
  const receiptGaps = findReceiptGaps(orders).length;
  const unreadNotifs = notifications.filter(
    (n) => !n.read && (n.recipientRole === currentUser.role || n.recipientRole === 'all')
  ).length;

  const initials = currentUser.name
    .split(' ')
    .map((w) => w[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  // STAFF MANAGER ANDROID TOUCH POS SURFACE
  if (!isOwner) {
    return (
      <div className="h-screen overflow-hidden flex flex-col bg-background text-foreground">
        <header className="no-print shrink-0 border-b border-border bg-card px-4 py-2.5 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-white border border-border p-0.5 overflow-hidden">
              <img src={logoImg} alt="F.I Marketing" className="h-full w-full rounded-full object-cover" />
            </div>
            <div>
              <div className="text-sm font-bold text-primary dark:text-foreground leading-tight">
                F.I Marketing POS
              </div>
              <div className="text-[11px] text-muted-foreground">
                Staff Manager: {currentUser.name}
              </div>
            </div>
          </div>

          {/* Touch-Friendly Primary Nav Pills */}
          <nav className="flex flex-wrap items-center gap-1.5" aria-label="Staff POS navigation">
            {STAFF_NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const active = activeTab === item.id;
              const badge =
                item.id === 'notifications'
                  ? unreadNotifs
                  : item.id === 'calls'
                  ? missedCalls
                  : 0;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onSelectTab(item.id)}
                  className={cn(
                    'inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-xs font-medium transition-colors',
                    active
                      ? 'bg-primary text-primary-foreground'
                      : 'bg-muted/60 text-foreground hover:bg-accent hover:text-accent-foreground'
                  )}
                >
                  <Icon className="h-4 w-4" />
                  <span>{item.label}</span>
                  {badge > 0 && (
                    <span className="rounded-full bg-amber-500 text-white px-1.5 py-0.2 text-[10px] font-bold">
                      {badge}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>

          {/* Right: Online/Offline Sync Toggle + Theme + Sign Out */}
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setOnlineStatus(!isOnline)}
              className={cn(
                'inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium transition-colors',
                isOnline
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-900 dark:bg-emerald-950/50 dark:text-emerald-300'
                  : 'border-amber-300 bg-amber-50 text-amber-800 dark:border-amber-900 dark:bg-amber-950/60 dark:text-amber-300'
              )}
              title="Toggle offline simulation mode"
            >
              {isOnline ? <Wifi className="h-3.5 w-3.5" /> : <WifiOff className="h-3.5 w-3.5" />}
              {isOnline ? 'Online' : 'Offline Mode'}
            </button>

            {offlineQueue.length > 0 && (
              <Button
                size="sm"
                variant="outline"
                disabled={!isOnline}
                onClick={() => syncOfflineQueue()}
              >
                <RefreshCw className="h-3.5 w-3.5" />
                Sync ({offlineQueue.length})
              </Button>
            )}

            <Button
              variant="ghost"
              size="icon"
              onClick={() => setDarkMode((d) => !d)}
              className="h-8 w-8 text-muted-foreground"
              aria-label="Toggle theme"
            >
              {darkMode ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </Button>

            <Button variant="outline" size="sm" onClick={logout}>
              <LogOut className="h-3.5 w-3.5" />
              Switch Account
            </Button>
          </div>
        </header>

        <main className="flex-1 overflow-y-auto p-5">
          <div className="mx-auto max-w-[1440px]">{children}</div>
        </main>
      </div>
    );
  }

  // OWNER WEB DASHBOARD SURFACE (Fixed Icon-Rail Sidebar)
  const visibleNav = OWNER_NAV_ITEMS.filter(
    (item) =>
      (!item.permission || canRolePerform(currentUser.role, item.permission)) &&
      item.label.toLowerCase().includes(navQuery.trim().toLowerCase())
  );

  const handleExpandSearch = () => {
    setCollapsed(false);
    window.setTimeout(() => searchRef.current?.focus(), 50);
  };

  return (
    <div className="h-screen overflow-hidden flex bg-background text-foreground">
      {/* Fixed Collapsible Sidebar */}
      <aside
        className={cn(
          'no-print h-screen shrink-0 border-r border-border bg-[hsl(var(--sidebar))] flex flex-col transition-[width] duration-150 ease-out',
          collapsed ? 'w-16' : 'w-64'
        )}
      >
        <div
          className={cn(
            'flex items-center pt-4 pb-3',
            collapsed ? 'justify-center px-2' : 'gap-2.5 px-4'
          )}
        >
          <div
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-white border border-border/80 p-0.5 overflow-hidden"
            title={settings.companyName}
          >
            <img
              src={logoImg}
              alt="F.I Marketing Gas Retailing"
              className="h-full w-full rounded-full object-cover"
            />
          </div>
          {!collapsed && (
            <div className="min-w-0">
              <div className="text-[15px] font-bold tracking-tight text-primary dark:text-foreground leading-tight truncate">
                F.I Marketing
              </div>
              <div className="text-[11px] font-medium text-muted-foreground truncate">
                Owner Web Dashboard
              </div>
            </div>
          )}
        </div>

        <div className={cn('pb-3', collapsed ? 'px-2 flex justify-center' : 'px-3.5')}>
          {collapsed ? (
            <button
              type="button"
              onClick={handleExpandSearch}
              className="flex h-9 w-9 items-center justify-center rounded-lg text-foreground/80 hover:bg-accent hover:text-accent-foreground transition-colors"
              title="Search (Ctrl+K)"
              aria-label="Search modules"
            >
              <Search className="h-[18px] w-[18px]" strokeWidth={1.75} />
            </button>
          ) : (
            <div className="relative">
              <Search
                className="h-4 w-4 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2"
                strokeWidth={1.75}
              />
              <input
                ref={searchRef}
                type="text"
                value={navQuery}
                onChange={(e) => setNavQuery(e.target.value)}
                placeholder="Search..."
                aria-label="Search navigation modules"
                className="h-9 w-full rounded-[10px] border border-border bg-card pl-9 pr-11 text-[13.5px] text-foreground placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/30"
              />
              <kbd className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 rounded-md bg-muted px-1.5 py-0.5 text-[11px] font-medium text-muted-foreground">
                ⌘K
              </kbd>
            </div>
          )}
        </div>

        {/* Flat Navigation */}
        <nav
          className={cn('flex-1 overflow-y-auto py-1 space-y-1', collapsed ? 'px-2' : 'px-3')}
          aria-label="Owner navigation"
        >
          {visibleNav.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            const badgeCount =
              item.id === 'spaces'
                ? spaceAlerts + pendingAdjustments
                : item.id === 'b2b'
                ? pendingProofs
                : item.id === 'calls'
                ? missedCalls
                : item.id === 'notifications'
                ? unreadNotifs
                : item.id === 'security'
                ? receiptGaps
                : 0;

            if (collapsed) {
              return (
                <div key={item.id} className="flex justify-center">
                  <button
                    type="button"
                    onClick={() => onSelectTab(item.id)}
                    title={badgeCount > 0 ? `${item.label} (${badgeCount})` : item.label}
                    aria-label={item.label}
                    className={cn(
                      'relative flex h-9 w-9 items-center justify-center rounded-lg transition-colors duration-150',
                      active
                        ? 'bg-accent text-accent-foreground'
                        : 'text-foreground/80 hover:bg-accent/70 hover:text-accent-foreground'
                    )}
                  >
                    <Icon className="h-[18px] w-[18px]" />
                    {badgeCount > 0 && (
                      <span className="absolute right-1.5 top-1.5 h-1.5 w-1.5 rounded-full bg-amber-500" />
                    )}
                  </button>
                </div>
              );
            }

            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectTab(item.id)}
                className={cn(
                  'w-full flex items-center justify-between rounded-lg px-2.5 py-2 text-[14px] transition-colors duration-150',
                  active
                    ? 'bg-accent text-accent-foreground font-medium'
                    : 'text-foreground/90 font-normal hover:bg-accent/60 hover:text-accent-foreground'
                )}
              >
                <span className="flex items-center gap-3 min-w-0">
                  <Icon
                    className={cn(
                      'h-[18px] w-[18px] shrink-0',
                      active ? 'text-primary' : 'text-foreground/75'
                    )}
                  />
                  <span className="truncate">{item.label}</span>
                </span>
                {badgeCount > 0 && (
                  <span className="rounded-full border border-[#06B2BC]/60 bg-[#06B2BC]/10 px-2 py-0.5 text-[11px] font-medium text-[#066D74] dark:text-[#4ADCE5]">
                    {badgeCount}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        {/* Bottom Account Footer */}
        <div className={cn('border-t border-border/70', collapsed ? 'p-2' : 'p-3')}>
          {collapsed ? (
            <div className="flex justify-center">
              <button
                type="button"
                onClick={logout}
                title={`${currentUser.name} (${getRoleLabel(currentUser.role)}) — Click to switch account`}
                aria-label="Sign out"
                className="flex h-8 w-8 items-center justify-center rounded-full border border-border bg-card text-xs font-semibold text-foreground hover:bg-accent"
              >
                {initials}
              </button>
            </div>
          ) : (
            <div className="flex items-center justify-between gap-2 px-1">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-border bg-card text-xs font-semibold text-foreground">
                  {initials}
                </div>
                <div className="min-w-0">
                  <div className="text-xs font-semibold truncate">{currentUser.name}</div>
                  <div className="text-[11px] text-muted-foreground truncate">
                    {getRoleLabel(currentUser.role)}
                  </div>
                </div>
              </div>
              <Button
                variant="ghost"
                size="icon"
                onClick={logout}
                className="h-8 w-8 text-muted-foreground hover:text-foreground shrink-0"
                title="Sign out / Switch Account"
                aria-label="Sign out"
              >
                <LogOut className="h-4 w-4" />
              </Button>
            </div>
          )}
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0 h-screen overflow-hidden">
        <header className="no-print h-14 shrink-0 border-b border-border bg-card px-5 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <Button
              variant="ghost"
              size="icon"
              onClick={() => setCollapsed((c) => !c)}
              className="h-8 w-8 text-muted-foreground hover:text-foreground"
              aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            >
              {collapsed ? (
                <PanelLeftOpen className="h-4 w-4" />
              ) : (
                <PanelLeftClose className="h-4 w-4" />
              )}
            </Button>

            <div className="h-4 w-px bg-border" />

            <div className="flex items-center gap-2 text-sm min-w-0">
              <span className="font-medium truncate">F.I Marketing</span>
              <span className="text-muted-foreground">/</span>
              <span className="text-muted-foreground truncate">
                {OWNER_NAV_ITEMS.find((n) => n.id === activeTab)?.label ?? 'Dashboard'}
              </span>
            </div>

            <Badge variant={openShift ? 'success' : 'warning'} className="hidden sm:inline-flex">
              <span
                className={cn(
                  'h-1.5 w-1.5 rounded-full',
                  openShift ? 'bg-emerald-500' : 'bg-amber-500'
                )}
              />
              {openShift ? 'POS Shift Active' : 'No Open Shift'}
            </Badge>

            {isTodayLocked && <Badge variant="destructive">Day Locked</Badge>}
          </div>

          <div className="flex items-center gap-2">
            <Button
              variant="ghost"
              size="icon"
              onClick={() => onSelectTab('notifications')}
              className="relative h-8 w-8 text-muted-foreground hover:text-foreground"
              aria-label="View notifications"
              title="Notifications"
            >
              <Bell className="h-4 w-4" />
              {unreadNotifs > 0 && (
                <span className="absolute right-1.5 top-1.5 h-2 w-2 rounded-full bg-amber-500" />
              )}
            </Button>

            <Button
              variant="ghost"
              size="icon"
              onClick={() => setDarkMode((d) => !d)}
              className="h-8 w-8 text-muted-foreground hover:text-foreground"
              aria-label="Toggle theme"
            >
              {darkMode ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </Button>

            <Button variant="outline" size="sm" onClick={logout}>
              Switch Account
            </Button>
          </div>
        </header>

        <main className="flex-1 overflow-y-auto p-6">
          <div className="mx-auto max-w-[1400px]">{children}</div>
        </main>
      </div>
    </div>
  );
}
