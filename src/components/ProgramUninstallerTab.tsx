import React, { useMemo, useState } from 'react';
import {
  PackageX,
  Search,
  Folder,
  Database,
  HardDrive,
  CheckCircle2,
  Loader2,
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
  onUninstallProgram: (programId: string) => UninstallResult | null;
}

export const ProgramUninstallerTab: React.FC<ProgramUninstallerTabProps> = ({
  programs,
  deepLeftoverPurge,
  uninstalledAppsCount,
  purgedLeftoversCount,
  onUninstallProgram,
}) => {
  const [query, setQuery] = useState('');
  const [selectedId, setSelectedId] = useState<string | null>(programs[0]?.id ?? null);
  const [isRemovingId, setIsRemovingId] = useState<string | null>(null);
  const [lastResult, setLastResult] = useState<UninstallResult | null>(null);

  const visiblePrograms = useMemo(() => filterPrograms(programs, query), [programs, query]);

  const activeProgram = useMemo(() => {
    if (visiblePrograms.length === 0) return null;
    return visiblePrograms.find((p) => p.id === selectedId) ?? visiblePrograms[0];
  }, [visiblePrograms, selectedId]);

  const handleUninstall = (programId: string) => {
    setIsRemovingId(programId);
    window.setTimeout(() => {
      const result = onUninstallProgram(programId);
      setIsRemovingId(null);
      if (result) {
        setLastResult(result);
      }
    }, 320);
  };

  return (
    <div
      id="panel-uninstaller"
      role="tabpanel"
      aria-labelledby="tab-uninstaller"
      className="space-y-5"
    >
      {/* Top Header */}
      <section className="flex flex-col gap-4 rounded-xl border border-[#2E3138] bg-[#202227] p-5 lg:flex-row lg:items-center lg:justify-between">
        <div className="space-y-1">
          <h1 className="text-lg font-semibold text-[#F3F4F6]">
            Complete Program Uninstaller
          </h1>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[#9BA1AE] tabular-nums">
            <span>
              <strong className="text-[#F3F4F6]">{programs.length}</strong> installed apps scanned
            </span>
            <span aria-hidden="true">·</span>
            <span>
              Deep leftover purge: <strong className="text-[#34D399]">{deepLeftoverPurge ? 'Automated' : 'Disabled'}</strong>
            </span>
            <span aria-hidden="true">·</span>
            <span>
              Session removed: <strong className="text-[#F3F4F6]">{uninstalledAppsCount}</strong> apps ({purgedLeftoversCount} leftovers purged)
            </span>
          </div>
        </div>

        <div className="relative w-full lg:w-72">
          <Search
            className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-[#7C8290]"
            aria-hidden="true"
          />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search installed programs..."
            aria-label="Search installed programs"
            className="h-9 w-full rounded-lg border border-[#2E3138] bg-[#16171A] pl-8.5 pr-3 text-xs text-[#F3F4F6] placeholder-[#6E7480] focus:border-[var(--accent-primary)] focus:outline-none"
          />
        </div>
      </section>

      {lastResult && (
        <div
          className="flex items-center justify-between gap-3 rounded-lg border border-[#2F3B36] bg-[#1C2622] px-4 py-2.5 text-xs text-[#A7F3D0]"
          aria-live="polite"
        >
          <div className="flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 shrink-0 text-[#34D399]" aria-hidden="true" />
            <span>
              Uninstalled <strong>{lastResult.programName}</strong> and purged{' '}
              <strong>{lastResult.purgedLeftovers}</strong> leftover folders/registry keys (
              {formatBytes(lastResult.reclaimedBytes)} reclaimed).
            </span>
          </div>
          <button
            type="button"
            onClick={() => setLastResult(null)}
            className="text-xs text-[#88A89A] hover:text-white"
          >
            Dismiss
          </button>
        </div>
      )}

      {programs.length === 0 ? (
        <div className="rounded-xl border border-[#2E3138] bg-[#1C1E22] p-10 text-center">
          <CheckCircle2 className="mx-auto h-8 w-8 text-[#34D399]" aria-hidden="true" />
          <h2 className="mt-3 text-sm font-semibold text-[#F3F4F6]">
            All targeted programs completely removed
          </h2>
          <p className="mt-1 text-xs text-[#888E9B]">
            Zero residual folders, AppData caches, or orphaned registry keys remain on disk.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12 lg:items-start">
          {/* Installed Programs List */}
          <div className="overflow-hidden rounded-xl border border-[#2E3138] bg-[#1C1E22] lg:col-span-7">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-[#2A2D34] text-[#888E9B]">
                    <th className="px-4 py-3 font-medium">Application</th>
                    <th className="px-4 py-3 font-medium">Version</th>
                    <th className="px-4 py-3 text-right font-medium">Total Footprint</th>
                    <th className="px-4 py-3 text-right font-medium">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#262930]">
                  {visiblePrograms.length === 0 ? (
                    <tr>
                      <td colSpan={4} className="px-4 py-10 text-center text-xs text-[#888E9B]">
                        No installed applications match "{query}".
                      </td>
                    </tr>
                  ) : (
                    visiblePrograms.map((prog) => {
                      const footprint = getProgramTotalFootprint(prog);
                      const isSelected = activeProgram?.id === prog.id;
                      const isRemoving = isRemovingId === prog.id;
                      return (
                        <tr
                          key={prog.id}
                          className={`transition-colors ${
                            isSelected ? 'bg-[#252931]' : 'hover:bg-[#22252B]'
                          }`}
                        >
                          <td className="px-4 py-3">
                            <button
                              type="button"
                              onClick={() => setSelectedId(prog.id)}
                              className="text-left focus-visible:outline-2 focus-visible:outline-[var(--accent-primary)]"
                            >
                              <div className="font-medium text-[#F3F4F6]">{prog.name}</div>
                              <div className="mt-0.5 text-[11px] text-[#888E9B]">
                                {prog.publisher} · {footprint.leftoverCount} leftover traces
                              </div>
                            </button>
                          </td>

                          <td className="px-4 py-3 font-mono text-[11px] tabular-nums text-[#9BA1AE]">
                            {prog.version}
                          </td>

                          <td className="px-4 py-3 text-right font-mono tabular-nums text-[#E5E7EB] whitespace-nowrap">
                            {formatBytes(footprint.totalBytes)}
                          </td>

                          <td className="px-4 py-3 text-right whitespace-nowrap">
                            <button
                              type="button"
                              disabled={isRemovingId !== null}
                              aria-label={`Uninstall ${prog.name}`}
                              onClick={() => handleUninstall(prog.id)}
                              className="btn-press inline-flex h-7 items-center gap-1.5 rounded-md border border-[#472B2E] bg-[#2C1E20] px-2.5 text-[11px] font-medium text-[#FCA5A5] hover:bg-[#3D2427] hover:text-white disabled:opacity-50"
                            >
                              {isRemoving ? (
                                <Loader2 className="h-3 w-3 animate-spin" aria-hidden="true" />
                              ) : (
                                <PackageX className="h-3 w-3" aria-hidden="true" />
                              )}
                              <span>{isRemoving ? 'Purging...' : 'Uninstall'}</span>
                            </button>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {/* Leftover Inspection & Complete Removal Panel */}
          <aside className="rounded-xl border border-[#2E3138] bg-[#202227] p-5 lg:col-span-5">
            {activeProgram ? (
              (() => {
                const footprint = getProgramTotalFootprint(activeProgram);
                const isRemoving = isRemovingId === activeProgram.id;
                return (
                  <div className="space-y-4">
                    <div>
                      <div className="text-[11px] font-medium text-[#888E9B]">
                        Selected Application
                      </div>
                      <h2 className="mt-0.5 text-base font-semibold text-[#F3F4F6]">
                        {activeProgram.name}
                      </h2>
                      <p className="mt-0.5 text-xs text-[#9BA1AE]">
                        {activeProgram.publisher} · Installed {activeProgram.installDate}
                      </p>
                      <div className="mt-2 font-mono text-[11px] text-[#7C8290] break-all">
                        {activeProgram.installPath}
                      </div>
                    </div>

                    <div className="grid grid-cols-2 divide-x divide-[#2C2F37] rounded-lg border border-[#2C2F37] bg-[#18191D]">
                      <div className="p-3">
                        <div className="text-[11px] text-[#888E9B]">Program Size</div>
                        <div className="mt-0.5 font-mono text-sm font-semibold tabular-nums text-[#F3F4F6]">
                          {formatBytes(activeProgram.installSizeBytes)}
                        </div>
                      </div>
                      <div className="p-3">
                        <div className="text-[11px] text-[#888E9B]">Detected Leftovers</div>
                        <div className="mt-0.5 font-mono text-sm font-semibold tabular-nums text-[#FBBF24]">
                          {formatBytes(footprint.leftoverBytes)}
                        </div>
                      </div>
                    </div>

                    <div className="space-y-2">
                      <div className="text-xs font-semibold text-[#D1D5DB]">
                        Leftover Files & Registry Traces ({activeProgram.leftovers.length})
                      </div>
                      <ul className="divide-y divide-[#282B33] rounded-lg border border-[#2C2F37] bg-[#18191D]">
                        {activeProgram.leftovers.map((trace) => (
                          <li
                            key={trace.id}
                            className="flex items-center justify-between gap-3 px-3 py-2.5 text-[11px]"
                          >
                            <div className="flex items-center gap-2 min-w-0">
                              {trace.type === 'registry' ? (
                                <Database className="h-3.5 w-3.5 shrink-0 text-[#60A5FA]" aria-hidden="true" />
                              ) : trace.type === 'cache' ? (
                                <HardDrive className="h-3.5 w-3.5 shrink-0 text-[#FBBF24]" aria-hidden="true" />
                              ) : (
                                <Folder className="h-3.5 w-3.5 shrink-0 text-[#A1A7B3]" aria-hidden="true" />
                              )}
                              <span className="font-mono text-[#D1D5DB] truncate" title={trace.path}>
                                {trace.path}
                              </span>
                            </div>
                            <span className="font-mono tabular-nums text-[#888E9B] shrink-0">
                              {formatBytes(trace.sizeBytes)}
                            </span>
                          </li>
                        ))}
                      </ul>
                    </div>

                    <button
                      type="button"
                      disabled={isRemovingId !== null}
                      onClick={() => handleUninstall(activeProgram.id)}
                      className="btn-press flex h-10 w-full items-center justify-center gap-2 rounded-lg bg-[#DC2626] px-4 text-xs font-semibold text-white hover:bg-[#B91C1C] disabled:opacity-50"
                    >
                      {isRemoving ? (
                        <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                      ) : (
                        <PackageX className="h-4 w-4" aria-hidden="true" />
                      )}
                      <span>
                        {isRemoving
                          ? 'Uninstalling & Purging...'
                          : `Uninstall & Purge Leftovers (${formatBytes(footprint.totalBytes)})`}
                      </span>
                    </button>
                  </div>
                );
              })()
            ) : (
              <div className="py-8 text-center text-xs text-[#888E9B]">
                Select an application from the list to inspect leftover files and registry entries.
              </div>
            )}
          </aside>
        </div>
      )}
    </div>
  );
};
