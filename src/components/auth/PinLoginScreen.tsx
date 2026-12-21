import * as React from 'react';
import { Delete, KeyRound, Lock, ShieldCheck, UserCheck } from 'lucide-react';
import logoImg from '@/assets/logo.png';
import { usePosStore } from '@/store/usePosStore';
import { getRoleLabel, isOnCallAllowedNow } from '@/lib/domain';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Alert } from '@/components/ui/alert';

export function PinLoginScreen() {
  const [pin, setPin] = React.useState('');
  const [error, setError] = React.useState<string | null>(null);
  const { loginWithPin, users, onCallSchedules, settings, persistenceStatus } = usePosStore();

  const submitPin = React.useCallback(
    (code: string) => {
      const res = loginWithPin(code);
      if (!res.ok) {
        setError(res.error ?? 'Invalid PIN. Please try again.');
        setPin('');
      } else {
        setError(null);
      }
    },
    [loginWithPin]
  );

  const handleDigit = (digit: string) => {
    setError(null);
    const next = (pin + digit).slice(0, 6);
    setPin(next);
    if (next.length === 4) {
      submitPin(next);
    }
  };

  React.useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key >= '0' && e.key <= '9') {
        handleDigit(e.key);
      } else if (e.key === 'Backspace') {
        setPin((p) => p.slice(0, -1));
      } else if (e.key === 'Enter' && pin.length >= 4) {
        submitPin(pin);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  });

  return (
    <div className="min-h-screen bg-background flex items-center justify-center p-6">
      <div className="grid w-full max-w-4xl grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Left: PIN Keypad */}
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
                  Distributor of Industrial &amp; Medical Gases · Individual PIN Sign-In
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

            <div className="rounded-xl border border-border bg-muted/40 p-4 text-center">
              <div className="text-xs font-medium text-muted-foreground mb-2.5">
                Enter 4-digit staff PIN (keyboard or keypad)
              </div>
              <div className="flex justify-center gap-3 my-1">
                {[0, 1, 2, 3].map((idx) => (
                  <div
                    key={idx}
                    className={`flex h-12 w-12 items-center justify-center rounded-lg border text-xl font-bold transition-colors ${
                      pin.length > idx
                        ? 'border-primary bg-primary text-primary-foreground'
                        : 'border-border bg-card text-muted-foreground'
                    }`}
                  >
                    {pin.length > idx ? '•' : ''}
                  </div>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-3 gap-2.5">
              {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((d) => (
                <Button
                  key={d}
                  type="button"
                  variant="outline"
                  size="lg"
                  className="h-12 text-base font-semibold"
                  onClick={() => handleDigit(d)}
                >
                  {d}
                </Button>
              ))}
              <Button
                type="button"
                variant="secondary"
                size="lg"
                className="h-12 text-xs"
                onClick={() => {
                  setPin('');
                  setError(null);
                }}
              >
                Clear
              </Button>
              <Button
                type="button"
                variant="outline"
                size="lg"
                className="h-12 text-base font-semibold"
                onClick={() => handleDigit('0')}
              >
                0
              </Button>
              <Button
                type="button"
                variant="secondary"
                size="lg"
                className="h-12"
                onClick={() => setPin((p) => p.slice(0, -1))}
                aria-label="Backspace"
              >
                <Delete className="h-4 w-4" />
              </Button>
            </div>

            <div className="flex items-center justify-between pt-3 text-xs text-muted-foreground border-t border-border">
              <span className="flex items-center gap-1.5">
                <ShieldCheck className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                Every sale and count is logged by PIN
              </span>
              <Badge variant={persistenceStatus.redisConnected ? 'success' : 'secondary'}>
                <span
                  className={`h-1.5 w-1.5 rounded-full ${
                    persistenceStatus.redisConnected ? 'bg-emerald-500' : 'bg-sky-500'
                  }`}
                />
                {persistenceStatus.redisConnected ? 'Redis 8 Connected' : 'Local Mode'}
              </Badge>
            </div>
          </CardContent>
        </Card>

        {/* Right: 6-Person Team Directory */}
        <Card className="lg:col-span-5">
          <CardHeader className="pb-3">
            <CardTitle className="text-sm flex items-center gap-2">
              <KeyRound className="h-4 w-4 text-muted-foreground" />
              6-Person Team Directory
            </CardTitle>
            <CardDescription>
              Select a staff member to sign in or test shift expiration rules.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-2">
            {users.map((u) => {
              const check = isOnCallAllowedNow(u, onCallSchedules);
              return (
                <button
                  key={u.id}
                  type="button"
                  onClick={() => submitPin(u.pin)}
                  className="w-full flex items-center justify-between rounded-lg border border-border bg-card px-3 py-2.5 text-left transition-colors hover:bg-accent/60"
                >
                  <div>
                    <div className="font-medium text-sm flex items-center gap-1.5">
                      <UserCheck className="h-3.5 w-3.5 text-muted-foreground" />
                      {u.name}
                    </div>
                    <div className="text-xs text-muted-foreground mt-0.5">
                      {getRoleLabel(u.role)}
                      {u.role === 'on_call' && (
                        <span
                          className={
                            check.allowed
                              ? ' text-emerald-600 dark:text-emerald-400'
                              : ' text-destructive'
                          }
                        >
                          {' '}
                          · {check.allowed ? 'Shift Active' : 'Shift Expired'}
                        </span>
                      )}
                    </div>
                  </div>
                  <Badge variant="outline" className="font-mono text-[11px]">
                    {u.pin}
                  </Badge>
                </button>
              );
            })}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
