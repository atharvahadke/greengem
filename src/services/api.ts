import type {
  AppSettings,
  AuthRole,
  ClubDataPayload,
  FastingSession,
  SessionInputPayload,
  Student,
  StudentValidationInput,
} from '../types';

const API_ENDPOINT = '/.netlify/functions/github-data';

export class ApiClientError extends Error {
  status: number;
  code: string;
  constructor(message: string, status: number, code: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

async function requestJson<T>(
  url: string,
  options?: RequestInit
): Promise<T> {
  let response: Response;
  try {
    response = await fetch(url, {
      ...options,
      cache: 'no-store',
      headers: {
        'Content-Type': 'application/json',
        ...(options?.headers ?? {}),
      },
    });
  } catch {
    throw new ApiClientError(
      'Network connection failed while contacting the server.',
      0,
      'NETWORK_ERROR'
    );
  }

  let data: Record<string, unknown>;
  try {
    data = (await response.json()) as Record<string, unknown>;
  } catch {
    throw new ApiClientError(
      `Server returned an invalid response (HTTP ${response.status}).`,
      response.status,
      'INVALID_RESPONSE'
    );
  }

  if (!response.ok) {
    throw new ApiClientError(
      typeof data.error === 'string'
        ? data.error
        : `Request failed with HTTP ${response.status}.`,
      response.status,
      typeof data.code === 'string' ? data.code : 'SERVER_ERROR'
    );
  }

  return data as unknown as T;
}

export interface AuthStatusResponse {
  role: AuthRole;
  authMode: 'env' | 'claimed' | 'unclaimed';
  separateAdminCode: boolean;
  githubConfigured: boolean;
  sandboxActive: boolean;
}

export async function fetchClubData(): Promise<ClubDataPayload> {
  return requestJson<ClubDataPayload>(API_ENDPOINT, { method: 'GET' });
}

export async function fetchAuthStatus(
  token: string | null
): Promise<AuthStatusResponse> {
  return requestJson<AuthStatusResponse>(`${API_ENDPOINT}?action=auth-status`, {
    method: 'GET',
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  });
}

export async function verifyAccessCode(
  code: string
): Promise<{ token: string; role: Exclude<AuthRole, 'none'> }> {
  return requestJson(`${API_ENDPOINT}`, {
    method: 'POST',
    body: JSON.stringify({ action: 'verify-access', code }),
  });
}

export async function claimAccessCode(
  code: string
): Promise<{ token: string; role: Exclude<AuthRole, 'none'> }> {
  return requestJson(`${API_ENDPOINT}`, {
    method: 'POST',
    body: JSON.stringify({ action: 'claim-access-code', code }),
  });
}

export async function enablePreviewSandbox(): Promise<ClubDataPayload> {
  return requestJson<ClubDataPayload>(API_ENDPOINT, {
    method: 'POST',
    body: JSON.stringify({ action: 'enable-sandbox' }),
  });
}

export async function disablePreviewSandbox(): Promise<ClubDataPayload> {
  return requestJson<ClubDataPayload>(API_ENDPOINT, {
    method: 'POST',
    body: JSON.stringify({ action: 'disable-sandbox' }),
  });
}

export interface MutationResult<T> {
  commitSha: string;
  commitMessage: string;
  data: T;
}

export async function registerStudent(
  token: string,
  student: StudentValidationInput & { id: string }
): Promise<{ students: Student[]; commitSha: string; commitMessage: string }> {
  return requestJson(API_ENDPOINT, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}` },
    body: JSON.stringify({ action: 'add-student', student }),
  });
}

export async function updateStudent(
  token: string,
  student: StudentValidationInput & { id: string }
): Promise<{ students: Student[]; commitSha: string; commitMessage: string }> {
  return requestJson(API_ENDPOINT, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}` },
    body: JSON.stringify({ action: 'update-student', student }),
  });
}

export async function deleteStudent(
  token: string,
  studentId: string
): Promise<{ students: Student[]; commitSha: string; commitMessage: string }> {
  return requestJson(API_ENDPOINT, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}` },
    body: JSON.stringify({ action: 'delete-student', studentId }),
  });
}

export async function addFastingSession(
  token: string,
  session: SessionInputPayload
): Promise<{
  sessions: FastingSession[];
  commitSha: string;
  commitMessage: string;
}> {
  return requestJson(API_ENDPOINT, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}` },
    body: JSON.stringify({ action: 'add-session', session }),
  });
}

export async function updateFastingSession(
  token: string,
  session: SessionInputPayload
): Promise<{
  sessions: FastingSession[];
  commitSha: string;
  commitMessage: string;
}> {
  return requestJson(API_ENDPOINT, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}` },
    body: JSON.stringify({ action: 'update-session', session }),
  });
}

export async function deleteFastingSession(
  token: string,
  sessionId: string
): Promise<{
  sessions: FastingSession[];
  commitSha: string;
  commitMessage: string;
}> {
  return requestJson(API_ENDPOINT, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}` },
    body: JSON.stringify({ action: 'delete-session', sessionId }),
  });
}

export async function updateAppSettings(
  token: string,
  settings: AppSettings
): Promise<{
  settings: AppSettings;
  commitSha: string;
  commitMessage: string;
}> {
  return requestJson(API_ENDPOINT, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}` },
    body: JSON.stringify({ action: 'update-settings', settings }),
  });
}
