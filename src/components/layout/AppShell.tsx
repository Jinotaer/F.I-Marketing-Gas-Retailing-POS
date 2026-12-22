import * as React from 'react';
import {
  BarChart3,
  Bell,
  Box,
  FolderKanban,
  LayoutGrid,
  LogOut,
  MapPin,
  Moon,
  PanelLeftClose,
  PanelLeftOpen,
  Phone,
  ReceiptText,
  Menu,
  X,
  Ruler,
  Search,
  Settings,
  ShieldAlert,
  ShoppingCart,
  Store,
  Sun,
  Target,
  TrendingUp,
  Users,
  Wallet,
  Wifi,
  WifiOff,
} from 'lucide-react';
import logoImg from '@/assets/logo.png';
import type { ModulePermissionKey } from '@/types/pos';
import { usePosStore } from '@/store/usePosStore';
import {
  findReceiptGaps,
  getRoleLabel,
  getSpaceDiagnostics,
  getUserRoleDefinition,
  hasUserPermission,
} from '@/lib/domain';
import { cn, getTodayISO } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';

export type NavTab =
  | 'dashboard'
  | 'pos'
  | 'sales'
  | 'purchases'
  | 'expenses'
  | 'spaces'
  | 'units'
  | 'accounts'
  | 'reports'
  | 'targets'
  | 'budgets'
  | 'contacts'
  | 'categories'
  | 'users'
  | 'settings'
  | 'delivery'
  | 'calls'
  | 'notifications';

export interface NavItem {
  id: NavTab;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  requiredPerm?: ModulePermissionKey;
  /** Optional secondary permission that also grants access (e.g. Shift Close vs Users & Roles) */
  altPerm?: ModulePermissionKey;
}

// Unified RBAC-driven sidebar navigation for BOTH Admin/Owner and Staff accounts
export const UNIFIED_NAV_ITEMS: NavItem[] = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutGrid, requiredPerm: 'dashboard:view' },
  { id: 'pos', label: 'POS Mode', icon: Store, requiredPerm: 'pos:open' },
  { id: 'sales', label: 'Sales', icon: TrendingUp, requiredPerm: 'sales:view' },
  { id: 'delivery', label: 'Truck GPS & Deliveries', icon: MapPin, requiredPerm: 'delivery:view' },
  { id: 'purchases', label: 'Purchases', icon: ShoppingCart, requiredPerm: 'purchases:view' },
  { id: 'expenses', label: 'Expenses', icon: ReceiptText, requiredPerm: 'expenses:view' },
  { id: 'spaces', label: 'Products & Inventory', icon: Box, requiredPerm: 'inventory:view' },
  { id: 'units', label: 'Custom Units', icon: Ruler, requiredPerm: 'units:view' },
  { id: 'accounts', label: 'Money Accounts', icon: Wallet, requiredPerm: 'accounts:view' },
  { id: 'reports', label: 'Reports', icon: BarChart3, requiredPerm: 'reports:view' },
  { id: 'targets', label: 'Targets', icon: Target, requiredPerm: 'targets:view' },
  { id: 'budgets', label: 'Budgets', icon: Wallet, requiredPerm: 'budgets:view' },
  { id: 'contacts', label: 'Contacts', icon: Users, requiredPerm: 'contacts:view' },
  { id: 'categories', label: 'Business Categories', icon: FolderKanban, requiredPerm: 'categories:view' },
  { id: 'calls', label: 'Customer Calls', icon: Phone, requiredPerm: 'calls:manage' },
  { id: 'notifications', label: 'Notices', icon: Bell, requiredPerm: 'notifications:view' },
  {
    id: 'users',
    label: 'Users & Roles',
    icon: Users,
    requiredPerm: 'users:manage',
    altPerm: 'shift:manage',
  },
  { id: 'settings', label: 'Settings', icon: Settings, requiredPerm: 'settings:manage' },
];

interface AppShellProps {
  activeTab: NavTab;
  onSelectTab: (tab: NavTab) => void;
  children: React.ReactNode;
}

export function AppShell({ activeTab, onSelectTab, children }: AppShellProps) {
  const {
    currentUser,
    customRoles,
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
    settings,
  } = usePosStore();

  const [mobileOpen, setMobileOpen] = React.useState(false);
  const [desktopCollapsed, setCollapsed] = React.useState(() => {
    if (typeof window === 'undefined') return false;
    return window.localStorage.getItem('fi_pos_sidebar_collapsed') === 'true';
  });
  const collapsed = desktopCollapsed && !mobileOpen;
  const menuButton = React.useRef<HTMLButtonElement>(null);
  const closeButton = React.useRef<HTMLButtonElement>(null);
  const main = React.useRef<HTMLElement>(null);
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
    window.localStorage.setItem('fi_pos_sidebar_collapsed', String(desktopCollapsed));
  }, [desktopCollapsed]);

  React.useEffect(() => {
    if (mobileOpen) closeButton.current?.focus();
  }, [mobileOpen]);

  React.useEffect(() => {
    main.current?.scrollTo(0, 0);
  }, [activeTab]);

  const closeMenu = () => {
    setMobileOpen(false);
    window.requestAnimationFrame(() => menuButton.current?.focus());
  };

  const selectModule = (tab: NavTab) => {
    onSelectTab(tab);
    if (mobileOpen) closeMenu();
  };

  React.useEffect(() => {
    const desktop = window.matchMedia('(min-width: 1024px)');
    const onResize = () => setMobileOpen(false);
    const onKey = (e: KeyboardEvent) => {
      if (document.querySelector('dialog[open]')) return;
      if (e.key === 'Escape' && mobileOpen) {
        closeMenu();
        return;
      }
      if (!e.metaKey && !e.ctrlKey) return;
      if (e.key.toLowerCase() === 'b') {
        e.preventDefault();
        if (desktop.matches) setCollapsed((c) => !c);
        else if (mobileOpen) closeMenu();
        else setMobileOpen(true);
      }
      if (e.key.toLowerCase() === 'k') {
        e.preventDefault();
        if (desktop.matches) setCollapsed(false);
        else setMobileOpen(true);
        window.setTimeout(() => searchRef.current?.focus(), 50);
      }
    };
    desktop.addEventListener('change', onResize);
    window.addEventListener('keydown', onKey);
    return () => {
      desktop.removeEventListener('change', onResize);
      window.removeEventListener('keydown', onKey);
    };
  }, [mobileOpen]);

  if (!currentUser) return null;

  const today = getTodayISO();
  const isTodayLocked = Boolean(dailyLocks[today]);
  const openShift = shifts.find((s) => s.status === 'open');
  const canManageUsers = hasUserPermission(currentUser, customRoles, 'users:manage');
  const canUsePos = hasUserPermission(currentUser, customRoles, 'pos:open');
  const roleDef = getUserRoleDefinition(currentUser, customRoles);
  const displayRoleName = roleDef?.name ?? getRoleLabel(currentUser.role);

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

  const visibleNav = UNIFIED_NAV_ITEMS.filter((item) => {
    const hasPrimary =
      !item.requiredPerm || hasUserPermission(currentUser, customRoles, item.requiredPerm);
    const hasAlt = Boolean(
      item.altPerm && hasUserPermission(currentUser, customRoles, item.altPerm)
    );
    if (!hasPrimary && !hasAlt) return false;
    // Keep Calls & Notices inside Contacts/Settings for Owner unless searching, or show for Staff
    if (
      canManageUsers &&
      (item.id === 'calls' || item.id === 'notifications') &&
      !navQuery.trim()
    ) {
      return false;
    }
    const label = item.id === 'users' && !canManageUsers ? 'Shift Close' : item.label;
    return label.toLowerCase().includes(navQuery.trim().toLowerCase());
  });

  const handleExpandSearch = () => {
    setCollapsed(false);
    window.setTimeout(() => searchRef.current?.focus(), 50);
  };

  const activeNavLabel = (() => {
    if (activeTab === 'users' && !canManageUsers) return 'Shift Close';
    return UNIFIED_NAV_ITEMS.find((n) => n.id === activeTab)?.label ?? 'Dashboard';
  })();

  return (
    <div className="h-dvh overflow-hidden flex bg-background text-foreground">
      {mobileOpen && (
        <div aria-hidden="true" className="fixed inset-0 z-40 bg-slate-950/45 lg:hidden" onClick={closeMenu} />
      )}
      <aside
        id="workspace-menu"
        aria-label="Workspace menu"
        className={cn(
          'no-print h-dvh shrink-0 border-r border-border bg-[hsl(var(--sidebar))] flex-col transition-[width] duration-150 ease-out',
          mobileOpen ? 'fixed inset-y-0 left-0 z-50 flex max-w-[90vw] shadow-xl' : 'hidden lg:flex',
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
                Gas Retailing POS
              </div>
            </div>
          )}
          <Button
            ref={closeButton}
            size="icon"
            variant="ghost"
            className="ml-auto shrink-0 lg:hidden"
            onClick={closeMenu}
            aria-label="Close menu"
          >
            <X className="h-5 w-5" />
          </Button>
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
                placeholder="Find a module"
                aria-label="Search navigation modules"
                className="h-9 w-full rounded-[10px] border border-border bg-card pl-9 pr-11 text-[13.5px] text-foreground placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/30"
              />
              <kbd className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 rounded-md bg-muted px-1.5 py-0.5 text-[11px] font-medium text-muted-foreground">
                {navigator.platform.startsWith('Mac') ? '⌘K' : 'Ctrl K'}
              </kbd>
            </div>
          )}
        </div>

        {/* Unified RBAC-Filtered Sidebar Navigation */}
        <nav
          className={cn('flex-1 overflow-y-auto py-1 space-y-0.5', collapsed ? 'px-2' : 'px-3')}
          aria-label="Workspace navigation"
        >
          {visibleNav.map((item) => {
            const Icon = item.id === 'users' && !canManageUsers ? ShieldAlert : item.icon;
            const label = item.id === 'users' && !canManageUsers ? 'Shift Close' : item.label;
            const active = activeTab === item.id;
            const badgeCount =
              item.id === 'spaces'
                ? spaceAlerts + pendingAdjustments
                : item.id === 'contacts'
                ? pendingProofs + missedCalls
                : item.id === 'calls'
                ? missedCalls
                : item.id === 'notifications' || item.id === 'settings'
                ? unreadNotifs
                : item.id === 'users' && canManageUsers
                ? receiptGaps
                : 0;

            if (collapsed) {
              return (
                <div key={item.id} className="flex justify-center">
                  <button
                    type="button"
                    onClick={() => selectModule(item.id)}
                    title={badgeCount > 0 ? `${label} (${badgeCount})` : label}
                    aria-label={label}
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
                onClick={() => selectModule(item.id)}
                className={cn(
                  'w-full flex items-center justify-between gap-2.5 rounded-lg px-3 py-2 text-[13.5px] transition-colors duration-150',
                  active
                    ? 'bg-accent text-accent-foreground font-medium'
                    : 'text-foreground/85 hover:bg-accent/60 hover:text-accent-foreground font-normal'
                )}
              >
                <span className="flex items-center gap-2.5 min-w-0">
                  <Icon
                    className={cn(
                      'h-[17px] w-[17px] shrink-0',
                      active ? 'text-primary dark:text-foreground' : 'text-muted-foreground'
                    )}
                  />
                  <span className="truncate">{label}</span>
                </span>
                {badgeCount > 0 && (
                  <span className="inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-[#06B2BC]/15 px-1.5 text-[11px] font-semibold text-[#0684C6] dark:text-[#06B2BC] tabular-nums">
                    {badgeCount}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        {/* User Profile Footer */}
        <div className="border-t border-border p-3">
          {collapsed ? (
            <div className="flex flex-col items-center gap-2">
              <button
                type="button"
                onClick={logout}
                title={`${currentUser.name} (${displayRoleName}) — Sign out`}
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
                    {displayRoleName}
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
      <div inert={mobileOpen} className="flex-1 flex flex-col min-w-0 h-dvh overflow-hidden">
        <header className="no-print h-14 shrink-0 border-b border-border bg-card px-2 sm:px-5 flex items-center justify-between gap-1 sm:gap-4">
          <div className="flex items-center gap-1 sm:gap-3 min-w-0">
            <Button
              ref={menuButton}
              variant="ghost"
              size="icon"
              className="shrink-0 lg:hidden"
              aria-controls="workspace-menu"
              aria-expanded={mobileOpen}
              aria-label="Open menu"
              onClick={() => setMobileOpen(true)}
            >
              <Menu className="h-5 w-5" />
            </Button>
            <Button
              variant="ghost"
              size="icon"
              onClick={() => setCollapsed((c) => !c)}
              className="hidden lg:inline-flex h-8 w-8 shrink-0 text-muted-foreground hover:text-foreground"
              aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            >
              {collapsed ? (
                <PanelLeftOpen className="h-4 w-4" />
              ) : (
                <PanelLeftClose className="h-4 w-4" />
              )}
            </Button>

            <div className="hidden h-4 w-px bg-border sm:block" />

            <div className="flex items-center gap-2 text-sm min-w-0">
              <span className="hidden xl:block font-medium truncate">F.I Marketing</span>
              <span className="hidden xl:block text-muted-foreground">/</span>
              <span className="text-muted-foreground truncate">{activeNavLabel}</span>
            </div>

            <Badge variant={openShift ? 'success' : 'warning'} className="hidden md:inline-flex">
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

          <div className="flex shrink-0 items-center gap-1 sm:gap-2">
            {canUsePos && activeTab === 'pos' && (
              <>
                <button
                  type="button"
                  onClick={() => setOnlineStatus(!isOnline)}
                  className={cn(
                    'inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium transition-colors',
                    isOnline
                      ? 'border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-900 dark:bg-emerald-950/50 dark:text-emerald-300'
                      : 'border-amber-300 bg-amber-50 text-amber-800 dark:border-amber-900 dark:bg-amber-950/60 dark:text-amber-300'
                  )}
                >
                  {isOnline ? <Wifi className="h-3.5 w-3.5" /> : <WifiOff className="h-3.5 w-3.5" />}
                  {isOnline ? 'Online' : 'Offline'}
                </button>
              </>
            )}

            <Button
              variant="ghost"
              size="icon"
              onClick={() =>
                onSelectTab(
                  hasUserPermission(currentUser, customRoles, 'settings:manage')
                    ? 'settings'
                    : 'notifications'
                )
              }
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

            <Button variant="outline" size="sm" className="hidden sm:inline-flex" onClick={logout}>
              Switch Account
            </Button>
          </div>
        </header>

        <main ref={main} className="flex-1 overflow-y-auto p-3 sm:p-6">
          <div className="mx-auto max-w-[1400px]">{children}</div>
        </main>
      </div>
    </div>
  );
}
