import React, { useMemo, useState } from 'react';
import {
  ArrowUpCircle,
  CheckCircle2,
  CheckSquare,
  Download,
  Loader2,
  PackageCheck,
  RefreshCw,
  Search,
  Square,
  Terminal,
} from 'lucide-react';
import type { WingetPackageItem } from '../core/types';

interface WingetManagerTabProps {
  packages: WingetPackageItem[];
  onToggleSelectPackage: (id: string) => void;
  onUpgradeSelected: (targetIds?: string[]) => Promise<string>;
  onInstallPackage: (idOrPackageId: string) => Promise<string>;
  onRefreshWinget: () => Promise<void>;
}

export const WingetManagerTab: React.FC<WingetManagerTabProps> = ({
  packages,
  onToggleSelectPackage,
  onUpgradeSelected,
  onInstallPackage,
  onRefreshWinget,
}) => {
  const [view, setView] = useState<'updates' | 'catalog'>('updates');
  const [query, setQuery] = useState('');
  const [customId, setCustomId] = useState('');
  const [isBusy, setIsBusy] = useState(false);
  const [consoleLog, setConsoleLog] = useState<string | null>(null);

  const updatablePackages = useMemo(
    () => packages.filter((p) => p.installed && p.hasUpdate),
    [packages]
  );
  const selectedCount = useMemo(
    () => updatablePackages.filter((p) => p.selected).length,
    [updatablePackages]
  );
  const catalogPackages = useMemo(
    () =>
      packages.filter((p) => {
        const q = query.trim().toLowerCase();
        if (!q) return true;
        return (
          p.name.toLowerCase().includes(q) ||
          p.packageId.toLowerCase().includes(q) ||
          p.category.toLowerCase().includes(q)
        );
      }),
    [packages, query]
  );

  const filteredUpdates = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return updatablePackages;
    return updatablePackages.filter(
      (p) =>
        p.name.toLowerCase().includes(q) ||
        p.packageId.toLowerCase().includes(q) ||
        p.publisher.toLowerCase().includes(q)
    );
  }, [updatablePackages, query]);

  const handleBulkUpgrade = async () => {
    if (isBusy || selectedCount === 0) return;
    setIsBusy(true);
    setConsoleLog('Running winget upgrade --silent --accept-package-agreements ...');
    const out = await onUpgradeSelected();
    setConsoleLog(out);
    setIsBusy(false);
  };

  const handleSingleUpgrade = async (pkg: WingetPackageItem) => {
    if (isBusy) return;
    setIsBusy(true);
    setConsoleLog(`Upgrading ${pkg.name} (${pkg.packageId})...`);
    const out = await onUpgradeSelected([pkg.id]);
    setConsoleLog(out);
    setIsBusy(false);
  };

  const handleInstall = async (idOrPackageId: string) => {
    const trimmed = idOrPackageId.trim();
    if (!trimmed || isBusy) return;
    setIsBusy(true);
    setConsoleLog(`winget install --id ${trimmed} --exact --silent ...`);
    const out = await onInstallPackage(trimmed);
    setConsoleLog(out);
    setCustomId('');
    setIsBusy(false);
  };

  return (
    <div
      id="panel-winget"
      role="tabpanel"
      aria-labelledby="tab-winget"
      className="space-y-5"
    >
      <section className="flex flex-col gap-4 rounded-xl border border-[#2E3138] bg-[#202227] p-5 lg:flex-row lg:items-center lg:justify-between">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2 text-xs text-[#9BA1AE]">
            <PackageCheck className="h-3.5 w-3.5 text-[var(--accent-text)]" aria-hidden="true" />
            <span>Windows Package Manager (winget)</span>
            <span aria-hidden="true">·</span>
            <span className="tabular-nums">
              <strong className="text-[#F3F4F6]">{updatablePackages.length}</strong> pending update(s)
            </span>
          </div>
          <h1 className="text-lg font-semibold text-[#F3F4F6]">
            Winget Bulk Software Updater & Installer
          </h1>
          <p className="text-xs text-[#9BA1AE]">
            Check installed applications for upstream versions, bulk-upgrade outdated packages silently, or install curated Windows utilities via official Winget manifests.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            disabled={isBusy}
            onClick={async () => {
              setIsBusy(true);
              await onRefreshWinget();
              setIsBusy(false);
              setConsoleLog('Checked Winget repositories for updated package manifests.');
            }}
            className="btn-press inline-flex h-9 items-center gap-1.5 rounded-lg border border-[#343842] bg-[#262930] px-3 text-xs font-medium text-[#E5E7EB] hover:bg-[#2E323B] disabled:opacity-50 whitespace-nowrap"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${isBusy ? 'animate-spin' : ''}`} aria-hidden="true" />
            <span>Check Updates</span>
          </button>

          <button
            type="button"
            disabled={isBusy || selectedCount === 0}
            onClick={handleBulkUpgrade}
            className="btn-press inline-flex h-9 items-center gap-1.5 rounded-lg bg-[var(--accent-primary)] px-4 text-xs font-semibold text-white hover:bg-[var(--accent-hover)] disabled:cursor-not-allowed disabled:opacity-50 whitespace-nowrap"
          >
            {isBusy ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
            ) : (
              <ArrowUpCircle className="h-3.5 w-3.5" aria-hidden="true" />
            )}
            <span>Upgrade Selected ({selectedCount})</span>
          </button>
        </div>
      </section>

      {/* Switcher + Direct Winget ID Installer */}
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-lg border border-[#2E3138] bg-[#1C1E22] p-0.5">
            <button
              type="button"
              onClick={() => setView('updates')}
              className={`btn-press rounded-md px-3 py-1.5 text-xs font-medium ${
                view === 'updates'
                  ? 'bg-[#282B33] text-[#F3F4F6]'
                  : 'text-[#888E9B] hover:text-[#D1D5DB]'
              }`}
            >
              Available Updates ({updatablePackages.length})
            </button>
            <button
              type="button"
              onClick={() => setView('catalog')}
              className={`btn-press rounded-md px-3 py-1.5 text-xs font-medium ${
                view === 'catalog'
                  ? 'bg-[#282B33] text-[#F3F4F6]'
                  : 'text-[#888E9B] hover:text-[#D1D5DB]'
              }`}
            >
              App Catalog ({packages.length})
            </button>
          </div>

          <label className="relative block sm:w-56">
            <Search
              className="pointer-events-none absolute left-2.5 top-2.5 h-3.5 w-3.5 text-[#7C8290]"
              aria-hidden="true"
            />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Filter packages..."
              className="h-8 w-full rounded-lg border border-[#2E3138] bg-[#1C1E22] pl-8 pr-3 text-xs text-[#F3F4F6] placeholder-[#6E7480] focus:border-[var(--accent-primary)] focus:outline-none"
            />
          </label>
        </div>

        <div className="flex items-center gap-2">
          <input
            type="text"
            value={customId}
            onChange={(e) => setCustomId(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') void handleInstall(customId);
            }}
            placeholder="Install by Winget ID (e.g. Mozilla.Firefox)"
            aria-label="Custom Winget package ID"
            className="h-8 w-64 rounded-lg border border-[#2E3138] bg-[#1C1E22] px-3 font-mono text-xs text-[#F3F4F6] placeholder-[#6E7480] focus:border-[var(--accent-primary)] focus:outline-none"
          />
          <button
            type="button"
            disabled={isBusy || customId.trim().length === 0}
            onClick={() => void handleInstall(customId)}
            className="btn-press inline-flex h-8 items-center gap-1.5 rounded-lg border border-[#343842] bg-[#262930] px-3 text-xs font-medium text-[#E5E7EB] hover:bg-[#2E323B] disabled:opacity-50 whitespace-nowrap"
          >
            <Download className="h-3.5 w-3.5 text-[var(--accent-text)]" aria-hidden="true" />
            <span>Install ID</span>
          </button>
        </div>
      </div>

      {view === 'updates' ? (
        <div className="divide-y divide-[#262930] overflow-hidden rounded-xl border border-[#2E3138] bg-[#1C1E22]">
          {filteredUpdates.length === 0 ? (
            <div className="flex items-center gap-2 px-5 py-8 text-xs text-[#34D399]">
              <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>All tracked Winget packages are up to date. Switch to App Catalog to install more utilities.</span>
            </div>
          ) : (
            filteredUpdates.map((pkg) => (
              <div
                key={pkg.id}
                className="flex flex-col gap-3 px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="flex items-start gap-3 min-w-0">
                  <button
                    type="button"
                    role="checkbox"
                    aria-checked={pkg.selected}
                    aria-label={`Select ${pkg.name} for upgrade`}
                    onClick={() => onToggleSelectPackage(pkg.id)}
                    className="mt-0.5 shrink-0 text-[var(--accent-text)]"
                  >
                    {pkg.selected ? (
                      <CheckSquare className="h-4 w-4" aria-hidden="true" />
                    ) : (
                      <Square className="h-4 w-4 text-[#6E7480]" aria-hidden="true" />
                    )}
                  </button>
                  <div className="min-w-0 space-y-0.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-semibold text-[#F3F4F6]">{pkg.name}</span>
                      <span className="rounded bg-[#141619] px-1.5 py-0.5 font-mono text-[10px] text-[#9BA1AE]">
                        {pkg.packageId}
                      </span>
                      <span className="text-[11px] text-[#7C8290]">{pkg.category}</span>
                    </div>
                    <p className="text-xs text-[#888E9B]">{pkg.description}</p>
                  </div>
                </div>

                <div className="flex items-center gap-3 shrink-0">
                  <div className="font-mono text-xs tabular-nums">
                    <span className="text-[#888E9B]">{pkg.installedVersion}</span>
                    <span className="mx-1.5 text-[#6E7480]">→</span>
                    <span className="font-semibold text-[#34D399]">{pkg.availableVersion}</span>
                  </div>
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => void handleSingleUpgrade(pkg)}
                    className="btn-press inline-flex h-8 items-center gap-1.5 rounded-md border border-[#343842] bg-[#262930] px-3 text-xs font-medium text-[#E5E7EB] hover:bg-[#2E323B] disabled:opacity-50"
                  >
                    <ArrowUpCircle className="h-3.5 w-3.5 text-[var(--accent-text)]" aria-hidden="true" />
                    <span>Upgrade</span>
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3">
          {catalogPackages.map((pkg) => (
            <div
              key={pkg.id}
              className="flex flex-col justify-between rounded-xl border border-[#2E3138] bg-[#1C1E22] p-4"
            >
              <div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-semibold text-[#F3F4F6]">{pkg.name}</span>
                  <span className="rounded border border-[#2E3138] bg-[#202227] px-1.5 py-0.5 text-[10px] text-[#9BA1AE]">
                    {pkg.category}
                  </span>
                </div>
                <div className="mt-0.5 font-mono text-[10px] text-[#7C8290]">{pkg.packageId}</div>
                <p className="mt-2 text-xs leading-relaxed text-[#9BA1AE]">{pkg.description}</p>
              </div>

              <div className="mt-4 flex items-center justify-between border-t border-[#282B33] pt-3">
                <span className="font-mono text-[11px] tabular-nums text-[#888E9B]">
                  v{pkg.availableVersion} · {pkg.sizeMb} MB
                </span>
                {pkg.installed ? (
                  pkg.hasUpdate ? (
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => void handleSingleUpgrade(pkg)}
                      className="btn-press inline-flex h-7 items-center gap-1 rounded-md bg-[var(--accent-primary)] px-2.5 text-[11px] font-semibold text-white hover:bg-[var(--accent-hover)]"
                    >
                      <ArrowUpCircle className="h-3 w-3" aria-hidden="true" />
                      <span>Update</span>
                    </button>
                  ) : (
                    <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[#34D399]">
                      <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                      Installed
                    </span>
                  )
                ) : (
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => void handleInstall(pkg.id)}
                    className="btn-press inline-flex h-7 items-center gap-1 rounded-md border border-[#343842] bg-[#262930] px-2.5 text-[11px] font-semibold text-[#E5E7EB] hover:border-[var(--accent-primary)] hover:bg-[var(--accent-primary)] hover:text-white"
                  >
                    <Download className="h-3 w-3" aria-hidden="true" />
                    <span>Install</span>
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {consoleLog && (
        <section
          aria-label="Winget execution log"
          className={`rounded-xl border p-4 ${
            /failed|error|denied|not recognized|cannot find|elevation/i.test(consoleLog)
              ? 'border-[#523D22] bg-[#1F1A14]'
              : 'border-[#2E3138] bg-[#141619]'
          }`}
        >
          <div className="flex items-center justify-between gap-2 text-xs font-semibold text-[#D1D5DB]">
            <div className="flex items-center gap-2">
              <Terminal
                className={`h-3.5 w-3.5 ${
                  /failed|error|denied|not recognized|cannot find|elevation/i.test(consoleLog)
                    ? 'text-[#FBBF24]'
                    : 'text-[var(--accent-text)]'
                }`}
                aria-hidden="true"
              />
              <span>Winget Output</span>
            </div>
            <button
              type="button"
              onClick={() => setConsoleLog(null)}
              className="text-[11px] font-normal text-[#888E9B] hover:text-white"
            >
              Clear
            </button>
          </div>
          <pre
            className={`mt-2 whitespace-pre-wrap font-mono text-[11px] leading-relaxed ${
              /failed|error|denied|not recognized|cannot find|elevation/i.test(consoleLog)
                ? 'text-[#FDE68A]'
                : 'text-[#9BA1AE]'
            }`}
          >
            {consoleLog}
          </pre>
        </section>
      )}
    </div>
  );
};
