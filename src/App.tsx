import * as React from 'react';
import { usePosStore } from '@/store/usePosStore';
import { PinLoginScreen } from '@/components/auth/PinLoginScreen';
import { AppShell, type NavTab } from '@/components/layout/AppShell';
import { PosPage } from '@/features/pos/PosPage';
import { SpacesPage } from '@/features/spaces/SpacesPage';
import { DeliveryPage } from '@/features/delivery/DeliveryPage';
import { B2BPage } from '@/features/b2b/B2BPage';
import { OwnerDashboardPage } from '@/features/dashboard/OwnerDashboardPage';
import { ForecastPage } from '@/features/forecast/ForecastPage';
import { DailyCloseAndAuditPage } from '@/features/security/DailyCloseAndAuditPage';

export function App() {
  const { hydrated, hydrate, currentUser } = usePosStore();
  const [activeTab, setActiveTab] = React.useState<NavTab>('pos');

  React.useEffect(() => {
    void hydrate();
  }, [hydrate]);

  // Land Owner on Sales Dashboard, Driver on Delivery, Counter Staff on Manual POS
  React.useEffect(() => {
    if (!currentUser) return;
    if (currentUser.role === 'owner') {
      setActiveTab('dashboard');
    } else if (currentUser.role === 'driver') {
      setActiveTab('delivery');
    } else {
      setActiveTab('pos');
    }
  }, [currentUser]);

  if (!hydrated) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-100 text-sm text-muted-foreground">
        Loading F.I Marketing POS &amp; Delivery System...
      </div>
    );
  }

  if (!currentUser) {
    return <PinLoginScreen />;
  }

  return (
    <AppShell activeTab={activeTab} onSelectTab={setActiveTab}>
      {activeTab === 'pos' && <PosPage />}
      {activeTab === 'spaces' && <SpacesPage />}
      {activeTab === 'delivery' && <DeliveryPage />}
      {activeTab === 'b2b' && <B2BPage />}
      {activeTab === 'dashboard' && <OwnerDashboardPage />}
      {activeTab === 'forecast' && <ForecastPage />}
      {activeTab === 'security' && <DailyCloseAndAuditPage />}
    </AppShell>
  );
}

export default App;
