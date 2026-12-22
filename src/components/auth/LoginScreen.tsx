import * as React from 'react';
import { Lock, Monitor, ShieldCheck, Smartphone } from 'lucide-react';
import logoImg from '@/assets/logo.png';
import { usePosStore } from '@/store/usePosStore';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Alert } from '@/components/ui/alert';

export function LoginScreen() {
  const { loginWithCredentials, users, settings } = usePosStore();
  const [username, setUsername] = React.useState('');
  const [password, setPassword] = React.useState('');
  const [error, setError] = React.useState<string | null>(null);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const res = loginWithCredentials(username, password);
    if (!res.ok) {
      setError(res.error ?? 'Sign-in failed.');
    }
  };

  const quickLogin = (role: 'owner' | 'staff_manager') => {
    const account = users.find((u) => u.role === role);
    if (!account) return;
    setError(null);
    const res = loginWithCredentials(account.username, account.password);
    if (!res.ok) setError(res.error ?? 'Sign-in failed.');
  };

  return (
    <div className="min-h-screen bg-background flex items-center justify-center p-6">
      <div className="grid w-full max-w-4xl grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Left: Credentials Sign-In */}
        <Card className="lg:col-span-7">
          <CardHeader className="pb-4">
            <div className="flex items-center gap-3.5">
              <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-white border border-border p-0.5 overflow-hidden">
                <img
                  src={logoImg}
                  alt="F.I Marketing Gas Retailing"
                  className="h-full w-full rounded-full object-cover"
                />
              </div>
              <div>
                <CardTitle className="text-lg text-primary dark:text-foreground">
                  {settings.companyName}
                </CardTitle>
                <CardDescription>
                  Gas Retailing POS, Sales Monitoring &amp; Real-Time Delivery Tracking
                </CardDescription>
              </div>
            </div>
          </CardHeader>
          <CardContent className="space-y-5">
            {error && (
              <Alert variant="destructive">
                <Lock className="h-4 w-4 shrink-0 mt-0.5" />
                <div>{error}</div>
              </Alert>
            )}

            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label className="text-xs font-medium text-muted-foreground block mb-1.5">
                  Account Username / Email
                </label>
                <Input
                  type="text"
                  placeholder="owner@fimarketing.ph or staff@fimarketing.ph"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  required
                  autoComplete="username"
                />
              </div>
              <div>
                <label className="text-xs font-medium text-muted-foreground block mb-1.5">
                  Password
                </label>
                <Input
                  type="password"
                  placeholder="Enter your password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                  autoComplete="current-password"
                />
              </div>
              <Button type="submit" size="lg" className="w-full">
                Sign In
              </Button>
            </form>

            <div className="flex items-center justify-between pt-3 text-xs text-muted-foreground border-t border-border">
              <span className="flex items-center gap-1.5">
                <ShieldCheck className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                2-Account Role-Enforced System (v4.0)
              </span>
              <span>Synced Audit Trail</span>
            </div>
          </CardContent>
        </Card>

        {/* Right: Quick Surface Switcher (2 Authorized Accounts) */}
        <Card className="lg:col-span-5 flex flex-col justify-between">
          <CardHeader className="pb-3">
            <CardTitle className="text-sm">Authorized Accounts (Demo Quick Sign-In)</CardTitle>
            <CardDescription>
              Choose a surface to preview the synchronized Owner Web Dashboard or Staff Touchscreen POS.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3 flex-1">
            <button
              type="button"
              onClick={() => quickLogin('owner')}
              className="w-full rounded-xl border border-border bg-card p-4 text-left hover:border-primary/50 hover:bg-accent/40 transition-colors space-y-2"
            >
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2 font-semibold text-sm text-primary dark:text-foreground">
                  <Monitor className="h-4 w-4" />
                  Owner Web Dashboard
                </div>
                <span className="text-[11px] font-medium rounded-full bg-primary/10 text-primary px-2 py-0.5">
                  Full Admin
                </span>
              </div>
              <p className="text-xs text-muted-foreground">
                Products, pricing, stock approvals, live GPS truck map, historical sales reports, calls, and notices.
              </p>
              <div className="text-[11px] font-mono text-muted-foreground pt-1">
                owner@fimarketing.ph · owner123
              </div>
            </button>

            <button
              type="button"
              onClick={() => quickLogin('staff_manager')}
              className="w-full rounded-xl border border-border bg-card p-4 text-left hover:border-primary/50 hover:bg-accent/40 transition-colors space-y-2"
            >
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2 font-semibold text-sm text-primary dark:text-foreground">
                  <Smartphone className="h-4 w-4" />
                  Staff Manager Android POS
                </div>
                <span className="text-[11px] font-medium rounded-full bg-[#06B2BC]/15 text-[#066D74] dark:text-[#4ADCE5] px-2 py-0.5">
                  Touch POS
                </span>
              </div>
              <p className="text-xs text-muted-foreground">
                Fast-food-style tile checkout, offline queue sync, customer calls, truck sheets, and count requests.
              </p>
              <div className="text-[11px] font-mono text-muted-foreground pt-1">
                staff@fimarketing.ph · staff123
              </div>
            </button>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
