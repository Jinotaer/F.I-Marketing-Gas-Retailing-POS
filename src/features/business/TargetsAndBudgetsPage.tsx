import * as React from 'react';
import {
  ArrowLeft,
  ArrowRight,
  BarChart3,
  Calendar,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Clock,
  Coins,
  FolderOpen,
  Info,
  LayoutGrid,
  Pencil,
  Percent,
  Plus,
  ReceiptText,
  Search,
  ShoppingBag,
  ShoppingCart,
  Target,
  Trash2,
  Wallet,
} from 'lucide-react';
import {
  Area,
  CartesianGrid,
  ComposedChart,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type {
  CategoryBudgetAllocation,
  MonthlyBudget,
  MonthlyTargetMetricConfig,
  MonthlyTargetMetricKey,
  MonthlyTargetPlan,
} from '@/types/pos';
import { usePosStore } from '@/store/usePosStore';
import { computeFinancialSummary } from '@/lib/domain';
import { formatCurrency, getTodayISO } from '@/lib/utils';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input, Select } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Alert } from '@/components/ui/alert';
import { Dialog } from '@/components/ui/dialog';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';

const MONTH_NAMES = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

function formatBudgetTitle(month: number, year: number): string {
  return `${MONTH_NAMES[Math.max(0, Math.min(11, month - 1))]} ${year}`;
}

const TARGET_METRIC_DEFS: Array<{
  key: MonthlyTargetMetricKey;
  label: string;
  unitType: 'currency' | 'count' | 'percent';
  icon: React.ComponentType<{ className?: string }>;
  accentBar: string;
  accentBg: string;
  accentText: string;
}> = [
  {
    key: 'sales',
    label: 'Sales',
    unitType: 'currency',
    icon: BarChart3,
    accentBar: 'bg-[#073972]',
    accentBg: 'bg-[#073972]/10',
    accentText: 'text-[#073972] dark:text-[#4ea5e9]',
  },
  {
    key: 'order_count',
    label: 'Number of Sales',
    unitType: 'count',
    icon: ShoppingCart,
    accentBar: 'bg-[#0684C6]',
    accentBg: 'bg-[#0684C6]/10',
    accentText: 'text-[#0684C6]',
  },
  {
    key: 'avg_order_value',
    label: 'Average Order Value',
    unitType: 'currency',
    icon: ShoppingBag,
    accentBar: 'bg-indigo-600',
    accentBg: 'bg-indigo-500/10',
    accentText: 'text-indigo-600 dark:text-indigo-400',
  },
  {
    key: 'estimated_profit',
    label: 'Estimated Profit',
    unitType: 'currency',
    icon: Coins,
    accentBar: 'bg-emerald-600',
    accentBg: 'bg-emerald-500/10',
    accentText: 'text-emerald-600 dark:text-emerald-400',
  },
  {
    key: 'profit_margin',
    label: 'Profit Margin',
    unitType: 'percent',
    icon: Percent,
    accentBar: 'bg-amber-600',
    accentBg: 'bg-amber-500/10',
    accentText: 'text-amber-600 dark:text-amber-400',
  },
  {
    key: 'money_balance',
    label: 'Money Balance',
    unitType: 'currency',
    icon: Wallet,
    accentBar: 'bg-[#06B2BC]',
    accentBg: 'bg-[#06B2BC]/10',
    accentText: 'text-[#06B2BC]',
  },
];

function createDefaultTargetMetrics(): Record<MonthlyTargetMetricKey, MonthlyTargetMetricConfig> {
  return {
    sales: { enabled: true, mode: 'value', targetValue: 0 },
    order_count: { enabled: true, mode: 'value', targetValue: 0 },
    avg_order_value: { enabled: true, mode: 'value', targetValue: 0 },
    estimated_profit: { enabled: true, mode: 'value', targetValue: 0 },
    profit_margin: { enabled: true, mode: 'value', targetValue: 0 },
    money_balance: { enabled: true, mode: 'value', targetValue: 0 },
  };
}

export function TargetsPage() {
  const {
    monthlyTargetPlans,
    orders,
    payments,
    expenses,
    moneyAccounts,
    settings,
    upsertMonthlyTargetPlan,
    deleteMonthlyTargetPlan,
  } = usePosStore();

  const today = getTodayISO();
  const [todayYear, todayMonth, todayDay] = today.split('-').map(Number);

  const [selectedPlanId, setSelectedPlanId] = React.useState<string>(
    monthlyTargetPlans[0]?.id ?? ''
  );
  const [chartMetric, setChartMetric] = React.useState<'sales' | 'estimated_profit' | 'order_count'>(
    'sales'
  );
  const [notice, setNotice] = React.useState<{ type: 'success' | 'error'; text: string } | null>(
    null
  );

  // Create / Edit Monthly Targets Modal state
  const [showModal, setShowModal] = React.useState(false);
  const [editingPlanId, setEditingPlanId] = React.useState<string | null>(null);
  const [formMonth, setFormMonth] = React.useState(todayMonth || 12);
  const [formYear, setFormYear] = React.useState(todayYear || 2026);
  const [formMetrics, setFormMetrics] = React.useState<
    Record<MonthlyTargetMetricKey, MonthlyTargetMetricConfig>
  >(createDefaultTargetMetrics);

  React.useEffect(() => {
    if (!monthlyTargetPlans.some((p) => p.id === selectedPlanId)) {
      setSelectedPlanId(monthlyTargetPlans[0]?.id ?? '');
    }
  }, [monthlyTargetPlans, selectedPlanId]);

  const activePlan =
    monthlyTargetPlans.find((p) => p.id === selectedPlanId) ?? monthlyTargetPlans[0] ?? null;

  const computeMonthMetrics = React.useCallback(
    (year: number, month: number): Record<MonthlyTargetMetricKey, number> => {
      const period = `${year}-${String(month).padStart(2, '0')}`;
      const summary = computeFinancialSummary(
        orders,
        payments,
        expenses,
        `${period}-01`,
        `${period}-31`
      );
      const monthOrders = orders.filter(
        (o) => o.status === 'completed' && o.date.startsWith(period)
      );
      const count = monthOrders.length;
      const aov = count > 0 ? summary.grossSales / count : 0;
      const margin = summary.grossSales > 0 ? (summary.netIncome / summary.grossSales) * 100 : 0;
      const totalBalance = moneyAccounts.reduce((s, a) => s + a.balance, 0);
      return {
        sales: summary.grossSales,
        order_count: count,
        avg_order_value: aov,
        estimated_profit: summary.netIncome,
        profit_margin: margin,
        money_balance: totalBalance,
      };
    },
    [orders, payments, expenses, moneyAccounts]
  );

  const getPrevMonth = (year: number, month: number) =>
    month === 1 ? { year: year - 1, month: 12 } : { year, month: month - 1 };

  const resolveEffectiveTarget = (
    cfg: MonthlyTargetMetricConfig,
    prevActual: number
  ): number => {
    if (cfg.mode === 'pct_increase') {
      if (prevActual <= 0) return 0;
      return Number((prevActual * (1 + cfg.targetValue / 100)).toFixed(2));
    }
    return cfg.targetValue;
  };

  const formatMetricVal = (
    unitType: 'currency' | 'count' | 'percent',
    val: number
  ): string => {
    if (unitType === 'currency') return formatCurrency(val, settings.currencySymbol);
    if (unitType === 'percent') return `${val.toFixed(1)}%`;
    return `${Math.round(val)} sales`;
  };

  const openCreateModal = () => {
    setEditingPlanId(null);
    setFormMonth(todayMonth || 12);
    setFormYear(todayYear || 2026);
    setFormMetrics(createDefaultTargetMetrics());
    setShowModal(true);
  };

  const openEditModal = (plan: MonthlyTargetPlan) => {
    setEditingPlanId(plan.id);
    setFormMonth(plan.month);
    setFormYear(plan.year);
    setFormMetrics(JSON.parse(JSON.stringify(plan.metrics)));
    setShowModal(true);
  };

  const handleSaveTargets = (e: React.FormEvent) => {
    e.preventDefault();
    const res = upsertMonthlyTargetPlan({
      id: editingPlanId ?? undefined,
      period: `${formYear}-${String(formMonth).padStart(2, '0')}`,
      month: formMonth,
      year: formYear,
      metrics: formMetrics,
    });
    if (!res.ok || !res.data) {
      setNotice({ type: 'error', text: res.error ?? 'Could not save monthly targets.' });
      return;
    }
    setNotice({
      type: 'success',
      text: 'Monthly targets saved. Business records are unchanged.',
    });
    setSelectedPlanId(res.data.id);
    setShowModal(false);
  };

  const handleDeletePlan = (plan: MonthlyTargetPlan) => {
    if (!window.confirm(`Delete ${formatBudgetTitle(plan.month, plan.year)} targets?`)) return;
    deleteMonthlyTargetPlan(plan.id);
    setNotice({
      type: 'success',
      text: `Deleted ${formatBudgetTitle(plan.month, plan.year)} targets.`,
    });
  };

  const prevForModal = getPrevMonth(formYear, formMonth);
  const prevModalActuals = computeMonthMetrics(prevForModal.year, prevForModal.month);
  const enabledModalCount = Object.values(formMetrics).filter((m) => m.enabled).length;

  // Compute active plan tracker metrics & daily pace chart
  const activeActuals = activePlan
    ? computeMonthMetrics(activePlan.year, activePlan.month)
    : null;
  const activePrev = activePlan ? getPrevMonth(activePlan.year, activePlan.month) : null;
  const activePrevActuals = activePrev
    ? computeMonthMetrics(activePrev.year, activePrev.month)
    : null;

  const daysInActiveMonth = activePlan
    ? new Date(activePlan.year, activePlan.month, 0).getDate()
    : 31;
  const elapsedDays = activePlan
    ? activePlan.year === todayYear && activePlan.month === todayMonth
      ? Math.min(todayDay, daysInActiveMonth)
      : daysInActiveMonth
    : todayDay;
  const remainingDays = Math.max(0, daysInActiveMonth - elapsedDays);
  const monthTimePct = Math.round((elapsedDays / Math.max(1, daysInActiveMonth)) * 100);

  const enabledPlanCards = React.useMemo(() => {
    if (!activePlan || !activeActuals || !activePrevActuals) return [];
    return TARGET_METRIC_DEFS.filter((d) => activePlan.metrics[d.key]?.enabled).map((def) => {
      const cfg = activePlan.metrics[def.key];
      const target = resolveEffectiveTarget(cfg, activePrevActuals[def.key]);
      const actual = activeActuals[def.key];
      const pct = target > 0 ? Math.min(100, (actual / target) * 100) : 0;
      const reached = target > 0 && actual >= target;
      const onPace = target > 0 && pct >= monthTimePct * 0.85;
      return { def, cfg, target, actual, pct, reached, onPace };
    });
  }, [activePlan, activeActuals, activePrevActuals, monthTimePct]);

  const reachedCount = enabledPlanCards.filter((c) => c.reached).length;

  const paceChartData = React.useMemo(() => {
    if (!activePlan || !activePrevActuals) return [];
    const cfg = activePlan.metrics[chartMetric];
    const targetVal = resolveEffectiveTarget(cfg, activePrevActuals[chartMetric]);
    const period = activePlan.period;

    let cumulative = 0;
    const rows: Array<{ day: string; actual: number | null; pace: number }> = [];
    for (let d = 1; d <= daysInActiveMonth; d++) {
      const dayISO = `${period}-${String(d).padStart(2, '0')}`;
      const pace = Number(((targetVal / daysInActiveMonth) * d).toFixed(2));
      if (d <= elapsedDays) {
        const dayOrders = orders.filter((o) => o.status === 'completed' && o.date === dayISO);
        if (chartMetric === 'sales') {
          cumulative += dayOrders.reduce((s, o) => s + o.grandTotal, 0);
        } else if (chartMetric === 'order_count') {
          cumulative += dayOrders.length;
        } else {
          const dayRev = dayOrders.reduce((s, o) => s + o.grandTotal, 0);
          const dayCogs = dayOrders.reduce(
            (s, o) => s + o.items.reduce((is, it) => is + it.unitCost * it.quantity, 0),
            0
          );
          const dayExp = expenses
            .filter((e) => e.date === dayISO)
            .reduce((s, e) => s + e.amount, 0);
          cumulative += dayRev - dayCogs - dayExp;
        }
        rows.push({
          day: `${MONTH_NAMES[activePlan.month - 1].slice(0, 3)} ${d}`,
          actual: Number(cumulative.toFixed(2)),
          pace,
        });
      } else {
        rows.push({
          day: `${MONTH_NAMES[activePlan.month - 1].slice(0, 3)} ${d}`,
          actual: null,
          pace,
        });
      }
    }
    return rows;
  }, [activePlan, activePrevActuals, chartMetric, daysInActiveMonth, elapsedDays, orders, expenses]);

  return (
    <div className="space-y-6">
      {notice && (
        <Alert variant={notice.type === 'error' ? 'destructive' : 'success'}>
          <CheckCircle2 className="h-4 w-4 mt-0.5 shrink-0" />
          <div>{notice.text}</div>
        </Alert>
      )}

      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-[22px] font-semibold tracking-tight">
            {activePlan
              ? `${formatBudgetTitle(activePlan.month, activePlan.year)} Targets`
              : 'Monthly Targets'}
          </h1>
          <p className="text-xs text-muted-foreground mt-0.5">
            Track monthly gas sales, order volume, margin, and cash balance pace against your goals.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {monthlyTargetPlans.length > 0 && (
            <Select
              aria-label="Select target month"
              value={selectedPlanId}
              onChange={(e) => setSelectedPlanId(e.target.value)}
              className="h-9 w-44 text-xs font-medium"
            >
              {monthlyTargetPlans.map((p) => (
                <option key={p.id} value={p.id}>
                  {formatBudgetTitle(p.month, p.year)}
                </option>
              ))}
            </Select>
          )}
          {activePlan && (
            <>
              <Button
                size="sm"
                variant="outline"
                className="text-destructive border-destructive/30 hover:bg-destructive/10"
                onClick={() => handleDeletePlan(activePlan)}
              >
                <Trash2 className="h-3.5 w-3.5" />
                Delete
              </Button>
              <Button size="sm" variant="outline" onClick={() => openEditModal(activePlan)}>
                <Pencil className="h-3.5 w-3.5" />
                Edit Targets
              </Button>
            </>
          )}
          <Button size="sm" onClick={openCreateModal}>
            <Plus className="h-4 w-4" />
            Set Monthly Targets
          </Button>
        </div>
      </div>

      {!activePlan ? (
        <Card>
          <CardContent className="py-12 text-center space-y-3">
            <Target className="h-8 w-8 mx-auto text-muted-foreground/60" />
            <div className="text-sm font-medium">No monthly targets configured yet</div>
            <p className="text-xs text-muted-foreground max-w-sm mx-auto">
              Create a monthly target plan to track gas revenue, order volume, profit margin, and
              cash balance goals.
            </p>
            <Button size="sm" onClick={openCreateModal}>
              <Plus className="h-4 w-4" />
              Set Monthly Targets
            </Button>
          </CardContent>
        </Card>
      ) : (
        <>
          {/* Month Pace Summary Bar (Original F.I. Marketing Clean Operate UI) */}
          <div className="rounded-xl border border-border bg-card p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-4 text-xs">
              <div className="flex items-center gap-2 font-medium text-foreground">
                <Target className="h-4 w-4 text-primary" />
                <span className="tabular-nums">
                  <strong>{reachedCount}</strong> of <strong>{enabledPlanCards.length}</strong>{' '}
                  targets reached
                </span>
              </div>
              <div className="flex items-center gap-5 text-muted-foreground tabular-nums">
                <span className="inline-flex items-center gap-1.5">
                  <Calendar className="h-3.5 w-3.5" />
                  Day {elapsedDays} of {daysInActiveMonth}
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <Clock className="h-3.5 w-3.5" />
                  {remainingDays} days remaining
                </span>
              </div>
            </div>

            <div className="space-y-1.5">
              <div className="relative h-2 w-full rounded-full bg-muted overflow-hidden">
                <div
                  className="h-full rounded-full bg-primary transition-all"
                  style={{ width: `${monthTimePct}%` }}
                />
              </div>
              <div className="flex items-center justify-between text-[11px] text-muted-foreground tabular-nums">
                <span>{MONTH_NAMES[activePlan.month - 1].slice(0, 3)} 1</span>
                <span className="font-medium text-primary">
                  Today ({MONTH_NAMES[activePlan.month - 1].slice(0, 3)} {elapsedDays}) ·{' '}
                  {monthTimePct}% of month elapsed
                </span>
                <span>
                  {MONTH_NAMES[activePlan.month - 1].slice(0, 3)} {daysInActiveMonth}
                </span>
              </div>
            </div>
          </div>

          {/* 6 Metric Target Cards (3x2 grid — crisp linear bars & status pills) */}
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
            {enabledPlanCards.map(({ def, target, actual, pct, reached, onPace }) => {
              const Icon = def.icon;
              const statusLabel = reached
                ? 'Reached'
                : target === 0
                ? 'No goal'
                : onPace
                ? 'On track'
                : 'Behind pace';
              const dotClass = reached
                ? 'bg-emerald-500'
                : target === 0
                ? 'bg-slate-400'
                : onPace
                ? 'bg-[#0684C6]'
                : 'bg-amber-500';

              return (
                <div
                  key={def.key}
                  className="rounded-xl border border-border bg-card p-4 flex flex-col justify-between gap-4"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2.5">
                      <div
                        className={`flex h-8 w-8 items-center justify-center rounded-lg ${def.accentBg} ${def.accentText}`}
                      >
                        <Icon className="h-4 w-4" />
                      </div>
                      <span className="text-xs font-semibold text-foreground">{def.label}</span>
                    </div>
                    <span className="inline-flex items-center gap-1.5 rounded-md border border-border bg-background px-2 py-0.5 text-[11px] font-medium text-foreground">
                      <span className={`h-1.5 w-1.5 rounded-full ${dotClass}`} />
                      {statusLabel}
                    </span>
                  </div>

                  <div>
                    <div className="text-2xl font-bold tracking-tight tabular-nums text-foreground">
                      {formatMetricVal(def.unitType, actual)}
                    </div>
                    <div className="text-xs text-muted-foreground mt-0.5 tabular-nums">
                      Goal: {target > 0 ? formatMetricVal(def.unitType, target) : 'Not set'}
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between text-[11px] tabular-nums">
                      <span className="text-muted-foreground">Progress</span>
                      <span className="font-semibold text-foreground">{pct.toFixed(1)}%</span>
                    </div>
                    <div className="h-1.5 w-full rounded-full bg-muted overflow-hidden">
                      <div
                        className={`h-full rounded-full transition-all ${def.accentBar}`}
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Cumulative Pace Chart */}
          <Card>
            <CardHeader className="pb-3">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <CardTitle className="text-base">Monthly Goal Pace</CardTitle>
                  <CardDescription>
                    Cumulative actual performance through today compared against even daily target
                    pace.
                  </CardDescription>
                </div>
                <div className="inline-flex rounded-lg border border-border bg-muted/40 p-0.5 text-xs">
                  {(
                    [
                      ['sales', 'Sales'],
                      ['estimated_profit', 'Estimated Profit'],
                      ['order_count', 'Number of Sales'],
                    ] as const
                  ).map(([key, label]) => (
                    <button
                      key={key}
                      type="button"
                      onClick={() => setChartMetric(key)}
                      className={`rounded-md px-3 py-1.5 font-medium transition-colors ${
                        chartMetric === key
                          ? 'bg-primary text-primary-foreground'
                          : 'text-muted-foreground hover:text-foreground'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>
            </CardHeader>
            <CardContent className="h-64 pt-1">
              <ResponsiveContainer width="100%" height="100%">
                <ComposedChart data={paceChartData} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" vertical={false} />
                  <XAxis
                    dataKey="day"
                    tick={{ fontSize: 11, fill: 'hsl(var(--muted-foreground))' }}
                    interval={4}
                    axisLine={false}
                    tickLine={false}
                  />
                  <YAxis
                    tick={{ fontSize: 11, fill: 'hsl(var(--muted-foreground))' }}
                    axisLine={false}
                    tickLine={false}
                    width={58}
                  />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: 'hsl(var(--card))',
                      borderColor: 'hsl(var(--border))',
                      borderRadius: '10px',
                      fontSize: '12px',
                    }}
                  />
                  <Area
                    type="monotone"
                    dataKey="actual"
                    name="Actual"
                    stroke="#073972"
                    strokeWidth={2}
                    fill="#0684C6"
                    fillOpacity={0.14}
                    connectNulls={false}
                  />
                  <Line
                    type="monotone"
                    dataKey="pace"
                    name="Target Pace"
                    stroke="#06B2BC"
                    strokeWidth={2}
                    strokeDasharray="5 5"
                    dot={false}
                  />
                </ComposedChart>
              </ResponsiveContainer>
            </CardContent>
          </Card>
        </>
      )}

      {/* CREATE / EDIT MONTHLY TARGETS MODAL (Inspired by Screenshot 1, native F.I. Marketing UI) */}
      <Dialog
        open={showModal}
        onOpenChange={(open) => {
          setShowModal(open);
          if (!open) setEditingPlanId(null);
        }}
        title={
          editingPlanId
            ? `Edit Monthly Targets (${formatBudgetTitle(formMonth, formYear)})`
            : 'Create Monthly Targets'
        }
        description="Use last month's results to plan your next goal. Turn off targets you don't want to track."
        className="max-w-4xl"
      >
        <form onSubmit={handleSaveTargets} className="space-y-4">
          {/* Month & Year Bar */}
          <div className="rounded-xl border border-border bg-muted/20 px-4 py-3 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2.5">
              <span className="text-xs font-semibold">Target month</span>
              <Select
                value={String(formMonth)}
                onChange={(e) => setFormMonth(Number(e.target.value))}
                className="h-8 w-36 text-xs"
                disabled={Boolean(editingPlanId)}
              >
                {MONTH_NAMES.map((m, i) => (
                  <option key={m} value={i + 1}>
                    {m}
                  </option>
                ))}
              </Select>
              <span className="text-xs font-semibold">Year</span>
              <Select
                value={String(formYear)}
                onChange={(e) => setFormYear(Number(e.target.value))}
                className="h-8 w-24 text-xs"
                disabled={Boolean(editingPlanId)}
              >
                {[2025, 2026, 2027, 2028].map((y) => (
                  <option key={y} value={y}>
                    {y}
                  </option>
                ))}
              </Select>
            </div>
            <div className="text-xs text-muted-foreground">
              Comparing with{' '}
              <strong className="text-foreground">
                {formatBudgetTitle(prevForModal.month, prevForModal.year)}
              </strong>
            </div>
          </div>

          {/* 6 Toggleable Metric Config Cards */}
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3 max-h-[52vh] overflow-y-auto pr-1">
            {TARGET_METRIC_DEFS.map((def) => {
              const Icon = def.icon;
              const cfg = formMetrics[def.key];
              const prevVal = prevModalActuals[def.key];
              const previewTarget = resolveEffectiveTarget(cfg, prevVal);

              return (
                <div
                  key={def.key}
                  className={`rounded-xl border p-3.5 space-y-3 transition-opacity ${
                    cfg.enabled
                      ? 'border-border bg-card'
                      : 'border-border/60 bg-muted/20 opacity-60'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <div
                        className={`flex h-7 w-7 items-center justify-center rounded-lg ${def.accentBg} ${def.accentText}`}
                      >
                        <Icon className="h-3.5 w-3.5" />
                      </div>
                      <span className="text-xs font-semibold">{def.label}</span>
                    </div>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={cfg.enabled}
                      onClick={() =>
                        setFormMetrics((prev) => ({
                          ...prev,
                          [def.key]: { ...prev[def.key], enabled: !prev[def.key].enabled },
                        }))
                      }
                      className={`relative inline-flex h-5 w-9 shrink-0 cursor-pointer rounded-full transition-colors ${
                        cfg.enabled ? 'bg-primary' : 'bg-muted-foreground/30'
                      }`}
                    >
                      <span
                        className={`inline-block h-4 w-4 transform rounded-full bg-white shadow transition-transform mt-0.5 ${
                          cfg.enabled ? 'translate-x-4' : 'translate-x-0.5'
                        }`}
                      />
                    </button>
                  </div>

                  {/* Value vs % increase switch */}
                  <div className="grid grid-cols-2 rounded-lg border border-border bg-muted/40 p-0.5 text-[11px]">
                    <button
                      type="button"
                      disabled={!cfg.enabled}
                      onClick={() =>
                        setFormMetrics((prev) => ({
                          ...prev,
                          [def.key]: { ...prev[def.key], mode: 'value' },
                        }))
                      }
                      className={`rounded-md py-1 font-medium transition-colors ${
                        cfg.mode === 'value'
                          ? 'bg-primary text-primary-foreground'
                          : 'text-muted-foreground hover:text-foreground'
                      }`}
                    >
                      Value
                    </button>
                    <button
                      type="button"
                      disabled={!cfg.enabled}
                      onClick={() =>
                        setFormMetrics((prev) => ({
                          ...prev,
                          [def.key]: { ...prev[def.key], mode: 'pct_increase' },
                        }))
                      }
                      className={`rounded-md py-1 font-medium transition-colors ${
                        cfg.mode === 'pct_increase'
                          ? 'bg-primary text-primary-foreground'
                          : 'text-muted-foreground hover:text-foreground'
                      }`}
                    >
                      % increase
                    </button>
                  </div>

                  <div>
                    <label className="text-[11px] font-medium text-muted-foreground block mb-1">
                      {cfg.mode === 'value' ? 'Target value' : '% increase over previous month'}
                    </label>
                    <div className="relative">
                      {cfg.mode === 'value' && def.unitType === 'currency' && (
                        <span className="absolute left-2.5 top-1/2 -translate-y-1/2 text-xs text-muted-foreground">
                          {settings.currencySymbol}
                        </span>
                      )}
                      <Input
                        type="number"
                        min={0}
                        step="any"
                        disabled={!cfg.enabled}
                        value={cfg.targetValue || ''}
                        onChange={(e) =>
                          setFormMetrics((prev) => ({
                            ...prev,
                            [def.key]: {
                              ...prev[def.key],
                              targetValue: Math.max(0, Number(e.target.value) || 0),
                            },
                          }))
                        }
                        placeholder="Enter target"
                        className={`h-8 text-xs tabular-nums ${
                          cfg.mode === 'value' && def.unitType === 'currency' ? 'pl-6' : ''
                        } ${cfg.mode === 'pct_increase' || def.unitType === 'percent' ? 'pr-7' : ''}`}
                      />
                      {(cfg.mode === 'pct_increase' || def.unitType === 'percent') && (
                        <span className="absolute right-2.5 top-1/2 -translate-y-1/2 text-xs text-muted-foreground">
                          %
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-2 rounded-lg bg-muted/40 px-2.5 py-2 text-[11px] tabular-nums">
                    <div>
                      <div className="text-muted-foreground">
                        {MONTH_NAMES[prevForModal.month - 1].slice(0, 3)}
                      </div>
                      <div className="font-semibold text-foreground">
                        {formatMetricVal(def.unitType, prevVal)}
                      </div>
                    </div>
                    <div className="border-l border-border pl-2">
                      <div className="text-muted-foreground">Your target</div>
                      <div className="font-semibold text-primary">
                        {previewTarget > 0 ? formatMetricVal(def.unitType, previewTarget) : '—'}
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-border">
            <span className="inline-flex items-center gap-1.5 text-xs font-medium text-foreground">
              <Check className="h-4 w-4 text-emerald-600" />
              {enabledModalCount} target{enabledModalCount === 1 ? '' : 's'} selected
            </span>
            <div className="flex items-center gap-2">
              <Button type="button" variant="outline" onClick={() => setShowModal(false)}>
                Cancel
              </Button>
              <Button type="submit">Save Monthly Targets</Button>
            </div>
          </div>
        </form>
      </Dialog>
    </div>
  );
}

export function BudgetsPage() {
  const {
    monthlyBudgets,
    businessCategories,
    expenses,
    purchases,
    settings,
    upsertMonthlyBudget,
    deleteMonthlyBudget,
  } = usePosStore();

  const today = getTodayISO();
  const [todayYear, todayMonth] = today.split('-').map(Number);

  const [periodFilter, setPeriodFilter] = React.useState('all');
  const [trackingBudgetId, setTrackingBudgetId] = React.useState<string | null>(null);
  const [showCalcInfo, setShowCalcInfo] = React.useState(false);
  const [notice, setNotice] = React.useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // Create / Edit Monthly Budget Modal state
  const [showBudgetModal, setShowBudgetModal] = React.useState(false);
  const [editingBudgetId, setEditingBudgetId] = React.useState<string | null>(null);
  const [formMonth, setFormMonth] = React.useState(todayMonth || 12);
  const [formYear, setFormYear] = React.useState(todayYear || 2026);
  const [overallExpenseInput, setOverallExpenseInput] = React.useState('');
  const [overallPurchaseInput, setOverallPurchaseInput] = React.useState('');
  const [allocations, setAllocations] = React.useState<CategoryBudgetAllocation[]>([]);

  // Add Category Budget Picker Modal state (connected live to businessCategories)
  const [showPickerModal, setShowPickerModal] = React.useState(false);
  const [pickerTab, setPickerTab] = React.useState<'all' | 'expenses' | 'purchases'>('all');
  const [pickerSearch, setPickerSearch] = React.useState('');
  const [pickerSelectedIds, setPickerSelectedIds] = React.useState<string[]>([]);

  const budgetableCategories = React.useMemo(
    () =>
      businessCategories.filter(
        (c) => c.status === 'active' && (c.kind === 'expenses' || c.kind === 'purchases')
      ),
    [businessCategories]
  );

  const computePeriodActuals = React.useCallback(
    (period: string) => {
      const monthExpenses = expenses.filter((e) => e.date.startsWith(period));
      const monthPurchases = purchases.filter((p) => p.date.startsWith(period));
      const totalExpenses = monthExpenses.reduce((s, e) => s + e.amount, 0);
      const totalPurchases = monthPurchases.reduce((s, p) => s + p.totalCost, 0);

      const getCategoryActual = (alloc: CategoryBudgetAllocation): number => {
        if (alloc.kind === 'expenses') {
          const catLower = alloc.categoryName.toLowerCase();
          return monthExpenses
            .filter((e) => {
              const eLabel = e.category.replace('_', ' ').toLowerCase();
              return catLower.includes(eLabel) || eLabel.includes(catLower.split(' ')[0]);
            })
            .reduce((s, e) => s + e.amount, 0);
        }
        return totalPurchases;
      };

      return { totalExpenses, totalPurchases, getCategoryActual };
    },
    [expenses, purchases]
  );

  const openCreateModal = () => {
    setEditingBudgetId(null);
    setFormMonth(todayMonth || 12);
    setFormYear(todayYear || 2026);
    setOverallExpenseInput('');
    setOverallPurchaseInput('');
    setAllocations([]);
    setShowBudgetModal(true);
  };

  const openEditModal = (b: MonthlyBudget) => {
    setEditingBudgetId(b.id);
    setFormMonth(b.month);
    setFormYear(b.year);
    setOverallExpenseInput(b.overallExpenseBudget != null ? String(b.overallExpenseBudget) : '');
    setOverallPurchaseInput(b.overallPurchaseBudget != null ? String(b.overallPurchaseBudget) : '');
    setAllocations(b.categoryAllocations.map((a) => ({ ...a })));
    setShowBudgetModal(true);
  };

  const openCategoryPicker = () => {
    setPickerTab('all');
    setPickerSearch('');
    setPickerSelectedIds(allocations.map((a) => a.categoryId));
    setShowPickerModal(true);
  };

  const handleConfirmCategoryPicker = () => {
    const next: CategoryBudgetAllocation[] = pickerSelectedIds
      .map((catId) => {
        const existing = allocations.find((a) => a.categoryId === catId);
        if (existing) return existing;
        const cat = budgetableCategories.find((c) => c.id === catId);
        if (!cat || (cat.kind !== 'expenses' && cat.kind !== 'purchases')) return null;
        return {
          categoryId: cat.id,
          categoryName: cat.name,
          kind: cat.kind,
          amount: 0,
        };
      })
      .filter((x): x is CategoryBudgetAllocation => x !== null);
    setAllocations(next);
    setShowPickerModal(false);
  };

  const duplicateForPeriod = React.useMemo(() => {
    const p = `${formYear}-${String(formMonth).padStart(2, '0')}`;
    return monthlyBudgets.find((b) => b.period === p && b.id !== editingBudgetId) ?? null;
  }, [monthlyBudgets, formYear, formMonth, editingBudgetId]);

  const handleSaveMonthlyBudget = (e: React.FormEvent) => {
    e.preventDefault();
    const overallExp =
      overallExpenseInput.trim() === '' ? null : Math.max(0, Number(overallExpenseInput) || 0);
    const overallPur =
      overallPurchaseInput.trim() === '' ? null : Math.max(0, Number(overallPurchaseInput) || 0);

    const res = upsertMonthlyBudget({
      id: editingBudgetId ?? undefined,
      period: `${formYear}-${String(formMonth).padStart(2, '0')}`,
      month: formMonth,
      year: formYear,
      overallExpenseBudget: overallExp,
      overallPurchaseBudget: overallPur,
      categoryAllocations: allocations,
    });
    if (!res.ok || !res.data) {
      setNotice({ type: 'error', text: res.error ?? 'Could not save monthly budget.' });
      return;
    }
    setNotice({
      type: 'success',
      text: 'Monthly budget saved. Business records are unchanged.',
    });
    setShowBudgetModal(false);
    setTrackingBudgetId(res.data.id);
  };

  const handleDeleteBudget = (b: MonthlyBudget) => {
    if (!window.confirm(`Delete ${formatBudgetTitle(b.month, b.year)} budget?`)) return;
    deleteMonthlyBudget(b.id);
    if (trackingBudgetId === b.id) setTrackingBudgetId(null);
    setNotice({
      type: 'success',
      text: `Deleted ${formatBudgetTitle(b.month, b.year)} budget.`,
    });
  };

  const allocatedExpenseSum = allocations
    .filter((a) => a.kind === 'expenses')
    .reduce((s, a) => s + a.amount, 0);
  const allocatedPurchaseSum = allocations
    .filter((a) => a.kind === 'purchases')
    .reduce((s, a) => s + a.amount, 0);

  const visibleBudgets = monthlyBudgets.filter(
    (b) => periodFilter === 'all' || b.period === periodFilter
  );

  const trackingBudget = trackingBudgetId
    ? monthlyBudgets.find((b) => b.id === trackingBudgetId) ?? null
    : null;

  // Filtered categories for the Add Category Budget picker modal
  const pickerExpenseCats = budgetableCategories.filter(
    (c) =>
      c.kind === 'expenses' &&
      (pickerTab === 'all' || pickerTab === 'expenses') &&
      c.name.toLowerCase().includes(pickerSearch.trim().toLowerCase())
  );
  const pickerPurchaseCats = budgetableCategories.filter(
    (c) =>
      c.kind === 'purchases' &&
      (pickerTab === 'all' || pickerTab === 'purchases') &&
      c.name.toLowerCase().includes(pickerSearch.trim().toLowerCase())
  );

  return (
    <div className="space-y-6">
      {notice && (
        <Alert variant={notice.type === 'error' ? 'destructive' : 'success'}>
          <CheckCircle2 className="h-4 w-4 mt-0.5 shrink-0" />
          <div>{notice.text}</div>
        </Alert>
      )}

      {/* DETAIL TRACKER VIEW (GrowNegosyo Screenshot 3) */}
      {trackingBudget ? (
        (() => {
          const { totalExpenses, totalPurchases, getCategoryActual } = computePeriodActuals(
            trackingBudget.period
          );
          const expPct =
            trackingBudget.overallExpenseBudget && trackingBudget.overallExpenseBudget > 0
              ? Math.min(100, Math.round((totalExpenses / trackingBudget.overallExpenseBudget) * 100))
              : 0;
          const purPct =
            trackingBudget.overallPurchaseBudget && trackingBudget.overallPurchaseBudget > 0
              ? Math.min(
                  100,
                  Math.round((totalPurchases / trackingBudget.overallPurchaseBudget) * 100)
                )
              : 0;

          return (
            <div className="space-y-5">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div>
                  <h1 className="text-[22px] font-semibold tracking-tight">
                    {formatBudgetTitle(trackingBudget.month, trackingBudget.year)} Budget
                  </h1>
                  <p className="text-xs text-muted-foreground mt-0.5">
                    Monitor spending against the limits you planned.
                  </p>
                  <div className="flex items-center gap-2 mt-2">
                    <Badge variant="success">In Progress</Badge>
                    <span className="text-xs text-muted-foreground">
                      Actuals through {today} · Asia/Manila
                    </span>
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => setTrackingBudgetId(null)}
                  >
                    <ArrowLeft className="h-3.5 w-3.5" />
                    Back to Monthly Budgets
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    className="text-destructive border-destructive/30 hover:bg-destructive/10"
                    onClick={() => handleDeleteBudget(trackingBudget)}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    Delete Budget
                  </Button>
                  <Button size="sm" onClick={() => openEditModal(trackingBudget)}>
                    <Pencil className="h-3.5 w-3.5" />
                    Edit Budget
                  </Button>
                </div>
              </div>

              {/* Overall Expense & Purchase Budget Cards */}
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                <Card>
                  <CardContent className="p-5 space-y-3">
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-3">
                        <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
                          <ReceiptText className="h-5 w-5" />
                        </div>
                        <div>
                          <div className="text-xs font-medium text-muted-foreground">
                            Expense Budget
                          </div>
                          <div className="text-lg font-bold tabular-nums mt-0.5">
                            {trackingBudget.overallExpenseBudget != null ? (
                              <>
                                {formatCurrency(totalExpenses, settings.currencySymbol)}{' '}
                                <span className="text-sm font-normal text-muted-foreground">
                                  / {formatCurrency(trackingBudget.overallExpenseBudget, settings.currencySymbol)}
                                </span>
                              </>
                            ) : (
                              <>
                                Unavailable{' '}
                                <span className="text-sm font-normal text-muted-foreground">
                                  / Not tracked
                                </span>
                              </>
                            )}
                          </div>
                        </div>
                      </div>
                      <Badge
                        variant={
                          trackingBudget.overallExpenseBudget == null
                            ? 'secondary'
                            : totalExpenses > trackingBudget.overallExpenseBudget
                            ? 'destructive'
                            : 'success'
                        }
                      >
                        {trackingBudget.overallExpenseBudget == null
                          ? 'Not tracked'
                          : totalExpenses > trackingBudget.overallExpenseBudget
                          ? 'Over Budget'
                          : 'Within Budget'}
                      </Badge>
                    </div>
                    <div className="h-2 w-full rounded-full bg-muted overflow-hidden">
                      <div
                        className={`h-full rounded-full transition-all ${
                          trackingBudget.overallExpenseBudget != null &&
                          totalExpenses > trackingBudget.overallExpenseBudget
                            ? 'bg-destructive'
                            : 'bg-primary'
                        }`}
                        style={{
                          width: `${trackingBudget.overallExpenseBudget != null ? expPct : 0}%`,
                        }}
                      />
                    </div>
                    <div className="text-xs text-muted-foreground">
                      {trackingBudget.overallExpenseBudget != null
                        ? `${expPct}% of overall monthly expense budget used`
                        : 'No overall budget configured.'}
                    </div>
                  </CardContent>
                </Card>

                <Card>
                  <CardContent className="p-5 space-y-3">
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-3">
                        <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-sky-500/10 text-sky-600 dark:text-sky-400">
                          <ShoppingBag className="h-5 w-5" />
                        </div>
                        <div>
                          <div className="text-xs font-medium text-muted-foreground">
                            Purchase Budget
                          </div>
                          <div className="text-lg font-bold tabular-nums mt-0.5">
                            {trackingBudget.overallPurchaseBudget != null ? (
                              <>
                                {formatCurrency(totalPurchases, settings.currencySymbol)}{' '}
                                <span className="text-sm font-normal text-muted-foreground">
                                  / {formatCurrency(trackingBudget.overallPurchaseBudget, settings.currencySymbol)}
                                </span>
                              </>
                            ) : (
                              <>
                                Unavailable{' '}
                                <span className="text-sm font-normal text-muted-foreground">
                                  / Not tracked
                                </span>
                              </>
                            )}
                          </div>
                        </div>
                      </div>
                      <Badge
                        variant={
                          trackingBudget.overallPurchaseBudget == null
                            ? 'secondary'
                            : totalPurchases > trackingBudget.overallPurchaseBudget
                            ? 'destructive'
                            : 'success'
                        }
                      >
                        {trackingBudget.overallPurchaseBudget == null
                          ? 'Not tracked'
                          : totalPurchases > trackingBudget.overallPurchaseBudget
                          ? 'Over Budget'
                          : 'Within Budget'}
                      </Badge>
                    </div>
                    <div className="h-2 w-full rounded-full bg-muted overflow-hidden">
                      <div
                        className={`h-full rounded-full transition-all ${
                          trackingBudget.overallPurchaseBudget != null &&
                          totalPurchases > trackingBudget.overallPurchaseBudget
                            ? 'bg-destructive'
                            : 'bg-[#0684C6]'
                        }`}
                        style={{
                          width: `${trackingBudget.overallPurchaseBudget != null ? purPct : 0}%`,
                        }}
                      />
                    </div>
                    <div className="text-xs text-muted-foreground">
                      {trackingBudget.overallPurchaseBudget != null
                        ? `${purPct}% of overall monthly purchase budget used`
                        : 'No overall budget configured.'}
                    </div>
                  </CardContent>
                </Card>
              </div>

              {/* Category Budgets Table (Connected to Business Categories) */}
              <Card>
                <CardHeader className="pb-3">
                  <CardTitle className="text-base">Category Budgets</CardTitle>
                  <CardDescription>
                    Selected Business Categories only. Expense and purchase allocations stay separate and do not change your overall budgets.
                  </CardDescription>
                </CardHeader>
                <CardContent className="p-0">
                  <Table>
                    <TableHeader>
                      <TableRow className="hover:bg-transparent">
                        <TableHead className="pl-5">Category</TableHead>
                        <TableHead>Spending / Budget</TableHead>
                        <TableHead className="w-56">Usage</TableHead>
                        <TableHead className="text-right pr-5">Status</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {trackingBudget.categoryAllocations.length === 0 ? (
                        <TableRow className="hover:bg-transparent">
                          <TableCell
                            colSpan={4}
                            className="text-center py-8 text-sm text-muted-foreground"
                          >
                            No category budgets tracked yet. Click <strong>Edit Budget</strong> to add Business Categories.
                          </TableCell>
                        </TableRow>
                      ) : (
                        trackingBudget.categoryAllocations.map((alloc) => {
                          const spent = getCategoryActual(alloc);
                          const pct =
                            alloc.amount > 0
                              ? Math.min(100, Math.round((spent / alloc.amount) * 100))
                              : 0;
                          const over = alloc.amount > 0 && spent > alloc.amount;
                          const near = !over && pct >= 80;
                          return (
                            <TableRow key={alloc.categoryId}>
                              <TableCell className="pl-5">
                                <div className="flex items-center gap-3">
                                  <div
                                    className={`flex h-8 w-8 items-center justify-center rounded-lg ${
                                      alloc.kind === 'expenses'
                                        ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400'
                                        : 'bg-sky-500/10 text-sky-600 dark:text-sky-400'
                                    }`}
                                  >
                                    {alloc.kind === 'expenses' ? (
                                      <ReceiptText className="h-4 w-4" />
                                    ) : (
                                      <ShoppingCart className="h-4 w-4" />
                                    )}
                                  </div>
                                  <div>
                                    <div className="font-medium text-sm">{alloc.categoryName}</div>
                                    <div className="text-[11px] text-muted-foreground capitalize">
                                      {alloc.kind}
                                    </div>
                                  </div>
                                </div>
                              </TableCell>
                              <TableCell className="text-sm tabular-nums">
                                <span className="font-semibold">
                                  {formatCurrency(spent, settings.currencySymbol)}
                                </span>{' '}
                                <span className="text-muted-foreground">
                                  / {formatCurrency(alloc.amount, settings.currencySymbol)}
                                </span>
                              </TableCell>
                              <TableCell>
                                <div className="flex items-center gap-2.5">
                                  <span className="text-xs text-muted-foreground tabular-nums w-8">
                                    {pct}%
                                  </span>
                                  <div className="h-1.5 flex-1 rounded-full bg-muted overflow-hidden">
                                    <div
                                      className={`h-full rounded-full ${
                                        over
                                          ? 'bg-destructive'
                                          : near
                                          ? 'bg-amber-500'
                                          : 'bg-primary'
                                      }`}
                                      style={{ width: `${pct}%` }}
                                    />
                                  </div>
                                </div>
                              </TableCell>
                              <TableCell className="text-right pr-5">
                                <Badge variant={over ? 'destructive' : near ? 'warning' : 'success'}>
                                  {over ? 'Over Budget' : near ? 'Near Limit' : 'Within Budget'}
                                </Badge>
                              </TableCell>
                            </TableRow>
                          );
                        })
                      )}
                    </TableBody>
                  </Table>
                </CardContent>
              </Card>

              {/* How this is calculated collapsible bar */}
              <div className="rounded-xl border border-border bg-card">
                <button
                  type="button"
                  onClick={() => setShowCalcInfo((v) => !v)}
                  className="flex w-full items-center gap-2 px-4 py-3 text-left text-xs font-medium text-foreground hover:bg-muted/30 rounded-xl transition-colors"
                >
                  {showCalcInfo ? (
                    <ChevronDown className="h-3.5 w-3.5 text-muted-foreground" />
                  ) : (
                    <ChevronRight className="h-3.5 w-3.5 text-muted-foreground" />
                  )}
                  How this is calculated
                </button>
                {showCalcInfo && (
                  <div className="border-t border-border px-4 py-3 text-xs text-muted-foreground space-y-1">
                    <p>
                      • Expense actuals sum all daily operating expenses logged during{' '}
                      <strong>{trackingBudget.period}</strong>.
                    </p>
                    <p>
                      • Purchase actuals sum all gas restock &amp; cylinder purchase orders dated in{' '}
                      <strong>{trackingBudget.period}</strong>.
                    </p>
                    <p>
                      • Category allocations are linked directly to your active{' '}
                      <strong>Business Categories</strong> (Expenses &amp; Purchases domains). Budgets
                      are for tracking and planning only—transactions are never blocked.
                    </p>
                  </div>
                )}
              </div>
            </div>
          );
        })()
      ) : (
        /* MONTHLY BUDGETS OVERVIEW GRID (GrowNegosyo Screenshot 5) */
        <div className="space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <h1 className="text-[22px] font-semibold tracking-tight">Monthly Budgets</h1>
              <p className="text-xs text-muted-foreground mt-0.5">
                Keep monthly spending in view, one budget at a time.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2.5">
              <Select
                aria-label="Filter monthly budgets by month"
                value={periodFilter}
                onChange={(e) => setPeriodFilter(e.target.value)}
                className="h-9 w-48 text-xs font-medium"
              >
                <option value="all">All months &amp; years</option>
                {monthlyBudgets.map((b) => (
                  <option key={b.id} value={b.period}>
                    {formatBudgetTitle(b.month, b.year)}
                  </option>
                ))}
              </Select>
              <Button size="sm" onClick={openCreateModal}>
                <Plus className="h-4 w-4" />
                Create Monthly Budget
              </Button>
            </div>
          </div>

          {visibleBudgets.length === 0 ? (
            <Card>
              <CardContent className="py-12 text-center space-y-3">
                <Wallet className="h-8 w-8 mx-auto text-muted-foreground/60" />
                <div className="text-sm font-medium">No monthly budgets configured yet</div>
                <p className="text-xs text-muted-foreground max-w-sm mx-auto">
                  Create a monthly budget to track overall operating expenses, gas restock purchases,
                  and specific Business Categories.
                </p>
                <Button size="sm" onClick={openCreateModal}>
                  <Plus className="h-4 w-4" />
                  Create Monthly Budget
                </Button>
              </CardContent>
            </Card>
          ) : (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
              {visibleBudgets.map((b) => {
                const { totalExpenses, totalPurchases } = computePeriodActuals(b.period);
                const expPct =
                  b.overallExpenseBudget && b.overallExpenseBudget > 0
                    ? Math.min(100, Math.round((totalExpenses / b.overallExpenseBudget) * 100))
                    : 0;
                const purPct =
                  b.overallPurchaseBudget && b.overallPurchaseBudget > 0
                    ? Math.min(100, Math.round((totalPurchases / b.overallPurchaseBudget) * 100))
                    : 0;

                return (
                  <Card
                    key={b.id}
                    className="border-primary/30 hover:border-primary/60 transition-colors"
                  >
                    <CardContent className="p-5 space-y-4">
                      {/* Card Top */}
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <Calendar className="h-4 w-4 text-muted-foreground" />
                          <span className="font-semibold text-sm">
                            {formatBudgetTitle(b.month, b.year)}
                          </span>
                        </div>
                        <div className="flex items-center gap-1.5">
                          <Badge variant="success">In Progress</Badge>
                          <button
                            type="button"
                            onClick={() => openEditModal(b)}
                            title="Edit budget"
                            className="rounded-md p-1 text-muted-foreground hover:bg-muted hover:text-foreground"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>

                      {/* Expenses Summary */}
                      <div className="space-y-1.5 border-t border-border/60 pt-3">
                        <div className="flex items-center gap-2.5">
                          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
                            <ReceiptText className="h-4 w-4" />
                          </div>
                          <div className="min-w-0 flex-1">
                            <div className="text-xs font-semibold">Expenses</div>
                            <div className="text-xs text-muted-foreground tabular-nums">
                              {b.overallExpenseBudget != null
                                ? `${formatCurrency(totalExpenses, settings.currencySymbol)} / ${formatCurrency(b.overallExpenseBudget, settings.currencySymbol)}`
                                : '— / Not tracked'}
                            </div>
                          </div>
                        </div>
                        <div className="h-1.5 w-full rounded-full bg-muted overflow-hidden">
                          <div
                            className="h-full rounded-full bg-primary"
                            style={{ width: `${expPct}%` }}
                          />
                        </div>
                        <div className="text-[11px] text-muted-foreground">
                          {b.overallExpenseBudget != null
                            ? `${expPct}% used this month`
                            : 'No overall budget configured.'}
                        </div>
                      </div>

                      {/* Purchases Summary */}
                      <div className="space-y-1.5 border-t border-border/60 pt-3">
                        <div className="flex items-center gap-2.5">
                          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-sky-500/10 text-sky-600 dark:text-sky-400">
                            <ShoppingBag className="h-4 w-4" />
                          </div>
                          <div className="min-w-0 flex-1">
                            <div className="text-xs font-semibold">Purchases</div>
                            <div className="text-xs text-muted-foreground tabular-nums">
                              {b.overallPurchaseBudget != null
                                ? `${formatCurrency(totalPurchases, settings.currencySymbol)} / ${formatCurrency(b.overallPurchaseBudget, settings.currencySymbol)}`
                                : '— / Not tracked'}
                            </div>
                          </div>
                        </div>
                        <div className="h-1.5 w-full rounded-full bg-muted overflow-hidden">
                          <div
                            className="h-full rounded-full bg-[#0684C6]"
                            style={{ width: `${purPct}%` }}
                          />
                        </div>
                        <div className="text-[11px] text-muted-foreground">
                          {b.overallPurchaseBudget != null
                            ? `${purPct}% used this month`
                            : 'No overall budget configured.'}
                        </div>
                      </div>

                      {/* Categories tracked pill */}
                      <div className="flex items-center gap-2 rounded-lg bg-muted/50 px-3 py-2 text-xs text-muted-foreground">
                        <LayoutGrid className="h-3.5 w-3.5" />
                        <span className="tabular-nums">
                          {b.categoryAllocations.length} categor
                          {b.categoryAllocations.length === 1 ? 'y' : 'ies'} tracked
                        </span>
                      </div>

                      <Button
                        className="w-full"
                        size="sm"
                        onClick={() => setTrackingBudgetId(b.id)}
                      >
                        View Tracker
                        <ArrowRight className="h-3.5 w-3.5" />
                      </Button>
                    </CardContent>
                  </Card>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* CREATE / EDIT MONTHLY BUDGET MODAL (GrowNegosyo Screenshot 4) */}
      <Dialog
        open={showBudgetModal}
        onOpenChange={(open) => {
          setShowBudgetModal(open);
          if (!open) setEditingBudgetId(null);
        }}
        title={
          editingBudgetId
            ? `Edit Monthly Budget (${formatBudgetTitle(formMonth, formYear)})`
            : 'Create Monthly Budget'
        }
        description="Set your spending plan for the month."
        className="max-w-3xl"
      >
        <form
          onSubmit={handleSaveMonthlyBudget}
          className="space-y-5 max-h-[76vh] overflow-y-auto pr-1"
        >
          {duplicateForPeriod && (
            <div className="rounded-xl border border-amber-300 bg-amber-50 dark:border-amber-900/60 dark:bg-amber-950/40 px-4 py-2.5 text-xs text-amber-900 dark:text-amber-200 flex flex-wrap items-center justify-between gap-2">
              <span>
                Budget already exists for {formatBudgetTitle(formMonth, formYear)}.
              </span>
              <button
                type="button"
                onClick={() => openEditModal(duplicateForPeriod)}
                className="font-semibold underline text-primary"
              >
                Edit Existing Budget
              </button>
            </div>
          )}

          {/* Budget Month selector */}
          <div className="rounded-xl border border-border bg-muted/20 p-3.5 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2.5">
              <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary/10 text-primary">
                <Calendar className="h-4 w-4" />
              </div>
              <span className="text-xs font-semibold">Budget Month</span>
              <Select
                value={String(formMonth)}
                onChange={(e) => setFormMonth(Number(e.target.value))}
                className="h-9 w-36 text-xs"
                disabled={Boolean(editingBudgetId)}
              >
                {MONTH_NAMES.map((m, i) => (
                  <option key={m} value={i + 1}>
                    {m}
                  </option>
                ))}
              </Select>
              <Select
                value={String(formYear)}
                onChange={(e) => setFormYear(Number(e.target.value))}
                className="h-9 w-24 text-xs"
                disabled={Boolean(editingBudgetId)}
              >
                {[2025, 2026, 2027, 2028].map((y) => (
                  <option key={y} value={y}>
                    {y}
                  </option>
                ))}
              </Select>
            </div>
            <div className="flex items-center gap-1.5 text-[11px] text-muted-foreground">
              <Info className="h-3.5 w-3.5 shrink-0" />
              <span>Tracking &amp; planning only. Transactions are never blocked.</span>
            </div>
          </div>

          {/* Overall Budgets (Optional) */}
          <div className="space-y-2.5">
            <div>
              <div className="text-sm font-semibold">Overall Budgets</div>
              <div className="text-xs text-muted-foreground">
                Set the main budget limits for the month (optional).
              </div>
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="rounded-xl border border-border bg-card p-3.5 flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
                    <ReceiptText className="h-4 w-4" />
                  </div>
                  <div>
                    <div className="text-xs font-semibold">Expense Budget</div>
                    <div className="text-[11px] text-muted-foreground">Total operating expenses</div>
                  </div>
                </div>
                <div className="relative w-32">
                  <span className="absolute left-2.5 top-1/2 -translate-y-1/2 text-xs text-muted-foreground">
                    {settings.currencySymbol}
                  </span>
                  <Input
                    type="number"
                    min={0}
                    value={overallExpenseInput}
                    onChange={(e) => setOverallExpenseInput(e.target.value)}
                    placeholder="Not tracked"
                    className="h-8 pl-6 text-xs"
                  />
                </div>
              </div>

              <div className="rounded-xl border border-border bg-card p-3.5 flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-sky-500/10 text-sky-600 dark:text-sky-400">
                    <ShoppingBag className="h-4 w-4" />
                  </div>
                  <div>
                    <div className="text-xs font-semibold">Purchase Budget</div>
                    <div className="text-[11px] text-muted-foreground">Total gas purchases</div>
                  </div>
                </div>
                <div className="relative w-32">
                  <span className="absolute left-2.5 top-1/2 -translate-y-1/2 text-xs text-muted-foreground">
                    {settings.currencySymbol}
                  </span>
                  <Input
                    type="number"
                    min={0}
                    value={overallPurchaseInput}
                    onChange={(e) => setOverallPurchaseInput(e.target.value)}
                    placeholder="Not tracked"
                    className="h-8 pl-6 text-xs"
                  />
                </div>
              </div>
            </div>
          </div>

          {/* Category Budgets (Connected to Business Categories) */}
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <div className="text-sm font-semibold">Category Budgets</div>
                <div className="text-xs text-muted-foreground">
                  Set budgets for specific Business Categories (Expenses &amp; Purchases).
                </div>
              </div>
              <Button type="button" variant="outline" size="sm" onClick={openCategoryPicker}>
                <Plus className="h-3.5 w-3.5" />
                Add Category Budget
              </Button>
            </div>

            <div className="rounded-xl border border-border overflow-hidden">
              {allocations.length === 0 ? (
                <div className="py-8 text-center space-y-2">
                  <FolderOpen className="h-6 w-6 mx-auto text-muted-foreground/60" />
                  <div className="text-xs text-muted-foreground">No category budgets added yet.</div>
                  <button
                    type="button"
                    onClick={openCategoryPicker}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-primary hover:underline"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Add Category Budget
                  </button>
                </div>
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow className="hover:bg-transparent">
                      <TableHead className="pl-4">Category</TableHead>
                      <TableHead className="w-44">Budget Amount</TableHead>
                      <TableHead className="w-12 text-right pr-4" />
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {allocations.map((alloc) => (
                      <TableRow key={alloc.categoryId}>
                        <TableCell className="pl-4">
                          <div className="font-medium text-xs">{alloc.categoryName}</div>
                          <div className="text-[11px] text-muted-foreground capitalize">
                            {alloc.kind}
                          </div>
                        </TableCell>
                        <TableCell>
                          <div className="relative">
                            <span className="absolute left-2.5 top-1/2 -translate-y-1/2 text-xs text-muted-foreground">
                              {settings.currencySymbol}
                            </span>
                            <Input
                              type="number"
                              min={0}
                              value={alloc.amount}
                              onChange={(e) => {
                                const val = Math.max(0, Number(e.target.value) || 0);
                                setAllocations((prev) =>
                                  prev.map((a) =>
                                    a.categoryId === alloc.categoryId ? { ...a, amount: val } : a
                                  )
                                );
                              }}
                              className="h-8 pl-6 text-xs tabular-nums"
                            />
                          </div>
                        </TableCell>
                        <TableCell className="text-right pr-4">
                          <button
                            type="button"
                            onClick={() =>
                              setAllocations((prev) =>
                                prev.filter((a) => a.categoryId !== alloc.categoryId)
                              )
                            }
                            aria-label={`Remove ${alloc.categoryName}`}
                            className="rounded p-1 text-muted-foreground hover:bg-muted hover:text-destructive"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}

              {/* Budget Allocation Summary */}
              <div className="border-t border-border bg-muted/25 p-4 space-y-2.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-foreground">Budget Allocation Summary</span>
                  <span className="text-muted-foreground">Monthly</span>
                </div>
                <div className="grid grid-cols-3 gap-3">
                  <div>
                    <div className="text-[11px] text-muted-foreground">Expenses</div>
                    <div className="text-sm font-bold tabular-nums">
                      {formatCurrency(allocatedExpenseSum, settings.currencySymbol)}
                    </div>
                  </div>
                  <div>
                    <div className="text-[11px] text-muted-foreground">Purchases</div>
                    <div className="text-sm font-bold tabular-nums">
                      {formatCurrency(allocatedPurchaseSum, settings.currencySymbol)}
                    </div>
                  </div>
                  <div>
                    <div className="text-[11px] text-muted-foreground">Total Allocated</div>
                    <div className="text-sm font-bold text-primary tabular-nums">
                      {formatCurrency(
                        allocatedExpenseSum + allocatedPurchaseSum,
                        settings.currencySymbol
                      )}
                    </div>
                  </div>
                </div>
                <div className="text-[11px] text-muted-foreground">
                  Sum of selected category budgets only. Overall budgets are tracked separately.
                </div>
              </div>
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-3 border-t border-border">
            <Button type="button" variant="outline" onClick={() => setShowBudgetModal(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={Boolean(duplicateForPeriod)}>
              <Check className="h-4 w-4" />
              {editingBudgetId ? 'Save Changes' : 'Create Monthly Budget'}
            </Button>
          </div>
        </form>
      </Dialog>

      {/* ADD CATEGORY BUDGET PICKER MODAL (GrowNegosyo Screenshot 6 — Connected to Business Categories) */}
      <Dialog
        open={showPickerModal}
        onOpenChange={setShowPickerModal}
        title="Add Category Budget"
        description="Choose one or more Business Categories to track in your monthly budget."
        className="max-w-xl"
      >
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex rounded-lg border border-border bg-muted/40 p-0.5 text-xs">
              {(
                [
                  ['all', 'All Categories'],
                  ['expenses', 'Expenses'],
                  ['purchases', 'Purchases'],
                ] as const
              ).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setPickerTab(key)}
                  className={`rounded-md px-2.5 py-1.5 font-medium transition-colors ${
                    pickerTab === key
                      ? 'bg-primary text-primary-foreground'
                      : 'text-muted-foreground hover:text-foreground'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
            <div className="relative flex-1 min-w-[160px]">
              <Search className="h-3.5 w-3.5 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2" />
              <Input
                value={pickerSearch}
                onChange={(e) => setPickerSearch(e.target.value)}
                placeholder="Search categories..."
                className="h-8 pl-8 text-xs"
              />
            </div>
          </div>

          <div className="space-y-4 max-h-[45vh] overflow-y-auto pr-1">
            {pickerExpenseCats.length > 0 && (
              <div className="rounded-xl border border-border overflow-hidden">
                <div className="flex items-center justify-between bg-emerald-500/10 px-3.5 py-2 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300">
                  <span className="inline-flex items-center gap-1.5">
                    <ReceiptText className="h-3.5 w-3.5" />
                    EXPENSE CATEGORIES
                  </span>
                  <span>{pickerExpenseCats.length} categories</span>
                </div>
                <div className="divide-y divide-border/60">
                  {pickerExpenseCats.map((cat) => {
                    const checked = pickerSelectedIds.includes(cat.id);
                    return (
                      <label
                        key={cat.id}
                        className="flex items-center gap-3 px-3.5 py-2.5 text-xs cursor-pointer hover:bg-muted/40"
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={(e) =>
                            setPickerSelectedIds((prev) =>
                              e.target.checked
                                ? [...prev, cat.id]
                                : prev.filter((id) => id !== cat.id)
                            )
                          }
                          className="h-4 w-4 rounded border-border accent-primary"
                        />
                        <span className="font-medium text-foreground">{cat.name}</span>
                      </label>
                    );
                  })}
                </div>
              </div>
            )}

            {pickerPurchaseCats.length > 0 && (
              <div className="rounded-xl border border-border overflow-hidden">
                <div className="flex items-center justify-between bg-sky-500/10 px-3.5 py-2 text-[11px] font-semibold text-sky-700 dark:text-sky-300">
                  <span className="inline-flex items-center gap-1.5">
                    <ShoppingCart className="h-3.5 w-3.5" />
                    PURCHASE CATEGORIES
                  </span>
                  <span>{pickerPurchaseCats.length} categories</span>
                </div>
                <div className="divide-y divide-border/60">
                  {pickerPurchaseCats.map((cat) => {
                    const checked = pickerSelectedIds.includes(cat.id);
                    return (
                      <label
                        key={cat.id}
                        className="flex items-center gap-3 px-3.5 py-2.5 text-xs cursor-pointer hover:bg-muted/40"
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={(e) =>
                            setPickerSelectedIds((prev) =>
                              e.target.checked
                                ? [...prev, cat.id]
                                : prev.filter((id) => id !== cat.id)
                            )
                          }
                          className="h-4 w-4 rounded border-border accent-primary"
                        />
                        <span className="font-medium text-foreground">{cat.name}</span>
                      </label>
                    );
                  })}
                </div>
              </div>
            )}

            {pickerExpenseCats.length === 0 && pickerPurchaseCats.length === 0 && (
              <div className="py-8 text-center text-xs text-muted-foreground">
                No matching Expense or Purchase categories found. Add them in Business Categories first.
              </div>
            )}
          </div>

          <div className="flex items-center justify-between gap-2 pt-3 border-t border-border">
            <span className="text-xs text-muted-foreground tabular-nums">
              {pickerSelectedIds.length} categor{pickerSelectedIds.length === 1 ? 'y' : 'ies'}{' '}
              selected
            </span>
            <div className="flex items-center gap-2">
              <Button type="button" variant="outline" onClick={() => setShowPickerModal(false)}>
                Cancel
              </Button>
              <Button type="button" onClick={handleConfirmCategoryPicker}>
                <Check className="h-4 w-4" />
                Add selected
              </Button>
            </div>
          </div>
        </div>
      </Dialog>
    </div>
  );
}
