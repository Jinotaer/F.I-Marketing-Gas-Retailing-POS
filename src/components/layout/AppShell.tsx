import * as React from 'react';
import {
  BarChart3,
  Building2,
  Cylinder,
  LogOut,
  Moon,
  PanelLeftClose,
  PanelLeftOpen,
  Search,
  ShieldAlert,
  ShoppingCart,
  Sun,
  TrendingUp,
  Truck,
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
  | 'pos'
  | 'spaces'
  | 'delivery'
  | 'b2b'
  | 'dashboard'
  | 'forecast'
  | 'security';

interface NavItem {
  id: NavTab;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  permission: PermissionAction;
}

const NAV_ITEMS: NavItem[] = [
  { id: 'dashboard', label: 'Sales Dashboard', icon: BarChart3, permission: 'reports:view_owner' },
  { id: 'pos', label: 'Manual POS', icon: ShoppingCart, permission: 'pos:create_order' },
  { id: 'spaces', label: 'Full & Empty Spaces', icon: Cylinder, permission: 'spaces:view' },
  { id: 'delivery', label: 'Truck Deliveries', icon: Truck, permission: 'delivery:view' },
  { id: 'b2b', label: 'B2B Billing & Proofs', icon: Building2, permission: 'b2b:view' },
  { id: 'forecast', label: 'Sales Forecast', icon: TrendingUp, permission: 'forecast:view' },
  { id: 'security', label: 'Daily Close & Audit', icon: ShieldAlert, permission: 'shift:open_close' },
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
        return;
      }
      if (
        e.key === '/' &&
        document.activeElement?.tagName !== 'INPUT' &&
        document.activeElement?.tagName !== 'TEXTAREA' &&
        document.activeElement?.tagName !== 'SELECT'
      ) {
        e.preventDefault();
        setCollapsed(false);
        window.setTimeout(() => searchRef.current?.focus(), 50);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  if (!currentUser) return null;

  const visibleNav = NAV_ITEMS.filter(
    (item) =>
      canRolePerform(currentUser.role, item.permission) &&
      item.label.toLowerCase().includes(navQuery.trim().toLowerCase())
  );

  const today = getTodayISO();
  const isTodayLocked = Boolean(dailyLocks[today]);
  const openShift = shifts.find((s) => s.status === 'open');

  const spaceAlerts = products.reduce((count, p) => {
    const diag = getSpaceDiagnostics(p);
    return count + (diag.isEmptyOverflow ? 1 : 0) + (diag.hasMissingTankAlert ? 1 : 0);
  }, 0);
  const pendingProofs = payments.filter((p) => p.verificationStatus === 'pending').length;
  const receiptGaps = findReceiptGaps(orders).length;
  const totalAlerts = spaceAlerts + pendingProofs + receiptGaps;

  const initials = currentUser.name
    .split(' ')
    .map((w) => w[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  const handleAlertClick = () => {
    if (spaceAlerts > 0 && canRolePerform(currentUser.role, 'spaces:view')) {
      onSelectTab('spaces');
    } else if (pendingProofs > 0 && canRolePerform(currentUser.role, 'b2b:view')) {
      onSelectTab('b2b');
    } else if (receiptGaps > 0 && canRolePerform(currentUser.role, 'shift:open_close')) {
      onSelectTab('security');
    }
  };

  const handleExpandSearch = () => {
    setCollapsed(false);
    window.setTimeout(() => searchRef.current?.focus(), 50);
  };

  return (
    <div className="h-screen overflow-hidden flex bg-background text-foreground">
      {/* Collapsible Icon-Rail Desktop Sidebar (Fixed Viewport Height) */}
      <aside
        className={cn(
          'no-print h-screen shrink-0 border-r border-border bg-[hsl(var(--sidebar))] flex flex-col transition-[width] duration-150 ease-out',
          collapsed ? 'w-16' : 'w-64'
        )}
      >
        {/* Brand Header (Circular F.I Marketing logo + crisp navy title) */}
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
                Gas Retailing POS
              </div>
            </div>
          )}
        </div>

        {/* Search Bar (Expanded) or Search Icon Button (Collapsed Rail) */}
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

        {/* Flat Navigation (No Group Labels) */}
        <nav
          className={cn(
            'flex-1 overflow-y-auto py-1 space-y-1',
            collapsed ? 'px-2' : 'px-3'
          )}
          aria-label="Primary navigation"
        >
          {visibleNav.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            const badgeCount =
              item.id === 'spaces'
                ? spaceAlerts
                : item.id === 'b2b'
                ? pendingProofs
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

        {/* Bottom Staff Footer */}
        <div className={cn('border-t border-border/70', collapsed ? 'p-2' : 'p-3')}>
          {collapsed ? (
            <div className="flex justify-center">
              <button
                type="button"
                onClick={logout}
                title={`${currentUser.name} (${getRoleLabel(currentUser.role)}) — Click to switch PIN`}
                aria-label="Sign out or switch PIN"
                className="flex h-8 w-8 items-center justify-center rounded-full border border-border bg-card text-xs font-semibold text-foreground hover:bg-accent transition-colors"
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
                title="Sign out / Switch PIN"
                aria-label="Sign out or switch PIN"
              >
                <LogOut className="h-4 w-4" />
              </Button>
            </div>
          )}
        </div>
      </aside>

      {/* Main Content Area (Independent Scroll) */}
      <div className="flex-1 flex flex-col min-w-0 h-screen overflow-hidden">
        {/* Clean Desktop Top Bar */}
        <header className="no-print h-14 shrink-0 border-b border-border bg-card px-5 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <Button
              variant="ghost"
              size="icon"
              onClick={() => setCollapsed((c) => !c)}
              className="h-8 w-8 text-muted-foreground hover:text-foreground"
              aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
              title={collapsed ? 'Expand sidebar (Ctrl+B)' : 'Collapse sidebar (Ctrl+B)'}
            >
              {collapsed ? (
                <PanelLeftOpen className="h-4 w-4" />
              ) : (
                <PanelLeftClose className="h-4 w-4" />
              )}
            </Button>

            <div className="h-4 w-px bg-border" />

            <div className="flex items-center gap-2 text-sm min-w-0">
              <span className="font-medium truncate">Main Depot</span>
              <span className="text-muted-foreground">/</span>
              <span className="text-muted-foreground truncate">
                {NAV_ITEMS.find((n) => n.id === activeTab)?.label ?? 'Workspace'}
              </span>
            </div>

            <Badge variant={openShift ? 'success' : 'warning'} className="hidden sm:inline-flex">
              <span
                className={cn(
                  'h-1.5 w-1.5 rounded-full',
                  openShift ? 'bg-emerald-500' : 'bg-amber-500'
                )}
              />
              {openShift ? 'Shift Active' : 'No Open Shift'}
            </Badge>

            {isTodayLocked && <Badge variant="destructive">Day Locked</Badge>}
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleAlertClick}
              className={cn(
                'inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium transition-colors',
                totalAlerts === 0
                  ? 'border-border bg-card text-foreground hover:bg-accent'
                  : 'border-amber-200 bg-amber-50 text-amber-800 hover:bg-amber-100 dark:border-amber-900/60 dark:bg-amber-950/60 dark:text-amber-300'
              )}
              title={
                totalAlerts === 0
                  ? 'All stock spaces, payment proofs, and receipt numbers are balanced'
                  : 'Click to inspect operational alerts'
              }
            >
              <span
                className={cn(
                  'h-2 w-2 rounded-full',
                  totalAlerts === 0 ? 'bg-emerald-500' : 'bg-amber-500'
                )}
              />
              {totalAlerts === 0 ? 'All OK' : `${totalAlerts} Alert${totalAlerts > 1 ? 's' : ''}`}
            </button>

            <Button
              variant="ghost"
              size="icon"
              onClick={() => setDarkMode((d) => !d)}
              className="h-8 w-8 text-muted-foreground hover:text-foreground"
              aria-label={darkMode ? 'Switch to light mode' : 'Switch to dark mode'}
              title={darkMode ? 'Light mode' : 'Dark mode'}
            >
              {darkMode ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </Button>

            <Button variant="outline" size="sm" onClick={logout}>
              Switch PIN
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
