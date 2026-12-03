/**
 * Canonical TypeScript types for the Finora API (`/api/v1`),
 * derived strictly from `docs/openapi.json` and backend serializers.
 */

// ---------------------------------------------------------------------------
// Core Enums & Union Types
// ---------------------------------------------------------------------------

export type Role = 'CUSTOMER' | 'ANALYST' | 'MANAGER' | 'ADMIN';

export type AccountStatus = 'ACTIVE' | 'DISABLED';

export type EmploymentStatus =
  | 'SALARIED'
  | 'SELF_EMPLOYED'
  | 'STUDENT'
  | 'UNEMPLOYED';

export type IncomeSource = 'MANUAL' | 'STATEMENT';

export type ApplicationStatus =
  | 'DRAFT'
  | 'SUBMITTED'
  | 'UNDER_REVIEW'
  | 'NEEDS_INFORMATION'
  | 'PENDING_SECOND_APPROVAL'
  | 'APPROVED'
  | 'REJECTED'
  | 'UNDER_APPEAL'
  | 'WITHDRAWN';

export type RiskCategory = 'LOW' | 'MEDIUM' | 'HIGH';

export type DashboardRiskTier = RiskCategory | 'UNASSESSED';

export type ServiceStatus = 'COMPLETED' | 'FAILED';

export type AiRecommendation =
  | 'APPROVE_WITHIN_LIMIT'
  | 'APPROVE_REDUCED_LIMIT'
  | 'DECLINE';

export type BureauScoreBand =
  | 'EXCELLENT'
  | 'GOOD'
  | 'FAIR'
  | 'POOR'
  | 'NO_HISTORY';

export type DecisionStage = 'INITIAL' | 'APPEAL';

export type DecisionOutcome = 'APPROVED' | 'REJECTED';

export type AnalystRecommendation = 'APPROVE' | 'REJECT';

export type AppealStatus = 'OPEN' | 'UPHELD' | 'DENIED';

export type AlertStatus = 'OPEN' | 'ACKNOWLEDGED' | 'RESOLVED';

export type AlertSeverity = 'INFO' | 'WARNING' | 'CRITICAL';

export type AssignmentStatus = 'ACTIVE' | 'REASSIGNED';

export type ExportReportType = 'applications' | 'summary';

// ---------------------------------------------------------------------------
// Standard API Error Shapes
// ---------------------------------------------------------------------------

export interface ApiFieldError {
  field: string;
  message: string;
}

export interface FastApiValidationItem {
  loc: Array<string | number>;
  msg: string;
  type: string;
}

export interface BackendErrorBody {
  error_code?: string;
  message?: string;
  details?: ApiFieldError[];
  detail?: FastApiValidationItem[] | string;
}

export interface ApiErrorShape {
  status: number;
  error_code: string;
  message: string;
  fieldErrors: Record<string, string>;
  details: ApiFieldError[];
}

// ---------------------------------------------------------------------------
// Auth & Users
// ---------------------------------------------------------------------------

export interface UserBrief {
  user_id: string;
  full_name: string;
  email: string;
  role: Role;
}

export interface User extends UserBrief {
  account_status: AccountStatus;
  is_locked: boolean;
  last_login_at: string | null;
  created_at: string;
}

export interface RegisterPayload {
  full_name: string;
  email: string;
  password: string;
}

export interface LoginPayload {
  email: string;
  password: string;
}

export interface AuthResponse {
  user: User;
  access_token: string;
  token_type: string;
}

export interface LogoutResponse {
  ok: boolean;
}

export interface ForgotPasswordPayload {
  email: string;
}

export interface ResetPasswordPayload {
  token: string;
  new_password: string;
}

export interface MessageResponse {
  message: string;
}

// ---------------------------------------------------------------------------
// Customer Profile & Statements
// ---------------------------------------------------------------------------

export interface CustomerProfile {
  customer_profile_id: string;
  customer_reference: string;
  annual_income: number | null;
  monthly_expenses: number | null;
  existing_debt: number | null;
  employment_status: EmploymentStatus | null;
  credit_history_months: number | null;
  income_source: IncomeSource | null;
  statement_verified: boolean;
  is_complete: boolean;
  updated_at: string | null;
}

export interface ProfileUpdatePayload {
  annual_income: number;
  monthly_expenses: number;
  existing_debt: number;
  employment_status: EmploymentStatus;
  credit_history_months: number;
}

export interface BankStatement {
  statement_id: string;
  file_name: string;
  transaction_count: number;
  months_covered: number;
  avg_monthly_income: number;
  avg_monthly_expenses: number;
  uploaded_at: string;
}

export interface StatementUploadResponse {
  profile: CustomerProfile;
  statement: BankStatement;
}

// ---------------------------------------------------------------------------
// Applications, Assessments, Bureau Reports, Audit Events
// ---------------------------------------------------------------------------

export interface DraftApplicationPayload {
  requested_credit_limit?: number | null;
  application_purpose?: string | null;
}

export interface SubmitApplicationPayload {
  requested_credit_limit: number;
  application_purpose: string;
}

export interface SubmitInfoPayload {
  customer_response_note: string;
  requested_credit_limit?: number | null;
}

export interface ApplicationListQuery {
  status?: ApplicationStatus | string | null;
  date_from?: string | null;
  date_to?: string | null;
  assigned_analyst_id?: string | null;
  risk_category?: RiskCategory | null;
  mine?: boolean;
  unassigned?: boolean;
  page?: number;
  page_size?: number;
}

export interface ApplicationListItemBase {
  application_id: string;
  application_status: ApplicationStatus;
  status_label: string;
  requested_credit_limit: number | null;
  application_purpose: string | null;
  submission_date: string | null;
  updated_at: string | null;
}

export interface StaffApplicationListItem extends ApplicationListItemBase {
  customer_name: string;
  customer_reference: string;
  assigned_analyst_id: string | null;
  risk_category: RiskCategory | null;
  risk_score: number | null;
  recommendation: AiRecommendation | null;
  assessment_status: ServiceStatus | null;
}

export interface ApplicationListResponse<T = ApplicationListItemBase> {
  items: T[];
  total: number;
  page: number;
  page_size: number;
  notice: string;
}

export interface ReasonCode {
  code: string;
  label: string;
  impact: number;
}

export interface Assessment {
  assessment_id: string;
  label: string;
  assessment_status: ServiceStatus;
  model_name: string;
  model_version: string;
  rule_version_number: number | null;
  spending_forecast: number | null;
  risk_score: number | null;
  risk_category: RiskCategory | null;
  recommended_credit_limit: number | null;
  recommendation: AiRecommendation | null;
  reason_codes: ReasonCode[];
  error_detail: string | null;
  assessed_at: string;
}

export interface BureauReport {
  bureau_report_id: string;
  provider: string;
  report_status: ServiceStatus;
  bureau_score: number | null;
  score_band: BureauScoreBand | null;
  active_accounts: number | null;
  delinquencies_24m: number | null;
  enquiries_6m: number | null;
  error_detail: string | null;
  pulled_at: string;
}

export interface RoutingEvaluation {
  escalation_required: boolean;
  analyst_can_decide: boolean;
  reasons: string[];
  analyst_blockers: string[];
  high_risk: boolean;
  dti_breach: boolean;
  bureau_breach: boolean;
  assessment_completed: boolean;
  bureau_completed: boolean;
  dti_ratio: number | null;
  rule_version_number: number;
  dual_approval_override_limit: number;
}

export interface CustomerDecision {
  decision_stage: DecisionStage;
  decision_outcome: DecisionOutcome;
  approved_credit_limit: number | null;
  customer_explanation: string;
  decided_at: string;
}

export interface StaffDecision extends CustomerDecision {
  is_override: boolean;
  decision_reason: string | null;
  decided_by: UserBrief | null;
  second_approver: UserBrief | null;
}

export interface CustomerInfoRequest {
  message: string;
  created_at: string;
}

export interface CustomerAppealSummary {
  appeal_status: AppealStatus;
  submitted_at: string;
}

export interface StaffAppealSummary extends CustomerAppealSummary {
  appeal_reason: string;
}

export interface CustomerApplicationDetail {
  application_id: string;
  application_status: ApplicationStatus;
  status_label: string;
  requested_credit_limit: number | null;
  application_purpose: string | null;
  customer_response_note: string | null;
  submission_date: string | null;
  updated_at: string | null;
  info_requests: CustomerInfoRequest[];
  decision: CustomerDecision | null;
  appeal: CustomerAppealSummary | null;
  can_withdraw: boolean;
  can_appeal: boolean;
  notice: string;
}

export interface ReviewNote {
  review_note_id: string;
  note_text: string;
  is_info_request: boolean;
  author: UserBrief | null;
  created_at: string;
}

export interface AssignmentRecord {
  analyst: UserBrief | null;
  assigned_by: UserBrief | null;
  assigned_at: string;
  assignment_status: AssignmentStatus | string;
}

export interface PendingSecondApproval {
  approval_request_id: string;
  proposed_by: UserBrief | null;
  proposed_outcome: DecisionOutcome;
  proposed_credit_limit: number | null;
  decision_reason: string | null;
  customer_explanation: string;
  created_at: string;
}

export interface StaffApplicationPermissions {
  can_claim: boolean;
  can_add_note: boolean;
  can_request_info: boolean;
  can_reassess: boolean;
  can_recommend: boolean;
  can_decide: boolean;
  can_override: boolean;
  can_assign: boolean;
  can_confirm_second_approval: boolean;
}

export type StaffCustomerSnapshot = UserBrief & CustomerProfile;

export interface StaffApplicationDetail {
  application_id: string;
  application_status: ApplicationStatus;
  status_label: string;
  requested_credit_limit: number | null;
  application_purpose: string | null;
  customer_response_note: string | null;
  submission_date: string | null;
  updated_at: string | null;
  customer: StaffCustomerSnapshot;
  assigned_analyst: UserBrief | null;
  latest_assessment: Assessment | null;
  assessments: Assessment[];
  latest_bureau_report: BureauReport | null;
  bureau_reports: BureauReport[];
  routing: RoutingEvaluation;
  review_notes: ReviewNote[];
  assignments: AssignmentRecord[];
  pending_second_approval: PendingSecondApproval | null;
  decisions: StaffDecision[];
  appeal: StaffAppealSummary | null;
  permissions: StaffApplicationPermissions;
  notice: string;
}

export interface AuditActor {
  full_name: string;
  role: Role;
}

export interface AuditEvent {
  sequence_number: number;
  event_type: string;
  previous_state: ApplicationStatus | string | null;
  new_state: ApplicationStatus | string | null;
  event_description: string;
  timestamp: string;
  actor: AuditActor | null;
}

// ---------------------------------------------------------------------------
// Reviews, Decisions, Second-Approval, Appeals
// ---------------------------------------------------------------------------

export interface AssignPayload {
  analyst_user_id: string;
}

export interface NotePayload {
  note_text: string;
}

export interface InfoRequestPayload {
  message: string;
}

export interface RecommendPayload {
  recommendation: AnalystRecommendation;
  note: string;
}

export interface DecisionPayload {
  outcome: DecisionOutcome;
  approved_credit_limit?: number | null;
  decision_reason?: string | null;
  customer_explanation: string;
}

export interface DecisionActionResponse {
  result: DecisionOutcome | 'PENDING_SECOND_APPROVAL';
  application: StaffApplicationDetail;
}

export interface SecondApprovalPayload {
  confirm: boolean;
  review_note?: string | null;
}

export interface SecondApprovalActionResponse {
  result: DecisionOutcome | 'DECLINED';
  application: StaffApplicationDetail;
}

export interface AppealCreatePayload {
  appeal_reason: string;
}

export interface AppealQueueQuery {
  appeal_status?: AppealStatus | null;
  page?: number;
  page_size?: number;
}

export interface AppealQueueItem {
  appeal_id: string;
  application_id: string;
  appeal_status: AppealStatus;
  appeal_reason: string;
  submitted_at: string;
  resolved_at: string | null;
  application_status: ApplicationStatus;
  status_label: string;
  requested_credit_limit: number | null;
  customer_name: string;
  customer_reference: string;
}

export interface AppealQueueResponse {
  items: AppealQueueItem[];
  total: number;
  open_count: number;
  page: number;
  page_size: number;
}

// ---------------------------------------------------------------------------
// Notifications & Alerts
// ---------------------------------------------------------------------------

export interface NotificationItem {
  notification_id: string;
  application_id: string | null;
  title: string;
  message: string;
  is_read: boolean;
  created_at: string;
}

export interface NotificationListQuery {
  unread_only?: boolean;
  page?: number;
  page_size?: number;
}

export interface NotificationListResponse {
  items: NotificationItem[];
  total: number;
  unread_count: number;
  page: number;
  page_size: number;
}

export interface MarkAllReadResponse {
  marked_read: number;
  unread_count: number;
}

export interface AlertItem {
  alert_id: string;
  alert_type: string;
  message: string;
  severity: AlertSeverity;
  alert_status: AlertStatus;
  related_application_id: string | null;
  created_at: string;
}

export interface AlertListQuery {
  alert_status?: AlertStatus | null;
  severity?: AlertSeverity | null;
  page?: number;
  page_size?: number;
}

export interface AlertListResponse {
  items: AlertItem[];
  total: number;
  open_count: number;
  page: number;
  page_size: number;
}

// ---------------------------------------------------------------------------
// Dashboard & Model Monitoring
// ---------------------------------------------------------------------------

export interface DashboardDateQuery {
  date_from?: string | null;
  date_to?: string | null;
}

export interface DashboardDecisionsStats {
  approved: number;
  rejected: number;
  decided_total: number;
  approval_rate: number | null;
  rejection_rate: number | null;
  overrides: number;
}

export interface DashboardPendingStats {
  total: number;
  by_status: Record<string, number>;
  awaiting_assignment: number;
}

export interface DashboardSummaryResponse {
  filters: {
    date_from: string | null;
    date_to: string | null;
  };
  total_applications: number;
  by_status: Record<string, number>;
  status_labels: Record<string, string>;
  decisions: DashboardDecisionsStats;
  pending: DashboardPendingStats;
  risk_distribution: Record<DashboardRiskTier, number>;
  generated_at: string;
  notice: string;
}

export interface ExportCsvQuery {
  report?: ExportReportType;
  status?: ApplicationStatus | string | null;
  date_from?: string | null;
  date_to?: string | null;
  risk_category?: RiskCategory | null;
}

export interface DailyAssessmentCount {
  date: string;
  count: number;
}

export interface ModelMonitoringItem {
  model_name: string;
  model_version: string;
  assessments: number;
  failed: number;
  failure_rate_pct: number | null;
  avg_risk_score: number | null;
  risk_mix: Partial<Record<RiskCategory, number>>;
  decided: number;
  approved: number;
  rejected: number;
  approval_rate_pct: number | null;
  override_rate_pct: number | null;
  first_seen: string;
  last_seen: string;
  daily_assessments: DailyAssessmentCount[];
}

export interface ModelMonitoringResponse {
  models: ModelMonitoringItem[];
  notice: string;
}

// ---------------------------------------------------------------------------
// Admin Users & Policy Rules
// ---------------------------------------------------------------------------

export interface AdminUsersQuery {
  role?: Role | string | null;
  q?: string | null;
}

export interface AdminCreateUserPayload {
  full_name: string;
  email: string;
  password: string;
  role: Role;
}

export interface RoleChangePayload {
  role: Role;
}

export interface StatusChangePayload {
  account_status: AccountStatus;
}

export interface RuleConfiguration {
  max_auto_approval_limit: number;
  manager_escalation_limit: number;
  high_risk_score_threshold: number;
  max_dti_ratio: number;
  min_bureau_score: number;
  dual_approval_override_limit: number;
  sla_pending_hours: number;
  allow_withdrawal_submitted: boolean;
  [key: string]: unknown;
}

export interface RuleVersion {
  rule_version_id: string;
  version_number: number;
  rule_configuration: RuleConfiguration;
  effective_from: string;
  created_by_user_id: string;
}

export interface ActiveRuleResponse extends RuleVersion {
  rule_name: string;
}

export interface PolicyRule {
  rule_id: string;
  rule_name: string;
  description: string | null;
  is_active: boolean;
  created_at: string;
  version_count: number;
  latest_version: RuleVersion | null;
}

export interface RuleCreatePayload {
  rule_name: string;
  description?: string | null;
  rule_configuration: RuleConfiguration;
  activate?: boolean;
}

export interface RuleUpdatePayload {
  rule_configuration: RuleConfiguration;
  description?: string | null;
}
