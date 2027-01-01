import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Search,
  PackageX,
  FolderOpen,
  Database,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Loader2,
  Radar,
  RefreshCw,
} from 'lucide-react';
import {
  filterPrograms,
  formatBytes,
  getProgramTotalFootprint,
} from '../core/engine';
import type { InstalledProgram, UninstallResult } from '../core/types';

interface ProgramUninstallerTabProps {
  programs: InstalledProgram[];
  deepLeftoverPurge: boolean;
  uninstalledAppsCount: number;
  purgedLeftoversCount: number;
  onUninstallProgram: (programId: string) => Promise<UninstallResult | null>;
  onRefreshPrograms?: () => Promise<void>;
  onScanLeftovers?: (programId: string) => Promise<void>;
}

export const ProgramUninstallerTab: React.FC<ProgramUninstallerTabProps> = ({
  programs,
  deepLeftoverPurge,
  uninstalledAppsCount,
  purgedLeftoversCount,
  onUninstallProgram,
  onRefreshPrograms,
  onScanLeftovers,
}) => {
  const [query, setQuery] = useState('');
  const [expandedId, setExpandedId] = useState<string | null>(programs[0]?.id ?? null);
  const [removingId, setRemovingId] = useState<string | null>(null);
  const [scanningId, setScanningId] = useState<string | null>(null);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [scannedIds, setScannedIds] = useState<Record<string, boolean>>({});
  const [lastResult, setLastResult] = useState<UninstallResult | null>(null);

  const visiblePrograms = useMemo(() => filterPrograms(programs, query), [programs, query]);

  const totalInstalledBytes = useMemo(
    () =>
      programs.reduce((sum, p) => {
        const fp = getProgramTotalFootprint(p);
        return sum + fp.totalBytes;
      }, 0),
    [programs]
  );

  const triggerLeftoverScan = async (programId: string) => {
    if (!onScanLeftovers || scanningId) return;
    setScanningId(programId);
    try {
      await onScanLeftovers(programId);
      setScannedIds((prev) => ({ ...prev, [programId]: true }));
    } finally {
      setScanningId(null);
    }
  };

  const handleToggleExpand = (program: InstalledProgram) => {
    const nextExpanded = expandedId === program.id ? null : program.id;
    setExpandedId(nextExpanded);
    if (
      nextExpanded &&
      onScanLeftovers &&
      program.leftovers.length === 0 &&
      !scannedIds[program.id]
    ) {
      void triggerLeftoverScan(program.id);
    }
  };

  const handleAutomatedRemove = async (programId: string) => {
    if (removingId) return;
    setRemovingId(programId);
    try {
      const result = await onUninstallProgram(programId);
      if (result) {
        setLastResult(result);
        if (result.ok !== false) {
          setExpandedId(null);
        }
      }
    } finally {
      setRemovingId(null);
    }
  };

  return (
    <div
      id="panel-uninstaller"
      role="tabpanel"
      aria-labelledby="tab-uninstaller"
      className="space-y-5"
    >
      <section className="flex flex-col gap-4 rounded-xl border border-[#2E3138] bg-[#202227] p-5 lg:flex-row lg:items-center lg:justify-between">
        <div className="space-y-1">
          <h1 className="text-lg font-semibold text-[#F3F4F6]">
            Program Uninstaller & Leftover Purge
          </h1>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[#9BA1AE] tabular-nums">
            <span>
              Installed tracked:{' '}
              <strong className="font-mono text-[#F3F4F6]">{programs.length}</strong> (
              {formatBytes(totalInstalledBytes)})
            </span>
            <span aria-hidden="true">·</span>
            <span>
              Deep leftover purge:{' '}
              <strong className={deepLeftoverPurge ? 'text-[#34D399]' : 'text-[#FBBF24]'}>
                {deepLeftoverPurge ? 'Automated' : 'Standard only'}
              </strong>
            </span>
            <span aria-hidden="true">·</span>
            <span>
              Removed:{' '}
              <strong className="font-mono text-[#F3F4F6]">{uninstalledAppsCount}</strong> apps ·{' '}
              <strong className="font-mono text-[#F3F4F6]">{purgedLeftoversCount}</strong> traces
            </span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 w-full lg:w-auto shrink-0">
          <div className="relative flex-1 sm:w-64 lg:flex-initial">
            <Search
              className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-[#7C8290]"
              aria-hidden="true"
            />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Filter installed apps..."
              aria-label="Filter installed applications"
              className="h-9 w-full rounded-lg border border-[#2E3138] bg-[#16171A] pl-8 pr-3 text-xs text-[#F3F4F6] placeholder-[#6E7480] focus:border-[var(--accent-primary)] focus:outline-none"
            />
          </div>
          {onRefreshPrograms && (
            <button
              type="button"
              disabled={isRefreshing || removingId !== null}
              onClick={async () => {
                setIsRefreshing(true);
                try {
                  await onRefreshPrograms();
                } finally {
                  setIsRefreshing(false);
                }
              }}
              aria-label="Refresh installed programs list"
              className="btn-press inline-flex h-9 items-center gap-1.5 rounded-lg border border-[#343842] bg-[#262930] px-3 text-xs font-medium text-[#E5E7EB] hover:bg-[#2E323B] disabled:opacity-50 whitespace-nowrap"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${isRefreshing ? 'animate-spin' : ''}`}
                aria-hidden="true"
              />
              <span>Refresh</span>
            </button>
          )}
        </div>
      </section>

      {lastResult && (
        <div
          className={`flex items-center justify-between gap-3 rounded-lg border px-4 py-2.5 text-xs ${
            lastResult.ok === false
              ? 'border-[#523D22] bg-[#271F14] text-[#FDE68A]'
              : 'border-[#2F3B36] bg-[#1C2622] text-[#A7F3D0]'
          }`}
          aria-live="polite"
        >
          <div className="flex flex-wrap items-center gap-2">
            {lastResult.ok === false ? (
              <AlertTriangle className="h-4 w-4 shrink-0 text-[#FBBF24]" aria-hidden="true" />
            ) : (
              <CheckCircle2 className="h-4 w-4 shrink-0 text-[#34D399]" aria-hidden="true" />
            )}
            <span>
              {lastResult.ok === false ? (
                <>
                  Could not uninstall <strong>{lastResult.programName}</strong>:{' '}
                  {lastResult.error || 'Uninstaller returned an error.'}
                </>
              ) : (
                <>
                  Removed <strong>{lastResult.programName}</strong> — reclaimed{' '}
                  <strong>{formatBytes(lastResult.reclaimedBytes)}</strong> and purged{' '}
                  <strong>{lastResult.purgedLeftovers}</strong> leftover files & registry keys
                  {lastResult.restorePointCreated ? ' · Restore Point created' : ''}
                  {lastResult.registryBackupCreated ? ' · .reg backup saved' : ''}.
                </>
              )}
            </span>
          </div>
          <button
            type="button"
            onClick={() => setLastResult(null)}
            className="text-xs opacity-75 hover:opacity-100 shrink-0"
          >
            Dismiss
          </button>
        </div>
      )}

      <div className="divide-y divide-[#262930] overflow-hidden rounded-xl border border-[#2E3138] bg-[#1C1E22]">
        {visiblePrograms.length === 0 ? (
          <div className="px-5 py-10 text-center text-xs text-[#888E9B]">
            {programs.length === 0
              ? 'All tracked applications have been uninstalled cleanly.'
              : 'No applications match your filter.'}
          </div>
        ) : (
          visiblePrograms.map((program) => {
            const fp = getProgramTotalFootprint(program);
            const isExpanded = expandedId === program.id;
            const isRemoving = removingId === program.id;
            const isScanning = scanningId === program.id;

            return (
              <div key={program.id} className="transition-colors hover:bg-[#21242A]">
                <div className="flex flex-col gap-3 px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between">
                  <div className="flex items-start gap-2.5 min-w-0">
                    <button
                      type="button"
                      onClick={() => handleToggleExpand(program)}
                      aria-expanded={isExpanded}
                      aria-label={`Inspect leftover traces for ${program.name}`}
                      className="btn-press mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded text-[#888E9B] hover:bg-[#2B2E36] hover:text-white"
                    >
                      {isExpanded ? (
                        <ChevronDown className="h-4 w-4" aria-hidden="true" />
                      ) : (
                        <ChevronRight className="h-4 w-4" aria-hidden="true" />
                      )}
                    </button>

                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-medium text-[#F3F4F6]">{program.name}</span>
                        <span className="font-mono text-[11px] text-[#7C8290] tabular-nums">
                          v{program.version}
                        </span>
                      </div>
                      <div className="flex flex-wrap items-center gap-2 text-xs text-[#888E9B] tabular-nums">
                        <span>{program.publisher}</span>
                        <span aria-hidden="true">·</span>
                        <span>Installed {program.installDate}</span>
                        <span aria-hidden="true">·</span>
                        <span className={fp.leftoverCount > 0 ? 'text-[#FBBF24]' : 'text-[#888E9B]'}>
                          {fp.leftoverCount > 0
                            ? `${fp.leftoverCount} leftover traces (${formatBytes(fp.leftoverBytes)})`
                            : scannedIds[program.id]
                              ? '0 residual traces'
                              : 'Expand to scan traces'}
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-3 pl-8 sm:justify-end sm:pl-0 shrink-0">
                    {onScanLeftovers && (
                      <button
                        type="button"
                        disabled={isScanning || removingId !== null}
                        onClick={() => {
                          setExpandedId(program.id);
                          void triggerLeftoverScan(program.id);
                        }}
                        className="btn-press inline-flex h-9 items-center gap-1.5 rounded-lg border border-[#323640] bg-[#22252C] px-2.5 text-xs font-medium text-[#D1D5DB] hover:bg-[#2B2F37] disabled:opacity-50 whitespace-nowrap"
                      >
                        {isScanning ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                        ) : (
                          <Radar className="h-3.5 w-3.5 text-[var(--accent-text)]" aria-hidden="true" />
                        )}
                        <span>{isScanning ? 'Scanning...' : 'Scan Leftovers'}</span>
                      </button>
                    )}

                    <div className="text-right font-mono tabular-nums">
                      <div className="text-sm font-semibold text-[#F3F4F6]">
                        {formatBytes(fp.totalBytes)}
                      </div>
                      <div className="text-[11px] text-[#888E9B]">total footprint</div>
                    </div>

                    <button
                      type="button"
                      disabled={removingId !== null}
                      onClick={() => void handleAutomatedRemove(program.id)}
                      aria-label={`Uninstall ${program.name} and purge leftovers`}
                      className="btn-press flex h-9 items-center gap-1.5 rounded-lg border border-[#472B2E] bg-[#2C1E20] px-3.5 text-xs font-semibold text-[#FCA5A5] hover:border-[#7F363B] hover:bg-[#3B2326] hover:text-white disabled:opacity-50 whitespace-nowrap"
                    >
                      {isRemoving ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                      ) : (
                        <PackageX className="h-3.5 w-3.5" aria-hidden="true" />
                      )}
                      <span>{isRemoving ? 'Removing...' : 'Uninstall & Purge'}</span>
                    </button>
                  </div>
                </div>

                {isExpanded && (
                  <div className="border-t border-[#262930] bg-[#181A1E] px-4 py-3 sm:pl-12">
                    <div className="mb-2 text-[11px] font-medium text-[#888E9B]">
                      {isScanning
                        ? 'Scanning Windows AppData, ProgramData, Program Files & Registry for leftover traces...'
                        : 'Detected leftover traces included in automated removal:'}
                    </div>
                    {isScanning ? (
                      <div className="flex items-center gap-2 text-xs text-[#9BA1AE]">
                        <Loader2 className="h-3.5 w-3.5 animate-spin text-[var(--accent-text)]" />
                        <span>Inspecting filesystem & HKCU/HKLM software keys...</span>
                      </div>
                    ) : program.leftovers.length === 0 ? (
                      <div className="text-xs text-[#888E9B]">
                        No residual AppData, ProgramData, or HKCU/HKLM software traces matched for{' '}
                        {program.name}.
                      </div>
                    ) : (
                      <div className="space-y-1.5">
                        {program.leftovers.map((trace) => (
                          <div
                            key={trace.id}
                            className="flex items-center justify-between gap-3 text-xs"
                          >
                            <div className="flex items-center gap-2 min-w-0 text-[#9BA1AE]">
                              {trace.type === 'registry' ? (
                                <Database className="h-3.5 w-3.5 shrink-0 text-[#FBBF24]" aria-hidden="true" />
                              ) : (
                                <FolderOpen
                                  className="h-3.5 w-3.5 shrink-0 text-[var(--accent-text)]"
                                  aria-hidden="true"
                                />
                              )}
                              <span className="truncate font-mono text-[11px]">{trace.path}</span>
                            </div>
                            <span className="font-mono text-[11px] tabular-nums text-[#888E9B] shrink-0">
                              {formatBytes(trace.sizeBytes)}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>
    </div>
  );
};
