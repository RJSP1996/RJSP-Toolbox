import React, { useMemo, useState } from 'react';
import {
  Zap,
  ShieldCheck,
  PackageX,
  CheckCircle2,
  Search,
  Lock,
  Loader2,
} from 'lucide-react';
import { formatBytes } from '../core/engine';
import type {
  AppxPackageItem,
  PowerPlanId,
  PowerPlanOption,
  PrivacyTweak,
} from '../core/types';

interface PrivacyTweaksTabProps {
  powerPlans: PowerPlanOption[];
  privacyTweaks: PrivacyTweak[];
  appxPackages: AppxPackageItem[];
  onSwitchPowerPlan: (planId: PowerPlanId) => void;
  onTogglePrivacyTweak: (tweakId: string) => void;
  onOptimizeRecommendedTweaks: () => { appliedCount: number };
  onRemoveAppxPackage: (appxId: string) => AppxPackageItem | null;
}

export const PrivacyTweaksTab: React.FC<PrivacyTweaksTabProps> = ({
  powerPlans,
  privacyTweaks,
  appxPackages,
  onSwitchPowerPlan,
  onTogglePrivacyTweak,
  onOptimizeRecommendedTweaks,
  onRemoveAppxPackage,
}) => {
  const [appxQuery, setAppxQuery] = useState('');
  const [removingAppxId, setRemovingAppxId] = useState<string | null>(null);
  const [statusBanner, setStatusBanner] = useState<string | null>(null);

  const enabledTweaksCount = useMemo(
    () => privacyTweaks.filter((t) => t.enabled).length,
    [privacyTweaks]
  );

  const filteredAppx = useMemo(() => {
    const q = appxQuery.trim().toLowerCase();
    if (!q) return appxPackages;
    return appxPackages.filter(
      (p) =>
        p.name.toLowerCase().includes(q) ||
        p.packageFullName.toLowerCase().includes(q)
    );
  }, [appxPackages, appxQuery]);

  const handleApplyRecommended = () => {
    const res = onOptimizeRecommendedTweaks();
    if (res.appliedCount > 0) {
      setStatusBanner(
        `Applied ${res.appliedCount} recommended Windows Privacy & Service optimizations with rollback backups.`
      );
    } else {
      setStatusBanner('All recommended privacy and telemetry tweaks are already active.');
    }
  };

  const handleRemoveAppx = (pkg: AppxPackageItem) => {
    if (removingAppxId) return;
    setRemovingAppxId(pkg.id);
    window.setTimeout(() => {
      const removed = onRemoveAppxPackage(pkg.id);
      setRemovingAppxId(null);
      if (removed) {
        setStatusBanner(
          `Removed Appx package ${removed.name} and reclaimed ${formatBytes(removed.sizeBytes)}.`
        );
      }
    }, 260);
  };

  return (
    <div
      id="panel-privacy"
      role="tabpanel"
      aria-labelledby="tab-privacy"
      className="space-y-6"
    >
      {/* Header Summary */}
      <section className="flex flex-col gap-4 rounded-xl border border-[#2E3138] bg-[#202227] p-5 lg:flex-row lg:items-center lg:justify-between">
        <div className="space-y-1">
          <h1 className="text-lg font-semibold text-[#F3F4F6]">
            Windows Power Plans, Privacy &amp; Appx Bloatware
          </h1>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[#9BA1AE] tabular-nums">
            <span>
              Privacy hardening:{' '}
              <strong className="font-mono text-[#34D399]">
                {enabledTweaksCount} / {privacyTweaks.length} active
              </strong>
            </span>
            <span aria-hidden="true">·</span>
            <span>
              Tracked Appx packages:{' '}
              <strong className="font-mono text-[#F3F4F6]">{appxPackages.length}</strong>
            </span>
          </div>
        </div>

        <button
          type="button"
          onClick={handleApplyRecommended}
          className="btn-press flex h-10 items-center gap-2 rounded-lg bg-[var(--accent-primary)] px-4 text-xs font-semibold text-white hover:bg-[var(--accent-hover)] whitespace-nowrap shrink-0"
        >
          <ShieldCheck className="h-4 w-4" aria-hidden="true" />
          <span>Apply Recommended Privacy Tweaks</span>
        </button>
      </section>

      {statusBanner && (
        <div
          className="flex items-center justify-between gap-3 rounded-lg border border-[#2F3B36] bg-[#1C2622] px-4 py-2.5 text-xs text-[#A7F3D0]"
          aria-live="polite"
        >
          <div className="flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 shrink-0 text-[#34D399]" aria-hidden="true" />
            <span>{statusBanner}</span>
          </div>
          <button
            type="button"
            onClick={() => setStatusBanner(null)}
            className="text-xs text-[#88A89A] hover:text-white shrink-0"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Power Plan Switcher */}
      <section aria-label="Windows Power Plan Switcher" className="space-y-3">
        <div className="flex items-center gap-2">
          <Zap className="h-4 w-4 text-[var(--accent-text)]" aria-hidden="true" />
          <h2 className="text-sm font-semibold text-[#D1D5DB]">Windows Power Plan Switcher</h2>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {powerPlans.map((plan) => (
            <button
              key={plan.id}
              type="button"
              aria-pressed={plan.active}
              onClick={() => {
                onSwitchPowerPlan(plan.id);
                setStatusBanner(`Activated Windows Power Plan: ${plan.name}.`);
              }}
              className={`btn-press flex flex-col items-start justify-between rounded-xl border p-4 text-left ${
                plan.active
                  ? 'border-[var(--accent-primary)] bg-[#232732]'
                  : 'border-[#2E3138] bg-[#1C1E22] hover:border-[#3E434F] hover:bg-[#22252B]'
              }`}
            >
              <div className="flex w-full items-center justify-between gap-2">
                <span className="text-sm font-semibold text-[#F3F4F6]">{plan.name}</span>
                {plan.active && (
                  <span className="text-[11px] font-semibold text-[#34D399]">Active</span>
                )}
              </div>
              <p className="mt-1.5 text-xs leading-relaxed text-[#9BA1AE]">{plan.description}</p>
            </button>
          ))}
        </div>
      </section>

      {/* Privacy & Services Tweaks */}
      <section aria-label="Privacy and service tweaks" className="space-y-3">
        <h2 className="text-sm font-semibold text-[#D1D5DB]">
          Telemetry, Privacy &amp; Background Services
        </h2>
        <div className="divide-y divide-[#262930] overflow-hidden rounded-xl border border-[#2E3138] bg-[#1C1E22]">
          {privacyTweaks.map((tweak) => (
            <div
              key={tweak.id}
              className="flex flex-col gap-3 px-4 py-3.5 hover:bg-[#22252B] sm:flex-row sm:items-center sm:justify-between"
            >
              <div className="min-w-0 space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-sm font-medium text-[#F3F4F6]">{tweak.name}</span>
                  <span className="text-[11px] text-[#888E9B]">· {tweak.category}</span>
                  {tweak.recommended && (
                    <span className="text-[11px] font-medium text-[#34D399]">· Recommended</span>
                  )}
                </div>
                <p className="text-xs text-[#9BA1AE]">{tweak.description}</p>
                <div className="font-mono text-[11px] text-[#6E7480] truncate">
                  {tweak.registryOrService}
                </div>
              </div>

              <button
                type="button"
                role="switch"
                aria-checked={tweak.enabled}
                aria-label={`Toggle ${tweak.name}`}
                onClick={() => onTogglePrivacyTweak(tweak.id)}
                className={`btn-press relative inline-flex h-6 w-11 shrink-0 items-center rounded-full border transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent-primary)] ${
                  tweak.enabled
                    ? 'border-[var(--accent-primary)] bg-[var(--accent-primary)]'
                    : 'border-[#3B3F4A] bg-[#262930]'
                }`}
              >
                <span
                  className={`inline-block h-4 w-4 rounded-full bg-white transition-transform duration-150 ${
                    tweak.enabled ? 'translate-x-5' : 'translate-x-1'
                  }`}
                />
              </button>
            </div>
          ))}
        </div>
      </section>

      {/* Windows Appx Bloatware Remover */}
      <section aria-label="Windows Appx bloatware manager" className="space-y-3">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-sm font-semibold text-[#D1D5DB]">
              Windows Appx Bloatware Remover ({filteredAppx.length})
            </h2>
            <p className="text-xs text-[#888E9B]">
              Remove pre-installed Microsoft Store bloatware cleanly via Remove-AppxPackage.
            </p>
          </div>

          <div className="relative w-full sm:w-64">
            <Search
              className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-[#7C8290]"
              aria-hidden="true"
            />
            <input
              type="search"
              value={appxQuery}
              onChange={(e) => setAppxQuery(e.target.value)}
              placeholder="Filter Appx packages..."
              aria-label="Filter Appx packages"
              className="h-8 w-full rounded-lg border border-[#2E3138] bg-[#1C1E22] pl-8 pr-3 text-xs text-[#F3F4F6] placeholder-[#6E7480] focus:border-[var(--accent-primary)] focus:outline-none"
            />
          </div>
        </div>

        <div className="divide-y divide-[#262930] overflow-hidden rounded-xl border border-[#2E3138] bg-[#1C1E22]">
          {filteredAppx.length === 0 ? (
            <div className="px-5 py-6 text-center text-xs text-[#888E9B]">
              No tracked Appx bloatware packages remaining.
            </div>
          ) : (
            filteredAppx.map((pkg) => {
              const removing = removingAppxId === pkg.id;
              return (
                <div
                  key={pkg.id}
                  className="flex flex-col gap-3 px-4 py-3.5 hover:bg-[#22252B] sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-medium text-[#F3F4F6]">{pkg.name}</span>
                      <span className="font-mono text-[11px] text-[#7C8290] tabular-nums">
                        v{pkg.version}
                      </span>
                      {!pkg.safeToRemove && (
                        <span className="inline-flex items-center gap-1 text-[11px] text-[#FBBF24]">
                          <Lock className="h-3 w-3" aria-hidden="true" />
                          Optional gaming feature
                        </span>
                      )}
                    </div>
                    <div className="font-mono text-[11px] text-[#6E7480] truncate">
                      {pkg.packageFullName}
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-4 sm:justify-end shrink-0">
                    <span className="font-mono text-xs font-semibold tabular-nums text-[#F3F4F6]">
                      {formatBytes(pkg.sizeBytes)}
                    </span>

                    <button
                      type="button"
                      disabled={removingAppxId !== null}
                      onClick={() => handleRemoveAppx(pkg)}
                      aria-label={`Remove Appx package ${pkg.name}`}
                      className="btn-press inline-flex h-8 items-center gap-1.5 rounded-md border border-[#472B2E] bg-[#2C1E20] px-3 text-xs font-semibold text-[#FCA5A5] hover:border-[#7F363B] hover:bg-[#3B2326] hover:text-white disabled:opacity-50 whitespace-nowrap"
                    >
                      {removing ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                      ) : (
                        <PackageX className="h-3.5 w-3.5" aria-hidden="true" />
                      )}
                      <span>{removing ? 'Removing...' : 'Remove Appx'}</span>
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </section>
    </div>
  );
};
