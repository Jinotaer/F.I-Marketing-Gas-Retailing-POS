import * as React from 'react';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  ChevronsUpDown,
  CircleDot,
  KeyRound,
  Link2,
  Mail,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  Shield,
  ShieldCheck,
  Trash2,
  UserCheck,
  UserX,
  Users,
} from 'lucide-react';
import type { CustomRole, ModulePermissionKey, User, UserInvitation } from '@/types/pos';
import { usePosStore } from '@/store/usePosStore';
import { ALL_MODULE_PERMISSIONS, MODULE_PERMISSION_GROUPS, getUserRoleDefinition } from '@/lib/domain';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input, Select } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Alert } from '@/components/ui/alert';
import { Dialog } from '@/components/ui/dialog';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { TablePagination, usePagination } from '@/components/ui/table-pagination';
import { TableFilterPopover, type FilterAttributeDef } from '@/components/ui/table-filter-popover';
import { DailyCloseAndAuditPage } from '@/features/security/DailyCloseAndAuditPage';

function StatusDotPill({
  label,
  tone,
}: {
  label: string;
  tone: 'emerald' | 'amber' | 'rose' | 'slate';
}) {
  const dotClass =
    tone === 'emerald'
      ? 'bg-emerald-500'
      : tone === 'amber'
      ? 'bg-amber-500'
      : tone === 'rose'
      ? 'bg-rose-500'
      : 'bg-slate-400';

  return (
    <span className="inline-flex items-center gap-1.5 rounded-md border border-border bg-background px-2.5 py-0.5 text-xs font-medium text-foreground whitespace-nowrap">
      <span className={`h-1.5 w-1.5 rounded-full ${dotClass}`} />
      {label}
    </span>
  );
}

type SubTab = 'members' | 'roles' | 'invitations' | 'audit';

export function UsersRolesPage() {
  const {
    users,
    customRoles,
    invitations,
    currentUser,
    createRole,
    updateRole,
    deleteRole,
    updateMemberRole,
    toggleMemberActive,
    resetStaffPassword,
    inviteMember,
    resendInvitation,
    revokeInvitation,
    acceptInvitation,
  } = usePosStore();

  // Staff Manager sees Shift Cash Reconciliation directly
  if (currentUser?.role !== 'owner') {
    return <DailyCloseAndAuditPage />;
  }

  const [subTab, setSubTab] = React.useState<SubTab>('members');
  const [notice, setNotice] = React.useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // Members filters, sorting & selection
  const [memberSearch, setMemberSearch] = React.useState('');
  const [roleFilter, setRoleFilter] = React.useState('all');
  const [memberStatusFilter, setMemberStatusFilter] = React.useState<'all' | 'active' | 'disabled'>('all');
  const [memberSort, setMemberSort] = React.useState<{ key: 'name' | 'role' | 'perms'; dir: 'asc' | 'desc' }>({
    key: 'name',
    dir: 'asc',
  });
  const [managingMember, setManagingMember] = React.useState<User | null>(null);
  const [selectedMemberRoleId, setSelectedMemberRoleId] = React.useState('');
  const [newPassword, setNewPassword] = React.useState('');

  // Roles UI state
  const [expandedRoleIds, setExpandedRoleIds] = React.useState<Record<string, boolean>>({});
  const [roleEditorMode, setRoleEditorMode] = React.useState<'closed' | 'create' | 'edit'>('closed');
  const [editingRoleId, setEditingRoleId] = React.useState<string | null>(null);
  const [roleNameInput, setRoleNameInput] = React.useState('');
  const [rolePerms, setRolePerms] = React.useState<ModulePermissionKey[]>([]);

  // Invitations state, filters, sorting & selection
  const [showInviteModal, setShowInviteModal] = React.useState(false);
  const [inviteSearch, setInviteSearch] = React.useState('');
  const [inviteRoleFilter, setInviteRoleFilter] = React.useState('all');
  const [inviteStatusFilter, setInviteStatusFilter] = React.useState<'all' | 'pending' | 'accepted' | 'revoked'>('all');
  const [inviteSort, setInviteSort] = React.useState<{ key: 'email' | 'role' | 'expires'; dir: 'asc' | 'desc' }>({
    key: 'expires',
    dir: 'desc',
  });
  const [inviteEmail, setInviteEmail] = React.useState('');
  const [inviteRoleId, setInviteRoleId] = React.useState('');
  const [activatingInv, setActivatingInv] = React.useState<UserInvitation | null>(null);
  const [activateName, setActivateName] = React.useState('');
  const [activatePass, setActivatePass] = React.useState('');

  const filteredMembers = React.useMemo(() => {
    const q = memberSearch.trim().toLowerCase();
    const list = users.filter((u) => {
      const roleDef = getUserRoleDefinition(u, customRoles);
      if (roleFilter !== 'all' && roleDef?.id !== roleFilter) return false;
      if (memberStatusFilter === 'active' && !u.active) return false;
      if (memberStatusFilter === 'disabled' && u.active) return false;
      if (q && !u.name.toLowerCase().includes(q) && !u.username.toLowerCase().includes(q)) return false;
      return true;
    });
    return [...list].sort((a, b) => {
      const roleA = getUserRoleDefinition(a, customRoles);
      const roleB = getUserRoleDefinition(b, customRoles);
      let cmp = 0;
      if (memberSort.key === 'name') cmp = a.name.localeCompare(b.name);
      else if (memberSort.key === 'role') cmp = (roleA?.name ?? '').localeCompare(roleB?.name ?? '');
      else cmp = (roleA?.permissions.length ?? 0) - (roleB?.permissions.length ?? 0);
      return memberSort.dir === 'asc' ? cmp : -cmp;
    });
  }, [users, customRoles, memberSearch, roleFilter, memberStatusFilter, memberSort]);

  const filteredInvitations = React.useMemo(() => {
    const q = inviteSearch.trim().toLowerCase();
    const list = invitations.filter((inv) => {
      if (inviteStatusFilter !== 'all' && inv.status !== inviteStatusFilter) return false;
      if (inviteRoleFilter !== 'all' && inv.roleId !== inviteRoleFilter) return false;
      if (q && !inv.email.toLowerCase().includes(q) && !inv.roleName.toLowerCase().includes(q)) return false;
      return true;
    });
    return [...list].sort((a, b) => {
      let cmp = 0;
      if (inviteSort.key === 'email') cmp = a.email.localeCompare(b.email);
      else if (inviteSort.key === 'role') cmp = a.roleName.localeCompare(b.roleName);
      else cmp = new Date(a.expiresAt).getTime() - new Date(b.expiresAt).getTime();
      return inviteSort.dir === 'asc' ? cmp : -cmp;
    });
  }, [invitations, inviteSearch, inviteStatusFilter, inviteRoleFilter, inviteSort]);

  const membersPagination = usePagination(filteredMembers, 10);
  const invitesPagination = usePagination(filteredInvitations, 10);

  const toggleMemberSort = (key: 'name' | 'role' | 'perms') => {
    setMemberSort((prev) =>
      prev.key === key ? { key, dir: prev.dir === 'asc' ? 'desc' : 'asc' } : { key, dir: 'asc' }
    );
  };

  const toggleInviteSort = (key: 'email' | 'role' | 'expires') => {
    setInviteSort((prev) =>
      prev.key === key ? { key, dir: prev.dir === 'asc' ? 'desc' : 'asc' } : { key, dir: 'asc' }
    );
  };

  const sortedRoles = React.useMemo(() => {
    return [...customRoles].sort((a, b) => a.name.localeCompare(b.name));
  }, [customRoles]);

  const memberFilterAttributes: FilterAttributeDef[] = React.useMemo(
    () => [
      {
        id: 'status',
        label: 'Status',
        icon: CircleDot,
        options: [
          { value: 'active', label: 'Active', dotColor: 'bg-emerald-500' },
          { value: 'disabled', label: 'Disabled', dotColor: 'bg-rose-500' },
        ],
      },
      {
        id: 'role',
        label: 'Role',
        icon: Shield,
        options: sortedRoles.map((r) => ({ value: r.id, label: r.name })),
      },
    ],
    [sortedRoles]
  );

  const inviteFilterAttributes: FilterAttributeDef[] = React.useMemo(
    () => [
      {
        id: 'status',
        label: 'Status',
        icon: CircleDot,
        options: [
          { value: 'pending', label: 'Pending', dotColor: 'bg-amber-500' },
          { value: 'accepted', label: 'Accepted', dotColor: 'bg-emerald-500' },
          { value: 'revoked', label: 'Revoked', dotColor: 'bg-rose-500' },
        ],
      },
      {
        id: 'role',
        label: 'Role',
        icon: Shield,
        options: sortedRoles.map((r) => ({ value: r.id, label: r.name })),
      },
    ],
    [sortedRoles]
  );

  const openManageMember = (u: User) => {
    const roleDef = getUserRoleDefinition(u, customRoles);
    setManagingMember(u);
    setSelectedMemberRoleId(roleDef?.id ?? 'role_staff');
    setNewPassword('');
  };

  const handleSaveMemberManage = (e: React.FormEvent) => {
    e.preventDefault();
    if (!managingMember) return;
    const currentDef = getUserRoleDefinition(managingMember, customRoles);
    if (selectedMemberRoleId && selectedMemberRoleId !== currentDef?.id) {
      const r = updateMemberRole(managingMember.id, selectedMemberRoleId);
      if (!r.ok) {
        setNotice({ type: 'error', text: r.error ?? 'Failed to update role.' });
        return;
      }
    }
    if (newPassword.trim().length > 0 && managingMember.role === 'staff_manager') {
      const r = resetStaffPassword(newPassword.trim());
      if (!r.ok) {
        setNotice({ type: 'error', text: r.error ?? 'Failed to reset password.' });
        return;
      }
    }
    setNotice({ type: 'success', text: `Updated access settings for ${managingMember.name}.` });
    setManagingMember(null);
  };

  const handleToggleMemberActive = (u: User) => {
    const r = toggleMemberActive(u.id);
    if (!r.ok) {
      setNotice({ type: 'error', text: r.error ?? 'Unable to update member status.' });
    } else {
      setNotice({
        type: 'success',
        text: `${u.name} is now ${u.active ? 'Disabled' : 'Active'}.`,
      });
      setManagingMember(null);
    }
  };

  const openCreateRole = () => {
    setRoleEditorMode('create');
    setEditingRoleId(null);
    setRoleNameInput('');
    setRolePerms([]);
    setNotice(null);
  };

  const openEditRole = (role: CustomRole) => {
    setRoleEditorMode('edit');
    setEditingRoleId(role.id);
    setRoleNameInput(role.name);
    setRolePerms([...role.permissions]);
    setNotice(null);
  };

  const handleDeleteRole = (role: CustomRole) => {
    if (!window.confirm(`Delete role "${role.name}"?`)) return;
    const res = deleteRole(role.id);
    setNotice(
      res.ok
        ? { type: 'success', text: `Deleted role "${role.name}".` }
        : { type: 'error', text: res.error ?? 'Could not delete role.' }
    );
  };

  const togglePerm = (perm: ModulePermissionKey) => {
    setRolePerms((prev) =>
      prev.includes(perm) ? prev.filter((p) => p !== perm) : [...prev, perm]
    );
  };

  const toggleGroupAll = (perms: ModulePermissionKey[]) => {
    const allSelected = perms.every((p) => rolePerms.includes(p));
    if (allSelected) {
      setRolePerms((prev) => prev.filter((p) => !perms.includes(p)));
    } else {
      setRolePerms((prev) => Array.from(new Set([...prev, ...perms])));
    }
  };

  const handleSaveRole = (e: React.FormEvent) => {
    e.preventDefault();
    if (roleEditorMode === 'create') {
      const res = createRole(roleNameInput, rolePerms);
      if (!res.ok) {
        setNotice({ type: 'error', text: res.error ?? 'Could not create role.' });
        return;
      }
      setNotice({ type: 'success', text: `Role "${roleNameInput.trim()}" created with ${rolePerms.length} permission(s).` });
      setRoleEditorMode('closed');
      setSubTab('roles');
    } else if (roleEditorMode === 'edit' && editingRoleId) {
      const res = updateRole(editingRoleId, roleNameInput, rolePerms);
      if (!res.ok) {
        setNotice({ type: 'error', text: res.error ?? 'Could not update role.' });
        return;
      }
      setNotice({ type: 'success', text: `Saved changes to "${roleNameInput.trim()}".` });
      setRoleEditorMode('closed');
      setSubTab('roles');
    }
  };

  const handleInviteSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const res = inviteMember(inviteEmail, inviteRoleId);
    if (!res.ok || !res.data) {
      setNotice({ type: 'error', text: res.error ?? 'Could not send invitation.' });
      return;
    }
    setNotice({
      type: 'success',
      text: `Invitation created for ${res.data.email} (${res.data.roleName}). Expires in 7 days.`,
    });
    setInviteEmail('');
    setInviteRoleId('');
    setShowInviteModal(false);
  };

  const handleCopyInviteLink = (inv: UserInvitation) => {
    const url = `${window.location.origin}/?invite=${inv.token}`;
    navigator.clipboard?.writeText(url).catch(() => {});
    setNotice({ type: 'success', text: `Private invitation link copied: ${url}` });
  };

  const handleActivateInvite = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activatingInv) return;
    const res = acceptInvitation(activatingInv.id, activateName, activatePass);
    if (!res.ok || !res.data) {
      setNotice({ type: 'error', text: res.error ?? 'Could not activate account.' });
      return;
    }
    setNotice({
      type: 'success',
      text: `Account activated! ${res.data.name} can now log in with ${res.data.username}.`,
    });
    setActivatingInv(null);
    setActivateName('');
    setActivatePass('');
  };

  return (
    <div className="space-y-6">
      {/* Header with section switcher dropdown */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-[22px] font-semibold tracking-tight">Users &amp; Roles</h1>
          <p className="text-xs text-muted-foreground mt-0.5">
            Manage who can access this company and what they can do.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <Select
            aria-label="Users and Roles view"
            value={subTab}
            onChange={(e) => setSubTab(e.target.value as SubTab)}
            className="h-9 w-52 text-xs font-medium"
          >
            <option value="members">Members ({users.length})</option>
            <option value="roles">Roles ({customRoles.length})</option>
            <option value="invitations">
              Invitations ({invitations.filter((i) => i.status === 'pending').length})
            </option>
            <option value="audit">Daily Close &amp; Audit</option>
          </Select>

          {subTab === 'roles' && (
            <Button size="sm" onClick={openCreateRole}>
              <Plus className="h-4 w-4" />
              Create role
            </Button>
          )}
          {subTab === 'invitations' && (
            <Button
              size="sm"
              onClick={() => {
                setInviteEmail('');
                setInviteRoleId('');
                setShowInviteModal(true);
              }}
            >
              <Mail className="h-4 w-4" />
              Invite member
            </Button>
          )}
        </div>
      </div>

      {notice && (
        <Alert variant={notice.type === 'error' ? 'destructive' : 'success'}>
          {notice.type === 'error' ? (
            <AlertTriangle className="h-4 w-4 mt-0.5 shrink-0" />
          ) : (
            <CheckCircle2 className="h-4 w-4 mt-0.5 shrink-0" />
          )}
          <div>{notice.text}</div>
        </Alert>
      )}

      {/* TAB 1: MEMBERS */}
      {subTab === 'members' && (
        <div className="rounded-xl border border-border bg-card">
          {/* Integrated Toolbar */}
          <div className="flex flex-wrap items-center justify-between gap-2.5 border-b border-border px-4 py-3">
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative w-64">
                <Search className="h-3.5 w-3.5 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={memberSearch}
                  onChange={(e) => setMemberSearch(e.target.value)}
                  placeholder="Search members..."
                  className="h-9 w-full rounded-lg border border-border bg-background pl-9 pr-3 text-xs text-foreground placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/30"
                />
              </div>
              <TableFilterPopover
                attributes={memberFilterAttributes}
                values={{ status: memberStatusFilter, role: roleFilter }}
                onChange={(attrId, val) => {
                  if (attrId === 'status') {
                    setMemberStatusFilter(val as 'all' | 'active' | 'disabled');
                  } else if (attrId === 'role') {
                    setRoleFilter(val);
                  }
                }}
                onClearAll={() => {
                  setMemberStatusFilter('all');
                  setRoleFilter('all');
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
                    onClick={() => toggleMemberSort('name')}
                    className="inline-flex items-center gap-1 hover:text-foreground transition-colors"
                  >
                    Member Name
                    <ChevronsUpDown className="h-3.5 w-3.5 opacity-60" />
                  </button>
                </TableHead>
                <TableHead>Email</TableHead>
                <TableHead>
                  <button
                    type="button"
                    onClick={() => toggleMemberSort('role')}
                    className="inline-flex items-center gap-1 hover:text-foreground transition-colors"
                  >
                    Role
                    <ChevronsUpDown className="h-3.5 w-3.5 opacity-60" />
                  </button>
                </TableHead>
                <TableHead>Status</TableHead>
                <TableHead>
                  <button
                    type="button"
                    onClick={() => toggleMemberSort('perms')}
                    className="inline-flex items-center gap-1 hover:text-foreground transition-colors"
                  >
                    Permissions
                    <ChevronsUpDown className="h-3.5 w-3.5 opacity-60" />
                  </button>
                </TableHead>
                <TableHead className="text-right pr-4">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {membersPagination.paginatedItems.length === 0 ? (
                <TableRow className="hover:bg-transparent">
                  <TableCell colSpan={7} className="text-center py-10 text-sm text-muted-foreground">
                    No members match your filter.
                  </TableCell>
                </TableRow>
              ) : (
                membersPagination.paginatedItems.map((u, idx) => {
                  const roleDef = getUserRoleDefinition(u, customRoles);
                  const rowNum = (membersPagination.page - 1) * membersPagination.pageSize + idx + 1;
                  const code = `USR-${String(rowNum).padStart(3, '0')}`;
                  return (
                    <TableRow key={u.id}>
                      <TableCell className="pl-4 text-xs text-muted-foreground tabular-nums">
                        {code}
                      </TableCell>
                      <TableCell className="font-medium text-foreground">{u.name}</TableCell>
                      <TableCell className="text-muted-foreground">{u.username}</TableCell>
                      <TableCell className="text-foreground">
                        {roleDef?.name ?? (u.role === 'owner' ? 'Owner' : 'Staff')}
                      </TableCell>
                      <TableCell>
                        <StatusDotPill
                          label={u.active ? 'Active' : 'Disabled'}
                          tone={u.active ? 'emerald' : 'rose'}
                        />
                      </TableCell>
                      <TableCell className="text-xs text-muted-foreground tabular-nums">
                        {roleDef?.permissions.length ?? 0} granted
                      </TableCell>
                      <TableCell className="text-right pr-4">
                        <button
                          type="button"
                          onClick={() => openManageMember(u)}
                          className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline"
                        >
                          Manage
                        </button>
                      </TableCell>
                    </TableRow>
                  );
                })
              )}
            </TableBody>
          </Table>

          <TablePagination
            page={membersPagination.page}
            pageSize={membersPagination.pageSize}
            totalItems={membersPagination.totalItems}
            itemLabel="members"
            onPageChange={membersPagination.setPage}
            className="rounded-b-xl"
          />
        </div>
      )}

      {/* TAB 2: ROLES */}
      {subTab === 'roles' && (
        <div className="space-y-4">
          <p className="text-xs text-muted-foreground">
            Click Edit on any role to choose which system features and POS Mode actions its assigned members can access.
          </p>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
            {sortedRoles.map((role) => {
              const assignedCount = users.filter(
                (u) => getUserRoleDefinition(u, customRoles)?.id === role.id
              ).length;
              const isExpanded = Boolean(expandedRoleIds[role.id]);

              return (
                <Card key={role.id} className="flex flex-col justify-between">
                  <CardContent className="p-4 space-y-3">
                    <div className="flex items-start justify-between gap-2">
                      <div className="font-semibold text-sm flex items-center gap-1.5">
                        <Shield className="h-3.5 w-3.5 text-primary" />
                        {role.name}
                      </div>
                      <Badge variant={role.isSystem ? 'info' : 'secondary'}>
                        {role.isSystem ? 'System' : 'Custom'}
                      </Badge>
                    </div>

                    <button
                      type="button"
                      onClick={() => {
                        setRoleFilter(role.id);
                        setSubTab('members');
                      }}
                      className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline"
                    >
                      {assignedCount} assigned member{assignedCount === 1 ? '' : 's'}
                      <ArrowRight className="h-3 w-3" />
                    </button>

                    <div>
                      <button
                        type="button"
                        onClick={() =>
                          setExpandedRoleIds((prev) => ({ ...prev, [role.id]: !prev[role.id] }))
                        }
                        className="inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground"
                      >
                        {isExpanded ? (
                          <ChevronDown className="h-3.5 w-3.5" />
                        ) : (
                          <ChevronRight className="h-3.5 w-3.5" />
                        )}
                        View permissions ({role.permissions.length})
                      </button>

                      {isExpanded && (
                        <div className="mt-2.5 rounded-lg border border-border bg-muted/30 p-2.5 space-y-1.5 max-h-48 overflow-y-auto">
                          {MODULE_PERMISSION_GROUPS.map((g) => {
                            const active = g.permissions.filter((p) =>
                              role.permissions.includes(p.key)
                            );
                            if (active.length === 0) return null;
                            return (
                              <div key={g.id} className="text-[11px]">
                                <span className="font-semibold text-foreground">{g.label}: </span>
                                <span className="text-muted-foreground">
                                  {active.map((p) => p.label).join(', ')}
                                </span>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>

                    <div className="flex items-center gap-3 pt-1 border-t border-border/60">
                      <button
                        type="button"
                        onClick={() => openEditRole(role)}
                        className="inline-flex items-center gap-1 text-xs font-semibold text-primary hover:underline"
                      >
                        <Pencil className="h-3 w-3" />
                        Edit
                      </button>
                      {role.id !== 'role_owner' && (
                        <button
                          type="button"
                          onClick={() => handleDeleteRole(role)}
                          className="inline-flex items-center gap-1 text-xs font-semibold text-destructive hover:underline ml-auto"
                        >
                          <Trash2 className="h-3 w-3" />
                          Delete
                        </button>
                      )}
                    </div>
                  </CardContent>
                </Card>
              );
            })}
          </div>
        </div>
      )}

      {/* TAB 3: INVITATIONS */}
      {subTab === 'invitations' && (
        <div className="rounded-xl border border-border bg-card">
          {/* Integrated Toolbar */}
          <div className="flex flex-wrap items-center justify-between gap-2.5 border-b border-border px-4 py-3">
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative w-64">
                <Search className="h-3.5 w-3.5 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={inviteSearch}
                  onChange={(e) => setInviteSearch(e.target.value)}
                  placeholder="Search invitations..."
                  className="h-9 w-full rounded-lg border border-border bg-background pl-9 pr-3 text-xs text-foreground placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/30"
                />
              </div>
              <TableFilterPopover
                attributes={inviteFilterAttributes}
                values={{ status: inviteStatusFilter, role: inviteRoleFilter }}
                onChange={(attrId, val) => {
                  if (attrId === 'status') {
                    setInviteStatusFilter(
                      val as 'all' | 'pending' | 'accepted' | 'revoked'
                    );
                  } else if (attrId === 'role') {
                    setInviteRoleFilter(val);
                  }
                }}
                onClearAll={() => {
                  setInviteStatusFilter('all');
                  setInviteRoleFilter('all');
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
                    onClick={() => toggleInviteSort('email')}
                    className="inline-flex items-center gap-1 hover:text-foreground transition-colors"
                  >
                    Email Address
                    <ChevronsUpDown className="h-3.5 w-3.5 opacity-60" />
                  </button>
                </TableHead>
                <TableHead>
                  <button
                    type="button"
                    onClick={() => toggleInviteSort('role')}
                    className="inline-flex items-center gap-1 hover:text-foreground transition-colors"
                  >
                    Role
                    <ChevronsUpDown className="h-3.5 w-3.5 opacity-60" />
                  </button>
                </TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Invited</TableHead>
                <TableHead>
                  <button
                    type="button"
                    onClick={() => toggleInviteSort('expires')}
                    className="inline-flex items-center gap-1 hover:text-foreground transition-colors"
                  >
                    Expires
                    <ChevronsUpDown className="h-3.5 w-3.5 opacity-60" />
                  </button>
                </TableHead>
                <TableHead className="text-right pr-4">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {invitesPagination.paginatedItems.length === 0 ? (
                <TableRow className="hover:bg-transparent">
                  <TableCell colSpan={7} className="text-center py-10 text-sm text-muted-foreground">
                    No invitations yet. Click <strong>Invite member</strong> to send an invitation.
                  </TableCell>
                </TableRow>
              ) : (
                invitesPagination.paginatedItems.map((inv, idx) => {
                  const rowNum = (invitesPagination.page - 1) * invitesPagination.pageSize + idx + 1;
                  const code = `INV-${String(rowNum).padStart(3, '0')}`;
                  const tone =
                    inv.status === 'accepted'
                      ? 'emerald'
                      : inv.status === 'revoked'
                      ? 'rose'
                      : 'amber';
                  return (
                    <TableRow key={inv.id}>
                      <TableCell className="pl-4 text-xs text-muted-foreground tabular-nums">
                        {code}
                      </TableCell>
                      <TableCell className="font-medium text-foreground">{inv.email}</TableCell>
                      <TableCell className="text-muted-foreground">{inv.roleName}</TableCell>
                      <TableCell>
                        <StatusDotPill
                          label={inv.status.charAt(0).toUpperCase() + inv.status.slice(1)}
                          tone={tone}
                        />
                      </TableCell>
                      <TableCell className="text-xs text-muted-foreground tabular-nums">
                        {new Date(inv.createdAt).toLocaleDateString('en-US', {
                          month: 'short',
                          day: 'numeric',
                          year: 'numeric',
                        })}
                      </TableCell>
                      <TableCell className="text-xs text-muted-foreground tabular-nums">
                        {new Date(inv.expiresAt).toLocaleDateString('en-US', {
                          month: 'short',
                          day: 'numeric',
                          year: 'numeric',
                        })}
                      </TableCell>
                      <TableCell className="text-right pr-4 space-x-1.5 whitespace-nowrap">
                        {inv.status === 'pending' ? (
                          <>
                            <Button
                              size="sm"
                              variant="outline"
                              className="h-7 px-2 text-xs"
                              onClick={() => handleCopyInviteLink(inv)}
                            >
                              <Link2 className="h-3 w-3" />
                              Copy Link
                            </Button>
                            <Button
                              size="sm"
                              className="h-7 px-2 text-xs"
                              onClick={() => {
                                setActivatingInv(inv);
                                setActivateName(inv.email.split('@')[0]);
                                setActivatePass('');
                              }}
                            >
                              <UserCheck className="h-3 w-3" />
                              Activate
                            </Button>
                            <Button
                              size="sm"
                              variant="ghost"
                              className="h-7 w-7 p-0"
                              title="Regenerate invite link"
                              onClick={() => {
                                resendInvitation(inv.id);
                                setNotice({
                                  type: 'success',
                                  text: `Regenerated invite link for ${inv.email}.`,
                                });
                              }}
                            >
                              <RefreshCw className="h-3.5 w-3.5" />
                            </Button>
                            <Button
                              size="sm"
                              variant="ghost"
                              className="h-7 w-7 p-0"
                              title="Revoke invitation"
                              onClick={() => {
                                revokeInvitation(inv.id);
                                setNotice({
                                  type: 'success',
                                  text: `Revoked invitation for ${inv.email}.`,
                                });
                              }}
                            >
                              <UserX className="h-3.5 w-3.5 text-destructive" />
                            </Button>
                          </>
                        ) : (
                          <span className="text-xs text-muted-foreground">—</span>
                        )}
                      </TableCell>
                    </TableRow>
                  );
                })
              )}
            </TableBody>
          </Table>

          <TablePagination
            page={invitesPagination.page}
            pageSize={invitesPagination.pageSize}
            totalItems={invitesPagination.totalItems}
            itemLabel="invitations"
            onPageChange={invitesPagination.setPage}
            className="rounded-b-xl"
          />
        </div>
      )}

      {/* TAB 4: DAILY CLOSE & AUDIT */}
      {subTab === 'audit' && <DailyCloseAndAuditPage />}

      {/* Manage Member Modal */}
      <Dialog
        open={Boolean(managingMember)}
        onOpenChange={(open) => {
          if (!open) setManagingMember(null);
        }}
        title={`Manage Member: ${managingMember?.name ?? ''}`}
        description={managingMember?.username}
      >
        {managingMember && (
          <form onSubmit={handleSaveMemberManage} className="space-y-4">
            <div>
              <label className="text-xs font-medium block mb-1">Assigned Role</label>
              <Select
                value={selectedMemberRoleId}
                onChange={(e) => setSelectedMemberRoleId(e.target.value)}
                disabled={managingMember.id === 'u_owner'}
              >
                {sortedRoles.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.name} {r.isSystem ? '(System)' : '(Custom)'}
                  </option>
                ))}
              </Select>
              {managingMember.id === 'u_owner' && (
                <p className="text-[11px] text-muted-foreground mt-1">
                  The primary Owner account is protected and keeps full Owner access.
                </p>
              )}
            </div>

            {managingMember.role === 'staff_manager' && (
              <div>
                <label className="text-xs font-medium block mb-1">
                  Reset Password (optional, min 6 chars)
                </label>
                <Input
                  type="password"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="Leave blank to keep current password"
                  minLength={6}
                />
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-border">
              {managingMember.id !== 'u_owner' ? (
                <Button
                  type="button"
                  variant={managingMember.active ? 'destructive' : 'outline'}
                  size="sm"
                  onClick={() => handleToggleMemberActive(managingMember)}
                >
                  {managingMember.active ? (
                    <>
                      <UserX className="h-3.5 w-3.5" />
                      Disable Member
                    </>
                  ) : (
                    <>
                      <UserCheck className="h-3.5 w-3.5" />
                      Re-activate Member
                    </>
                  )}
                </Button>
              ) : (
                <span className="text-xs text-muted-foreground flex items-center gap-1">
                  <KeyRound className="h-3.5 w-3.5" /> Primary Owner
                </span>
              )}
              <div className="flex items-center gap-2">
                <Button type="button" variant="outline" onClick={() => setManagingMember(null)}>
                  Cancel
                </Button>
                <Button type="submit">
                  <Users className="h-4 w-4" />
                  Save Changes
                </Button>
              </div>
            </div>
          </form>
        )}
      </Dialog>

      {/* Create / Edit Role Modal */}
      <Dialog
        open={roleEditorMode !== 'closed'}
        onOpenChange={(open) => {
          if (!open) setRoleEditorMode('closed');
        }}
        title={roleEditorMode === 'create' ? 'Create role' : `Edit role: ${roleNameInput}`}
        description="Choose only the access this role needs. Changes apply to every assigned member."
        className="max-w-3xl"
      >
        <form onSubmit={handleSaveRole} className="space-y-4">
          <div>
            <label className="text-xs font-medium block mb-1">Role name</label>
            <Input
              value={roleNameInput}
              onChange={(e) => setRoleNameInput(e.target.value)}
              placeholder="e.g., Gas Cashier, Depot Dispatcher, Branch Auditor"
              required
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-[11px] text-muted-foreground">
              Select which system features and actions staff assigned to this role can access.
            </p>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setRolePerms([...ALL_MODULE_PERMISSIONS])}
                className="text-xs font-medium text-primary hover:underline"
              >
                Select all ({ALL_MODULE_PERMISSIONS.length})
              </button>
              <span className="text-muted-foreground">·</span>
              <button
                type="button"
                onClick={() => setRolePerms([])}
                className="text-xs font-medium text-muted-foreground hover:text-foreground hover:underline"
              >
                Clear all
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 md:grid-cols-2 max-h-[50vh] overflow-y-auto pr-1">
            {MODULE_PERMISSION_GROUPS.map((group) => {
              const groupKeys = group.permissions.map((p) => p.key);
              const allChecked = groupKeys.every((k) => rolePerms.includes(k));
              return (
                <div key={group.id} className="rounded-xl border border-border bg-card p-3.5 space-y-2.5">
                  <div className="font-semibold text-sm">{group.label}</div>
                  <label className="flex items-center gap-2 text-xs font-medium text-primary border-b border-border pb-2 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={allChecked}
                      onChange={() => toggleGroupAll(groupKeys)}
                      className="h-4 w-4 rounded border-border accent-primary"
                    />
                    Select all in {group.label}
                  </label>
                  <div className="grid grid-cols-2 gap-y-2 gap-x-3 pt-0.5">
                    {group.permissions.map((perm) => (
                      <label
                        key={perm.key}
                        className="flex items-center gap-2 text-xs text-foreground cursor-pointer select-none"
                      >
                        <input
                          type="checkbox"
                          checked={rolePerms.includes(perm.key)}
                          onChange={() => togglePerm(perm.key)}
                          className="h-4 w-4 rounded border-border accent-primary"
                        />
                        {perm.label}
                      </label>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>

          <div className="flex items-center justify-between gap-2 pt-2 border-t border-border">
            <span className="text-xs text-muted-foreground">
              {rolePerms.length} permission{rolePerms.length === 1 ? '' : 's'} selected
            </span>
            <div className="flex items-center gap-2">
              <Button type="button" variant="outline" onClick={() => setRoleEditorMode('closed')}>
                Cancel
              </Button>
              <Button type="submit">
                <ShieldCheck className="h-4 w-4" />
                Save role
              </Button>
            </div>
          </div>
        </form>
      </Dialog>

      {/* Invite Member Modal */}
      <Dialog
        open={showInviteModal}
        onOpenChange={setShowInviteModal}
        title="Invite member"
        description="Send an invitation or generate a private 7-day invitation link."
      >
        <form onSubmit={handleInviteSubmit} className="space-y-4">
          <div>
            <label className="text-xs font-medium block mb-1">Email address</label>
            <Input
              type="email"
              value={inviteEmail}
              onChange={(e) => setInviteEmail(e.target.value)}
              placeholder="name@fimarketing.ph"
              required
            />
          </div>
          <div>
            <label className="text-xs font-medium block mb-1">Company role</label>
            <Select
              value={inviteRoleId}
              onChange={(e) => setInviteRoleId(e.target.value)}
              required
            >
              <option value="">Choose role</option>
              {sortedRoles.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.name}
                </option>
              ))}
            </Select>
          </div>
          <p className="text-[11px] text-muted-foreground">
            Invitations expire in 7 days. If email is unavailable, only an Owner can generate a private
            invitation link. Resending or generating a link invalidates the previous link.
          </p>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => setShowInviteModal(false)}>
              Cancel
            </Button>
            <Button type="submit">
              <Mail className="h-4 w-4" />
              Invite member
            </Button>
          </div>
        </form>
      </Dialog>

      {/* Activate Invited Member Modal */}
      <Dialog
        open={Boolean(activatingInv)}
        onOpenChange={(open) => {
          if (!open) setActivatingInv(null);
        }}
        title="Activate Invited Member"
        description={activatingInv ? `${activatingInv.email} · Role: ${activatingInv.roleName}` : ''}
      >
        <form onSubmit={handleActivateInvite} className="space-y-3">
          <div>
            <label className="text-xs font-medium block mb-1">Full Name</label>
            <Input
              value={activateName}
              onChange={(e) => setActivateName(e.target.value)}
              required
            />
          </div>
          <div>
            <label className="text-xs font-medium block mb-1">Initial Password (min 6 chars)</label>
            <Input
              type="password"
              value={activatePass}
              onChange={(e) => setActivatePass(e.target.value)}
              minLength={6}
              required
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => setActivatingInv(null)}>
              Cancel
            </Button>
            <Button type="submit">Create Login Account</Button>
          </div>
        </form>
      </Dialog>
    </div>
  );
}
