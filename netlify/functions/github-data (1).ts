import crypto from 'node:crypto';
import type { Handler, HandlerEvent } from '@netlify/functions';
import type {
  AppSettings,
  AuthRole,
  FastingSession,
  Student,
} from '../../src/types';
import {
  buildDeviceSnapshot,
  calculateFastingSavings,
  validateSessionInput,
  validateSettingsInput,
  validateStudentInput,
} from '../../src/utils/calculations';
import { buildPreviewSandboxData } from '../../src/utils/sampleData';

const ALLOWED_FILES = {
  students: 'data/studentdata.json',
  sessions: 'data/switchoff.json',
  settings: 'data/settings.json',
} as const;

const DEFAULT_SETTINGS: AppSettings = {
  electricityRate: 5,
  currency: 'INR',
  defaultBatteryVoltage: 3.85,
  chargingEfficiency: 0.85,
  timezone: 'Asia/Kolkata',
  calculationVersion: 1,
};

// Ephemeral in-memory fallback secret when SESSION_SECRET isn't configured in dev
const EPHEMERAL_FALLBACK_KEY = crypto.randomBytes(32).toString('hex');

// First-run claimed access hash in memory when APP_ACCESS_CODE is unset in preview
let claimedAccessHash: { salt: string; hash: string } | null = null;

// Ephemeral in-memory preview sandbox store (never written to disk/browser storage; only used when GitHub env vars are absent AND sandbox is explicitly activated)
let sandboxActive = false;
let sandboxStore: {
  students: Student[];
  sessions: FastingSession[];
  settings: AppSettings;
  lastCommitSha: string | null;
  lastCommitMessage: string | null;
} | null = null;

// Sliding-window rate limiter (in-memory per runtime instance)
const rateBuckets = new Map<string, number[]>();

function checkRateLimit(
  key: string,
  maxRequests: number,
  windowMs = 60_000
): boolean {
  const now = Date.now();
  const timestamps = rateBuckets.get(key) ?? [];
  const valid = timestamps.filter((t) => now - t < windowMs);
  if (valid.length >= maxRequests) {
    rateBuckets.set(key, valid);
    return false;
  }
  valid.push(now);
  rateBuckets.set(key, valid);
  return true;
}

function getSigningSecret(): Buffer {
  const raw =
    process.env.SESSION_SECRET ||
    process.env.APP_ACCESS_CODE ||
    process.env.GITHUB_TOKEN ||
    EPHEMERAL_FALLBACK_KEY;
  return crypto.createHash('sha256').update(raw).digest();
}

function signSessionToken(role: Exclude<AuthRole, 'none'>): string {
  const payload = {
    role,
    iat: Date.now(),
    exp: Date.now() + 12 * 60 * 60 * 1000, // 12 hours
    jti: crypto.randomUUID(),
  };
  const body = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto
    .createHmac('sha256', getSigningSecret())
    .update(body)
    .digest('base64url');
  return `${body}.${sig}`;
}

function verifySessionToken(authHeader?: string): AuthRole {
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return 'none';
  }
  const token = authHeader.slice(7).trim();
  const parts = token.split('.');
  if (parts.length !== 2) return 'none';
  const [body, sig] = parts;
  const expectedSig = crypto
    .createHmac('sha256', getSigningSecret())
    .update(body)
    .digest('base64url');

  const sigBuf = Buffer.from(sig, 'utf8');
  const expBuf = Buffer.from(expectedSig, 'utf8');
  if (
    sigBuf.length !== expBuf.length ||
    !crypto.timingSafeEqual(sigBuf, expBuf)
  ) {
    return 'none';
  }

  try {
    const parsed = JSON.parse(
      Buffer.from(body, 'base64url').toString('utf8')
    ) as { role?: AuthRole; exp?: number };
    if (!parsed.exp || Date.now() > parsed.exp) {
      return 'none';
    }
    if (parsed.role === 'admin' || parsed.role === 'member') {
      return parsed.role;
    }
  } catch {
    return 'none';
  }
  return 'none';
}

function timingSafeStringMatch(a: string, b: string): boolean {
  const hashA = crypto.createHash('sha256').update(a).digest();
  const hashB = crypto.createHash('sha256').update(b).digest();
  return crypto.timingSafeEqual(hashA, hashB);
}

function verifyAccessCodeInput(submittedCode: string): AuthRole {
  const trimmed = submittedCode.trim();
  if (!trimmed) return 'none';

  const envAppCode = (process.env.APP_ACCESS_CODE ?? '').trim();
  const envAdminCode = (process.env.ADMIN_ACCESS_CODE ?? '').trim();

  if (envAdminCode && timingSafeStringMatch(trimmed, envAdminCode)) {
    return 'admin';
  }
  if (envAppCode && timingSafeStringMatch(trimmed, envAppCode)) {
    // If no separate ADMIN_ACCESS_CODE is configured, APP_ACCESS_CODE grants admin access
    return envAdminCode ? 'member' : 'admin';
  }

  if (!envAppCode && !envAdminCode && claimedAccessHash) {
    const derived = crypto
      .scryptSync(trimmed, claimedAccessHash.salt, 64)
      .toString('hex');
    const a = Buffer.from(derived, 'hex');
    const b = Buffer.from(claimedAccessHash.hash, 'hex');
    if (a.length === b.length && crypto.timingSafeEqual(a, b)) {
      return 'admin';
    }
  }

  return 'none';
}

interface GitHubConfig {
  token: string;
  owner: string;
  repo: string;
  branch: string;
}

function stripQuotes(val: string): string {
  return val.trim().replace(/^["']|["']$/g, '').trim();
}

function getGitHubConfig(): GitHubConfig | null {
  let token = stripQuotes(process.env.GITHUB_TOKEN ?? '');
  token = token.replace(/^Bearer\s+/i, '').trim();

  let owner = stripQuotes(process.env.GITHUB_OWNER ?? '')
    .replace(/^https?:\/\/github\.com\//i, '')
    .replace(/\/+$/, '');
  if (owner.includes('/')) {
    owner = owner.split('/')[0];
  }

  let repo = stripQuotes(process.env.GITHUB_REPO ?? '')
    .replace(/^https?:\/\/github\.com\//i, '')
    .replace(/\.git$/i, '')
    .replace(/\/+$/, '');
  if (repo.includes('/')) {
    repo = repo.split('/').pop() ?? repo;
  }

  const branch = stripQuotes(process.env.GITHUB_BRANCH ?? 'main') || 'main';

  if (
    !token ||
    !owner ||
    !repo ||
    token === 'your_github_token_here' ||
    owner === 'your_github_username' ||
    repo === 'your_repository_name'
  ) {
    return null;
  }
  return { token, owner, repo, branch };
}

class GitHubApiError extends Error {
  status: number;
  code: string;
  constructor(message: string, status: number, code: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

async function githubFetchFile<T>(
  cfg: GitHubConfig,
  filePath: string,
  fallbackData: T
): Promise<{ data: T; sha: string | null }> {
  const url = `https://api.github.com/repos/${encodeURIComponent(
    cfg.owner
  )}/${encodeURIComponent(cfg.repo)}/contents/${filePath}?ref=${encodeURIComponent(
    cfg.branch
  )}`;

  const res = await fetch(url, {
    method: 'GET',
    headers: {
      Accept: 'application/vnd.github+json',
      Authorization: `Bearer ${cfg.token}`,
      'X-GitHub-Api-Version': '2022-11-28',
      'User-Agent': 'green-club-mobile-fasting',
    },
    signal: AbortSignal.timeout(12_000),
  });

  if (res.status === 404) {
    return { data: fallbackData, sha: null };
  }

  if (res.status === 401) {
    throw new GitHubApiError(
      'GitHub authentication failed. The configured GITHUB_TOKEN is invalid or expired.',
      401,
      'GITHUB_AUTH_FAILED'
    );
  }

  if (res.status === 403) {
    const remaining = res.headers.get('x-ratelimit-remaining');
    if (remaining === '0') {
      throw new GitHubApiError(
        'GitHub API rate limit exceeded. Please wait a moment and retry.',
        429,
        'GITHUB_RATE_LIMIT'
      );
    }
    throw new GitHubApiError(
      'GitHub permission denied. Ensure the token has Contents read/write access to this repository.',
      403,
      'GITHUB_PERMISSION_DENIED'
    );
  }

  if (!res.ok) {
    throw new GitHubApiError(
      `GitHub API returned unexpected status ${res.status} while reading ${filePath}.`,
      res.status,
      'GITHUB_READ_ERROR'
    );
  }

  const json = (await res.json()) as {
    content?: string;
    encoding?: string;
    sha?: string;
  };

  if (!json.content) {
    return { data: fallbackData, sha: json.sha ?? null };
  }

  const decoded = Buffer.from(
    json.content.replace(/\n/g, ''),
    'base64'
  ).toString('utf8');

  try {
    const parsed = JSON.parse(decoded) as T;
    return { data: parsed, sha: json.sha ?? null };
  } catch {
    throw new GitHubApiError(
      `Malformed JSON detected in repository file ${filePath}.`,
      500,
      'GITHUB_MALFORMED_JSON'
    );
  }
}

async function githubCommitFile<T>(
  cfg: GitHubConfig,
  filePath: string,
  data: T,
  sha: string | null,
  commitMessage: string
): Promise<{ commitSha: string; fileSha: string }> {
  const url = `https://api.github.com/repos/${encodeURIComponent(
    cfg.owner
  )}/${encodeURIComponent(cfg.repo)}/contents/${filePath}`;

  const contentBase64 = Buffer.from(
    `${JSON.stringify(data, null, 2)}\n`,
    'utf8'
  ).toString('base64');

  const body: Record<string, unknown> = {
    message: commitMessage,
    content: contentBase64,
    branch: cfg.branch,
  };
  if (sha) {
    body.sha = sha;
  }

  const res = await fetch(url, {
    method: 'PUT',
    headers: {
      Accept: 'application/vnd.github+json',
      Authorization: `Bearer ${cfg.token}`,
      'X-GitHub-Api-Version': '2022-11-28',
      'Content-Type': 'application/json',
      'User-Agent': 'green-club-mobile-fasting',
    },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(15_000),
  });

  if (res.status === 409 || res.status === 422) {
    throw new GitHubApiError(
      'Concurrent repository update detected (SHA conflict).',
      409,
      'GITHUB_SHA_CONFLICT'
    );
  }

  if (res.status === 401) {
    throw new GitHubApiError(
      'GitHub token expired or unauthorized during commit.',
      401,
      'GITHUB_AUTH_FAILED'
    );
  }

  if (res.status === 403) {
    const remaining = res.headers.get('x-ratelimit-remaining');
    if (remaining === '0') {
      throw new GitHubApiError(
        'GitHub API rate limit exceeded during commit.',
        429,
        'GITHUB_RATE_LIMIT'
      );
    }
    throw new GitHubApiError(
      'GitHub token lacks write permissions to commit to repository.',
      403,
      'GITHUB_PERMISSION_DENIED'
    );
  }

  if (res.status === 404) {
    throw new GitHubApiError(
      `GitHub repository (${cfg.owner}/${cfg.repo}) or branch (${cfg.branch}) not found, or token lacks repository access.`,
      404,
      'GITHUB_NOT_FOUND'
    );
  }

  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw new GitHubApiError(
      `GitHub commit failed (${res.status}): ${errText.slice(0, 160)}`,
      res.status,
      'GITHUB_WRITE_ERROR'
    );
  }

  const result = (await res.json()) as {
    commit?: { sha?: string };
    content?: { sha?: string };
  };

  return {
    commitSha: result.commit?.sha ?? 'unknown',
    fileSha: result.content?.sha ?? '',
  };
}

/**
 * Optimistic Concurrency Control wrapper with bounded retries & exponential backoff.
 */
async function mutateGitHubJsonWithRetry<T>(
  cfg: GitHubConfig,
  filePath: string,
  fallbackData: T,
  commitMessage: string,
  mutator: (current: T) => { next: T; idempotentResult?: unknown }
): Promise<{
  data: T;
  commitSha: string;
  idempotentReplay: boolean;
}> {
  const maxAttempts = 4;

  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    const { data: current, sha } = await githubFetchFile<T>(
      cfg,
      filePath,
      fallbackData
    );
    const { next, idempotentResult } = mutator(current);

    if (idempotentResult) {
      return {
        data: current,
        commitSha: 'idempotent-replay',
        idempotentReplay: true,
      };
    }

    try {
      const committed = await githubCommitFile(
        cfg,
        filePath,
        next,
        sha,
        commitMessage
      );
      return {
        data: next,
        commitSha: committed.commitSha,
        idempotentReplay: false,
      };
    } catch (err) {
      if (
        err instanceof GitHubApiError &&
        err.code === 'GITHUB_SHA_CONFLICT' &&
        attempt < maxAttempts - 1
      ) {
        const delayMs = 150 * 2 ** attempt + Math.floor(Math.random() * 120);
        await new Promise((r) => setTimeout(r, delayMs));
        continue;
      }
      throw err;
    }
  }

  throw new GitHubApiError(
    'Unable to complete GitHub commit due to concurrent updates. Please retry.',
    409,
    'GITHUB_CONFLICT_EXHAUSTED'
  );
}

export interface ApiRequestInput {
  method: string;
  query: Record<string, string | undefined>;
  headers: Record<string, string | undefined>;
  body: unknown;
  clientIp: string;
}

export interface ApiResponseOutput {
  status: number;
  headers: Record<string, string>;
  body: unknown;
}

function jsonResponse(
  status: number,
  body: unknown
): ApiResponseOutput {
  return {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store, no-cache, must-revalidate',
    },
    body,
  };
}

export async function processGitHubDataRequest(
  req: ApiRequestInput
): Promise<ApiResponseOutput> {
  const method = req.method.toUpperCase();
  const isMutation = method !== 'GET' && method !== 'HEAD';

  // Rate limiting
  const bucketKey = `${req.clientIp}:${isMutation ? 'write' : 'read'}`;
  if (!checkRateLimit(bucketKey, isMutation ? 40 : 140)) {
    return jsonResponse(429, {
      error: 'Too many requests. Please slow down and try again shortly.',
      code: 'RATE_LIMITED',
    });
  }

  const ghConfig = getGitHubConfig();
  const authHeader =
    req.headers['authorization'] ?? req.headers['Authorization'];
  const currentRole = verifySessionToken(authHeader);

  if (method === 'GET') {
    const action = req.query.action;

    if (action === 'auth-status') {
      const envAppSet = Boolean((process.env.APP_ACCESS_CODE ?? '').trim());
      const envAdminSet = Boolean((process.env.ADMIN_ACCESS_CODE ?? '').trim());
      return jsonResponse(200, {
        role: currentRole,
        authMode: envAppSet || envAdminSet ? 'env' : claimedAccessHash ? 'claimed' : 'unclaimed',
        separateAdminCode: envAdminSet,
        githubConfigured: Boolean(ghConfig),
        sandboxActive: !ghConfig && sandboxActive,
      });
    }

    // Fetch all repository JSON state
    if (ghConfig) {
      try {
        const [studentsRes, sessionsRes, settingsRes] = await Promise.all([
          githubFetchFile<{ students: Student[] }>(
            ghConfig,
            ALLOWED_FILES.students,
            { students: [] }
          ),
          githubFetchFile<{ sessions: FastingSession[] }>(
            ghConfig,
            ALLOWED_FILES.sessions,
            { sessions: [] }
          ),
          githubFetchFile<AppSettings>(
            ghConfig,
            ALLOWED_FILES.settings,
            DEFAULT_SETTINGS
          ),
        ]);

        return jsonResponse(200, {
          students: Array.isArray(studentsRes.data.students)
            ? studentsRes.data.students
            : [],
          sessions: Array.isArray(sessionsRes.data.sessions)
            ? sessionsRes.data.sessions
            : [],
          settings: { ...DEFAULT_SETTINGS, ...settingsRes.data },
          meta: {
            mode: 'github',
            branch: ghConfig.branch,
            repo: `${ghConfig.owner}/${ghConfig.repo}`,
            lastSyncedAt: new Date().toISOString(),
            lastCommitSha: null,
            lastCommitMessage: null,
            errorMessage: null,
            errorCode: null,
          },
        });
      } catch (err) {
        const message =
          err instanceof Error
            ? err.message
            : 'Unable to reach GitHub REST API.';
        const code =
          err instanceof GitHubApiError ? err.code : 'GITHUB_NETWORK_ERROR';
        const status = err instanceof GitHubApiError ? err.status : 502;
        return jsonResponse(status, {
          error: message,
          code,
          meta: {
            mode: 'github',
            lastSyncedAt: new Date().toISOString(),
            errorMessage: message,
            errorCode: code,
          },
        });
      }
    }

    // GitHub not configured
    if (sandboxActive && sandboxStore) {
      return jsonResponse(200, {
        students: sandboxStore.students,
        sessions: sandboxStore.sessions,
        settings: sandboxStore.settings,
        meta: {
          mode: 'sandbox',
          lastSyncedAt: new Date().toISOString(),
          lastCommitSha: sandboxStore.lastCommitSha,
          lastCommitMessage: sandboxStore.lastCommitMessage,
          errorMessage: null,
          errorCode: null,
        },
      });
    }

    return jsonResponse(200, {
      students: [],
      sessions: [],
      settings: DEFAULT_SETTINGS,
      meta: {
        mode: 'unconfigured',
        lastSyncedAt: new Date().toISOString(),
        lastCommitSha: null,
        lastCommitMessage: null,
        errorMessage:
          'GitHub environment variables (GITHUB_TOKEN, GITHUB_OWNER, GITHUB_REPO) are not configured on the server.',
        errorCode: 'GITHUB_NOT_CONFIGURED',
      },
    });
  }

  if (method !== 'POST') {
    return jsonResponse(405, { error: 'Method not allowed.' });
  }

  const body = (req.body ?? {}) as Record<string, unknown>;
  const action = typeof body.action === 'string' ? body.action : '';

  // Auth endpoints
  if (action === 'verify-access') {
    if (!checkRateLimit(`${req.clientIp}:auth`, 15)) {
      return jsonResponse(429, {
        error: 'Too many authentication attempts. Please wait 1 minute.',
        code: 'AUTH_RATE_LIMITED',
      });
    }
    const code = typeof body.code === 'string' ? body.code : '';
    const role = verifyAccessCodeInput(code);
    if (role === 'none') {
      return jsonResponse(401, {
        error: 'Invalid access code. Please check with your Green Club administrator.',
        code: 'INVALID_ACCESS_CODE',
      });
    }
    const token = signSessionToken(role);
    return jsonResponse(200, { token, role });
  }

  if (action === 'claim-access-code') {
    const envAppSet = Boolean((process.env.APP_ACCESS_CODE ?? '').trim());
    const envAdminSet = Boolean((process.env.ADMIN_ACCESS_CODE ?? '').trim());
    if (envAppSet || envAdminSet || claimedAccessHash) {
      return jsonResponse(409, {
        error: 'An application access code is already configured.',
        code: 'ACCESS_CODE_ALREADY_SET',
      });
    }
    const code = typeof body.code === 'string' ? body.code.trim() : '';
    if (code.length < 4 || code.length > 64) {
      return jsonResponse(400, {
        error: 'Access code must be between 4 and 64 characters.',
        code: 'INVALID_INPUT',
      });
    }
    const salt = crypto.randomBytes(16).toString('hex');
    const hash = crypto.scryptSync(code, salt, 64).toString('hex');
    claimedAccessHash = { salt, hash };
    const token = signSessionToken('admin');
    return jsonResponse(200, { token, role: 'admin' });
  }

  // Sandbox toggles (only permitted when GitHub is NOT configured)
  if (action === 'enable-sandbox') {
    if (ghConfig) {
      return jsonResponse(400, {
        error: 'Cannot enable preview sandbox while live GitHub integration is active.',
      });
    }
    sandboxStore = {
      ...buildPreviewSandboxData(),
      lastCommitSha: 'sandbox-init',
      lastCommitMessage: 'sandbox: loaded preview sample dataset (in-memory)',
    };
    sandboxActive = true;
    return jsonResponse(200, {
      students: sandboxStore.students,
      sessions: sandboxStore.sessions,
      settings: sandboxStore.settings,
      meta: {
        mode: 'sandbox',
        lastSyncedAt: new Date().toISOString(),
        lastCommitSha: sandboxStore.lastCommitSha,
        lastCommitMessage: sandboxStore.lastCommitMessage,
      },
    });
  }

  if (action === 'disable-sandbox') {
    sandboxActive = false;
    sandboxStore = null;
    return jsonResponse(200, {
      students: [],
      sessions: [],
      settings: DEFAULT_SETTINGS,
      meta: {
        mode: 'unconfigured',
        lastSyncedAt: new Date().toISOString(),
        lastCommitSha: null,
        lastCommitMessage: null,
        errorMessage:
          'GitHub environment variables (GITHUB_TOKEN, GITHUB_OWNER, GITHUB_REPO) are not configured on the server.',
        errorCode: 'GITHUB_NOT_CONFIGURED',
      },
    });
  }

  // All data mutations below require valid Bearer authorization
  if (currentRole === 'none') {
    return jsonResponse(401, {
      error: 'Authorization required. Please unlock Club Access before saving changes.',
      code: 'UNAUTHORIZED',
    });
  }

  // Admin-only actions
  const adminActions = new Set(['update-settings', 'delete-student']);
  if (adminActions.has(action) && currentRole !== 'admin') {
    return jsonResponse(403, {
      error: 'Administrator authorization is required for this action.',
      code: 'FORBIDDEN_ADMIN_ONLY',
    });
  }

  // If GitHub is not configured AND sandbox is not active, reject mutations clearly!
  if (!ghConfig && !sandboxActive) {
    return jsonResponse(503, {
      error:
        'GitHub repository is not configured on the server. Set GITHUB_TOKEN, GITHUB_OWNER, and GITHUB_REPO or enable Preview Sandbox to test locally.',
      code: 'GITHUB_NOT_CONFIGURED',
    });
  }

  try {
    // Dispatch mutation either against GitHub API or in-memory sandbox
    if (action === 'add-student') {
      const payload = body.student as Record<string, unknown>;
      const input = {
        name: String(payload?.name ?? '').trim(),
        phoneManufacturer: payload?.phoneManufacturer
          ? String(payload.phoneManufacturer).trim()
          : undefined,
        phoneModel: String(payload?.phoneModel ?? '').trim(),
        batteryCapacityMah: Number(payload?.batteryCapacityMah),
        batteryVoltage: Number(payload?.batteryVoltage),
        chargerWattage: Number(payload?.chargerWattage),
        fullChargeTimeMinutes: Number(payload?.fullChargeTimeMinutes),
        normalBatteryRuntimeHours: Number(payload?.normalBatteryRuntimeHours),
        switchedOffRuntimeHours:
          payload?.switchedOffRuntimeHours !== undefined &&
          payload?.switchedOffRuntimeHours !== null &&
          payload?.switchedOffRuntimeHours !== ''
            ? Number(payload.switchedOffRuntimeHours)
            : undefined,
        avatarInitials: payload?.avatarInitials
          ? String(payload.avatarInitials).trim().slice(0, 3).toUpperCase()
          : undefined,
      };
      const validationErr = validateStudentInput(input);
      if (validationErr) {
        return jsonResponse(400, { error: validationErr, code: 'VALIDATION_ERROR' });
      }

      const clientId =
        typeof payload?.id === 'string' && /^student-[a-zA-Z0-9_-]{4,64}$/.test(payload.id)
          ? payload.id
          : `student-${crypto.randomUUID().slice(0, 8)}`;

      const newStudent: Student = {
        id: clientId,
        ...input,
        createdAt: new Date().toISOString(),
      };
      const commitMessage = `data: register new student (${newStudent.name})`;

      if (ghConfig) {
        const res = await mutateGitHubJsonWithRetry<{ students: Student[] }>(
          ghConfig,
          ALLOWED_FILES.students,
          { students: [] },
          commitMessage,
          (current) => {
            const list = Array.isArray(current.students) ? current.students : [];
            if (list.some((s) => s.id === newStudent.id)) {
              return { next: current, idempotentResult: true };
            }
            return { next: { students: [...list, newStudent] } };
          }
        );
        return jsonResponse(200, {
          students: res.data.students,
          commitSha: res.commitSha,
          commitMessage,
        });
      } else {
        if (!sandboxStore!.students.some((s) => s.id === newStudent.id)) {
          sandboxStore!.students = [...sandboxStore!.students, newStudent];
        }
        sandboxStore!.lastCommitSha = `sandbox-${crypto.randomUUID().slice(0, 7)}`;
        sandboxStore!.lastCommitMessage = commitMessage;
        return jsonResponse(200, {
          students: sandboxStore!.students,
          commitSha: sandboxStore!.lastCommitSha,
          commitMessage,
        });
      }
    }

    if (action === 'update-student') {
      const payload = body.student as Record<string, unknown>;
      const studentId = String(payload?.id ?? '').trim();
      if (!studentId) {
        return jsonResponse(400, { error: 'Student ID is required.' });
      }
      const input = {
        name: String(payload?.name ?? '').trim(),
        phoneManufacturer: payload?.phoneManufacturer
          ? String(payload.phoneManufacturer).trim()
          : undefined,
        phoneModel: String(payload?.phoneModel ?? '').trim(),
        batteryCapacityMah: Number(payload?.batteryCapacityMah),
        batteryVoltage: Number(payload?.batteryVoltage),
        chargerWattage: Number(payload?.chargerWattage),
        fullChargeTimeMinutes: Number(payload?.fullChargeTimeMinutes),
        normalBatteryRuntimeHours: Number(payload?.normalBatteryRuntimeHours),
        switchedOffRuntimeHours:
          payload?.switchedOffRuntimeHours !== undefined &&
          payload?.switchedOffRuntimeHours !== null &&
          payload?.switchedOffRuntimeHours !== ''
            ? Number(payload.switchedOffRuntimeHours)
            : undefined,
        avatarInitials: payload?.avatarInitials
          ? String(payload.avatarInitials).trim().slice(0, 3).toUpperCase()
          : undefined,
      };
      const validationErr = validateStudentInput(input);
      if (validationErr) {
        return jsonResponse(400, { error: validationErr, code: 'VALIDATION_ERROR' });
      }

      const commitMessage = `data: update student configuration (${input.name})`;

      if (ghConfig) {
        const res = await mutateGitHubJsonWithRetry<{ students: Student[] }>(
          ghConfig,
          ALLOWED_FILES.students,
          { students: [] },
          commitMessage,
          (current) => {
            const list = Array.isArray(current.students) ? current.students : [];
            const idx = list.findIndex((s) => s.id === studentId);
            if (idx === -1) {
              throw new GitHubApiError('Student not found.', 404, 'NOT_FOUND');
            }
            const updated: Student = {
              ...list[idx],
              ...input,
              id: studentId,
              updatedAt: new Date().toISOString(),
            };
            const nextList = [...list];
            nextList[idx] = updated;
            return { next: { students: nextList } };
          }
        );
        return jsonResponse(200, {
          students: res.data.students,
          commitSha: res.commitSha,
          commitMessage,
        });
      } else {
        const idx = sandboxStore!.students.findIndex((s) => s.id === studentId);
        if (idx === -1) {
          return jsonResponse(404, { error: 'Student not found.' });
        }
        const nextList = [...sandboxStore!.students];
        nextList[idx] = {
          ...nextList[idx],
          ...input,
          id: studentId,
          updatedAt: new Date().toISOString(),
        };
        sandboxStore!.students = nextList;
        sandboxStore!.lastCommitSha = `sandbox-${crypto.randomUUID().slice(0, 7)}`;
        sandboxStore!.lastCommitMessage = commitMessage;
        return jsonResponse(200, {
          students: sandboxStore!.students,
          commitSha: sandboxStore!.lastCommitSha,
          commitMessage,
        });
      }
    }

    if (action === 'delete-student') {
      const studentId = String(body.studentId ?? '').trim();
      if (!studentId) {
        return jsonResponse(400, { error: 'Student ID is required.' });
      }
      const commitMessage = `data: remove student (${studentId})`;

      if (ghConfig) {
        const res = await mutateGitHubJsonWithRetry<{ students: Student[] }>(
          ghConfig,
          ALLOWED_FILES.students,
          { students: [] },
          commitMessage,
          (current) => {
            const list = Array.isArray(current.students) ? current.students : [];
            return { next: { students: list.filter((s) => s.id !== studentId) } };
          }
        );
        return jsonResponse(200, {
          students: res.data.students,
          commitSha: res.commitSha,
          commitMessage,
        });
      } else {
        sandboxStore!.students = sandboxStore!.students.filter(
          (s) => s.id !== studentId
        );
        sandboxStore!.lastCommitSha = `sandbox-${crypto.randomUUID().slice(0, 7)}`;
        sandboxStore!.lastCommitMessage = commitMessage;
        return jsonResponse(200, {
          students: sandboxStore!.students,
          commitSha: sandboxStore!.lastCommitSha,
          commitMessage,
        });
      }
    }

    if (action === 'add-session' || action === 'update-session') {
      const payload = body.session as Record<string, unknown>;
      const sessionId = String(payload?.id ?? '').trim();
      if (
        !sessionId ||
        !/^session-[a-zA-Z0-9_-]{3,64}$/.test(sessionId)
      ) {
        return jsonResponse(400, {
          error: 'Valid client-generated session idempotency ID is required.',
          code: 'VALIDATION_ERROR',
        });
      }
      const studentId = String(payload?.studentId ?? '').trim();
      const startTime = String(payload?.startTime ?? '').trim();
      const endTime = String(payload?.endTime ?? '').trim();
      const notes = String(payload?.notes ?? '').trim().slice(0, 500);

      // Fetch students and settings to validate and compute server-authoritative savings
      let students: Student[];
      let settings: AppSettings;
      if (ghConfig) {
        const [stRes, setRes] = await Promise.all([
          githubFetchFile<{ students: Student[] }>(
            ghConfig,
            ALLOWED_FILES.students,
            { students: [] }
          ),
          githubFetchFile<AppSettings>(
            ghConfig,
            ALLOWED_FILES.settings,
            DEFAULT_SETTINGS
          ),
        ]);
        students = stRes.data.students ?? [];
        settings = { ...DEFAULT_SETTINGS, ...setRes.data };
      } else {
        students = sandboxStore!.students;
        settings = sandboxStore!.settings;
      }

      const student = students.find((s) => s.id === studentId);
      if (!student) {
        return jsonResponse(404, {
          error: 'Selected student does not exist.',
          code: 'STUDENT_NOT_FOUND',
        });
      }

      const isEdit = action === 'update-session';
      const commitMessage = isEdit
        ? `data: update mobile fasting session (${student.name})`
        : `data: add mobile fasting session (${student.name})`;

      const buildSessionRecord = (
        existingSessions: FastingSession[],
        preserveSnapshot?: FastingSession['deviceSnapshot'],
        preserveRate?: number,
        preserveVersion?: number
      ): { record?: FastingSession; idempotent?: boolean; error?: string } => {
        if (!isEdit && existingSessions.some((s) => s.id === sessionId)) {
          return { idempotent: true };
        }

        const validation = validateSessionInput(
          { id: sessionId, studentId, startTime, endTime, notes },
          existingSessions,
          { ignoreSessionId: isEdit ? sessionId : undefined }
        );
        if (validation.error) {
          return { error: validation.error };
        }

        const snapshot =
          preserveSnapshot ?? buildDeviceSnapshot(student, settings);
        const rate = preserveRate ?? settings.electricityRate;
        const version = preserveVersion ?? settings.calculationVersion;

        const calc = calculateFastingSavings({
          durationMinutes: validation.durationMinutes,
          device: snapshot,
          electricityRate: rate,
        });

        const record: FastingSession = {
          id: sessionId,
          studentId,
          startTime,
          endTime,
          durationMinutes: validation.durationMinutes,
          batteryEnergyConservedWh: calc.batteryEnergyConservedWh,
          chargingTimeAvoidedMinutes: calc.chargingTimeAvoidedMinutes,
          electricitySavedWh: calc.electricitySavedWh,
          electricitySavedKwh: calc.electricitySavedKwh,
          moneySavedINR: calc.moneySavedINR,
          electricityRate: rate,
          calculationVersion: version,
          deviceSnapshot: snapshot,
          notes,
          createdAt: new Date().toISOString(),
          updatedAt: isEdit ? new Date().toISOString() : undefined,
        };
        return { record };
      };

      if (ghConfig) {
        const res = await mutateGitHubJsonWithRetry<{
          sessions: FastingSession[];
        }>(
          ghConfig,
          ALLOWED_FILES.sessions,
          { sessions: [] },
          commitMessage,
          (current) => {
            const list = Array.isArray(current.sessions) ? current.sessions : [];
            const existingTarget = isEdit
              ? list.find((s) => s.id === sessionId)
              : undefined;
            if (isEdit && !existingTarget) {
              throw new GitHubApiError('Session not found.', 404, 'NOT_FOUND');
            }

            const built = buildSessionRecord(
              list,
              existingTarget && existingTarget.studentId === studentId
                ? existingTarget.deviceSnapshot
                : undefined,
              existingTarget?.electricityRate,
              existingTarget?.calculationVersion
            );

            if (built.idempotent) {
              return { next: current, idempotentResult: true };
            }
            if (built.error || !built.record) {
              throw new GitHubApiError(
                built.error ?? 'Invalid session data.',
                400,
                'VALIDATION_ERROR'
              );
            }

            const nextList = isEdit
              ? list.map((s) => (s.id === sessionId ? built.record! : s))
              : [...list, built.record];
            return { next: { sessions: nextList } };
          }
        );

        return jsonResponse(200, {
          sessions: res.data.sessions,
          commitSha: res.commitSha,
          commitMessage,
        });
      } else {
        const list = sandboxStore!.sessions;
        const existingTarget = isEdit
          ? list.find((s) => s.id === sessionId)
          : undefined;
        if (isEdit && !existingTarget) {
          return jsonResponse(404, { error: 'Session not found.' });
        }
        const built = buildSessionRecord(
          list,
          existingTarget && existingTarget.studentId === studentId
            ? existingTarget.deviceSnapshot
            : undefined,
          existingTarget?.electricityRate,
          existingTarget?.calculationVersion
        );
        if (built.error) {
          return jsonResponse(400, { error: built.error, code: 'VALIDATION_ERROR' });
        }
        if (built.record) {
          sandboxStore!.sessions = isEdit
            ? list.map((s) => (s.id === sessionId ? built.record! : s))
            : [...list, built.record];
        }
        sandboxStore!.lastCommitSha = `sandbox-${crypto.randomUUID().slice(0, 7)}`;
        sandboxStore!.lastCommitMessage = commitMessage;
        return jsonResponse(200, {
          sessions: sandboxStore!.sessions,
          commitSha: sandboxStore!.lastCommitSha,
          commitMessage,
        });
      }
    }

    if (action === 'delete-session') {
      const sessionId = String(body.sessionId ?? '').trim();
      if (!sessionId) {
        return jsonResponse(400, { error: 'Session ID is required.' });
      }
      const commitMessage = `data: delete mobile fasting session (${sessionId})`;

      if (ghConfig) {
        const res = await mutateGitHubJsonWithRetry<{
          sessions: FastingSession[];
        }>(
          ghConfig,
          ALLOWED_FILES.sessions,
          { sessions: [] },
          commitMessage,
          (current) => {
            const list = Array.isArray(current.sessions) ? current.sessions : [];
            return {
              next: { sessions: list.filter((s) => s.id !== sessionId) },
            };
          }
        );
        return jsonResponse(200, {
          sessions: res.data.sessions,
          commitSha: res.commitSha,
          commitMessage,
        });
      } else {
        sandboxStore!.sessions = sandboxStore!.sessions.filter(
          (s) => s.id !== sessionId
        );
        sandboxStore!.lastCommitSha = `sandbox-${crypto.randomUUID().slice(0, 7)}`;
        sandboxStore!.lastCommitMessage = commitMessage;
        return jsonResponse(200, {
          sessions: sandboxStore!.sessions,
          commitSha: sandboxStore!.lastCommitSha,
          commitMessage,
        });
      }
    }

    if (action === 'update-settings') {
      const raw = (body.settings ?? {}) as Record<string, unknown>;
      const nextSettings: AppSettings = {
        electricityRate: Number(raw.electricityRate),
        currency: 'INR',
        defaultBatteryVoltage: Number(raw.defaultBatteryVoltage),
        chargingEfficiency: Number(raw.chargingEfficiency),
        timezone: String(raw.timezone ?? 'Asia/Kolkata').trim(),
        calculationVersion: Number(raw.calculationVersion ?? 1) || 1,
      };
      const validationErr = validateSettingsInput(nextSettings);
      if (validationErr) {
        return jsonResponse(400, {
          error: validationErr,
          code: 'VALIDATION_ERROR',
        });
      }

      const commitMessage = `data: update electricity tariff (₹${nextSettings.electricityRate}/kWh)`;

      if (ghConfig) {
        const res = await mutateGitHubJsonWithRetry<AppSettings>(
          ghConfig,
          ALLOWED_FILES.settings,
          DEFAULT_SETTINGS,
          commitMessage,
          () => ({ next: nextSettings })
        );
        return jsonResponse(200, {
          settings: res.data,
          commitSha: res.commitSha,
          commitMessage,
        });
      } else {
        sandboxStore!.settings = nextSettings;
        sandboxStore!.lastCommitSha = `sandbox-${crypto.randomUUID().slice(0, 7)}`;
        sandboxStore!.lastCommitMessage = commitMessage;
        return jsonResponse(200, {
          settings: sandboxStore!.settings,
          commitSha: sandboxStore!.lastCommitSha,
          commitMessage,
        });
      }
    }

    return jsonResponse(400, { error: `Unknown action: ${action}` });
  } catch (err) {
    if (err instanceof GitHubApiError) {
      return jsonResponse(err.status, {
        error: err.message,
        code: err.code,
      });
    }
    return jsonResponse(500, {
      error:
        err instanceof Error
          ? err.message
          : 'Unexpected server error while synchronizing with GitHub.',
      code: 'INTERNAL_ERROR',
    });
  }
}

export const handler: Handler = async (event: HandlerEvent) => {
  let parsedBody: unknown = undefined;
  if (event.body) {
    try {
      const rawBody = event.isBase64Encoded
        ? Buffer.from(event.body, 'base64').toString('utf8')
        : event.body;
      parsedBody = JSON.parse(rawBody);
    } catch {
      return {
        statusCode: 400,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ error: 'Invalid JSON request body.' }),
      };
    }
  }

  const clientIp =
    event.headers['x-nf-client-connection-ip'] ||
    event.headers['x-forwarded-for']?.split(',')[0]?.trim() ||
    'unknown';

  const result = await processGitHubDataRequest({
    method: event.httpMethod,
    query: (event.queryStringParameters as Record<string, string | undefined>) ?? {},
    headers: (event.headers as Record<string, string | undefined>) ?? {},
    body: parsedBody,
    clientIp,
  });

  return {
    statusCode: result.status,
    headers: result.headers,
    body: JSON.stringify(result.body),
  };
};
