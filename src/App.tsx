import * as React from 'react';
import { usePosStore } from '@/store/usePosStore';
import { LoginScreen } from '@/components/auth/LoginScreen';
import { AppShell, type NavTab } from '@/components/layout/AppShell';
import { StaffTouchPosPage } from '@/features/pos/StaffTouchPosPage';
import { SpacesPage } from '@/features/spaces/SpacesPage';
import { DeliveryPage } from '@/features/delivery/DeliveryPage';
import { CallsPage } from '@/features/calls/CallsPage';
import { NotificationsPage } from '@/features/notifications/NotificationsPage';
import { B2BPage } from '@/features/b2b/B2BPage';
import { OwnerDashboardPage } from '@/features/dashboard/OwnerDashboardPage';
import { ForecastPage } from '@/features/forecast/ForecastPage';
import { DailyCloseAndAuditPage } from '@/features/security/DailyCloseAndAuditPage';

export function App() {
  const { hydrated, hydrate, currentUser } = usePosStore();
  const [activeTab, setActiveTab] = React.useState<NavTab>('dashboard');

  React.useEffect(() => {
    hydrate();
  }, [hydrate]);

  React.useEffect(() => {
    if (!currentUser) return;
    setActiveTab(currentUser.role === 'owner' ? 'dashboard' : 'pos');
  }, [currentUser]);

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

  return (
    <AppShell activeTab={activeTab} onSelectTab={setActiveTab}>
      {activeTab === 'dashboard' && <OwnerDashboardPage />}
      {activeTab === 'pos' && <StaffTouchPosPage />}
      {activeTab === 'spaces' && <SpacesPage />}
      {activeTab === 'delivery' && <DeliveryPage />}
      {activeTab === 'calls' && <CallsPage />}
      {activeTab === 'b2b' && <B2BPage />}
      {activeTab === 'notifications' && <NotificationsPage />}
      {activeTab === 'forecast' && <ForecastPage />}
      {activeTab === 'security' && <DailyCloseAndAuditPage />}
    </AppShell>
  );
}

export default App;
