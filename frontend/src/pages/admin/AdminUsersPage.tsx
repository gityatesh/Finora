import { useCallback, useEffect, useState } from 'react';
import {
  CheckCircle2,
  Loader2,
  Lock,
  Plus,
  RefreshCw,
  Search,
  Unlock,
  UserPlus,
  Users,
  X,
  XCircle,
} from 'lucide-react';
import { adminApi, isApiError } from '../../api/client';
import { AlertBanner, EmptyState, LoadingSpinner } from '../../components/Feedback';
import { ROLE_LABELS, useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import type { Role, User } from '../../types/api';
import { formatDateTime } from '../../utils/format';

const ALL_ROLES: Role[] = ['CUSTOMER', 'ANALYST', 'MANAGER', 'ADMIN'];

const ROLE_BADGE_CLASSES: Record<Role, string> = {
  CUSTOMER: 'bg-sky-50 text-sky-700 ring-sky-200',
  ANALYST: 'bg-indigo-50 text-indigo-700 ring-indigo-200',
  MANAGER: 'bg-emerald-50 text-emerald-700 ring-emerald-200',
  ADMIN: 'bg-purple-50 text-purple-700 ring-purple-200',
};

function validatePassword(password: string): string | null {
  if (password.length < 8) {
    return 'Password must be at least 8 characters long.';
  }
  if (!/[A-Za-z]/.test(password)) {
    return 'Password must include at least one letter.';
  }
  if (!/\d/.test(password)) {
    return 'Password must include at least one number.';
  }
  return null;
}

export function AdminUsersPage() {
  const { user: currentUser } = useAuth();
  const { showToast } = useToast();

  const [users, setUsers] = useState<User[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [searchInput, setSearchInput] = useState('');
  const [debouncedQuery, setDebouncedQuery] = useState('');
  const [roleFilter, setRoleFilter] = useState<'' | Role>('');

  const [busyUserId, setBusyUserId] = useState<string | null>(null);

  // Create User Modal state
  const [createOpen, setCreateOpen] = useState(false);
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [role, setRole] = useState<Role>('ANALYST');
  const [createError, setCreateError] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);

  // Debounce ?q= search input
  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedQuery(searchInput.trim());
    }, 280);
    return () => window.clearTimeout(timer);
  }, [searchInput]);

  const loadUsers = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await adminApi.listUsers({
        q: debouncedQuery || undefined,
        role: roleFilter || undefined,
      });
      setUsers(res);
    } catch (err) {
      setError(isApiError(err) ? err.message : 'Unable to load users.');
    } finally {
      setLoading(false);
    }
  }, [debouncedQuery, roleFilter]);

  useEffect(() => {
    void loadUsers();
  }, [loadUsers]);

  const handleCreateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreateError(null);

    const trimmedName = fullName.trim();
    const trimmedEmail = email.trim();
    if (trimmedName.length < 2) {
      setCreateError('Full name must be at least 2 characters.');
      return;
    }
    if (!trimmedEmail) {
      setCreateError('Email address is required.');
      return;
    }
    const pwdErr = validatePassword(password);
    if (pwdErr) {
      setCreateError(pwdErr);
      return;
    }

    setCreating(true);
    try {
      const created = await adminApi.createUser({
        full_name: trimmedName,
        email: trimmedEmail,
        password,
        role,
      });
      showToast({
        type: 'success',
        title: 'User created',
        message: `${created.full_name} (${ROLE_LABELS[created.role]}) has been added.`,
      });
      setCreateOpen(false);
      setFullName('');
      setEmail('');
      setPassword('');
      setRole('ANALYST');
      await loadUsers();
    } catch (err) {
      setCreateError(
        isApiError(err) ? err.message : 'Failed to create user account.'
      );
    } finally {
      setCreating(false);
    }
  };

  const handleRoleChange = async (target: User, nextRole: Role) => {
    if (target.role === nextRole) return;
    setBusyUserId(target.user_id);
    try {
      const updated = await adminApi.changeRole(target.user_id, {
        role: nextRole,
      });
      setUsers((prev) =>
        prev.map((u) => (u.user_id === target.user_id ? updated : u))
      );
      showToast({
        type: 'success',
        title: 'Role updated',
        message: `${updated.full_name} is now ${ROLE_LABELS[updated.role]}.`,
      });
    } catch (err) {
      showToast({
        type: 'error',
        title: 'Could not update role',
        message: isApiError(err) ? err.message : 'Role update failed.',
      });
    } finally {
      setBusyUserId(null);
    }
  };

  const handleToggleStatus = async (target: User) => {
    const nextStatus =
      target.account_status === 'ACTIVE' ? 'DISABLED' : 'ACTIVE';
    setBusyUserId(target.user_id);
    try {
      const updated = await adminApi.changeStatus(target.user_id, {
        account_status: nextStatus,
      });
      setUsers((prev) =>
        prev.map((u) => (u.user_id === target.user_id ? updated : u))
      );
      showToast({
        type: 'success',
        title:
          nextStatus === 'ACTIVE' ? 'Account enabled' : 'Account disabled',
        message: `${updated.full_name}'s account is now ${updated.account_status}.`,
      });
    } catch (err) {
      showToast({
        type: 'error',
        title: 'Could not change account status',
        message: isApiError(err) ? err.message : 'Status update failed.',
      });
    } finally {
      setBusyUserId(null);
    }
  };

  const handleUnlock = async (target: User) => {
    setBusyUserId(target.user_id);
    try {
      const updated = await adminApi.unlock(target.user_id);
      setUsers((prev) =>
        prev.map((u) => (u.user_id === target.user_id ? updated : u))
      );
      showToast({
        type: 'success',
        title: 'Account unlocked',
        message: `${updated.full_name}'s login lockout has been cleared.`,
      });
    } catch (err) {
      showToast({
        type: 'error',
        title: 'Could not unlock account',
        message: isApiError(err) ? err.message : 'Unlock failed.',
      });
    } finally {
      setBusyUserId(null);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-4 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            User &amp; Access Management
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Search accounts, provision staff or customer users, update roles,
            enable/disable access, and unlock locked accounts.
          </p>
        </div>

        <div className="flex items-center gap-2.5 self-start sm:self-auto">
          <button
            type="button"
            onClick={() => void loadUsers()}
            disabled={loading}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 shadow-sm hover:bg-slate-50 disabled:opacity-60"
          >
            <RefreshCw
              className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`}
            />
            <span>Refresh</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setCreateError(null);
              setCreateOpen(true);
            }}
            className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white shadow-sm hover:bg-indigo-700"
          >
            <UserPlus className="h-4 w-4" />
            <span>Create User</span>
          </button>
        </div>
      </div>

      {/* Search & Role Filter */}
      <div className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:flex-row sm:items-center sm:justify-between sm:p-5">
        <div className="relative flex-1 sm:max-w-md">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="search"
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            placeholder="Search by full name or email…"
            aria-label="Search users by name or email"
            className="block w-full rounded-xl border border-slate-300 bg-white py-2 pl-9 pr-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
          />
        </div>

        <div className="flex items-center gap-2.5">
          <label
            htmlFor="admin-role-filter"
            className="text-xs font-semibold text-slate-600"
          >
            Role:
          </label>
          <select
            id="admin-role-filter"
            value={roleFilter}
            onChange={(e) => setRoleFilter(e.target.value as '' | Role)}
            className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 shadow-sm focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
          >
            <option value="">All Roles</option>
            {ALL_ROLES.map((r) => (
              <option key={r} value={r}>
                {ROLE_LABELS[r]}
              </option>
            ))}
          </select>
        </div>
      </div>

      {error && (
        <AlertBanner
          variant="error"
          title="Could not load users"
          message={error}
          action={
            <button
              type="button"
              onClick={() => void loadUsers()}
              className="rounded-lg bg-rose-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-rose-800"
            >
              Retry
            </button>
          }
        />
      )}

      {loading ? (
        <LoadingSpinner label="Loading user directory…" />
      ) : users.length === 0 ? (
        <EmptyState
          icon={<Users className="h-6 w-6" />}
          title="No matching users"
          description={
            debouncedQuery || roleFilter
              ? 'No user accounts match your search or role filter.'
              : 'No user accounts found.'
          }
        />
      ) : (
        <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-200 text-sm">
              <thead className="bg-slate-50 text-left text-xs font-semibold uppercase tracking-wider text-slate-500">
                <tr>
                  <th className="px-5 py-3.5">User &amp; Email</th>
                  <th className="px-5 py-3.5">Role</th>
                  <th className="px-5 py-3.5">Status &amp; Lockout</th>
                  <th className="px-5 py-3.5">Last Login</th>
                  <th className="px-5 py-3.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 bg-white">
                {users.map((u) => {
                  const isSelf = currentUser?.user_id === u.user_id;
                  const isBusy = busyUserId === u.user_id;

                  return (
                    <tr
                      key={u.user_id}
                      className="transition-colors hover:bg-slate-50/70"
                    >
                      <td className="px-5 py-4">
                        <div className="flex items-center gap-2">
                          <span className="font-semibold text-slate-900">
                            {u.full_name}
                          </span>
                          {isSelf && (
                            <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-600">
                              You
                            </span>
                          )}
                        </div>
                        <p className="mt-0.5 font-mono text-xs text-slate-600">
                          {u.email}
                        </p>
                      </td>

                      <td className="px-5 py-4">
                        <div className="flex items-center gap-2">
                          <span
                            className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold ring-1 ring-inset ${ROLE_BADGE_CLASSES[u.role]}`}
                          >
                            {ROLE_LABELS[u.role]}
                          </span>
                          <select
                            aria-label={`Change role for ${u.full_name}`}
                            value={u.role}
                            disabled={isSelf || isBusy}
                            onChange={(e) =>
                              void handleRoleChange(u, e.target.value as Role)
                            }
                            className="rounded-lg border border-slate-200 bg-white px-2 py-1 text-xs font-medium text-slate-700 focus:border-indigo-500 focus:outline-none disabled:cursor-not-allowed disabled:opacity-50"
                          >
                            {ALL_ROLES.map((r) => (
                              <option key={r} value={r}>
                                {ROLE_LABELS[r]}
                              </option>
                            ))}
                          </select>
                        </div>
                      </td>

                      <td className="px-5 py-4">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span
                            className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold ring-1 ring-inset ${
                              u.account_status === 'ACTIVE'
                                ? 'bg-emerald-50 text-emerald-700 ring-emerald-200'
                                : 'bg-slate-100 text-slate-600 ring-slate-300'
                            }`}
                          >
                            {u.account_status === 'ACTIVE' ? (
                              <CheckCircle2 className="h-3 w-3" />
                            ) : (
                              <XCircle className="h-3 w-3" />
                            )}
                            <span>{u.account_status}</span>
                          </span>

                          {u.is_locked && (
                            <span className="inline-flex items-center gap-1 rounded-full bg-rose-50 px-2.5 py-0.5 text-xs font-semibold text-rose-700 ring-1 ring-inset ring-rose-200">
                              <Lock className="h-3 w-3" />
                              <span>LOCKED</span>
                            </span>
                          )}
                        </div>
                      </td>

                      <td className="whitespace-nowrap px-5 py-4 text-xs text-slate-500">
                        {formatDateTime(u.last_login_at)}
                      </td>

                      <td className="whitespace-nowrap px-5 py-4 text-right">
                        <div className="inline-flex items-center gap-2">
                          {u.is_locked && (
                            <button
                              type="button"
                              disabled={isSelf || isBusy}
                              onClick={() => void handleUnlock(u)}
                              className="inline-flex items-center gap-1 rounded-lg bg-amber-50 px-2.5 py-1.5 text-xs font-semibold text-amber-800 ring-1 ring-inset ring-amber-200 hover:bg-amber-100 disabled:cursor-not-allowed disabled:opacity-50"
                            >
                              {isBusy ? (
                                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                              ) : (
                                <Unlock className="h-3.5 w-3.5" />
                              )}
                              <span>Unlock Account</span>
                            </button>
                          )}

                          <button
                            type="button"
                            disabled={isSelf || isBusy}
                            onClick={() => void handleToggleStatus(u)}
                            className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-semibold ring-1 ring-inset transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${
                              u.account_status === 'ACTIVE'
                                ? 'bg-rose-50 text-rose-700 ring-rose-200 hover:bg-rose-100'
                                : 'bg-emerald-50 text-emerald-700 ring-emerald-200 hover:bg-emerald-100'
                            }`}
                          >
                            {u.account_status === 'ACTIVE'
                              ? 'Disable'
                              : 'Enable'}
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <div className="border-t border-slate-200 bg-slate-50/70 px-5 py-3 text-xs text-slate-600">
            Showing <span className="font-semibold">{users.length}</span>{' '}
            {users.length === 1 ? 'account' : 'accounts'}
          </div>
        </div>
      )}

      {/* Create User Modal */}
      {createOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-labelledby="create-user-title"
        >
          <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2">
                <Plus className="h-5 w-5 text-indigo-600" />
                <h2
                  id="create-user-title"
                  className="text-lg font-bold text-slate-900"
                >
                  Create User Account
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setCreateOpen(false)}
                aria-label="Close create user dialog"
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleCreateUser} className="mt-4 space-y-4">
              {createError && (
                <AlertBanner variant="error" message={createError} />
              )}

              <div>
                <label
                  htmlFor="create-full-name"
                  className="block text-xs font-semibold text-slate-700"
                >
                  Full Name
                </label>
                <input
                  id="create-full-name"
                  type="text"
                  required
                  minLength={2}
                  maxLength={120}
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="Jane Doe"
                  className="mt-1 block w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                />
              </div>

              <div>
                <label
                  htmlFor="create-email"
                  className="block text-xs font-semibold text-slate-700"
                >
                  Email Address
                </label>
                <input
                  id="create-email"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="jane.doe@finora.bank"
                  className="mt-1 block w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                />
              </div>

              <div>
                <label
                  htmlFor="create-password"
                  className="block text-xs font-semibold text-slate-700"
                >
                  Initial Password
                </label>
                <input
                  id="create-password"
                  type="password"
                  required
                  minLength={8}
                  maxLength={128}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="At least 8 chars, 1 letter & 1 number"
                  className="mt-1 block w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                />
                <p className="mt-1 text-[11px] text-slate-500">
                  Minimum 8 characters with at least one letter and one number.
                </p>
              </div>

              <div>
                <label
                  htmlFor="create-role"
                  className="block text-xs font-semibold text-slate-700"
                >
                  Role
                </label>
                <select
                  id="create-role"
                  value={role}
                  onChange={(e) => setRole(e.target.value as Role)}
                  className="mt-1 block w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                >
                  {ALL_ROLES.map((r) => (
                    <option key={r} value={r}>
                      {ROLE_LABELS[r]}
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex items-center justify-end gap-2 border-t border-slate-100 pt-4">
                <button
                  type="button"
                  onClick={() => setCreateOpen(false)}
                  className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={creating}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-60"
                >
                  {creating && <Loader2 className="h-4 w-4 animate-spin" />}
                  <span>{creating ? 'Creating…' : 'Create User'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
