import * as React from 'react';
import { ChevronsUpDown, CircleDot, Plus, Ruler, Search, Trash2 } from 'lucide-react';
import { usePosStore } from '@/store/usePosStore';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Dialog } from '@/components/ui/dialog';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { TablePagination, usePagination } from '@/components/ui/table-pagination';
import { TableFilterPopover, type FilterAttributeDef } from '@/components/ui/table-filter-popover';

export function CustomUnitsPage() {
  const { customUnits, addCustomUnit, deleteCustomUnit } = usePosStore();
  const [query, setQuery] = React.useState('');
  const [scopeFilter, setScopeFilter] = React.useState('all');
  const [statusFilter, setStatusFilter] = React.useState('all');
  const [sortDir, setSortDir] = React.useState<'asc' | 'desc'>('asc');

  const [showModal, setShowModal] = React.useState(false);
  const [name, setName] = React.useState('');
  const [shortCode, setShortCode] = React.useState('');
  const [description, setDescription] = React.useState('');

  const filterAttributes: FilterAttributeDef[] = React.useMemo(
    () => [
      {
        id: 'scope',
        label: 'Scope',
        icon: Ruler,
        options: [
          { value: 'global', label: 'Global default' },
          { value: 'custom', label: 'Custom' },
        ],
      },
      {
        id: 'status',
        label: 'Status',
        icon: CircleDot,
        options: [
          { value: 'active', label: 'Active', dotColor: 'bg-emerald-500' },
          { value: 'archived', label: 'Archived', dotColor: 'bg-slate-400' },
        ],
      },
    ],
    []
  );

  const filtered = React.useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = customUnits.filter((u) => {
      if (scopeFilter !== 'all' && u.scope !== scopeFilter) return false;
      if (statusFilter !== 'all' && u.status !== statusFilter) return false;
      if (!q) return true;
      return (
        u.name.toLowerCase().includes(q) ||
        u.shortCode.toLowerCase().includes(q) ||
        u.description.toLowerCase().includes(q)
      );
    });
    return [...list].sort((a, b) =>
      sortDir === 'asc' ? a.name.localeCompare(b.name) : b.name.localeCompare(a.name)
    );
  }, [customUnits, query, scopeFilter, statusFilter, sortDir]);

  const pagination = usePagination(filtered, 10);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const res = addCustomUnit({
      name: name.trim(),
      shortCode: shortCode.trim(),
      description: description.trim(),
    });
    if (res.ok) {
      setName('');
      setShortCode('');
      setDescription('');
      setShowModal(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-[22px] font-semibold tracking-tight">Custom Units</h1>
          <p className="text-xs text-muted-foreground mt-0.5">
            Define gas cylinder sizes and tank weight units (50L, 10L, 25kg, 50kg) used across products.
          </p>
        </div>
        <Button size="sm" onClick={() => setShowModal(true)}>
          <Plus className="h-4 w-4" />
          Add Custom Unit
        </Button>
      </div>

      {/* Unified Users-Style Table */}
      <div className="rounded-xl border border-border bg-card">
        <div className="flex flex-wrap items-center justify-between gap-2.5 border-b border-border px-4 py-3">
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative w-64">
              <Search className="h-3.5 w-3.5 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search units..."
                className="h-9 w-full rounded-lg border border-border bg-background pl-9 pr-3 text-xs text-foreground placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/30"
              />
            </div>
            <TableFilterPopover
              attributes={filterAttributes}
              values={{ scope: scopeFilter, status: statusFilter }}
              onChange={(attrId, val) => {
                if (attrId === 'scope') setScopeFilter(val);
                else if (attrId === 'status') setStatusFilter(val);
              }}
              onClearAll={() => {
                setScopeFilter('all');
                setStatusFilter('all');
              }}
            />
          </div>
        </div>

        <Table>
          <TableHeader>
            <TableRow className="hover:bg-transparent">
              <TableHead className="w-24 pl-4">ID</TableHead>
              <TableHead>
                <button
                  type="button"
                  onClick={() => setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'))}
                  className="inline-flex items-center gap-1 hover:text-foreground transition-colors"
                >
                  Unit Name
                  <ChevronsUpDown className="h-3.5 w-3.5 opacity-60" />
                </button>
              </TableHead>
              <TableHead>Abbreviation</TableHead>
              <TableHead>Scope</TableHead>
              <TableHead>Status</TableHead>
              <TableHead>Description</TableHead>
              <TableHead className="text-right pr-4">Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {pagination.paginatedItems.length === 0 ? (
              <TableRow className="hover:bg-transparent">
                <TableCell colSpan={7} className="text-center py-10 text-sm text-muted-foreground">
                  No units match your filter.
                </TableCell>
              </TableRow>
            ) : (
              pagination.paginatedItems.map((u, idx) => {
                const code = `UNT-${String((pagination.page - 1) * pagination.pageSize + idx + 1).padStart(3, '0')}`;
                return (
                  <TableRow key={u.id}>
                    <TableCell className="pl-4 text-xs text-muted-foreground tabular-nums">
                      {code}
                    </TableCell>
                    <TableCell className="font-medium text-foreground">{u.name}</TableCell>
                    <TableCell className="font-mono text-xs text-muted-foreground">
                      {u.shortCode}
                    </TableCell>
                    <TableCell className="text-xs text-muted-foreground">
                      {u.scope === 'global' ? 'Global default' : 'Custom'}
                    </TableCell>
                    <TableCell>
                      <span className="inline-flex items-center gap-1.5 rounded-md border border-border bg-background px-2.5 py-0.5 text-xs font-medium text-foreground capitalize whitespace-nowrap">
                        <span
                          className={`h-1.5 w-1.5 rounded-full ${
                            u.status === 'active' ? 'bg-emerald-500' : 'bg-slate-400'
                          }`}
                        />
                        {u.status}
                      </span>
                    </TableCell>
                    <TableCell className="text-xs text-muted-foreground">{u.description}</TableCell>
                    <TableCell className="text-right pr-4">
                      <button
                        type="button"
                        onClick={() => deleteCustomUnit(u.id)}
                        aria-label={`Delete ${u.name}`}
                        className="inline-flex items-center gap-1 text-xs font-medium text-muted-foreground hover:text-destructive"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        Delete
                      </button>
                    </TableCell>
                  </TableRow>
                );
              })
            )}
          </TableBody>
        </Table>

        <TablePagination
          page={pagination.page}
          pageSize={pagination.pageSize}
          totalItems={pagination.totalItems}
          itemLabel="units"
          onPageChange={pagination.setPage}
          className="rounded-b-xl"
        />
      </div>

      <Dialog open={showModal} onOpenChange={setShowModal} title="Add Custom Cylinder Unit">
        <form onSubmit={handleSubmit} className="space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="text-xs font-medium block mb-1">Unit Name</label>
              <Input
                placeholder="e.g., 20L Medical Tank"
                value={name}
                onChange={(e) => setName(e.target.value)}
                required
              />
            </div>
            <div>
              <label className="text-xs font-medium block mb-1">Abbreviation</label>
              <Input
                placeholder="e.g., 20L"
                value={shortCode}
                onChange={(e) => setShortCode(e.target.value)}
                required
              />
            </div>
          </div>
          <div>
            <label className="text-xs font-medium block mb-1">Description</label>
            <Input value={description} onChange={(e) => setDescription(e.target.value)} />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => setShowModal(false)}>
              Cancel
            </Button>
            <Button type="submit">Save Unit</Button>
          </div>
        </form>
      </Dialog>
    </div>
  );
}
