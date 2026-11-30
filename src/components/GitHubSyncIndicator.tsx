import { useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  GitBranch,
  GitCommitHorizontal,
  RefreshCw,
  RotateCcw,
  Save,
} from 'lucide-react';
import { useClub } from '../context/ClubContext';

export function GitHubSyncIndicator() {
  const {
    syncInfo,
    repoInfo,
    refreshData,
    retryLastFailedMutation,
    hasFailedMutation,
  } = useClub();
  const [detailsOpen, setDetailsOpen] = useState(false);

  const getStatusMeta = () => {
    if (syncInfo.mode === 'sandbox') {
      return {
        label:
          syncInfo.status === 'syncing'
            ? 'Syncing'
            : syncInfo.status === 'unsaved'
            ? 'Unsaved changes'
            : 'Preview Sandbox',
        colorClass:
          syncInfo.status === 'unsaved'
            ? 'text-amber-300'
            : 'text-emerald-300',
        Icon: GitBranch,
      };
    }

    switch (syncInfo.status) {
      case 'syncing':
        return {
          label: 'Syncing',
          colorClass: 'text-emerald-300',
          Icon: RefreshCw,
        };
      case 'saved':
        return {
          label: 'All changes saved',
          colorClass: 'text-emerald-400',
          Icon: CheckCircle2,
        };
      case 'unsaved':
        return {
          label: 'Unsaved changes',
          colorClass: 'text-amber-300',
          Icon: Save,
        };
      case 'failed':
        return {
          label: 'Connection failed',
          colorClass: 'text-rose-400',
          Icon: AlertTriangle,
        };
      case 'connected':
      default:
        return {
          label: 'Connected to GitHub',
          colorClass: 'text-emerald-400',
          Icon: GitBranch,
        };
    }
  };

  const { label, colorClass, Icon } = getStatusMeta();

  const lastSyncedFormatted = syncInfo.lastSyncedAt
    ? new Date(syncInfo.lastSyncedAt).toLocaleTimeString([], {
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
      })
    : 'Never';

  return (
    <div className="relative flex items-center gap-2">
      <button
        type="button"
        onClick={() => setDetailsOpen((v) => !v)}
        aria-expanded={detailsOpen}
        aria-label={`GitHub synchronization status: ${label}`}
        className="flex items-center gap-2 px-3 py-1.5 rounded-lg border border-[#222E27] bg-[#111714] hover:bg-[#161E1A] transition-colors text-xs whitespace-nowrap shrink-0"
      >
        <Icon
          className={`w-3.5 h-3.5 ${colorClass} ${
            syncInfo.status === 'syncing' ? 'animate-spin' : ''
          }`}
        />
        <span className={`font-medium ${colorClass}`}>{label}</span>
        {syncInfo.lastSyncedAt && (
          <span className="hidden xl:inline text-[#7D8F84] font-mono tabular-nums">
            · {lastSyncedFormatted}
          </span>
        )}
      </button>

      {hasFailedMutation && (
        <button
          type="button"
          onClick={() => void retryLastFailedMutation()}
          className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-rose-500/40 bg-rose-950/40 text-rose-200 hover:bg-rose-900/50 transition-colors text-xs font-medium whitespace-nowrap shrink-0"
        >
          <RotateCcw className="w-3.5 h-3.5" />
          <span>Retry</span>
        </button>
      )}

      <button
        type="button"
        onClick={() => void refreshData()}
        disabled={syncInfo.status === 'syncing'}
        aria-label="Manual refresh from GitHub"
        title="Refresh data from GitHub"
        className="p-2 rounded-lg border border-[#222E27] bg-[#111714] text-[#9EB0A5] hover:text-emerald-300 hover:bg-[#161E1A] disabled:opacity-50 transition-colors shrink-0"
      >
        <RefreshCw
          className={`w-3.5 h-3.5 ${
            syncInfo.status === 'syncing' ? 'animate-spin' : ''
          }`}
        />
      </button>

      {detailsOpen && (
        <div
          role="region"
          aria-label="Synchronization details"
          className="absolute right-0 top-full mt-2 w-80 rounded-xl border border-[#24322A] bg-[#111714] p-4 shadow-2xl z-50 text-xs space-y-3"
        >
          <div className="flex items-center justify-between border-b border-[#1E2A23] pb-2">
            <span className="font-semibold text-[#E8EFEA]">
              Repository Sync Status
            </span>
            <span className={`font-medium ${colorClass}`}>{label}</span>
          </div>

          <dl className="space-y-2 text-[#9EB0A5]">
            <div className="flex justify-between gap-3">
              <dt className="text-[#7D8F84]">Mode</dt>
              <dd className="font-mono text-[#E8EFEA]">
                {syncInfo.mode === 'github'
                  ? 'GitHub REST API'
                  : syncInfo.mode === 'sandbox'
                  ? 'In-Memory Preview'
                  : 'Not Configured'}
              </dd>
            </div>
            {repoInfo.repo && (
              <div className="flex justify-between gap-3">
                <dt className="text-[#7D8F84]">Repository</dt>
                <dd className="font-mono text-[#E8EFEA] truncate max-w-[170px]">
                  {repoInfo.repo} ({repoInfo.branch || 'main'})
                </dd>
              </div>
            )}
            <div className="flex justify-between gap-3">
              <dt className="text-[#7D8F84]">Last Sync</dt>
              <dd className="font-mono tabular-nums text-[#E8EFEA]">
                {lastSyncedFormatted}
              </dd>
            </div>
            {syncInfo.lastCommitSha && (
              <div className="space-y-1 pt-1 border-t border-[#1E2A23]">
                <dt className="text-[#7D8F84] flex items-center gap-1.5">
                  <GitCommitHorizontal className="w-3.5 h-3.5 text-emerald-400" />
                  <span>Latest Commit</span>
                </dt>
                <dd className="font-mono text-[11px] text-emerald-300 break-all">
                  {syncInfo.lastCommitSha.slice(0, 10)}
                  {syncInfo.lastCommitMessage
                    ? ` · ${syncInfo.lastCommitMessage}`
                    : ''}
                </dd>
              </div>
            )}
          </dl>

          {syncInfo.errorMessage && (
            <div className="rounded-lg border border-rose-500/30 bg-rose-950/30 p-2.5 text-rose-200 leading-relaxed">
              {syncInfo.errorMessage}
            </div>
          )}

          {syncInfo.status === 'unsaved' && (
            <div className="rounded-lg border border-amber-500/30 bg-amber-950/30 p-2.5 text-amber-200 leading-relaxed">
              Unsaved edits are held in memory only and will not persist across a
              page reload until committed.
            </div>
          )}
        </div>
      )}
    </div>
  );
}
