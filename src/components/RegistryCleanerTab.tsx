import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  DatabaseZap,
  Eye,
  EyeOff,
  FileCheck2,
  FolderSearch,
  Info,
  Loader2,
  RotateCcw,
  Search,
  ShieldCheck,
  Sparkles,
  Trash2,
} from 'lucide-react';
import {
  buildRegistryDryRunDiffs,
  calculateRegistrySummary,
  filterRegistryIssues,
} from '../core/registry';
import type {
  BackupEntry,
  DryRunDiffItem,
  RegistryCleanResult,
  RegistryIssue,
  RegistryIssueCategory,
} from '../core/types';
import { isNativeElectron } from '../services/desktopBridge';

interface RegistryCleanerTabProps {
  issues: RegistryIssue[];
  ignoredRegistryKeys: string[];
  backupRegistryOnChange: boolean;
  lastRegistryBackup: BackupEntry | null;
  onToggleIssue: (id: string) => void;
  onIgnoreIssue: (issue: RegistryIssue) => void;
  onUnignoreKey: (signature: string) => void;
  onClearIgnoredKeys: () => void;
  onSelectSafeDefaults: () => void;
  onSelectAll: (selected: boolean) => void;
  onScanRegistry: () => Promise<number>;
  onCleanSelected: () => Promise<RegistryCleanResult>;
  onUndoLastClean: (backupId: string) => Promise<boolean>;
  onOpenDryRunPreview: (
    title: string,
    subtitle: string,
    diffs: DryRunDiffItem[],
    onConfirm: () => void
  ) => void;
}

const CATEGORIES: Array<'all' | RegistryIssueCategory> = [
  'all',
  'App Cache',
  'Startup Entries',
  'Software Paths',
  'Shared DLLs',
  'File Associations',
  'COM & Extensions',
  'MRU & History',
];

export const RegistryCleanerTab: React.FC<RegistryCleanerTabProps> = ({
  issues,
  ignoredRegistryKeys,
  backupRegistryOnChange,
  lastRegistryBackup,
  onToggleIssue,
  onIgnoreIssue,
  onUnignoreKey,
  onClearIgnoredKeys,
  onSelectSafeDefaults,
  onSelectAll,
  onScanRegistry,
  onCleanSelected,
  onUndoLastClean,
  onOpenDryRunPreview,
}) => {
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<'all' | RegistryIssueCategory>('all');
  const [isScanning, setIsScanning] = useState(false);
  const [isCleaning, setIsCleaning] = useState(false);
  const [isRestoring, setIsRestoring] = useState(false);
  const [showIgnoredPanel, setShowIgnoredPanel] = useState(false);
  const [progressInfo, setProgressInfo] = useState<{ percent: number; message: string } | null>(null);
  const [lastScanMessage, setLastScanMessage] = useState<string | null>(null);
  const [lastCleanResult, setLastCleanResult] = useState<RegistryCleanResult | null>(null);

  const isNative = isNativeElectron();
  const summary = useMemo(() => calculateRegistrySummary(issues), [issues]);
  const filtered = useMemo(
    () => filterRegistryIssues(issues, query, category),
    [issues, query, category]
  );

  useEffect(() => {
    const unsub = window.rjspDesktop?.system.onOperationProgress?.((ev) => {
      if (ev.operation === 'registry-scan' || ev.operation === 'registry-clean') {
        setProgressInfo({ percent: ev.percent, message: ev.message });
      }
    });
    return () => unsub?.();
  }, []);

  const handleScan = async () => {
    if (isScanning || isCleaning) return;
    setIsScanning(true);
    setLastCleanResult(null);
    setProgressInfo({ percent: 10, message: 'Inspecting Windows Registry hives...' });
    try {
      const count = await onScanRegistry();
      setLastScanMessage(
        isNative
          ? `Live Windows Registry scan complete: found ${count} stale/orphaned item(s).`
          : `Preview registry scan refreshed (${count} sample item(s)).`
      );
    } finally {
      setIsScanning(false);
      setProgressInfo(null);
    }
  };

  const handleClean = async () => {
    if (isCleaning || isScanning || summary.selectedCount === 0) return;
    setIsCleaning(true);
    setProgressInfo({ percent: 25, message: 'Backing up selected keys & verifying removal...' });
    try {
      const result = await onCleanSelected();
      setLastCleanResult(result);
    } finally {
      setIsCleaning(false);
      setProgressInfo(null);
    }
  };

  const handleUndoLast = async () => {
    if (!lastRegistryBackup || lastRegistryBackup.restored || isRestoring) return;
    setIsRestoring(true);
    try {
      const ok = await onUndoLastClean(lastRegistryBackup.id);
      setLastCleanResult(null);
      setLastScanMessage(
        ok
          ? `Restored .reg rollback backup (${lastRegistryBackup.title}) and rescanned registry.`
          : 'Could not import the .reg backup file automatically (Administrator privileges may be required).'
      );
    } finally {
      setIsRestoring(false);
    }
  };

  const handleDryRun = () => {
    const diffs = buildRegistryDryRunDiffs(issues);
    onOpenDryRunPreview(
      'Registry Cleaner Dry-Run Diff',
      backupRegistryOnChange
        ? 'All selected entries will be exported to a .reg backup file before deletion and verified afterward.'
        : 'Preview exact HKCU/HKLM registry keys and values queued for removal.',
      diffs,
      () => {
        void handleClean();
      }
    );
  };

  return (
    <div className="space-y-5">
      {/* Mode Notice */}
      {!isNative ? (
        <div className="flex items-start gap-2.5 rounded-xl border border-[#3C3524] bg-[#211D15] px-4 py-3 text-xs text-[#FDE68A]">
          <Info className="mt-0.5 h-4 w-4 shrink-0 text-[#FBBF24]" aria-hidden="true" />
          <div className="leading-relaxed">
            <span className="font-semibold">Browser Preview Mode:</span> Browsers cannot access the
            Windows Registry directly. Sample entries below demonstrate the scanner workflow; real
            live <span className="font-mono">HKCU/HKLM</span> scanning,{' '}
            <span className="font-mono">.reg</span> backup export, and verified registry deletion
            run in the native Windows desktop app.
          </div>
        </div>
      ) : (
        <div className="flex items-start gap-2.5 rounded-xl border border-[#2A3B34] bg-[#17211D] px-4 py-3 text-xs text-[#A7F3D0]">
          <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-[#34D399]" aria-hidden="true" />
          <div className="leading-relaxed">
            <span className="font-semibold">Live Windows Registry Mode:</span> Every scan inspects
            your real <span className="font-mono">HKCU</span> &amp;{' '}
            <span className="font-mono">HKLM</span> hives (MuiCache, AppCompat, Startup/StartupApproved,
            App Paths, SharedDLLs, Open-With, COM CLSID). Cleaned items are backed up to{' '}
            <span className="font-mono">.reg</span> files for one-click undo and re-verified on
            disk.
          </div>
        </div>
      )}

      {/* Header & Summary Card */}
      <section className="rounded-xl border border-[#2E3138] bg-[#1C1E22] p-5">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <DatabaseZap className="h-4.5 w-4.5 text-[var(--accent-text)]" aria-hidden="true" />
              <h1 className="text-base font-semibold text-[#F3F4F6]">
                Windows Registry Cleaner
              </h1>
              <span className="rounded border border-[#323640] bg-[#15171B] px-2 py-0.5 font-mono text-[10px] text-[#9BA1AE]">
                {backupRegistryOnChange ? 'Auto .REG Backup ON' : 'Backup OFF'}
              </span>
            </div>
            <p className="text-xs text-[#9BA1AE]">
              Detects broken startup entries, orphaned StartupApproved flags, stale MuiCache, dead
              App Paths, missing SharedDLLs, and orphaned per-user COM extensions.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {lastRegistryBackup && !lastRegistryBackup.restored && (
              <button
                type="button"
                onClick={() => void handleUndoLast()}
                disabled={isRestoring || isScanning || isCleaning}
                className="btn-press inline-flex h-9 items-center gap-1.5 rounded-lg border border-[#343842] bg-[#202227] px-3 text-xs font-medium text-[#D1D5DB] hover:bg-[#292C34] disabled:opacity-45"
              >
                {isRestoring ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin text-[var(--accent-text)]" aria-hidden="true" />
                ) : (
                  <RotateCcw className="h-3.5 w-3.5 text-[#34D399]" aria-hidden="true" />
                )}
                <span>{isRestoring ? 'Restoring...' : 'Undo Last Clean'}</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => void handleScan()}
              disabled={isScanning || isCleaning}
              className="btn-press inline-flex h-9 items-center gap-2 rounded-lg border border-[#343842] bg-[#252830] px-3.5 text-xs font-medium text-[#E5E7EB] hover:bg-[#2E323B] disabled:opacity-50"
            >
              {isScanning ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin text-[var(--accent-text)]" aria-hidden="true" />
              ) : (
                <FolderSearch className="h-3.5 w-3.5 text-[var(--accent-text)]" aria-hidden="true" />
              )}
              <span>{isScanning ? 'Scanning Registry...' : 'Scan Registry'}</span>
            </button>

            <button
              type="button"
              onClick={handleDryRun}
              disabled={summary.selectedCount === 0 || isCleaning || isScanning}
              className="btn-press inline-flex h-9 items-center gap-1.5 rounded-lg border border-[#343842] bg-[#202227] px-3 text-xs font-medium text-[#D1D5DB] hover:bg-[#292C34] disabled:opacity-45"
            >
              <Eye className="h-3.5 w-3.5 text-[#9BA1AE]" aria-hidden="true" />
              <span>Preview Diff</span>
            </button>

            <button
              type="button"
              onClick={() => void handleClean()}
              disabled={summary.selectedCount === 0 || isCleaning || isScanning}
              className="btn-press inline-flex h-9 items-center gap-2 rounded-lg bg-[var(--accent-primary)] px-4 text-xs font-semibold text-white hover:bg-[var(--accent-hover)] disabled:opacity-45"
            >
              {isCleaning ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
              ) : (
                <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
              )}
              <span>
                {isCleaning
                  ? 'Cleaning & Verifying...'
                  : `Clean Selected (${summary.selectedCount})`}
              </span>
            </button>
          </div>
        </div>

        {(isScanning || isCleaning) && progressInfo && (
          <div className="mt-4 space-y-1.5 border-t border-[#2A2D34] pt-3" aria-live="polite">
            <div className="flex items-center justify-between text-xs text-[#9BA1AE]">
              <span>{progressInfo.message}</span>
              <span className="font-mono tabular-nums text-[#F3F4F6]">{progressInfo.percent}%</span>
            </div>
            <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#141619]">
              <div
                className="h-full rounded-full bg-[var(--accent-primary)] transition-[width] duration-150 ease-out"
                style={{ width: `${progressInfo.percent}%` }}
              />
            </div>
          </div>
        )}

        {/* Summary KPIs */}
        <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
          <div className="rounded-lg border border-[#2A2D34] bg-[#16171A] px-3.5 py-2.5">
            <div className="text-[11px] text-[#888E9B]">Detected Issues</div>
            <div className="mt-0.5 font-mono text-lg font-semibold tabular-nums text-[#F3F4F6]">
              {summary.total}
            </div>
          </div>
          <div className="rounded-lg border border-[#2A2D34] bg-[#16171A] px-3.5 py-2.5">
            <div className="text-[11px] text-[#888E9B]">Queued to Clean</div>
            <div className="mt-0.5 font-mono text-lg font-semibold tabular-nums text-[var(--accent-text)]">
              {summary.selectedCount}
            </div>
          </div>
          <div className="rounded-lg border border-[#2A2D34] bg-[#16171A] px-3.5 py-2.5">
            <div className="text-[11px] text-[#888E9B]">Safe Entries</div>
            <div className="mt-0.5 font-mono text-lg font-semibold tabular-nums text-[#34D399]">
              {summary.safeCount}
            </div>
          </div>
          <div className="rounded-lg border border-[#2A2D34] bg-[#16171A] px-3.5 py-2.5">
            <div className="text-[11px] text-[#888E9B]">Blocked / Failed</div>
            <div
              className={`mt-0.5 font-mono text-lg font-semibold tabular-nums ${
                summary.failedCount > 0 ? 'text-[#F87171]' : 'text-[#9BA1AE]'
              }`}
            >
              {summary.failedCount}
            </div>
          </div>
        </div>

        {/* Verified Status Feedback */}
        {lastScanMessage && (
          <div
            aria-live="polite"
            className="mt-3 flex items-center gap-2 rounded-lg border border-[#2E3440] bg-[#17191E] px-3.5 py-2 text-xs text-[#D1D5DB]"
          >
            <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-[var(--accent-text)]" aria-hidden="true" />
            <span>{lastScanMessage}</span>
          </div>
        )}

        {lastCleanResult && (
          <div
            aria-live="polite"
            className={`mt-3 space-y-1.5 rounded-lg border px-3.5 py-2.5 text-xs ${
              lastCleanResult.failed.length > 0
                ? 'border-[#543E27] bg-[#241D15] text-[#FDE68A]'
                : 'border-[#2B3D35] bg-[#17231E] text-[#A7F3D0]'
            }`}
          >
            <div className="flex flex-wrap items-center gap-2 font-medium">
              {lastCleanResult.failed.length > 0 ? (
                <AlertTriangle className="h-4 w-4 shrink-0 text-[#FBBF24]" aria-hidden="true" />
              ) : (
                <FileCheck2 className="h-4 w-4 shrink-0 text-[#34D399]" aria-hidden="true" />
              )}
              <span>
                {lastCleanResult.mode === 'native'
                  ? `Verified ${lastCleanResult.cleanedIds.length} registry entry/entries removed`
                  : `Preview simulation: cleared ${lastCleanResult.cleanedIds.length} sample entry/entries (no Windows Registry touched)`}
                {lastCleanResult.failed.length > 0
                  ? ` · ${lastCleanResult.failed.length} failed (see per-item details below)`
                  : '.'}
              </span>
            </div>
            {lastCleanResult.failed.length > 0 && (
              <div className="font-mono text-[11px] text-[#FCA5A5] break-all">
                Reason: {lastCleanResult.failed[0].error}
              </div>
            )}
            {lastCleanResult.backupPath && (
              <div className="font-mono text-[11px] text-[#9BA1AE] break-all">
                Rollback .REG Backup: {lastCleanResult.backupPath}
              </div>
            )}
          </div>
        )}
      </section>

      {/* Filter & Bulk Selection Toolbar */}
      <section className="rounded-xl border border-[#2E3138] bg-[#1C1E22] overflow-hidden">
        <div className="space-y-3 border-b border-[#2A2D34] bg-[#181A1E] p-4">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="relative flex-1 max-w-md">
              <Search
                className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-[#6E7480]"
                aria-hidden="true"
              />
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Filter by key path, value name, or missing file..."
                aria-label="Filter registry issues"
                className="h-8 w-full rounded-lg border border-[#2F333C] bg-[#141619] pr-3 pl-9 text-xs text-[#F3F4F6] placeholder-[#6E7480] focus:border-[var(--accent-primary)] focus:outline-none"
              />
            </div>

            <div className="flex flex-wrap items-center gap-2 text-[11px]">
              {ignoredRegistryKeys.length > 0 && (
                <button
                  type="button"
                  aria-expanded={showIgnoredPanel}
                  onClick={() => setShowIgnoredPanel((v) => !v)}
                  className="btn-press inline-flex items-center gap-1.5 rounded-md border border-[#4D3B1E] bg-[#261F13] px-2.5 py-1.5 font-medium text-[#FBBF24] hover:opacity-90"
                >
                  <EyeOff className="h-3 w-3" aria-hidden="true" />
                  <span>Ignored Rules ({ignoredRegistryKeys.length})</span>
                </button>
              )}
              <button
                type="button"
                onClick={onSelectSafeDefaults}
                className="btn-press rounded-md border border-[#323640] bg-[#22252C] px-2.5 py-1.5 font-medium text-[#D1D5DB] hover:bg-[#2A2E37]"
              >
                Select Safe Defaults
              </button>
              <button
                type="button"
                onClick={() => onSelectAll(true)}
                className="btn-press rounded-md border border-[#323640] bg-[#22252C] px-2.5 py-1.5 font-medium text-[#D1D5DB] hover:bg-[#2A2E37]"
              >
                Select All
              </button>
              <button
                type="button"
                onClick={() => onSelectAll(false)}
                className="btn-press rounded-md border border-[#323640] bg-[#22252C] px-2.5 py-1.5 font-medium text-[#9BA1AE] hover:bg-[#2A2E37]"
              >
                Clear
              </button>
            </div>
          </div>

          {showIgnoredPanel && ignoredRegistryKeys.length > 0 && (
            <div className="space-y-2 rounded-lg border border-[#3C3524] bg-[#211D15] p-3 text-xs">
              <div className="flex items-center justify-between gap-2">
                <span className="font-semibold text-[#FDE68A]">
                  Whitelisted Registry Rules ({ignoredRegistryKeys.length}) — skipped on all scans
                </span>
                <button
                  type="button"
                  onClick={() => {
                    onClearIgnoredKeys();
                    setShowIgnoredPanel(false);
                  }}
                  className="font-medium text-[#FCA5A5] hover:underline"
                >
                  Clear All
                </button>
              </div>
              <div className="max-h-36 space-y-1 overflow-y-auto pr-1">
                {ignoredRegistryKeys.map((sig) => (
                  <div
                    key={sig}
                    className="flex items-center justify-between gap-2 rounded border border-[#2F333C] bg-[#141619] px-2.5 py-1.5"
                  >
                    <span className="truncate font-mono text-[11px] text-[#D1D5DB]">{sig}</span>
                    <button
                      type="button"
                      onClick={() => onUnignoreKey(sig)}
                      aria-label={`Remove whitelist rule ${sig}`}
                      className="inline-flex shrink-0 items-center gap-1 text-[11px] text-[#9BA1AE] hover:text-[#FCA5A5]"
                    >
                      <Trash2 className="h-3 w-3" aria-hidden="true" />
                      <span>Un-ignore</span>
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="no-scrollbar flex items-center gap-1.5 overflow-x-auto pb-0.5">
            {CATEGORIES.map((cat) => {
              const active = category === cat;
              const count =
                cat === 'all'
                  ? issues.length
                  : issues.filter((i) => i.category === cat).length;
              return (
                <button
                  key={cat}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setCategory(cat)}
                  className={`btn-press shrink-0 rounded-md border px-2.5 py-1 text-[11px] font-medium whitespace-nowrap ${
                    active
                      ? 'border-[var(--accent-primary)] bg-[#252A34] text-white'
                      : 'border-[#2E3138] bg-[#16171A] text-[#888E9B] hover:text-[#D1D5DB]'
                  }`}
                >
                  {cat === 'all' ? 'All Categories' : cat}{' '}
                  <span className="ml-1 font-mono text-[10px] opacity-75">{count}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Registry Entries List */}
        {filtered.length === 0 ? (
          <div className="flex flex-col items-center justify-center px-6 py-12 text-center">
            <ShieldCheck className="h-8 w-8 text-[#34D399]" aria-hidden="true" />
            <div className="mt-2.5 text-sm font-medium text-[#E5E7EB]">
              {issues.length === 0
                ? 'No stale registry issues detected'
                : 'No entries match your active filter'}
            </div>
            <p className="mt-1 max-w-md text-xs text-[#888E9B]">
              {issues.length === 0
                ? 'Your scanned Windows Registry hives are clean. Run Scan Registry anytime after uninstalling software.'
                : 'Clear the search filter or switch to All Categories.'}
            </p>
          </div>
        ) : (
          <div className="divide-y divide-[#262930]">
            {filtered.map((item) => (
              <div
                key={item.id}
                className="flex items-start justify-between gap-3 px-4 py-3.5 hover:bg-[#22252B]"
              >
                <label className="flex min-w-0 flex-1 cursor-pointer items-start gap-3">
                  <input
                    type="checkbox"
                    checked={item.selected}
                    onChange={() => onToggleIssue(item.id)}
                    className="mt-1 h-4 w-4 shrink-0 rounded border-[#3A3F4B] bg-[#141619] accent-[var(--accent-primary)]"
                  />

                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-xs font-semibold text-[#F3F4F6]">{item.title}</span>
                      <span className="rounded border border-[#323640] bg-[#15171B] px-1.5 py-0.5 font-mono text-[10px] text-[#9BA1AE]">
                        {item.hive} · {item.kind === 'key' ? 'Key' : 'Value'}
                      </span>
                      <span className="rounded border border-[#2F343E] bg-[#181B21] px-1.5 py-0.5 text-[10px] text-[#9BA1AE]">
                        {item.category}
                      </span>
                      <span
                        className={`rounded px-1.5 py-0.5 text-[10px] font-medium ${
                          item.risk === 'Safe'
                            ? 'bg-[#162922] text-[#34D399]'
                            : 'bg-[#2B2416] text-[#FBBF24]'
                        }`}
                      >
                        {item.risk}
                      </span>
                    </div>

                    <p className="text-xs text-[#9BA1AE]">{item.detail}</p>

                    <div className="space-y-0.5 font-mono text-[11px] text-[#7C8290] break-all">
                      <div>
                        Key: {item.hive}\{item.registryPath}
                        {item.valueName ? ` [${item.valueName}]` : ''}
                      </div>
                      {item.targetPath && (
                        <div className="text-[#8E96A6]">Missing Target: {item.targetPath}</div>
                      )}
                    </div>

                    {item.lastError && (
                      <div className="mt-1 flex items-center gap-1.5 rounded border border-[#542D30] bg-[#2A191B] px-2.5 py-1 text-[11px] text-[#FCA5A5]">
                        <AlertTriangle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                        <span>{item.lastError}</span>
                      </div>
                    )}
                  </div>
                </label>

                <button
                  type="button"
                  onClick={() => onIgnoreIssue(item)}
                  title="Whitelist and ignore this registry entry in future scans"
                  className="btn-press inline-flex h-7 shrink-0 items-center gap-1 rounded-md border border-[#2E3138] bg-[#181A1E] px-2 text-[11px] font-medium text-[#888E9B] hover:border-[#3B3F4A] hover:text-[#D1D5DB]"
                >
                  <EyeOff className="h-3 w-3" aria-hidden="true" />
                  <span>Ignore</span>
                </button>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
};
