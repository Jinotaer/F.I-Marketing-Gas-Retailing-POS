import * as React from 'react';
import {
  CheckCircle2,
  FolderKanban,
  Plus,
  Search,
  Settings,
  Trash2,
  Wallet,
} from 'lucide-react';
import logoImg from '@/assets/logo.png';
import type { BusinessCategory } from '@/types/pos';
import { usePosStore } from '@/store/usePosStore';
import { formatCurrency } from '@/lib/utils';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input, Select } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Alert } from '@/components/ui/alert';
import { Dialog } from '@/components/ui/dialog';
import { B2BPage } from '@/features/b2b/B2BPage';
import { NotificationsPage } from '@/features/notifications/NotificationsPage';

export function ContactsHubPage() {
  return <B2BPage />;
}

const CATEGORY_DOMAINS: Array<{ kind: BusinessCategory['kind']; label: string }> = [
  { kind: 'products', label: 'Products' },
  { kind: 'sales', label: 'Sales' },
  { kind: 'purchases', label: 'Purchases' },
  { kind: 'expenses', label: 'Expenses' },
  { kind: 'money_in', label: 'Money In' },
  { kind: 'money_out', label: 'Money Out' },
];

export function CategoriesPage() {
  const {
    businessCategories,
    monthlyBudgets,
    expenses,
    purchases,
    settings,
    addBusinessCategory,
    updateBusinessCategory,
    deleteBusinessCategory,
  } = usePosStore();

  const [domainFilter, setDomainFilter] = React.useState<'all' | BusinessCategory['kind']>('all');
  const [search, setSearch] = React.useState('');

  // Add / Edit Category Modal
  const [showModal, setShowModal] = React.useState(false);
  const [editingCat, setEditingCat] = React.useState<BusinessCategory | null>(null);
  const [name, setName] = React.useState('');
  const [kind, setKind] = React.useState<BusinessCategory['kind']>('expenses');
  const [description, setDescription] = React.useState('');
  const [status, setStatus] = React.useState<BusinessCategory['status']>('active');

  const latestBudget = monthlyBudgets[0];

  const getCategoryBudgetStats = (cat: BusinessCategory) => {
    if (!latestBudget) return null;
    const alloc = latestBudget.categoryAllocations.find((a) => a.categoryId === cat.id);
    if (!alloc) return null;
    let spent = 0;
    if (cat.kind === 'expenses') {
      const catLower = cat.name.toLowerCase();
      spent = expenses
        .filter((e) => {
          if (!e.date.startsWith(latestBudget.period)) return false;
          const eLabel = e.category.replace('_', ' ').toLowerCase();
          return catLower.includes(eLabel) || eLabel.includes(catLower.split(' ')[0]);
        })
        .reduce((s, e) => s + e.amount, 0);
    } else if (cat.kind === 'purchases') {
      spent = purchases
        .filter((p) => p.date.startsWith(latestBudget.period))
        .reduce((s, p) => s + p.totalCost, 0);
    }
    const pct = alloc.amount > 0 ? Math.min(100, Math.round((spent / alloc.amount) * 100)) : 0;
    return { limit: alloc.amount, spent, pct, period: latestBudget.period };
  };

  const filtered = React.useMemo(() => {
    const q = search.trim().toLowerCase();
    return businessCategories.filter((c) => {
      if (domainFilter !== 'all' && c.kind !== domainFilter) return false;
      if (q && !c.name.toLowerCase().includes(q) && !c.description.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  }, [businessCategories, domainFilter, search]);

  const openCreateModal = () => {
    setEditingCat(null);
    setName('');
    setKind(domainFilter === 'all' ? 'expenses' : domainFilter);
    setDescription('');
    setStatus('active');
    setShowModal(true);
  };

  const openEditModal = (c: BusinessCategory) => {
    setEditingCat(c);
    setName(c.name);
    setKind(c.kind);
    setDescription(c.description);
    setStatus(c.status);
    setShowModal(true);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (editingCat) {
      const res = updateBusinessCategory(editingCat.id, {
        name: name.trim(),
        kind,
        description: description.trim(),
        status,
      });
      if (res.ok) {
        setShowModal(false);
        setEditingCat(null);
      }
      return;
    }
    const res = addBusinessCategory({
      name: name.trim(),
      kind,
      description: description.trim(),
    });
    if (res.ok) {
      setShowModal(false);
    }
  };

  const handleDelete = () => {
    if (!editingCat) return;
    if (!window.confirm(`Delete category "${editingCat.name}"? Any linked budget allocation will also be removed.`)) {
      return;
    }
    deleteBusinessCategory(editingCat.id);
    setShowModal(false);
    setEditingCat(null);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-[22px] font-semibold tracking-tight">Business Categories</h1>
          <p className="text-xs text-muted-foreground mt-0.5">
            Click any category card to edit or manage it. Expense &amp; Purchase categories sync directly with Monthly Budgets.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative w-52">
            <Search className="h-3.5 w-3.5 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search categories..."
              className="h-9 w-full rounded-lg border border-border bg-card pl-9 pr-3 text-xs text-foreground placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/30"
            />
          </div>
          <Select
            aria-label="Filter category domain"
            value={domainFilter}
            onChange={(e) => setDomainFilter(e.target.value as 'all' | BusinessCategory['kind'])}
            className="h-9 w-40 text-xs font-medium"
          >
            <option value="all">All Domains ({businessCategories.length})</option>
            {CATEGORY_DOMAINS.map((d) => (
              <option key={d.kind} value={d.kind}>
                {d.label} ({businessCategories.filter((c) => c.kind === d.kind).length})
              </option>
            ))}
          </Select>
          <Button size="sm" onClick={openCreateModal}>
            <Plus className="h-4 w-4" />
            Add Category
          </Button>
        </div>
      </div>

      {/* 4-Column Small Clickable Cards Grid (matches reference image) */}
      {filtered.length === 0 ? (
        <div className="rounded-xl border border-dashed border-border bg-card py-12 text-center text-sm text-muted-foreground">
          No categories match your filter.
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {filtered.map((c) => {
            const domainLabel = CATEGORY_DOMAINS.find((d) => d.kind === c.kind)?.label ?? c.kind;
            const budgetStats = getCategoryBudgetStats(c);
            const isBudgetable = c.kind === 'expenses' || c.kind === 'purchases';

            return (
              <button
                key={c.id}
                type="button"
                onClick={() => openEditModal(c)}
                className="group flex flex-col justify-between rounded-xl border border-border bg-card p-4 text-left transition-colors hover:border-primary/40 hover:bg-muted/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40"
              >
                <div>
                  <div className="font-semibold text-sm text-foreground group-hover:text-primary transition-colors line-clamp-1">
                    {c.name}
                  </div>
                  <div className="text-xs text-muted-foreground mt-0.5">{domainLabel}</div>
                  <p className="text-xs text-muted-foreground/90 mt-2.5 line-clamp-2 min-h-[32px]">
                    {c.description || 'No description provided.'}
                  </p>
                </div>

                <div className="mt-4 space-y-2.5">
                  {budgetStats ? (
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between text-[11px]">
                        <span className="text-muted-foreground">Budget Usage</span>
                        <span className="font-semibold text-foreground tabular-nums">
                          {budgetStats.pct}%
                        </span>
                      </div>
                      <div className="h-1.5 w-full rounded-full bg-muted overflow-hidden">
                        <div
                          className={`h-full rounded-full transition-all ${
                            budgetStats.pct >= 100 ? 'bg-destructive' : 'bg-foreground'
                          }`}
                          style={{ width: `${budgetStats.pct}%` }}
                        />
                      </div>
                    </div>
                  ) : (
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between text-[11px]">
                        <span className="text-muted-foreground">
                          {isBudgetable ? 'Monthly Budget' : 'Category Scope'}
                        </span>
                        <span className="text-muted-foreground">
                          {isBudgetable ? 'Not budgeted' : domainLabel}
                        </span>
                      </div>
                      <div className="h-1.5 w-full rounded-full bg-muted overflow-hidden">
                        <div className="h-full w-full rounded-full bg-muted" />
                      </div>
                    </div>
                  )}

                  <div className="flex items-center justify-between pt-1">
                    <span className="inline-flex items-center gap-1 text-[11px] text-muted-foreground">
                      {budgetStats ? (
                        <>
                          <Wallet className="h-3 w-3 text-primary" />
                          <span className="tabular-nums">
                            {formatCurrency(budgetStats.limit, settings.currencySymbol)}
                          </span>
                        </>
                      ) : (
                        <>
                          <FolderKanban className="h-3 w-3" />
                          <span>{domainLabel}</span>
                        </>
                      )}
                    </span>
                    <span className="inline-flex items-center gap-1.5 rounded-md border border-border bg-background px-2 py-0.5 text-[11px] font-medium text-foreground capitalize">
                      <span
                        className={`h-1.5 w-1.5 rounded-full ${
                          c.status === 'active' ? 'bg-emerald-500' : 'bg-slate-400'
                        }`}
                      />
                      {c.status}
                    </span>
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      )}

      {/* Add / Edit Business Category Modal */}
      <Dialog
        open={showModal}
        onOpenChange={(open) => {
          setShowModal(open);
          if (!open) setEditingCat(null);
        }}
        title={editingCat ? `Edit Category: ${editingCat.name}` : 'Add Business Category'}
        description="Expense and Purchase categories are automatically available in Monthly Budgets."
      >
        <form onSubmit={handleSubmit} className="space-y-3.5">
          <div>
            <label className="text-xs font-medium block mb-1">Category Name</label>
            <Input
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g., Truck Fuel, Cylinder Refill Plant"
              required
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="text-xs font-medium block mb-1">Domain</label>
              <Select
                value={kind}
                onChange={(e) => setKind(e.target.value as BusinessCategory['kind'])}
              >
                {CATEGORY_DOMAINS.map((d) => (
                  <option key={d.kind} value={d.kind}>
                    {d.label}
                  </option>
                ))}
              </Select>
            </div>
            {editingCat && (
              <div>
                <label className="text-xs font-medium block mb-1">Status</label>
                <Select
                  value={status}
                  onChange={(e) => setStatus(e.target.value as BusinessCategory['status'])}
                >
                  <option value="active">Active</option>
                  <option value="archived">Archived</option>
                </Select>
              </div>
            )}
          </div>
          <div>
            <label className="text-xs font-medium block mb-1">Description</label>
            <Input
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Short explanation of what belongs in this category"
            />
          </div>

          <div className="flex items-center justify-between gap-2 pt-3 border-t border-border">
            {editingCat ? (
              <Button type="button" variant="destructive" size="sm" onClick={handleDelete}>
                <Trash2 className="h-3.5 w-3.5" />
                Delete
              </Button>
            ) : (
              <span />
            )}
            <div className="flex items-center gap-2">
              <Button type="button" variant="outline" onClick={() => setShowModal(false)}>
                Cancel
              </Button>
              <Button type="submit">{editingCat ? 'Save Changes' : 'Save Category'}</Button>
            </div>
          </div>
        </form>
      </Dialog>
    </div>
  );
}

export function SettingsPage() {
  const { settings, updateSettings } = usePosStore();
  const [companyName, setCompanyName] = React.useState(settings.companyName);
  const [branchAddress, setBranchAddress] = React.useState(settings.branchAddress);
  const [email, setEmail] = React.useState(settings.email);
  const [phone, setPhone] = React.useState(settings.phone);
  const [currencySymbol, setCurrencySymbol] = React.useState(settings.currencySymbol);
  const [vatRatePct, setVatRatePct] = React.useState(Math.round(settings.vatRate * 100));
  const [vatEnabled, setVatEnabled] = React.useState(settings.vatEnabled);
  const [saved, setSaved] = React.useState(false);

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    const res = updateSettings({
      companyName: companyName.trim(),
      branchAddress: branchAddress.trim(),
      email: email.trim(),
      phone: phone.trim(),
      currencySymbol: currencySymbol.trim() || '₱',
      vatRate: Math.max(0, vatRatePct) / 100,
      vatEnabled,
    });
    if (res.ok) setSaved(true);
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-[22px] font-semibold tracking-tight">Settings &amp; Notifications</h1>
        <p className="text-xs text-muted-foreground mt-0.5">
          Manage F.I Marketing business profile, VAT configuration, and Owner-to-Staff notices.
        </p>
      </div>

      {saved && (
        <Alert variant="success">
          <CheckCircle2 className="h-4 w-4 mt-0.5 shrink-0" />
          <div>Business settings updated.</div>
        </Alert>
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <Card className="lg:col-span-7">
          <CardHeader className="pb-3">
            <CardTitle className="text-base flex items-center gap-2">
              <Settings className="h-4 w-4 text-primary" />
              Business Information &amp; Tax
            </CardTitle>
            <CardDescription>Displayed on printed receipts, monthly statements, and PDF exports.</CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSave} className="space-y-4">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="text-xs font-medium block mb-1">Company Name</label>
                  <Input value={companyName} onChange={(e) => setCompanyName(e.target.value)} required />
                </div>
                <div>
                  <label className="text-xs font-medium block mb-1">Branch Address</label>
                  <Input value={branchAddress} onChange={(e) => setBranchAddress(e.target.value)} required />
                </div>
                <div>
                  <label className="text-xs font-medium block mb-1">Business Email</label>
                  <Input type="email" value={email} onChange={(e) => setEmail(e.target.value)} />
                </div>
                <div>
                  <label className="text-xs font-medium block mb-1">Contact Phone</label>
                  <Input value={phone} onChange={(e) => setPhone(e.target.value)} />
                </div>
              </div>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div>
                  <label className="text-xs font-medium block mb-1">Currency Symbol</label>
                  <Input value={currencySymbol} onChange={(e) => setCurrencySymbol(e.target.value)} required />
                </div>
                <div>
                  <label className="text-xs font-medium block mb-1">VAT Rate (%)</label>
                  <Input type="number" min={0} max={30} value={vatRatePct} onChange={(e) => setVatRatePct(Number(e.target.value) || 0)} />
                </div>
                <div className="flex items-end pb-2">
                  <label className="flex items-center gap-2 text-xs font-medium cursor-pointer">
                    <input
                      type="checkbox"
                      checked={vatEnabled}
                      onChange={(e) => setVatEnabled(e.target.checked)}
                      className="rounded border-border"
                    />
                    Apply VAT to taxable gases
                  </label>
                </div>
              </div>
              <Button type="submit" size="sm">Save Settings</Button>
            </form>
          </CardContent>
        </Card>

        <Card className="lg:col-span-5">
          <CardHeader className="pb-3">
            <CardTitle className="text-base">Brand &amp; Logo</CardTitle>
            <CardDescription>Circular brand mark applied to navigation, login screen, and receipts.</CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col items-center justify-center py-6 gap-3">
            <div className="h-24 w-24 rounded-full border-2 border-border bg-white p-1.5 shadow-sm overflow-hidden">
              <img src={logoImg} alt="F.I Marketing Logo" className="h-full w-full rounded-full object-cover" />
            </div>
            <div className="text-center">
              <div className="font-semibold text-sm">{settings.companyName}</div>
              <div className="text-xs text-muted-foreground">{settings.branchAddress}</div>
              <Badge variant="info" className="mt-2">Gas Retailing POS v4.0</Badge>
            </div>
          </CardContent>
        </Card>
      </div>

      <NotificationsPage />
    </div>
  );
}
