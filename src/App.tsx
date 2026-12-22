import * as React from 'react';
import { usePosStore } from '@/store/usePosStore';
import { hasUserPermission } from '@/lib/domain';
import { LoginScreen } from '@/components/auth/LoginScreen';
import { AppShell, UNIFIED_NAV_ITEMS, type NavTab } from '@/components/layout/AppShell';
import { OwnerDashboardPage } from '@/features/dashboard/OwnerDashboardPage';
import { SalesPage } from '@/features/business/SalesPage';
import { PurchasesPage } from '@/features/business/PurchasesPage';
import { ExpensesPage } from '@/features/business/ExpensesPage';
import { SpacesPage } from '@/features/spaces/SpacesPage';
import { CustomUnitsPage } from '@/features/business/CustomUnitsPage';
import { MoneyAccountsPage } from '@/features/business/MoneyAccountsPage';
import { ReportsPage } from '@/features/business/ReportsPage';
import { BudgetsPage, TargetsPage } from '@/features/business/TargetsAndBudgetsPage';
import {
  CategoriesPage,
  ContactsHubPage,
  SettingsPage,
} from '@/features/business/CategoriesAndSettingsPage';
import { DailyCloseAndAuditPage } from '@/features/security/DailyCloseAndAuditPage';
import { UsersRolesPage } from '@/features/business/UsersRolesPage';
import { StaffTouchPosPage } from '@/features/pos/StaffTouchPosPage';
import { DeliveryPage } from '@/features/delivery/DeliveryPage';
import { CallsPage } from '@/features/calls/CallsPage';
import { NotificationsPage } from '@/features/notifications/NotificationsPage';

export function App() {
  const { hydrated, hydrate, currentUser, customRoles } = usePosStore();
  const [activeTab, setActiveTab] = React.useState<NavTab>('dashboard');

  React.useEffect(() => {
    hydrate();
  }, [hydrate]);

  // Automatically route any logged-in user (Admin or Staff) to their first RBAC-permitted tab
  React.useEffect(() => {
    if (!currentUser) return;
    const firstAllowed = UNIFIED_NAV_ITEMS.find(
      (item) => !item.requiredPerm || hasUserPermission(currentUser, customRoles, item.requiredPerm)
    );
    if (firstAllowed) {
      setActiveTab(firstAllowed.id);
    } else {
      setActiveTab('pos');
    }
  }, [currentUser, customRoles]);

  if (!hydrated) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background text-sm text-muted-foreground">
        Loading F.I Marketing POS...
      </div>
    );
  }

  if (!currentUser) {
    return <LoginScreen />;
  }

  const canManageUsers = hasUserPermission(currentUser, customRoles, 'users:manage');

  return (
    <AppShell activeTab={activeTab} onSelectTab={setActiveTab}>
      {activeTab === 'dashboard' && (
        <OwnerDashboardPage
          onOpenPosMode={() => setActiveTab('pos')}
          onOpenReports={() => setActiveTab('reports')}
        />
      )}
      {activeTab === 'pos' && <StaffTouchPosPage />}
      {activeTab === 'sales' && <SalesPage onOpenPosMode={() => setActiveTab('pos')} />}
      {activeTab === 'delivery' && <DeliveryPage />}
      {activeTab === 'purchases' && <PurchasesPage />}
      {activeTab === 'expenses' && <ExpensesPage />}
      {activeTab === 'spaces' && <SpacesPage />}
      {activeTab === 'units' && <CustomUnitsPage />}
      {activeTab === 'accounts' && <MoneyAccountsPage />}
      {activeTab === 'reports' && <ReportsPage />}
      {activeTab === 'targets' && <TargetsPage />}
      {activeTab === 'budgets' && <BudgetsPage />}
      {activeTab === 'contacts' && <ContactsHubPage />}
      {activeTab === 'categories' && <CategoriesPage />}
      {activeTab === 'calls' && <CallsPage />}
      {activeTab === 'notifications' && <NotificationsPage />}
      {activeTab === 'users' && (canManageUsers ? <UsersRolesPage /> : <DailyCloseAndAuditPage />)}
      {activeTab === 'settings' && <SettingsPage />}
    </AppShell>
  );
}

export default App;
