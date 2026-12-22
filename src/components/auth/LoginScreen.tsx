import * as React from 'react';
import { Eye, EyeOff, Lock } from 'lucide-react';
import logoImg from '@/assets/logo.png';
import { usePosStore } from '@/store/usePosStore';
import { Alert } from '@/components/ui/alert';

function LoginHeroGraphic() {
  return (
    <svg
      viewBox="0 0 560 400"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className="w-full h-auto max-w-[680px] mx-auto select-none"
      aria-hidden="true"
    >
      <defs>
        <style>{`
          @keyframes fiFloatSlow {
            0%, 100% { transform: translateY(0px); }
            50% { transform: translateY(-9px); }
          }
          @keyframes fiFloatCoin {
            0%, 100% { transform: translate(54px, 24px) rotate(-14deg); }
            50% { transform: translate(54px, 13px) rotate(-8deg); }
          }
          @keyframes fiFloatSphere {
            0%, 100% { transform: translateY(0px); }
            50% { transform: translateY(10px); }
          }
          @keyframes fiFloatCardLeft {
            0%, 100% { transform: translateY(0px); }
            50% { transform: translateY(-7px); }
          }
          @keyframes fiFloatCardRight {
            0%, 100% { transform: translateY(0px); }
            50% { transform: translateY(7px); }
          }
          @keyframes fiCloudDrift {
            0%, 100% { transform: translate(0px, 0px) scale(1); }
            50% { transform: translate(6px, -4px) scale(1.015); }
          }
          @keyframes fiBarScaleY {
            0%, 100% { transform: scaleY(1); }
            50% { transform: scaleY(0.68); }
          }
          @keyframes fiBarScaleYAlt {
            0%, 100% { transform: scaleY(0.75); }
            50% { transform: scaleY(1.08); }
          }
          @keyframes fiProgressSlide {
            0%, 100% { transform: scaleX(1); }
            50% { transform: scaleX(0.72); }
          }
          @keyframes fiPieBreathe {
            0%, 100% { transform: rotate(0deg); }
            50% { transform: rotate(8deg); }
          }
          @keyframes fiDotPulse {
            0%, 100% { opacity: 0.45; }
            50% { opacity: 1; }
          }
          .fi-cloud {
            transform-box: fill-box;
            transform-origin: center;
            animation: fiCloudDrift 7s ease-in-out infinite;
          }
          .fi-coin {
            animation: fiFloatCoin 4.2s ease-in-out infinite;
          }
          .fi-sphere {
            animation: fiFloatSphere 3.6s ease-in-out infinite;
          }
          .fi-board {
            animation: fiFloatSlow 6s ease-in-out infinite;
          }
          .fi-card-left {
            animation: fiFloatCardLeft 4.8s ease-in-out infinite;
          }
          .fi-card-right {
            animation: fiFloatCardRight 4.4s ease-in-out infinite;
          }
          .fi-bar-y {
            transform-box: fill-box;
            transform-origin: bottom;
            animation: fiBarScaleY 3.2s ease-in-out infinite;
          }
          .fi-bar-y-alt {
            transform-box: fill-box;
            transform-origin: bottom;
            animation: fiBarScaleYAlt 3.4s ease-in-out infinite;
          }
          .fi-progress {
            transform-box: fill-box;
            transform-origin: left;
            animation: fiProgressSlide 4s ease-in-out infinite;
          }
          .fi-pie {
            transform-box: fill-box;
            transform-origin: center;
            animation: fiPieBreathe 6.5s ease-in-out infinite;
          }
          .fi-dot-pulse {
            animation: fiDotPulse 2.4s ease-in-out infinite;
          }
          @media (prefers-reduced-motion: reduce) {
            .fi-cloud, .fi-coin, .fi-sphere, .fi-board, .fi-card-left, .fi-card-right,
            .fi-bar-y, .fi-bar-y-alt, .fi-progress, .fi-pie, .fi-dot-pulse {
              animation: none !important;
            }
          }
        `}</style>
        <linearGradient id="blobGrad" x1="120" y1="60" x2="480" y2="340" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#93C5FD" stopOpacity="0.65" />
          <stop offset="55%" stopColor="#3B82F6" stopOpacity="0.38" />
          <stop offset="100%" stopColor="#06B2BC" stopOpacity="0.22" />
        </linearGradient>
        <linearGradient id="panelGrad" x1="115" y1="115" x2="465" y2="305" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.96" />
          <stop offset="100%" stopColor="#EFF6FF" stopOpacity="0.92" />
        </linearGradient>
        <linearGradient id="railGrad" x1="115" y1="115" x2="152" y2="305" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#3B82F6" stopOpacity="0.88" />
          <stop offset="100%" stopColor="#073972" stopOpacity="0.9" />
        </linearGradient>
        <linearGradient id="pieGrad" x1="310" y1="140" x2="415" y2="245" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#60A5FA" />
          <stop offset="100%" stopColor="#0684C6" />
        </linearGradient>
        <linearGradient id="barGrad" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#0684C6" />
          <stop offset="100%" stopColor="#073972" />
        </linearGradient>
      </defs>

      {/* Soft Organic Cloud Backdrop */}
      <path
        className="fi-cloud"
        d="M95 290 C65 235, 95 155, 165 135 C195 75, 285 60, 345 100 C415 80, 490 135, 485 215 C510 265, 470 325, 405 320 L145 320 C115 320, 102 308, 95 290 Z"
        fill="url(#blobGrad)"
      />

      {/* Floating Pie Coin Top-Left */}
      <g className="fi-coin">
        <ellipse cx="28" cy="24" rx="24" ry="18" fill="#BFDBFE" />
        <ellipse cx="28" cy="20" rx="24" ry="18" fill="#DBEAFE" stroke="#60A5FA" strokeWidth="1.2" />
        <path d="M28 20 L28 2 A24 18 0 0 1 50 14 Z" fill="#0684C6" />
      </g>

      {/* Small Floating Sphere Top-Right */}
      <g className="fi-sphere">
        <circle cx="468" cy="88" r="10" fill="#60A5FA" opacity="0.85" />
        <circle cx="465" cy="85" r="3" fill="#FFFFFF" opacity="0.6" />
      </g>

      {/* Main Translucent Dashboard Board */}
      <g className="fi-board">
        <rect
          x="112"
          y="116"
          width="344"
          height="194"
          rx="14"
          fill="url(#panelGrad)"
          stroke="#073972"
          strokeWidth="1.5"
          strokeOpacity="0.28"
        />

        {/* Left Blue Sidebar Rail */}
        <path
          d="M126 116 H148 V310 H126 A14 14 0 0 1 112 296 V130 A14 14 0 0 1 126 116 Z"
          fill="url(#railGrad)"
        />
        {[144, 170, 196, 222, 248, 286].map((cy, idx) => (
          <circle
            key={cy}
            cx="130"
            cy={cy}
            r={idx === 5 ? 7 : 6}
            fill="#FFFFFF"
            fillOpacity={idx === 0 ? 0.95 : 0.45}
            className={idx === 0 ? 'fi-dot-pulse' : undefined}
          />
        ))}

        {/* Top Left Skeleton Lines & Status Bars */}
        <rect x="168" y="138" width="54" height="7" rx="3.5" fill="#073972" fillOpacity="0.35" />
        <rect x="168" y="152" width="84" height="5" rx="2.5" fill="#93C5FD" fillOpacity="0.7" />
        <rect x="168" y="164" width="66" height="5" rx="2.5" fill="#93C5FD" fillOpacity="0.5" />

        {/* Mini KPI Dots */}
        <rect x="168" y="182" width="12" height="12" rx="3" fill="#0684C6" fillOpacity="0.55" />
        <rect x="186" y="182" width="12" height="12" rx="3" fill="#06B2BC" fillOpacity="0.55" />
        <rect x="204" y="182" width="12" height="12" rx="3" fill="#073972" fillOpacity="0.45" />

        {/* Horizontal Progress Bars */}
        <rect x="168" y="206" width="86" height="10" rx="5" fill="#DBEAFE" />
        <rect
          x="168"
          y="206"
          width="58"
          height="10"
          rx="5"
          fill="#60A5FA"
          className="fi-progress"
          style={{ animationDelay: '0s' }}
        />
        <rect x="168" y="224" width="86" height="10" rx="5" fill="#DBEAFE" />
        <rect
          x="168"
          y="224"
          width="72"
          height="10"
          rx="5"
          fill="#3B82F6"
          className="fi-progress"
          style={{ animationDelay: '0.7s' }}
        />
        <rect x="168" y="242" width="86" height="10" rx="5" fill="#DBEAFE" />
        <rect
          x="168"
          y="242"
          width="48"
          height="10"
          rx="5"
          fill="#073972"
          className="fi-progress"
          style={{ animationDelay: '1.4s' }}
        />

        {/* Center Pie Chart */}
        <g className="fi-pie">
          <circle cx="332" cy="196" r="46" fill="#DBEAFE" />
          <path d="M332 196 L332 150 A46 46 0 0 1 378 196 Z" fill="url(#pieGrad)" />
          <path d="M332 196 L378 196 A46 46 0 0 1 332 242 Z" fill="#06B2BC" fillOpacity="0.82" />
          <path d="M332 196 L332 242 A46 46 0 1 1 332 150 Z" fill="#93C5FD" fillOpacity="0.72" />
          <line x1="332" y1="150" x2="332" y2="242" stroke="#FFFFFF" strokeWidth="2" />
          <line x1="332" y1="196" x2="378" y2="196" stroke="#FFFFFF" strokeWidth="2" />
        </g>

        {/* Right Mini List Items */}
        {[158, 178, 198].map((y, idx) => (
          <g key={y}>
            <rect
              x="396"
              y={y}
              width="10"
              height="10"
              rx="2.5"
              fill="#0684C6"
              fillOpacity="0.7"
              className="fi-dot-pulse"
              style={{ animationDelay: `${idx * 0.45}s` }}
            />
            <rect x="412" y={y + 2} width="26" height="6" rx="3" fill="#93C5FD" />
          </g>
        ))}

        {/* Bottom Summary Strip inside Board */}
        <rect x="164" y="272" width="276" height="24" rx="6" fill="#EFF6FF" />
        {[178, 264, 350].map((cx) => (
          <g key={cx}>
            <circle cx={cx} cy="284" r="6" fill="#93C5FD" />
            <rect x={cx + 12} y="280" width="44" height="4" rx="2" fill="#073972" fillOpacity="0.35" />
            <rect x={cx + 12} y="287" width="30" height="3" rx="1.5" fill="#93C5FD" />
          </g>
        ))}
      </g>

      {/* Floating Mini Bar Card (Bottom-Left Foreground) */}
      <g className="fi-card-left">
        <rect
          x="52"
          y="238"
          width="88"
          height="64"
          rx="10"
          fill="#FFFFFF"
          stroke="#073972"
          strokeWidth="1.2"
          strokeOpacity="0.3"
        />
        <rect x="66" y="270" width="9" height="22" rx="3" fill="#93C5FD" className="fi-bar-y-alt" style={{ animationDelay: '0s' }} />
        <rect x="81" y="254" width="9" height="38" rx="3" fill="#0684C6" className="fi-bar-y" style={{ animationDelay: '0.4s' }} />
        <rect x="96" y="262" width="9" height="30" rx="3" fill="#06B2BC" className="fi-bar-y-alt" style={{ animationDelay: '0.8s' }} />
        <rect x="111" y="248" width="9" height="44" rx="3" fill="#073972" className="fi-bar-y" style={{ animationDelay: '1.2s' }} />
      </g>

      {/* Isometric Bar Trio Rising (Bottom-Center Foreground) */}
      <g>
        <ellipse cx="352" cy="340" rx="42" ry="10" fill="#DBEAFE" />
        <rect x="322" y="286" width="16" height="52" rx="4" fill="url(#barGrad)" className="fi-bar-y" style={{ animationDelay: '0s' }} />
        <rect x="344" y="302" width="16" height="36" rx="4" fill="#0684C6" className="fi-bar-y-alt" style={{ animationDelay: '0.5s' }} />
        <rect x="366" y="314" width="16" height="24" rx="4" fill="#06B2BC" className="fi-bar-y" style={{ animationDelay: '1s' }} />
      </g>

      {/* Gas Cylinder Accent Badge (Bottom-Right Foreground) */}
      <g className="fi-card-right">
        <rect
          x="426"
          y="246"
          width="76"
          height="62"
          rx="10"
          fill="#FFFFFF"
          stroke="#0684C6"
          strokeWidth="1.2"
          strokeOpacity="0.4"
        />
        {/* Sleek Medical & Industrial Cylinders */}
        <rect x="444" y="262" width="14" height="34" rx="6" fill="#06B2BC" />
        <rect x="448" y="256" width="6" height="6" rx="2" fill="#073972" />
        <circle cx="451" cy="272" r="2" fill="#FFFFFF" className="fi-dot-pulse" />
        <rect x="466" y="266" width="14" height="30" rx="6" fill="#073972" />
        <rect x="470" y="260" width="6" height="6" rx="2" fill="#0684C6" />
        <circle cx="473" cy="276" r="2" fill="#60A5FA" className="fi-dot-pulse" style={{ animationDelay: '0.8s' }} />
      </g>
    </svg>
  );
}

export function LoginScreen() {
  const { loginWithCredentials, users } = usePosStore();
  const [username, setUsername] = React.useState('');
  const [password, setPassword] = React.useState('');
  const [showPassword, setShowPassword] = React.useState(false);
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
    <div className="min-h-screen bg-white dark:bg-background flex items-center justify-center p-6 sm:p-10">
      {/* Clean Borderless Centered Container */}
      <div className="w-full max-w-[1240px] px-2 py-4 sm:px-6 lg:px-10">
        {/* Top-Left Brand Wordmark */}
        <div className="flex items-center gap-2.5 mb-8 lg:mb-10">
          <div className="h-8 w-8 rounded-full border border-border bg-white p-0.5 overflow-hidden shrink-0">
            <img
              src={logoImg}
              alt="F.I Marketing"
              className="h-full w-full rounded-full object-cover"
            />
          </div>
          <span className="text-sm font-bold tracking-wider text-[#073972] dark:text-foreground uppercase">
            F.I Marketing
          </span>
        </div>

        {/* 2-Column Split: Form (Left) + Illustration (Right) */}
        <div className="grid grid-cols-1 items-center gap-12 lg:grid-cols-12 lg:gap-20 xl:gap-24">
          {/* Left Column: Minimalist Login Form */}
          <div className="lg:col-span-5 lg:max-w-[400px] space-y-6">
            <div>
              <h1 className="text-[32px] font-bold tracking-tight text-[#073972] dark:text-foreground leading-tight">
                Login
              </h1>
              <p className="text-xs text-muted-foreground mt-2 leading-relaxed">
                Welcome to log in to your F.I Marketing Gas Retailing POS &amp; Delivery management
                system.
              </p>
            </div>

            {error && (
              <Alert variant="destructive">
                <Lock className="h-4 w-4 shrink-0 mt-0.5" />
                <div>{error}</div>
              </Alert>
            )}

            <form onSubmit={handleSubmit} className="space-y-6">
              <div>
                <label
                  htmlFor="login-email"
                  className="text-xs font-medium text-foreground/80 block mb-1.5"
                >
                  Email
                </label>
                <input
                  id="login-email"
                  type="text"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder="owner@fimarketing.ph"
                  required
                  autoComplete="username"
                  className="w-full border-0 border-b border-border bg-transparent py-2 text-sm text-foreground placeholder:text-muted-foreground/70 focus:border-[#0684C6] focus:outline-none transition-colors"
                />
              </div>

              <div>
                <label
                  htmlFor="login-password"
                  className="text-xs font-medium text-foreground/80 block mb-1.5"
                >
                  Password
                </label>
                <div className="relative">
                  <input
                    id="login-password"
                    type={showPassword ? 'text' : 'password'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Please enter your password"
                    required
                    autoComplete="current-password"
                    className="w-full border-0 border-b border-border bg-transparent py-2 pr-9 text-sm text-foreground placeholder:text-muted-foreground/70 focus:border-[#0684C6] focus:outline-none transition-colors"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    className="absolute right-1 top-1/2 -translate-y-1/2 p-1 text-muted-foreground hover:text-foreground transition-colors"
                  >
                    {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>

              <div className="pt-1">
                <button
                  type="submit"
                  className="inline-flex h-10 items-center justify-center rounded-md bg-[#0684C6] px-10 text-xs font-semibold tracking-widest text-white uppercase shadow-md shadow-[#0684C6]/25 transition-colors hover:bg-[#073972] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0684C6]/50"
                >
                  LOGIN
                </button>
              </div>
            </form>

            {/* Quick Demo Account Buttons */}
            <div className="pt-4 border-t border-border/70 space-y-2">
              <div className="text-[11px] text-muted-foreground">Quick demo sign-in:</div>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => quickLogin('owner')}
                  className="rounded-md border border-border bg-muted/40 px-3 py-1.5 text-xs font-medium text-foreground hover:border-[#0684C6]/50 hover:bg-[#0684C6]/5 transition-colors"
                >
                  Owner (Admin)
                </button>
                <button
                  type="button"
                  onClick={() => quickLogin('staff_manager')}
                  className="rounded-md border border-border bg-muted/40 px-3 py-1.5 text-xs font-medium text-foreground hover:border-[#0684C6]/50 hover:bg-[#0684C6]/5 transition-colors"
                >
                  Staff Manager
                </button>
              </div>
            </div>
          </div>

          {/* Right Column: Editorial Blue Vector Dashboard Illustration */}
          <div className="lg:col-span-7 flex items-center justify-center">
            <LoginHeroGraphic />
          </div>
        </div>
      </div>
    </div>
  );
}
