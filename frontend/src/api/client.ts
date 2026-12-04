import type {
  ActiveRuleResponse,
  AdminCreateUserPayload,
  AdminUsersQuery,
  AlertItem,
  AlertListQuery,
  AlertListResponse,
  AppealCreatePayload,
  AppealQueueQuery,
  AppealQueueResponse,
  ApplicationListItemBase,
  ApplicationListQuery,
  ApplicationListResponse,
  AssignPayload,
  AuditEvent,
  AuthResponse,
  BankStatement,
  CustomerApplicationDetail,
  CustomerProfile,
  DashboardDateQuery,
  DashboardSummaryResponse,
  DecisionActionResponse,
  DecisionPayload,
  DraftApplicationPayload,
  ExportCsvQuery,
  ForgotPasswordPayload,
  InfoRequestPayload,
  LoginPayload,
  LogoutResponse,
  MarkAllReadResponse,
  MessageResponse,
  ModelMonitoringResponse,
  NotePayload,
  NotificationItem,
  NotificationListQuery,
  NotificationListResponse,
  PolicyRule,
  ProfileUpdatePayload,
  RecommendPayload,
  RegisterPayload,
  ResetPasswordPayload,
  RoleChangePayload,
  RuleCreatePayload,
  RuleUpdatePayload,
  RuleVersion,
  SecondApprovalActionResponse,
  SecondApprovalPayload,
  StaffApplicationDetail,
  StatementUploadResponse,
  StatusChangePayload,
  SubmitApplicationPayload,
  SubmitInfoPayload,
  User,
  ApiErrorShape,
  ApiFieldError,
  BackendErrorBody,
} from '../types/api';

export const API_BASE_URL = import.meta.env.VITE_API_BASE_URL ?? 'http://localhost:8000/api/v1';

// ---------------------------------------------------------------------------
// Error Normalization
// ---------------------------------------------------------------------------

export class ApiError extends Error implements ApiErrorShape {
  public readonly status: number;
  public readonly error_code: string;
  public readonly fieldErrors: Record<string, string>;
  public readonly details: ApiFieldError[];

  constructor(shape: ApiErrorShape) {
    super(shape.message);
    this.name = 'ApiError';
    this.status = shape.status;
    this.error_code = shape.error_code;
    this.fieldErrors = shape.fieldErrors;
    this.details = shape.details;
  }
}

export function isApiError(error: unknown): error is ApiError {
  return error instanceof ApiError;
}

function defaultErrorCode(status: number): string {
  switch (status) {
    case 400:
      return 'BAD_REQUEST';
    case 401:
      return 'UNAUTHENTICATED';
    case 403:
      return 'FORBIDDEN';
    case 404:
      return 'NOT_FOUND';
    case 409:
      return 'CONFLICT';
    case 422:
      return 'VALIDATION_ERROR';
    case 429:
      return 'TOO_MANY_REQUESTS';
    default:
      return status >= 500 ? 'INTERNAL_ERROR' : 'HTTP_ERROR';
  }
}

function defaultErrorMessage(status: number): string {
  if (status === 429) {
    return 'Too many requests. Please wait a moment and try again.';
  }
  if (status === 401) {
    return 'Authentication required. Please sign in.';
  }
  if (status === 403) {
    return 'You do not have permission to perform this action.';
  }
  if (status >= 500) {
    return 'An unexpected server error occurred. Please try again.';
  }
  return 'Request failed.';
}

async function parseErrorResponse(response: Response): Promise<ApiError> {
  let body: BackendErrorBody | null = null;
  try {
    const contentType = response.headers.get('content-type') || '';
    if (contentType.includes('application/json')) {
      body = (await response.json()) as BackendErrorBody;
    } else {
      const text = await response.text();
      if (text) {
        body = { message: text };
      }
    }
  } catch {
    body = null;
  }

  const details: ApiFieldError[] = [];
  const fieldErrors: Record<string, string> = {};

  if (body?.details && Array.isArray(body.details)) {
    for (const item of body.details) {
      if (item && typeof item.field === 'string' && typeof item.message === 'string') {
        details.push(item);
        if (!fieldErrors[item.field]) {
          fieldErrors[item.field] = item.message;
        }
      }
    }
  } else if (Array.isArray(body?.detail)) {
    for (const item of body.detail) {
      const field = Array.isArray(item?.loc)
        ? item.loc.filter((part) => part !== 'body').join('.')
        : '';
      const message =
        typeof item?.msg === 'string'
          ? item.msg.replace(/^Value error,\s*/, '')
          : 'Invalid value.';
      details.push({ field, message });
      if (field && !fieldErrors[field]) {
        fieldErrors[field] = message;
      }
    }
  }

  const error_code =
    typeof body?.error_code === 'string' && body.error_code.trim()
      ? body.error_code
      : defaultErrorCode(response.status);
  const message =
    (typeof body?.message === 'string' && body.message.trim()
      ? body.message
      : undefined) ||
    (typeof body?.detail === 'string' && body.detail.trim()
      ? body.detail
      : undefined) ||
    (details.length > 0 ? details[0].message : undefined) ||
    defaultErrorMessage(response.status);

  return new ApiError({
    status: response.status,
    error_code,
    message,
    fieldErrors,
    details,
  });
}

// ---------------------------------------------------------------------------
// Global 401 Session-Expired Handler
// ---------------------------------------------------------------------------

type UnauthorizedHandler = () => void;
let unauthorizedHandler: UnauthorizedHandler | null = null;

export function registerUnauthorizedHandler(handler: UnauthorizedHandler | null): void {
  unauthorizedHandler = handler;
}

const SKIP_401_PREFIXES = [
  '/auth/me',
  '/auth/login',
  '/auth/logout',
  '/auth/register',
  '/auth/forgot-password',
  '/auth/reset-password',
];

function shouldTriggerUnauthorizedHandler(path: string, skip?: boolean): boolean {
  if (skip) return false;
  return !SKIP_401_PREFIXES.some((prefix) => path.startsWith(prefix));
}

// ---------------------------------------------------------------------------
// Core Request Helper
// ---------------------------------------------------------------------------

export interface RequestOptions extends Omit<RequestInit, 'body'> {
  body?: unknown;
  skipUnauthorizedHandler?: boolean;
}

export function buildQuery(params?: object): string {
  if (!params) return '';
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params as Record<string, unknown>)) {
    if (value !== undefined && value !== null && value !== '') {
      search.set(key, String(value));
    }
  }
  const qs = search.toString();
  return qs ? `?${qs}` : '';
}

async function rawFetch(path: string, options: RequestOptions = {}): Promise<Response> {
  const { body, headers: customHeaders, skipUnauthorizedHandler, ...rest } = options;

  const headers = new Headers(customHeaders);
  let serializedBody: BodyInit | undefined;

  if (body instanceof FormData) {
    // Let the browser set multipart/form-data with the proper boundary.
    headers.delete('Content-Type');
    serializedBody = body;
  } else if (body !== undefined) {
    if (!headers.has('Content-Type')) {
      headers.set('Content-Type', 'application/json');
    }
    serializedBody = typeof body === 'string' ? body : JSON.stringify(body);
  }

  let response: Response;
  try {
    response = await fetch(`${API_BASE_URL}${path}`, {
      ...rest,
      headers,
      body: serializedBody,
      credentials: 'include',
    });
  } catch (err) {
    throw new ApiError({
      status: 0,
      error_code: 'NETWORK_ERROR',
      message:
        err instanceof Error && err.message
          ? `Unable to reach the Finora API (${err.message}). Check that the backend is running on http://localhost:8000.`
          : 'Unable to reach the Finora API. Check that the backend is running on http://localhost:8000.',
      fieldErrors: {},
      details: [],
    });
  }

  if (!response.ok) {
    const apiError = await parseErrorResponse(response);
    if (
      response.status === 401 &&
      unauthorizedHandler &&
      shouldTriggerUnauthorizedHandler(path, skipUnauthorizedHandler)
    ) {
      unauthorizedHandler();
    }
    throw apiError;
  }

  return response;
}

async function request<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const response = await rawFetch(path, options);
  if (response.status === 204) {
    return undefined as T;
  }
  const text = await response.text();
  if (!text) {
    return undefined as T;
  }
  return JSON.parse(text) as T;
}

// ---------------------------------------------------------------------------
// Typed API Modules (1:1 with docs/openapi.json)
// ---------------------------------------------------------------------------

export const authApi = {
  register: (payload: RegisterPayload) =>
    request<AuthResponse>('/auth/register', { method: 'POST', body: payload }),

  login: (payload: LoginPayload) =>
    request<AuthResponse>('/auth/login', { method: 'POST', body: payload }),

  logout: () =>
    request<LogoutResponse>('/auth/logout', { method: 'POST' }),

  me: () =>
    request<User>('/auth/me', { method: 'GET', skipUnauthorizedHandler: true }),

  forgotPassword: (payload: ForgotPasswordPayload) =>
    request<MessageResponse>('/auth/forgot-password', { method: 'POST', body: payload }),

  resetPassword: (payload: ResetPasswordPayload) =>
    request<MessageResponse>('/auth/reset-password', { method: 'POST', body: payload }),
};

export const profileApi = {
  getMe: () => request<CustomerProfile>('/profile/me', { method: 'GET' }),

  updateMe: (payload: ProfileUpdatePayload) =>
    request<CustomerProfile>('/profile/me', { method: 'PUT', body: payload }),

  uploadStatement: (file: File) => {
    const formData = new FormData();
    formData.append('file', file);
    return request<StatementUploadResponse>('/profile/me/statement', {
      method: 'POST',
      body: formData,
    });
  },

  listStatements: () =>
    request<BankStatement[]>('/profile/me/statements', { method: 'GET' }),
};

export const applicationsApi = {
  createDraft: (payload: DraftApplicationPayload) =>
    request<CustomerApplicationDetail>('/applications/draft', {
      method: 'POST',
      body: payload,
    }),

  updateDraft: (applicationId: string, payload: DraftApplicationPayload) =>
    request<CustomerApplicationDetail>(`/applications/${applicationId}`, {
      method: 'PUT',
      body: payload,
    }),

  submitNew: (payload: SubmitApplicationPayload) =>
    request<CustomerApplicationDetail>('/applications', {
      method: 'POST',
      body: payload,
    }),

  list: <T = ApplicationListItemBase>(query?: ApplicationListQuery) =>
    request<ApplicationListResponse<T>>(`/applications${buildQuery(query)}`, {
      method: 'GET',
    }),

  get: <T = CustomerApplicationDetail | StaffApplicationDetail>(applicationId: string) =>
    request<T>(`/applications/${applicationId}`, { method: 'GET' }),

  submitDraft: (applicationId: string) =>
    request<CustomerApplicationDetail>(`/applications/${applicationId}/submit`, {
      method: 'POST',
    }),

  submitInfo: (applicationId: string, payload: SubmitInfoPayload) =>
    request<CustomerApplicationDetail>(`/applications/${applicationId}/submit-info`, {
      method: 'POST',
      body: payload,
    }),

  withdraw: (applicationId: string) =>
    request<CustomerApplicationDetail>(`/applications/${applicationId}/withdraw`, {
      method: 'POST',
    }),

  getAudit: (applicationId: string) =>
    request<AuditEvent[]>(`/applications/${applicationId}/audit`, { method: 'GET' }),
};

export const reviewsApi = {
  claim: (applicationId: string) =>
    request<StaffApplicationDetail>(`/reviews/${applicationId}/claim`, {
      method: 'POST',
    }),

  assign: (applicationId: string, payload: AssignPayload) =>
    request<StaffApplicationDetail>(`/reviews/${applicationId}/assign`, {
      method: 'POST',
      body: payload,
    }),

  addNote: (applicationId: string, payload: NotePayload) =>
    request<StaffApplicationDetail>(`/reviews/${applicationId}/notes`, {
      method: 'POST',
      body: payload,
    }),

  requestInfo: (applicationId: string, payload: InfoRequestPayload) =>
    request<StaffApplicationDetail>(`/reviews/${applicationId}/request-info`, {
      method: 'POST',
      body: payload,
    }),

  reassess: (applicationId: string) =>
    request<StaffApplicationDetail>(`/reviews/${applicationId}/reassess`, {
      method: 'POST',
    }),

  recommend: (applicationId: string, payload: RecommendPayload) =>
    request<StaffApplicationDetail>(`/reviews/${applicationId}/recommend`, {
      method: 'POST',
      body: payload,
    }),
};

export const decisionsApi = {
  decide: (applicationId: string, payload: DecisionPayload) =>
    request<DecisionActionResponse>(`/decisions/${applicationId}/decide`, {
      method: 'POST',
      body: payload,
    }),

  secondApproval: (applicationId: string, payload: SecondApprovalPayload) =>
    request<SecondApprovalActionResponse>(`/decisions/${applicationId}/second-approval`, {
      method: 'POST',
      body: payload,
    }),
};

export const appealsApi = {
  file: (applicationId: string, payload: AppealCreatePayload) =>
    request<CustomerApplicationDetail>(`/appeals/${applicationId}`, {
      method: 'POST',
      body: payload,
    }),

  list: (query?: AppealQueueQuery) =>
    request<AppealQueueResponse>(`/appeals${buildQuery(query)}`, { method: 'GET' }),
};

export const notificationsApi = {
  list: (query?: NotificationListQuery) =>
    request<NotificationListResponse>(`/notifications${buildQuery(query)}`, {
      method: 'GET',
    }),

  markRead: (notificationId: string) =>
    request<NotificationItem>(`/notifications/${notificationId}/read`, {
      method: 'PATCH',
    }),

  markAllRead: () =>
    request<MarkAllReadResponse>('/notifications/read-all', { method: 'POST' }),
};

export const alertsApi = {
  list: (query?: AlertListQuery) =>
    request<AlertListResponse>(`/alerts${buildQuery(query)}`, { method: 'GET' }),

  acknowledge: (alertId: string) =>
    request<AlertItem>(`/alerts/${alertId}/acknowledge`, { method: 'PATCH' }),
};

export const dashboardApi = {
  summary: (query?: DashboardDateQuery) =>
    request<DashboardSummaryResponse>(`/dashboard/summary${buildQuery(query)}`, {
      method: 'GET',
    }),

  exportCsv: async (
    query?: ExportCsvQuery
  ): Promise<{ blob: Blob; filename: string }> => {
    const response = await rawFetch(`/dashboard/export.csv${buildQuery(query)}`, {
      method: 'GET',
    });
    const disposition = response.headers.get('content-disposition') || '';
    const match = disposition.match(/filename="?([^";\n]+)"?/i);
    const filename = match?.[1] || `finora_${query?.report || 'applications'}.csv`;
    const blob = await response.blob();
    return { blob, filename };
  },

  modelMonitoring: (query?: DashboardDateQuery) =>
    request<ModelMonitoringResponse>(`/dashboard/model-monitoring${buildQuery(query)}`, {
      method: 'GET',
    }),
};

export const adminApi = {
  listUsers: (query?: AdminUsersQuery) =>
    request<User[]>(`/admin/users${buildQuery(query)}`, { method: 'GET' }),

  listAnalysts: () => request<User[]>('/admin/analysts', { method: 'GET' }),

  createUser: (payload: AdminCreateUserPayload) =>
    request<User>('/admin/users', { method: 'POST', body: payload }),

  changeRole: (userId: string, payload: RoleChangePayload) =>
    request<User>(`/admin/users/${userId}/role`, { method: 'PATCH', body: payload }),

  changeStatus: (userId: string, payload: StatusChangePayload) =>
    request<User>(`/admin/users/${userId}/status`, { method: 'PATCH', body: payload }),

  unlock: (userId: string) =>
    request<User>(`/admin/users/${userId}/unlock`, { method: 'POST' }),
};

export const rulesApi = {
  list: () => request<PolicyRule[]>('/rules', { method: 'GET' }),

  getActive: () => request<ActiveRuleResponse>('/rules/active', { method: 'GET' }),

  create: (payload: RuleCreatePayload) =>
    request<PolicyRule>('/rules', { method: 'POST', body: payload }),

  update: (ruleId: string, payload: RuleUpdatePayload) =>
    request<PolicyRule>(`/rules/${ruleId}`, { method: 'PUT', body: payload }),

  activate: (ruleId: string) =>
    request<PolicyRule>(`/rules/${ruleId}/activate`, { method: 'PATCH' }),

  listVersions: (ruleId: string) =>
    request<RuleVersion[]>(`/rules/${ruleId}/versions`, { method: 'GET' }),
};
