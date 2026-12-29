import React, { useMemo, useState } from 'react';
import {
  CheckSquare,
  Eye,
  Globe,
  HardDrive,
  MemoryStick,
  Power,
  Shield,
  ShieldCheck,
  Square,
  X,
  Zap,
} from 'lucide-react';
import { formatBytes } from '../core/engine';
import type {
  AppSettings,
  OptimizationChecklistOptions,
  ToolboxState,
} from '../core/types';

interface OptimizePreviewModalProps {
  open: boolean;
  state: ToolboxState;
  settings: AppSettings;
  onApplySelected: (options: OptimizationChecklistOptions) => void;
  onPreviewDiff?: (options: OptimizationChecklistOptions) => void;
  onClose: () => void;
}

export const OptimizePreviewModal: React.FC<OptimizePreviewModalProps> = ({
  open,
  state,
  settings,
  onApplySelected,
  onPreviewDiff,
  onClose,
}) => {
  const [options, setOptions] = useState<OptimizationChecklistOptions>({
    cleanJunk: true,
    optimizeStartup: true,
    trimMemory: true,
    hardenPrivacy: true,
    flushDns: true,
  });

  const projections = useMemo(() => {
    const safeJunk = state.junkCategories.filter((c) => c.safeAutoClean && c.sizeBytes > 0);
    const junkBytes = safeJunk.reduce((sum, c) => sum + c.sizeBytes, 0);
    const junkFiles = safeJunk.reduce((sum, c) => sum + c.fileCount, 0);

    const startupTargets = state.startupItems.filter(
      (i) => i.enabled && !i.essential && (i.impact === 'high' || i.impact === 'medium')
    );
    const bootSavedSec = Number(
      (startupTargets.reduce((sum, i) => sum + i.bootDelayMs, 0) / 1000).toFixed(1)
    );

    const memEstMb = Math.max(
      420,
      Math.round((state.metrics.memoryUsedGb - Math.max(4.8, state.metrics.memoryUsedGb - 1.3)) * 1024)
    );

    const privacyTargets = state.privacyTweaks.filter((t) => t.recommended && !t.enabled);

    return {
      junkBytes,
      junkFiles,
      startupCount: startupTargets.length,
      bootSavedSec,
      memEstMb,
      privacyCount: privacyTargets.length,
    };
  }, [state]);

  if (!open) return null;

  const steps: {
    key: keyof OptimizationChecklistOptions;
    title: string;
    detail: string;
    impact: string;
    icon: React.ComponentType<{ className?: string; 'aria-hidden'?: boolean }>;
  }[] = [
    {
      key: 'cleanJunk',
      title: settings.quarantineToRecycleBin
        ? 'Quarantine Safe Temporary Junk'
        : 'Clean Safe Temporary Junk',
      detail: 'Windows Temp, browser caches, and shader bloat (cookies & logins preserved).',
      impact:
        projections.junkBytes > 0
          ? `${formatBytes(projections.junkBytes)} · ${projections.junkFiles.toLocaleString()} files`
          : 'Already clean',
      icon: HardDrive,
    },
    {
      key: 'optimizeStartup',
      title: 'Pause Non-Essential Startup Delays',
      detail: 'Backs up HKCU/HKLM Run values before pausing high/medium boot delays.',
      impact:
        projections.startupCount > 0
          ? `${projections.startupCount} item(s) · -${projections.bootSavedSec}s boot`
          : 'Already tuned',
      icon: Power,
    },
    {
      key: 'trimMemory',
      title: 'Trim Standby Memory Working Set',
      detail: 'Reclaims idle cached memory pages without closing foreground apps.',
      impact: `~${projections.memEstMb} MB est.`,
      icon: MemoryStick,
    },
    {
      key: 'hardenPrivacy',
      title: 'Apply Recommended Privacy Tweaks',
      detail: 'Disables DiagTrack telemetry, Advertising ID, and Start Bing lookups with rollback.',
      impact:
        projections.privacyCount > 0
          ? `${projections.privacyCount} tweak(s) queued`
          : 'Already active',
      icon: Shield,
    },
    {
      key: 'flushDns',
      title: 'Flush Windows DNS Resolver Cache',
      detail: 'Clears stale routing records (ipconfig /flushdns) for cleaner lookups.',
      impact: 'Instant refresh',
      icon: Globe,
    },
  ];

  const selectedCount = Object.values(options).filter(Boolean).length;

  const toggle = (key: keyof OptimizationChecklistOptions) => {
    setOptions((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4"
      role="presentation"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="preview-checklist-title"
        className="w-full max-w-xl rounded-xl border border-[#32353D] bg-[#202227] shadow-2xl"
      >
        <div className="flex items-center justify-between border-b border-[#2C2F37] px-5 py-4">
          <div>
            <h2 id="preview-checklist-title" className="text-base font-semibold text-[#F3F4F6]">
              Review Optimization Checklist
            </h2>
            <p className="mt-0.5 text-xs text-[#9BA1AE]">
              Choose exactly which optimization tasks to apply before modifying the system.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close optimization checklist"
            className="btn-press flex h-8 w-8 items-center justify-center rounded-md text-[#9BA1AE] hover:bg-[#2C2F37] hover:text-white"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div className="max-h-[65vh] divide-y divide-[#282B33] overflow-y-auto">
          {steps.map((step) => {
            const Icon = step.icon;
            const checked = options[step.key];
            return (
              <button
                key={step.key}
                type="button"
                role="checkbox"
                aria-checked={checked}
                onClick={() => toggle(step.key)}
                className="flex w-full items-start justify-between gap-4 px-5 py-3.5 text-left transition-colors hover:bg-[#252830]"
              >
                <div className="flex items-start gap-3 min-w-0">
                  <span className="mt-0.5 shrink-0 text-[var(--accent-text)]">
                    {checked ? (
                      <CheckSquare className="h-4.5 w-4.5" aria-hidden="true" />
                    ) : (
                      <Square className="h-4.5 w-4.5 text-[#6E7480]" aria-hidden="true" />
                    )}
                  </span>
                  <div className="min-w-0 space-y-0.5">
                    <div className="flex items-center gap-2 text-xs font-semibold text-[#F3F4F6]">
                      <Icon className="h-3.5 w-3.5 text-[#888E9B]" aria-hidden={true} />
                      <span>{step.title}</span>
                    </div>
                    <p className="text-xs text-[#9BA1AE]">{step.detail}</p>
                  </div>
                </div>
                <span className="shrink-0 font-mono text-[11px] tabular-nums text-[#D1D5DB]">
                  {step.impact}
                </span>
              </button>
            );
          })}
        </div>

        <div className="border-t border-[#2C2F37] bg-[#1A1C20] px-5 py-3 text-[11px] text-[#9BA1AE]">
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-[#34D399]" aria-hidden="true" />
            <span>
              Safety guardrails active:{' '}
              {settings.quarantineToRecycleBin ? 'Recycle Bin Quarantine' : 'Direct Delete'} ·{' '}
              {settings.backupRegistryOnChange ? 'Registry Rollback Snapshots' : 'No Reg Backup'}
            </span>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#2C2F37] px-5 py-3.5">
          <button
            type="button"
            onClick={() =>
              setOptions({
                cleanJunk: selectedCount < steps.length,
                optimizeStartup: selectedCount < steps.length,
                trimMemory: selectedCount < steps.length,
                hardenPrivacy: selectedCount < steps.length,
                flushDns: selectedCount < steps.length,
              })
            }
            className="text-xs font-medium text-[var(--accent-text)] hover:underline"
          >
            {selectedCount === steps.length ? 'Clear All' : 'Select All'}
          </button>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="btn-press rounded-md border border-[#343842] bg-[#262930] px-3.5 py-2 text-xs font-medium text-[#D1D5DB] hover:bg-[#2E323B]"
            >
              Cancel
            </button>
            {onPreviewDiff && (
              <button
                type="button"
                disabled={selectedCount === 0}
                onClick={() => {
                  onClose();
                  onPreviewDiff(options);
                }}
                className="btn-press inline-flex items-center gap-1.5 rounded-md border border-[#343842] bg-[#262930] px-3.5 py-2 text-xs font-medium text-[#E5E7EB] hover:bg-[#2E323B] disabled:cursor-not-allowed disabled:opacity-50"
              >
                <Eye className="h-3.5 w-3.5 text-[var(--accent-text)]" aria-hidden="true" />
                <span>Dry-Run Diff</span>
              </button>
            )}
            <button
              type="button"
              disabled={selectedCount === 0}
              onClick={() => {
                onApplySelected(options);
                onClose();
              }}
              className="btn-press inline-flex items-center gap-1.5 rounded-md bg-[var(--accent-primary)] px-4 py-2 text-xs font-semibold text-white hover:bg-[var(--accent-hover)] disabled:cursor-not-allowed disabled:opacity-50"
            >
              <Zap className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Apply {selectedCount} Selected Step{selectedCount === 1 ? '' : 's'}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
