import { useCallback, useEffect, useState } from 'react';
import {
  CheckCircle2,
  Clock,
  Edit3,
  History,
  Loader2,
  Plus,
  RefreshCw,
  Settings2,
  ShieldAlert,
  ShieldCheck,
  X,
} from 'lucide-react';
import { isApiError, rulesApi } from '../../api/client';
import { AlertBanner, EmptyState, LoadingSpinner } from '../../components/Feedback';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import type {
  ActiveRuleResponse,
  PolicyRule,
  RuleConfiguration,
  RuleVersion,
} from '../../types/api';
import { formatCurrency, formatDateTime } from '../../utils/format';

const DEFAULT_RULE_CONFIG: RuleConfiguration = {
  max_auto_approval_limit: 50000,
  manager_escalation_limit: 200000,
  high_risk_score_threshold: 0.65,
  max_dti_ratio: 0.5,
  min_bureau_score: 650,
  dual_approval_override_limit: 500000,
  sla_pending_hours: 48,
  allow_withdrawal_submitted: true,
};

function RuleThresholdsGrid({
  config,
  highlightKey,
}: {
  config: RuleConfiguration;
  highlightKey?: boolean;
}) {
  return (
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
      <div
        className={`rounded-xl border p-3.5 ${
          highlightKey
            ? 'border-amber-200 bg-amber-50/60'
            : 'border-slate-200 bg-slate-50/60'
        }`}
      >
        <div className="flex items-center gap-1.5 text-xs font-semibold text-amber-800">
          <Clock className="h-3.5 w-3.5" />
          <span>SLA Pending Threshold</span>
        </div>
        <p className="mt-1.5 font-mono text-xl font-bold text-slate-900">
          {config.sla_pending_hours} hrs
        </p>
        <p className="mt-0.5 text-[11px] text-slate-500">
          Triggers SLA breach alert when exceeded
        </p>
      </div>

      <div
        className={`rounded-xl border p-3.5 ${
          highlightKey
            ? 'border-purple-200 bg-purple-50/60'
            : 'border-slate-200 bg-slate-50/60'
        }`}
      >
        <div className="flex items-center gap-1.5 text-xs font-semibold text-purple-800">
          <ShieldAlert className="h-3.5 w-3.5" />
          <span>Dual-Approval Override Limit</span>
        </div>
        <p className="mt-1.5 font-mono text-xl font-bold text-slate-900">
          {formatCurrency(config.dual_approval_override_limit)}
        </p>
        <p className="mt-0.5 text-[11px] text-slate-500">
          Overrides above this require 2nd manager
        </p>
      </div>

      <div className="rounded-xl border border-slate-200 bg-slate-50/60 p-3.5">
        <p className="text-xs font-semibold text-slate-600">
          Max Auto-Approval Limit
        </p>
        <p className="mt-1.5 font-mono text-xl font-bold text-slate-900">
          {formatCurrency(config.max_auto_approval_limit)}
        </p>
        <p className="mt-0.5 text-[11px] text-slate-500">
          Analyst authority ceiling
        </p>
      </div>

      <div className="rounded-xl border border-slate-200 bg-slate-50/60 p-3.5">
        <p className="text-xs font-semibold text-slate-600">
          Manager Escalation Limit
        </p>
        <p className="mt-1.5 font-mono text-xl font-bold text-slate-900">
          {formatCurrency(config.manager_escalation_limit)}
        </p>
        <p className="mt-0.5 text-[11px] text-slate-500">
          Above this escalates to Manager
        </p>
      </div>

      <div className="rounded-xl border border-slate-200 bg-slate-50/60 p-3.5">
        <p className="text-xs font-semibold text-slate-600">
          High Risk Score Threshold
        </p>
        <p className="mt-1.5 font-mono text-xl font-bold text-slate-900">
          {config.high_risk_score_threshold}
        </p>
        <p className="mt-0.5 text-[11px] text-slate-500">
          Scores ≥ threshold escalate
        </p>
      </div>

      <div className="rounded-xl border border-slate-200 bg-slate-50/60 p-3.5">
        <p className="text-xs font-semibold text-slate-600">Max DTI Ratio</p>
        <p className="mt-1.5 font-mono text-xl font-bold text-slate-900">
          {(config.max_dti_ratio * 100).toFixed(0)}%
        </p>
        <p className="mt-0.5 text-[11px] text-slate-500">
          Ratio: {config.max_dti_ratio}
        </p>
      </div>

      <div className="rounded-xl border border-slate-200 bg-slate-50/60 p-3.5">
        <p className="text-xs font-semibold text-slate-600">
          Min Bureau Score
        </p>
        <p className="mt-1.5 font-mono text-xl font-bold text-slate-900">
          {config.min_bureau_score}
        </p>
        <p className="mt-0.5 text-[11px] text-slate-500">
          Below this escalates to Manager
        </p>
      </div>

      <div className="rounded-xl border border-slate-200 bg-slate-50/60 p-3.5">
        <p className="text-xs font-semibold text-slate-600">
          Withdrawal When Submitted
        </p>
        <p className="mt-1.5 text-lg font-bold text-slate-900">
          {config.allow_withdrawal_submitted ? 'Allowed' : 'Disabled'}
        </p>
        <p className="mt-0.5 text-[11px] text-slate-500">
          Customer self-withdrawal rule
        </p>
      </div>
    </div>
  );
}

interface RuleFormState {
  rule_name: string;
  description: string;
  activate: boolean;
  config: RuleConfiguration;
}

export function PolicyRulesPage() {
  const { user } = useAuth();
  const { showToast } = useToast();
  const isAdmin = user?.role === 'ADMIN';

  const [activeRule, setActiveRule] = useState<ActiveRuleResponse | null>(null);
  const [rules, setRules] = useState<PolicyRule[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [activatingId, setActivatingId] = useState<string | null>(null);

  // Version history modal
  const [versionsRule, setVersionsRule] = useState<PolicyRule | null>(null);
  const [versions, setVersions] = useState<RuleVersion[]>([]);
  const [versionsLoading, setVersionsLoading] = useState(false);

  // Create / Edit modal
  const [editingRule, setEditingRule] = useState<PolicyRule | null>(null);
  const [modalMode, setModalMode] = useState<'create' | 'edit' | null>(null);
  const [formState, setFormState] = useState<RuleFormState>({
    rule_name: '',
    description: '',
    activate: false,
    config: { ...DEFAULT_RULE_CONFIG },
  });
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const loadRules = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      if (isAdmin) {
        const [activeRes, listRes] = await Promise.all([
          rulesApi.getActive(),
          rulesApi.list(),
        ]);
        setActiveRule(activeRes);
        setRules(listRes);
      } else {
        const activeRes = await rulesApi.getActive();
        setActiveRule(activeRes);
      }
    } catch (err) {
      setError(
        isApiError(err) ? err.message : 'Unable to load policy rules.'
      );
    } finally {
      setLoading(false);
    }
  }, [isAdmin]);

  useEffect(() => {
    void loadRules();
  }, [loadRules]);

  const openCreateModal = () => {
    setModalMode('create');
    setEditingRule(null);
    setFormError(null);
    setFormState({
      rule_name: '',
      description: '',
      activate: false,
      config: activeRule
        ? { ...activeRule.rule_configuration }
        : { ...DEFAULT_RULE_CONFIG },
    });
  };

  const openEditModal = (rule: PolicyRule) => {
    setModalMode('edit');
    setEditingRule(rule);
    setFormError(null);
    setFormState({
      rule_name: rule.rule_name,
      description: rule.description ?? '',
      activate: rule.is_active,
      config: rule.latest_version
        ? { ...rule.latest_version.rule_configuration }
        : { ...DEFAULT_RULE_CONFIG },
    });
  };

  const openVersionsModal = async (rule: PolicyRule) => {
    setVersionsRule(rule);
    setVersions([]);
    setVersionsLoading(true);
    try {
      const res = await rulesApi.listVersions(rule.rule_id);
      setVersions(res);
    } catch (err) {
      showToast({
        type: 'error',
        title: 'Could not load version history',
        message: isApiError(err) ? err.message : 'Failed to load versions.',
      });
      setVersionsRule(null);
    } finally {
      setVersionsLoading(false);
    }
  };

  const handleActivate = async (rule: PolicyRule) => {
    setActivatingId(rule.rule_id);
    try {
      await rulesApi.activate(rule.rule_id);
      showToast({
        type: 'success',
        title: 'Policy rule activated',
        message: `'${rule.rule_name}' is now the active credit policy.`,
      });
      await loadRules();
    } catch (err) {
      showToast({
        type: 'error',
        title: 'Could not activate rule',
        message: isApiError(err) ? err.message : 'Activation failed.',
      });
    } finally {
      setActivatingId(null);
    }
  };

  const handleSaveRule = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    const cfg = formState.config;
    if (cfg.max_auto_approval_limit > cfg.manager_escalation_limit) {
      setFormError(
        'Max Auto-Approval Limit cannot exceed Manager Escalation Limit.'
      );
      return;
    }
    if (cfg.dual_approval_override_limit < cfg.max_auto_approval_limit) {
      setFormError(
        'Dual-Approval Override Limit cannot be below Max Auto-Approval Limit.'
      );
      return;
    }

    setSaving(true);
    try {
      if (modalMode === 'create') {
        const cleanName = formState.rule_name.trim();
        if (!/^[a-z0-9_]{3,100}$/.test(cleanName)) {
          setFormError(
            'Rule name must be 3–100 lowercase letters, numbers, or underscores.'
          );
          setSaving(false);
          return;
        }
        await rulesApi.create({
          rule_name: cleanName,
          description: formState.description.trim() || null,
          rule_configuration: cfg,
          activate: formState.activate,
        });
        showToast({
          type: 'success',
          title: 'Policy rule created',
          message: `Created '${cleanName}' (v1).`,
        });
      } else if (modalMode === 'edit' && editingRule) {
        await rulesApi.update(editingRule.rule_id, {
          description: formState.description.trim() || null,
          rule_configuration: cfg,
        });
        showToast({
          type: 'success',
          title: 'New rule version saved',
          message: `Saved a new version of '${editingRule.rule_name}'.`,
        });
      }
      setModalMode(null);
      setEditingRule(null);
      await loadRules();
    } catch (err) {
      setFormError(
        isApiError(err) ? err.message : 'Failed to save policy rule.'
      );
    } finally {
      setSaving(false);
    }
  };

  const updateConfigField = <K extends keyof RuleConfiguration>(
    key: K,
    value: RuleConfiguration[K]
  ) => {
    setFormState((prev) => ({
      ...prev,
      config: { ...prev.config, [key]: value },
    }));
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-4 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Credit Policy Rules
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            {isAdmin
              ? 'Configure, version, and activate decision thresholds, escalation limits, dual-approval caps, and SLA timers.'
              : 'Inspect the active credit policy thresholds, dual-approval override limit, and SLA configuration.'}
          </p>
        </div>

        <div className="flex items-center gap-2.5 self-start sm:self-auto">
          <button
            type="button"
            onClick={() => void loadRules()}
            disabled={loading}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 shadow-sm hover:bg-slate-50 disabled:opacity-60"
          >
            <RefreshCw
              className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`}
            />
            <span>Refresh</span>
          </button>

          {isAdmin && (
            <button
              type="button"
              onClick={openCreateModal}
              className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white shadow-sm hover:bg-indigo-700"
            >
              <Plus className="h-4 w-4" />
              <span>New Policy Rule</span>
            </button>
          )}
        </div>
      </div>

      {error && (
        <AlertBanner
          variant="error"
          title="Could not load policy rules"
          message={error}
          action={
            <button
              type="button"
              onClick={() => void loadRules()}
              className="rounded-lg bg-rose-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-rose-800"
            >
              Retry
            </button>
          }
        />
      )}

      {loading ? (
        <LoadingSpinner label="Loading credit policy rules…" />
      ) : (
        <>
          {/* Active Policy Rule Highlight Card */}
          {activeRule && (
            <section className="rounded-2xl border border-emerald-200 bg-white p-6 shadow-sm">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4">
                <div className="flex items-center gap-3">
                  <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600">
                    <ShieldCheck className="h-5 w-5" />
                  </div>
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="text-lg font-bold text-slate-900">
                        Active Policy:{' '}
                        <span className="font-mono">{activeRule.rule_name}</span>
                      </h2>
                      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-semibold text-emerald-700 ring-1 ring-inset ring-emerald-200">
                        <CheckCircle2 className="h-3 w-3" />
                        <span>ACTIVE · v{activeRule.version_number}</span>
                      </span>
                    </div>
                    <p className="mt-0.5 text-xs text-slate-500">
                      Effective since {formatDateTime(activeRule.effective_from)}
                    </p>
                  </div>
                </div>
              </div>

              <div className="mt-5">
                <RuleThresholdsGrid
                  config={activeRule.rule_configuration}
                  highlightKey
                />
              </div>

              {!isAdmin && (
                <p className="mt-4 text-xs text-slate-500">
                  Policy creation, versioning, and activation are restricted to
                  System Administrators.
                </p>
              )}
            </section>
          )}

          {/* Admin Rules Catalog */}
          {isAdmin && (
            <section className="space-y-4">
              <h2 className="text-base font-semibold text-slate-900">
                All Policy Rules ({rules.length})
              </h2>

              {rules.length === 0 ? (
                <EmptyState
                  icon={<Settings2 className="h-6 w-6" />}
                  title="No policy rules configured"
                  description="Create a credit policy rule to define escalation limits and SLA thresholds."
                />
              ) : (
                <div className="space-y-4">
                  {rules.map((rule) => (
                    <div
                      key={rule.rule_id}
                      className={`rounded-2xl border bg-white p-5 shadow-sm ${
                        rule.is_active
                          ? 'border-emerald-200'
                          : 'border-slate-200'
                      }`}
                    >
                      <div className="flex flex-col gap-3 border-b border-slate-100 pb-4 sm:flex-row sm:items-center sm:justify-between">
                        <div>
                          <div className="flex flex-wrap items-center gap-2">
                            <h3 className="font-mono text-base font-bold text-slate-900">
                              {rule.rule_name}
                            </h3>
                            {rule.is_active ? (
                              <span className="inline-flex items-center rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-semibold text-emerald-700 ring-1 ring-inset ring-emerald-200">
                                Active
                              </span>
                            ) : (
                              <span className="inline-flex items-center rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-semibold text-slate-600 ring-1 ring-inset ring-slate-200">
                                Inactive
                              </span>
                            )}
                            <span className="rounded-full bg-indigo-50 px-2.5 py-0.5 font-mono text-xs font-semibold text-indigo-700">
                              {rule.version_count}{' '}
                              {rule.version_count === 1
                                ? 'version'
                                : 'versions'}
                              {rule.latest_version
                                ? ` (latest v${rule.latest_version.version_number})`
                                : ''}
                            </span>
                          </div>
                          {rule.description && (
                            <p className="mt-1 text-xs text-slate-600">
                              {rule.description}
                            </p>
                          )}
                          <p className="mt-1 text-[11px] text-slate-400">
                            Created {formatDateTime(rule.created_at)}
                          </p>
                        </div>

                        <div className="flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            onClick={() => void openVersionsModal(rule)}
                            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                          >
                            <History className="h-3.5 w-3.5" />
                            <span>Version History</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => openEditModal(rule)}
                            className="inline-flex items-center gap-1.5 rounded-xl border border-indigo-200 bg-indigo-50 px-3 py-1.5 text-xs font-semibold text-indigo-700 hover:bg-indigo-100"
                          >
                            <Edit3 className="h-3.5 w-3.5" />
                            <span>New Version</span>
                          </button>

                          {!rule.is_active && (
                            <button
                              type="button"
                              disabled={activatingId === rule.rule_id}
                              onClick={() => void handleActivate(rule)}
                              className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-60"
                            >
                              {activatingId === rule.rule_id ? (
                                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                              ) : (
                                <CheckCircle2 className="h-3.5 w-3.5" />
                              )}
                              <span>Activate</span>
                            </button>
                          )}
                        </div>
                      </div>

                      {rule.latest_version && (
                        <div className="mt-4">
                          <RuleThresholdsGrid
                            config={rule.latest_version.rule_configuration}
                          />
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </section>
          )}
        </>
      )}

      {/* Version History Modal */}
      {versionsRule && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-labelledby="versions-modal-title"
        >
          <div className="flex max-h-[85vh] w-full max-w-3xl flex-col rounded-2xl border border-slate-200 bg-white shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-100 px-6 py-4">
              <div>
                <h2
                  id="versions-modal-title"
                  className="text-lg font-bold text-slate-900"
                >
                  Version History:{' '}
                  <span className="font-mono">{versionsRule.rule_name}</span>
                </h2>
                <p className="text-xs text-slate-500">
                  Policy rules are immutable; each save appends a new version.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setVersionsRule(null)}
                aria-label="Close version history"
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="flex-1 space-y-4 overflow-y-auto p-6">
              {versionsLoading ? (
                <LoadingSpinner label="Loading version history…" />
              ) : versions.length === 0 ? (
                <p className="text-center text-sm text-slate-500">
                  No versions found.
                </p>
              ) : (
                versions.map((v) => (
                  <div
                    key={v.rule_version_id}
                    className="rounded-xl border border-slate-200 bg-slate-50/50 p-4"
                  >
                    <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                      <span className="rounded-full bg-indigo-50 px-2.5 py-0.5 font-mono text-xs font-semibold text-indigo-700 ring-1 ring-inset ring-indigo-200">
                        v{v.version_number}
                      </span>
                      <span className="text-xs text-slate-500">
                        Effective {formatDateTime(v.effective_from)}
                      </span>
                    </div>
                    <RuleThresholdsGrid config={v.rule_configuration} />
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* Create / Edit Rule Modal */}
      {modalMode && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-labelledby="rule-modal-title"
        >
          <div className="flex max-h-[90vh] w-full max-w-2xl flex-col rounded-2xl border border-slate-200 bg-white shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-100 px-6 py-4">
              <h2
                id="rule-modal-title"
                className="text-lg font-bold text-slate-900"
              >
                {modalMode === 'create'
                  ? 'Create New Policy Rule (v1)'
                  : `Save New Version of ${editingRule?.rule_name}`}
              </h2>
              <button
                type="button"
                onClick={() => setModalMode(null)}
                aria-label="Close rule editor"
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form
              onSubmit={handleSaveRule}
              className="flex-1 space-y-4 overflow-y-auto p-6"
            >
              {formError && <AlertBanner variant="error" message={formError} />}

              {modalMode === 'create' && (
                <div>
                  <label
                    htmlFor="rule-name"
                    className="block text-xs font-semibold text-slate-700"
                  >
                    Rule Name (lowercase snake_case)
                  </label>
                  <input
                    id="rule-name"
                    type="text"
                    required
                    pattern="^[a-z0-9_]{3,100}$"
                    value={formState.rule_name}
                    onChange={(e) =>
                      setFormState((p) => ({ ...p, rule_name: e.target.value }))
                    }
                    placeholder="tighter_q4_policy"
                    className="mt-1 block w-full rounded-xl border border-slate-300 px-3 py-2 font-mono text-sm text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                  />
                </div>
              )}

              <div>
                <label
                  htmlFor="rule-description"
                  className="block text-xs font-semibold text-slate-700"
                >
                  Description
                </label>
                <input
                  id="rule-description"
                  type="text"
                  maxLength={1000}
                  value={formState.description}
                  onChange={(e) =>
                    setFormState((p) => ({ ...p, description: e.target.value }))
                  }
                  placeholder="Optional summary of policy purpose or changes"
                  className="mt-1 block w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                />
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="cfg-auto-limit"
                    className="block text-xs font-semibold text-slate-700"
                  >
                    Max Auto-Approval Limit ($)
                  </label>
                  <input
                    id="cfg-auto-limit"
                    type="number"
                    required
                    min={1}
                    max={100000000}
                    step="any"
                    value={formState.config.max_auto_approval_limit}
                    onChange={(e) =>
                      updateConfigField(
                        'max_auto_approval_limit',
                        Number(e.target.value)
                      )
                    }
                    className="mt-1 block w-full rounded-xl border border-slate-300 px-3 py-2 font-mono text-sm text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                  />
                </div>

                <div>
                  <label
                    htmlFor="cfg-escalation-limit"
                    className="block text-xs font-semibold text-slate-700"
                  >
                    Manager Escalation Limit ($)
                  </label>
                  <input
                    id="cfg-escalation-limit"
                    type="number"
                    required
                    min={1}
                    max={100000000}
                    step="any"
                    value={formState.config.manager_escalation_limit}
                    onChange={(e) =>
                      updateConfigField(
                        'manager_escalation_limit',
                        Number(e.target.value)
                      )
                    }
                    className="mt-1 block w-full rounded-xl border border-slate-300 px-3 py-2 font-mono text-sm text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                  />
                </div>

                <div>
                  <label
                    htmlFor="cfg-dual-limit"
                    className="block text-xs font-semibold text-slate-700"
                  >
                    Dual-Approval Override Limit ($)
                  </label>
                  <input
                    id="cfg-dual-limit"
                    type="number"
                    required
                    min={1}
                    max={100000000}
                    step="any"
                    value={formState.config.dual_approval_override_limit}
                    onChange={(e) =>
                      updateConfigField(
                        'dual_approval_override_limit',
                        Number(e.target.value)
                      )
                    }
                    className="mt-1 block w-full rounded-xl border border-slate-300 px-3 py-2 font-mono text-sm text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                  />
                </div>

                <div>
                  <label
                    htmlFor="cfg-sla-hours"
                    className="block text-xs font-semibold text-slate-700"
                  >
                    SLA Pending Hours (1–720)
                  </label>
                  <input
                    id="cfg-sla-hours"
                    type="number"
                    required
                    min={1}
                    max={720}
                    step={1}
                    value={formState.config.sla_pending_hours}
                    onChange={(e) =>
                      updateConfigField(
                        'sla_pending_hours',
                        Math.round(Number(e.target.value))
                      )
                    }
                    className="mt-1 block w-full rounded-xl border border-slate-300 px-3 py-2 font-mono text-sm text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                  />
                </div>

                <div>
                  <label
                    htmlFor="cfg-high-risk"
                    className="block text-xs font-semibold text-slate-700"
                  >
                    High Risk Score Threshold (0 &lt; x &lt; 1)
                  </label>
                  <input
                    id="cfg-high-risk"
                    type="number"
                    required
                    min={0.01}
                    max={0.99}
                    step="0.01"
                    value={formState.config.high_risk_score_threshold}
                    onChange={(e) =>
                      updateConfigField(
                        'high_risk_score_threshold',
                        Number(e.target.value)
                      )
                    }
                    className="mt-1 block w-full rounded-xl border border-slate-300 px-3 py-2 font-mono text-sm text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                  />
                </div>

                <div>
                  <label
                    htmlFor="cfg-dti"
                    className="block text-xs font-semibold text-slate-700"
                  >
                    Max DTI Ratio (0 &lt; x ≤ 5)
                  </label>
                  <input
                    id="cfg-dti"
                    type="number"
                    required
                    min={0.01}
                    max={5}
                    step="0.01"
                    value={formState.config.max_dti_ratio}
                    onChange={(e) =>
                      updateConfigField('max_dti_ratio', Number(e.target.value))
                    }
                    className="mt-1 block w-full rounded-xl border border-slate-300 px-3 py-2 font-mono text-sm text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                  />
                </div>

                <div>
                  <label
                    htmlFor="cfg-bureau"
                    className="block text-xs font-semibold text-slate-700"
                  >
                    Min Bureau Score (300–900)
                  </label>
                  <input
                    id="cfg-bureau"
                    type="number"
                    required
                    min={300}
                    max={900}
                    step={1}
                    value={formState.config.min_bureau_score}
                    onChange={(e) =>
                      updateConfigField(
                        'min_bureau_score',
                        Math.round(Number(e.target.value))
                      )
                    }
                    className="mt-1 block w-full rounded-xl border border-slate-300 px-3 py-2 font-mono text-sm text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                  />
                </div>

                <div className="flex items-center pt-5">
                  <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-semibold text-slate-700">
                    <input
                      type="checkbox"
                      checked={formState.config.allow_withdrawal_submitted}
                      onChange={(e) =>
                        updateConfigField(
                          'allow_withdrawal_submitted',
                          e.target.checked
                        )
                      }
                      className="rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                    />
                    <span>Allow withdrawal when Submitted</span>
                  </label>
                </div>
              </div>

              {modalMode === 'create' && (
                <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs font-semibold text-slate-700">
                  <input
                    type="checkbox"
                    checked={formState.activate}
                    onChange={(e) =>
                      setFormState((p) => ({ ...p, activate: e.target.checked }))
                    }
                    className="rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                  />
                  <span>Activate this rule immediately upon creation</span>
                </label>
              )}

              <div className="flex items-center justify-end gap-2 border-t border-slate-100 pt-4">
                <button
                  type="button"
                  onClick={() => setModalMode(null)}
                  className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-60"
                >
                  {saving && <Loader2 className="h-4 w-4 animate-spin" />}
                  <span>
                    {saving
                      ? 'Saving…'
                      : modalMode === 'create'
                        ? 'Create Rule'
                        : 'Save New Version'}
                  </span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
