import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from 'react';
import {
  addFastingSession,
  ApiClientError,
  claimAccessCode,
  deleteFastingSession,
  deleteStudent,
  disablePreviewSandbox,
  enablePreviewSandbox,
  fetchAuthStatus,
  fetchClubData,
  registerStudent,
  updateAppSettings,
  updateFastingSession,
  updateStudent,
  verifyAccessCode,
} from '../services/api';
import type {
  AppSettings,
  AuthRole,
  FastingSession,
  GitHubSyncInfo,
  SessionInputPayload,
  Student,
  StudentValidationInput,
} from '../types';

const DEFAULT_SETTINGS: AppSettings = {
  electricityRate: 5,
  currency: 'INR',
  defaultBatteryVoltage: 3.85,
  chargingEfficiency: 0.85,
  timezone: 'Asia/Kolkata',
  calculationVersion: 1,
};

interface PendingAction {
  label: string;
  run: (token: string) => Promise<void>;
}

interface ClubContextValue {
  students: Student[];
  sessions: FastingSession[];
  settings: AppSettings;
  loadingInitial: boolean;
  syncInfo: GitHubSyncInfo;
  repoInfo: { repo?: string; branch?: string };
  hasUnsavedChanges: boolean;
  setUnsavedSource: (key: string, dirty: boolean) => void;

  // Ephemeral in-memory access authorization
  authRole: AuthRole;
  authMode: 'env' | 'claimed' | 'unclaimed';
  separateAdminCode: boolean;
  authModalOpen: boolean;
  authModalReason: string | null;
  openAuthModal: (reason?: string) => void;
  closeAuthModal: () => void;
  unlockWithCode: (code: string) => Promise<void>;
  claimInitialCode: (code: string) => Promise<void>;
  lockSession: () => void;

  // Sync & Sandbox controls
  refreshData: () => Promise<void>;
  activateSandbox: () => Promise<void>;
  deactivateSandbox: () => Promise<void>;
  retryLastFailedMutation: () => Promise<void>;
  hasFailedMutation: boolean;

  // Mutations (with strict GitHub confirmation before success)
  saveNewStudent: (
    input: StudentValidationInput & { id: string }
  ) => Promise<void>;
  saveUpdatedStudent: (
    input: StudentValidationInput & { id: string }
  ) => Promise<void>;
  removeStudent: (studentId: string) => Promise<void>;
  saveNewSession: (input: SessionInputPayload) => Promise<void>;
  saveUpdatedSession: (input: SessionInputPayload) => Promise<void>;
  removeSession: (sessionId: string) => Promise<void>;
  saveSettings: (nextSettings: AppSettings) => Promise<void>;
}

const ClubContext = createContext<ClubContextValue | null>(null);

export function ClubProvider({ children }: { children: React.ReactNode }) {
  const [students, setStudents] = useState<Student[]>([]);
  const [sessions, setSessions] = useState<FastingSession[]>([]);
  const [settings, setSettings] = useState<AppSettings>(DEFAULT_SETTINGS);
  const [loadingInitial, setLoadingInitial] = useState(true);
  const [repoInfo, setRepoInfo] = useState<{ repo?: string; branch?: string }>(
    {}
  );

  // Ephemeral in-memory auth token ONLY (no localStorage/sessionStorage)
  const [authToken, setAuthToken] = useState<string | null>(null);
  const [authRole, setAuthRole] = useState<AuthRole>('none');
  const [authMode, setAuthMode] = useState<'env' | 'claimed' | 'unclaimed'>(
    'unclaimed'
  );
  const [separateAdminCode, setSeparateAdminCode] = useState(false);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [authModalReason, setAuthModalReason] = useState<string | null>(null);

  const [syncInfo, setSyncInfo] = useState<GitHubSyncInfo>({
    status: 'syncing',
    mode: 'unconfigured',
    lastSyncedAt: null,
    lastCommitSha: null,
    lastCommitMessage: null,
    errorMessage: null,
    errorCode: null,
  });

  const unsavedSourcesRef = useRef<Map<string, boolean>>(new Map());
  const [hasUnsavedChanges, setHasUnsavedChanges] = useState(false);
  const lastFailedActionRef = useRef<PendingAction | null>(null);
  const [hasFailedMutation, setHasFailedMutation] = useState(false);
  const pendingAuthResolveRef = useRef<((token: string) => void) | null>(null);
  const pendingAuthRejectRef = useRef<((err: Error) => void) | null>(null);

  const setUnsavedSource = useCallback((key: string, dirty: boolean) => {
    if (dirty) {
      unsavedSourcesRef.current.set(key, true);
    } else {
      unsavedSourcesRef.current.delete(key);
    }
    const anyDirty = unsavedSourcesRef.current.size > 0;
    setHasUnsavedChanges(anyDirty);
    setSyncInfo((prev) => {
      if (prev.status === 'syncing' || prev.status === 'failed') return prev;
      if (anyDirty) {
        return { ...prev, status: 'unsaved' };
      }
      if (prev.mode === 'unconfigured') {
        return { ...prev, status: 'failed' };
      }
      return {
        ...prev,
        status: prev.lastCommitSha ? 'saved' : 'connected',
      };
    });
  }, []);

  // Warn user before leaving/reloading when unsaved data is in memory
  useEffect(() => {
    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      if (hasUnsavedChanges || hasFailedMutation) {
        e.preventDefault();
        e.returnValue = '';
      }
    };
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, [hasUnsavedChanges, hasFailedMutation]);

  const applyPayload = useCallback(
    (payload: {
      students: Student[];
      sessions: FastingSession[];
      settings: AppSettings;
      meta: {
        mode: 'github' | 'sandbox' | 'unconfigured';
        branch?: string;
        repo?: string;
        lastSyncedAt: string;
        lastCommitSha: string | null;
        lastCommitMessage: string | null;
        errorMessage?: string | null;
        errorCode?: string | null;
      };
    }) => {
      setStudents(payload.students);
      setSessions(payload.sessions);
      setSettings(payload.settings);
      setRepoInfo({ repo: payload.meta.repo, branch: payload.meta.branch });

      const dirty = unsavedSourcesRef.current.size > 0;
      const isUnconfigured = payload.meta.mode === 'unconfigured';

      setSyncInfo((prev) => ({
        status: dirty
          ? 'unsaved'
          : isUnconfigured
          ? 'failed'
          : payload.meta.lastCommitSha || prev.lastCommitSha
          ? 'saved'
          : 'connected',
        mode: payload.meta.mode,
        lastSyncedAt: payload.meta.lastSyncedAt,
        lastCommitSha: payload.meta.lastCommitSha ?? prev.lastCommitSha,
        lastCommitMessage:
          payload.meta.lastCommitMessage ?? prev.lastCommitMessage,
        errorMessage: payload.meta.errorMessage ?? null,
        errorCode: payload.meta.errorCode ?? null,
      }));
    },
    []
  );

  const refreshData = useCallback(async () => {
    setSyncInfo((prev) => ({ ...prev, status: 'syncing', errorMessage: null }));
    try {
      const [data, auth] = await Promise.all([
        fetchClubData(),
        fetchAuthStatus(authToken),
      ]);
      setAuthRole(auth.role);
      setAuthMode(auth.authMode);
      setSeparateAdminCode(auth.separateAdminCode);
      applyPayload(data);
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : 'Failed to synchronize with server.';
      const code = err instanceof ApiClientError ? err.code : 'SYNC_ERROR';
      setSyncInfo((prev) => ({
        ...prev,
        status: 'failed',
        errorMessage: msg,
        errorCode: code,
      }));
    } finally {
      setLoadingInitial(false);
    }
  }, [applyPayload, authToken]);

  // Initial load + optional ?sandbox=1 activation in preview
  useEffect(() => {
    let cancelled = false;
    const init = async () => {
      try {
        const params = new URLSearchParams(window.location.search);
        if (params.get('sandbox') === '1') {
          const auth = await fetchAuthStatus(null);
          if (!auth.githubConfigured && !auth.sandboxActive) {
            await enablePreviewSandbox();
          }
        }
      } catch {
        // Ignore sandbox bootstrap error and proceed with standard load
      }
      if (!cancelled) {
        await refreshData();
      }
    };
    init();
    return () => {
      cancelled = true;
    };
  }, [refreshData]);

  // Refresh when tab becomes active + periodic 60s background sync
  useEffect(() => {
    const onVisibility = () => {
      if (document.visibilityState === 'visible') {
        void refreshData();
      }
    };
    document.addEventListener('visibilitychange', onVisibility);
    const interval = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        void refreshData();
      }
    }, 60_000);
    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
      window.clearInterval(interval);
    };
  }, [refreshData]);

  const openAuthModal = useCallback((reason?: string) => {
    setAuthModalReason(reason ?? null);
    setAuthModalOpen(true);
  }, []);

  const closeAuthModal = useCallback(() => {
    setAuthModalOpen(false);
    setAuthModalReason(null);
    if (pendingAuthRejectRef.current) {
      pendingAuthRejectRef.current(
        new ApiClientError(
          'Authorization cancelled. Unsaved inputs remain in memory.',
          401,
          'AUTH_CANCELLED'
        )
      );
      pendingAuthResolveRef.current = null;
      pendingAuthRejectRef.current = null;
    }
  }, []);

  const unlockWithCode = useCallback(async (code: string) => {
    const res = await verifyAccessCode(code);
    setAuthToken(res.token);
    setAuthRole(res.role);
    setAuthModalOpen(false);
    setAuthModalReason(null);
    if (pendingAuthResolveRef.current) {
      const resolve = pendingAuthResolveRef.current;
      pendingAuthResolveRef.current = null;
      pendingAuthRejectRef.current = null;
      resolve(res.token);
    }
  }, []);

  const claimInitialCode = useCallback(async (code: string) => {
    const res = await claimAccessCode(code);
    setAuthToken(res.token);
    setAuthRole(res.role);
    setAuthMode('claimed');
    setAuthModalOpen(false);
    setAuthModalReason(null);
    if (pendingAuthResolveRef.current) {
      const resolve = pendingAuthResolveRef.current;
      pendingAuthResolveRef.current = null;
      pendingAuthRejectRef.current = null;
      resolve(res.token);
    }
  }, []);

  const lockSession = useCallback(() => {
    setAuthToken(null);
    setAuthRole('none');
  }, []);

  const activateSandbox = useCallback(async () => {
    setSyncInfo((prev) => ({ ...prev, status: 'syncing', errorMessage: null }));
    try {
      const payload = await enablePreviewSandbox();
      lastFailedActionRef.current = null;
      setHasFailedMutation(false);
      applyPayload(payload);
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Unable to enable preview sandbox.';
      setSyncInfo((prev) => ({ ...prev, status: 'failed', errorMessage: msg }));
    }
  }, [applyPayload]);

  const deactivateSandbox = useCallback(async () => {
    setSyncInfo((prev) => ({ ...prev, status: 'syncing', errorMessage: null }));
    try {
      const payload = await disablePreviewSandbox();
      applyPayload(payload);
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Unable to exit preview sandbox.';
      setSyncInfo((prev) => ({ ...prev, status: 'failed', errorMessage: msg }));
    }
  }, [applyPayload]);

  const executeProtectedMutation = useCallback(
    async (
      label: string,
      requiredRole: 'member' | 'admin',
      runner: (token: string) => Promise<void>
    ) => {
      let activeToken = authToken;
      if (
        !activeToken ||
        authRole === 'none' ||
        (requiredRole === 'admin' && authRole !== 'admin')
      ) {
        const promptMsg =
          requiredRole === 'admin'
            ? `Administrator authorization is required to ${label}.`
            : `Unlock Club Access to ${label}.`;
        activeToken = await new Promise<string>((resolve, reject) => {
          pendingAuthResolveRef.current = resolve;
          pendingAuthRejectRef.current = reject;
          openAuthModal(promptMsg);
        });
      }

      setSyncInfo((prev) => ({
        ...prev,
        status: 'syncing',
        errorMessage: null,
        errorCode: null,
      }));

      try {
        await runner(activeToken);
        lastFailedActionRef.current = null;
        setHasFailedMutation(false);
        await refreshData();
      } catch (err) {
        if (err instanceof ApiClientError && err.status === 401) {
          setAuthToken(null);
          setAuthRole('none');
        }
        lastFailedActionRef.current = { label, run: runner };
        setHasFailedMutation(true);
        const msg =
          err instanceof Error ? err.message : 'Failed to commit changes.';
        const code = err instanceof ApiClientError ? err.code : 'MUTATION_FAILED';
        setSyncInfo((prev) => ({
          ...prev,
          status: 'failed',
          errorMessage: msg,
          errorCode: code,
        }));
        throw err;
      }
    },
    [authRole, authToken, openAuthModal, refreshData]
  );

  const retryLastFailedMutation = useCallback(async () => {
    const pending = lastFailedActionRef.current;
    if (!pending) {
      await refreshData();
      return;
    }
    if (!authToken) {
      openAuthModal(`Unlock Club Access to retry: ${pending.label}.`);
      return;
    }
    await executeProtectedMutation(pending.label, 'member', pending.run);
  }, [authToken, executeProtectedMutation, openAuthModal, refreshData]);

  const saveNewStudent = useCallback(
    async (input: StudentValidationInput & { id: string }) => {
      await executeProtectedMutation('register student', 'member', async (t) => {
        const res = await registerStudent(t, input);
        setStudents(res.students);
        setSyncInfo((prev) => ({
          ...prev,
          status: 'saved',
          lastCommitSha: res.commitSha,
          lastCommitMessage: res.commitMessage,
          lastSyncedAt: new Date().toISOString(),
        }));
      });
    },
    [executeProtectedMutation]
  );

  const saveUpdatedStudent = useCallback(
    async (input: StudentValidationInput & { id: string }) => {
      await executeProtectedMutation('update student profile', 'member', async (t) => {
        const res = await updateStudent(t, input);
        setStudents(res.students);
        setSyncInfo((prev) => ({
          ...prev,
          status: 'saved',
          lastCommitSha: res.commitSha,
          lastCommitMessage: res.commitMessage,
          lastSyncedAt: new Date().toISOString(),
        }));
      });
    },
    [executeProtectedMutation]
  );

  const removeStudent = useCallback(
    async (studentId: string) => {
      await executeProtectedMutation('delete student', 'admin', async (t) => {
        const res = await deleteStudent(t, studentId);
        setStudents(res.students);
        setSyncInfo((prev) => ({
          ...prev,
          status: 'saved',
          lastCommitSha: res.commitSha,
          lastCommitMessage: res.commitMessage,
          lastSyncedAt: new Date().toISOString(),
        }));
      });
    },
    [executeProtectedMutation]
  );

  const saveNewSession = useCallback(
    async (input: SessionInputPayload) => {
      await executeProtectedMutation('save fasting session', 'member', async (t) => {
        const res = await addFastingSession(t, input);
        setSessions(res.sessions);
        setSyncInfo((prev) => ({
          ...prev,
          status: 'saved',
          lastCommitSha: res.commitSha,
          lastCommitMessage: res.commitMessage,
          lastSyncedAt: new Date().toISOString(),
        }));
      });
    },
    [executeProtectedMutation]
  );

  const saveUpdatedSession = useCallback(
    async (input: SessionInputPayload) => {
      await executeProtectedMutation('update fasting session', 'member', async (t) => {
        const res = await updateFastingSession(t, input);
        setSessions(res.sessions);
        setSyncInfo((prev) => ({
          ...prev,
          status: 'saved',
          lastCommitSha: res.commitSha,
          lastCommitMessage: res.commitMessage,
          lastSyncedAt: new Date().toISOString(),
        }));
      });
    },
    [executeProtectedMutation]
  );

  const removeSession = useCallback(
    async (sessionId: string) => {
      await executeProtectedMutation('delete fasting session', 'member', async (t) => {
        const res = await deleteFastingSession(t, sessionId);
        setSessions(res.sessions);
        setSyncInfo((prev) => ({
          ...prev,
          status: 'saved',
          lastCommitSha: res.commitSha,
          lastCommitMessage: res.commitMessage,
          lastSyncedAt: new Date().toISOString(),
        }));
      });
    },
    [executeProtectedMutation]
  );

  const saveSettings = useCallback(
    async (nextSettings: AppSettings) => {
      await executeProtectedMutation('update club settings', 'admin', async (t) => {
        const res = await updateAppSettings(t, nextSettings);
        setSettings(res.settings);
        setSyncInfo((prev) => ({
          ...prev,
          status: 'saved',
          lastCommitSha: res.commitSha,
          lastCommitMessage: res.commitMessage,
          lastSyncedAt: new Date().toISOString(),
        }));
      });
    },
    [executeProtectedMutation]
  );

  return (
    <ClubContext.Provider
      value={{
        students,
        sessions,
        settings,
        loadingInitial,
        syncInfo,
        repoInfo,
        hasUnsavedChanges,
        setUnsavedSource,
        authRole,
        authMode,
        separateAdminCode,
        authModalOpen,
        authModalReason,
        openAuthModal,
        closeAuthModal,
        unlockWithCode,
        claimInitialCode,
        lockSession,
        refreshData,
        activateSandbox,
        deactivateSandbox,
        retryLastFailedMutation,
        hasFailedMutation,
        saveNewStudent,
        saveUpdatedStudent,
        removeStudent,
        saveNewSession,
        saveUpdatedSession,
        removeSession,
        saveSettings,
      }}
    >
      {children}
    </ClubContext.Provider>
  );
}

export function useClub() {
  const ctx = useContext(ClubContext);
  if (!ctx) throw new Error('useClub must be used inside ClubProvider');
  return ctx;
}
