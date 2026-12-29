import React from 'react';
import {
  Zap,
  CheckCircle2,
  Loader2,
  Cpu,
  HardDrive,
  Clock,
  Eye,
  MemoryStick,
  ArrowRight,
  ShieldCheck,
  RotateCcw,
  FileDown,
  TrendingDown,
  ListChecks,
  History,
  Gamepad2,
  Briefcase,
  BatteryCharging,
  Shield,
} from 'lucide-react';
import { formatBytes, OPTIMIZATION_PRESETS } from '../core/engine';
import { HealthTrendsCard } from './HealthTrendsCard';
import type {
  AppSettings,
  AutoRemediationEvent,
  BackupEntry,
  HealthHistoryPoint,
  OptimizationBaseline,
  OptimizationModule,
  OptimizationPresetId,
  OptimizationSummary,
  SystemMetrics,
  TabId,
} from '../core/types';

interface SystemOptimizerTabProps {
  metrics: SystemMetrics;
  baseline: OptimizationBaseline;
  currentPingMs: number;
  modules: OptimizationModule[];
  backups: BackupEntry[];
  healthHistory: HealthHistoryPoint[];
  remediationEvents: AutoRemediationEvent[];
  settings: AppSettings;
  reclaimableJunkBytes: number;
  highImpactStartupCount: number;
  isOptimizing: boolean;
  progressPercent: number;
  activeStepLabel: string;
  lastSummary: OptimizationSummary | null;
  activePresetId?: OptimizationPresetId | null;
  onRunFullOptimize: () => void;
  onPreviewFullOptimizeDiff: () => void;
  onOpenPreviewChecklist: () => void;
  onApplyPreset: (presetId: OptimizationPresetId) => void;
  onPreviewPresetDiff: (presetId: OptimizationPresetId) => void;
  onOpenRollbackHistory: () => void;
  onRestoreBackup: (backupId: string) => void;
  onExportAuditReport: (format: 'json' | 'txt') => void;
  onNavigateTab: (tab: TabId) => void;
}

export const SystemOptimizerTab: React.FC<SystemOptimizerTabProps> = ({
  metrics,
  baseline,
  currentPingMs,
  modules,
  backups,
  healthHistory,
  remediationEvents,
  settings,
  reclaimableJunkBytes,
  highImpactStartupCount,
  isOptimizing,
  progressPercent,
  activeStepLabel,
  lastSummary,
  activePresetId,
  onRunFullOptimize,
  onPreviewFullOptimizeDiff,
  onOpenPreviewChecklist,
  onApplyPreset,
  onPreviewPresetDiff,
  onOpenRollbackHistory,
  onRestoreBackup,
  onExportAuditReport,
  onNavigateTab,
}) => {
  const allOptimized = modules.every((m) => m.status === 'optimized');
  const memoryPercent = Math.round((metrics.memoryUsedGb / metrics.memoryTotalGb) * 100);
  const bootSavedSec = Number(Math.max(0, baseline.bootSeconds - metrics.estimatedBootSeconds).toFixed(1));
  const ramSavedGb = Number(Math.max(0, baseline.memoryUsedGb - metrics.memoryUsedGb).toFixed(2));
  const pingSavedMs = Number(Math.max(0, baseline.pingMs - currentPingMs).toFixed(1));

  return (
    <div
      id="panel-optimizer"
      role="tabpanel"
      aria-labelledby="tab-optimizer"
      className="space-y-6"
    >
      {/* Primary Automated Optimization Focal Card */}
      <section className="rounded-xl border border-[#2E3138] bg-[#202227] p-6">
        <div className="flex flex-col gap-6 lg:flex-row lg:items-center lg:justify-between">
          <div className="max-w-2xl space-y-2">
            <div className="flex flex-wrap items-center gap-2 text-xs font-medium text-[#9BA1AE]">
              {allOptimized ? (
                <>
                  <CheckCircle2 className="h-4 w-4 text-[#10B981]" aria-hidden="true" />
                  <span className="text-[#34D399]">System tuned and running cleanly</span>
                </>
              ) : (
                <>
                  <Zap className="h-4 w-4 text-[var(--accent-text)]" aria-hidden="true" />
                  <span>Automated optimization ready</span>
                </>
              )}
              {metrics.lastFullOptimizeAt && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="tabular-nums">
                    Last run{' '}
                    {new Date(metrics.lastFullOptimizeAt).toLocaleTimeString([], {
                      hour: '2-digit',
                      minute: '2-digit',
                    })}
                  </span>
                </>
              )}
              <span aria-hidden="true">·</span>
              <span>
                Schedule:{' '}
                {settings.scheduledCleanup === 'off'
                  ? 'Manual'
                  : settings.scheduledCleanup === '6h'
                    ? 'Every 6h (Tray)'
                    : 'Daily (Tray)'}
              </span>
            </div>

            <h1 className="text-2xl font-semibold tracking-tight text-[#F3F4F6] text-balance">
              {allOptimized
                ? 'Your system is tuned for peak responsiveness'
                : 'Automated System Optimization'}
            </h1>

            <p className="text-sm leading-relaxed text-[#A1A7B3]">
              {reclaimableJunkBytes > 0 || highImpactStartupCount > 0
                ? `Detected ${formatBytes(reclaimableJunkBytes)} of safe temporary junk and ${highImpactStartupCount} high-impact startup delays. One-click automation runs silently with Recycle Bin quarantine and Registry rollback backups.`
                : 'Temporary caches are quarantined, non-essential startup delays are backed up and disabled, and memory pages are balanced.'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={onPreviewFullOptimizeDiff}
              disabled={isOptimizing}
              className="btn-press flex h-11 items-center gap-2 rounded-lg border border-[#343842] bg-[#262930] px-3.5 text-xs font-semibold text-[#E5E7EB] hover:bg-[#2E323B] disabled:cursor-not-allowed disabled:opacity-60 whitespace-nowrap"
            >
              <Eye className="h-4 w-4 text-[var(--accent-text)]" aria-hidden="true" />
              <span>Dry-Run Diff</span>
            </button>

            <button
              type="button"
              onClick={onOpenPreviewChecklist}
              disabled={isOptimizing}
              className="btn-press flex h-11 items-center gap-2 rounded-lg border border-[#343842] bg-[#262930] px-4 text-xs font-semibold text-[#E5E7EB] hover:bg-[#2E323B] disabled:cursor-not-allowed disabled:opacity-60 whitespace-nowrap"
            >
              <ListChecks className="h-4 w-4 text-[var(--accent-text)]" aria-hidden="true" />
              <span>Review Checklist</span>
            </button>

            <button
              type="button"
              onClick={onRunFullOptimize}
              disabled={isOptimizing}
              className="btn-press flex h-11 items-center gap-2.5 rounded-lg bg-[var(--accent-primary)] px-5 text-sm font-semibold text-white hover:bg-[var(--accent-hover)] disabled:cursor-not-allowed disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent-primary)] whitespace-nowrap"
            >
              {isOptimizing ? (
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              ) : (
                <Zap className="h-4 w-4" aria-hidden="true" />
              )}
              <span>
                {isOptimizing
                  ? 'Optimizing System...'
                  : allOptimized
                    ? 'Re-Run Auto-Optimize'
                    : 'Run Full Auto-Optimize'}
              </span>
            </button>
          </div>
        </div>

        {isOptimizing && (
          <div className="mt-5 space-y-2 border-t border-[#2C2F37] pt-4" aria-live="polite">
            <div className="flex items-center justify-between text-xs text-[#A1A7B3]">
              <span>{activeStepLabel}</span>
              <span className="font-mono tabular-nums text-[#F3F4F6]">{progressPercent}%</span>
            </div>
            <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#16171A]">
              <div
                className="h-full rounded-full bg-[var(--accent-primary)] transition-[width] duration-150 ease-out"
                style={{ width: `${progressPercent}%` }}
              />
            </div>
          </div>
        )}

        {!isOptimizing && lastSummary && (
          <div
            className="mt-5 flex flex-wrap items-center gap-x-5 gap-y-2 border-t border-[#2C2F37] pt-4 text-xs text-[#A1A7B3]"
            aria-live="polite"
          >
            <span className="font-medium text-[#34D399]">Optimization completed</span>
            <span aria-hidden="true">·</span>
            <span className="tabular-nums">
              {settings.quarantineToRecycleBin ? 'Quarantined' : 'Freed'}{' '}
              <strong className="text-[#F3F4F6]">
                {formatBytes(lastSummary.junkCleanedBytes)}
              </strong>{' '}
              junk ({lastSummary.filesRemoved.toLocaleString()} files)
            </span>
            <span aria-hidden="true">·</span>
            <span className="tabular-nums">
              Disabled <strong className="text-[#F3F4F6]">{lastSummary.startupDisabledCount}</strong>{' '}
              startup delays (-{lastSummary.bootSavedSeconds}s boot)
            </span>
            <span aria-hidden="true">·</span>
            <span className="tabular-nums">
              Released <strong className="text-[#F3F4F6]">{lastSummary.memoryFreedMb} MB</strong>{' '}
              standby RAM
            </span>
          </div>
        )}
      </section>

      {/* 4-Column Key Telemetry Strip */}
      <section
        aria-label="System metrics summary"
        className="grid grid-cols-1 divide-y divide-[#2B2E36] rounded-xl border border-[#2E3138] bg-[#1C1E22] sm:grid-cols-2 sm:divide-x sm:divide-y-0 lg:grid-cols-4"
      >
        <div className="p-4">
          <div className="flex items-center justify-between text-xs text-[#9BA1AE]">
            <span>CPU Load</span>
            <Cpu className="h-3.5 w-3.5 text-[#7C8290]" aria-hidden="true" />
          </div>
          <div className="mt-1.5 font-mono text-2xl font-semibold tabular-nums text-[#F3F4F6]">
            {metrics.cpuUsagePercent}%
          </div>
          <button
            type="button"
            onClick={() => onNavigateTab('monitor')}
            className="btn-press mt-2 inline-flex items-center gap-1 text-xs font-medium text-[var(--accent-text)] hover:underline"
          >
            <span>Open Live Monitor</span>
            <ArrowRight className="h-3 w-3" aria-hidden="true" />
          </button>
        </div>

        <div className="p-4">
          <div className="flex items-center justify-between text-xs text-[#9BA1AE]">
            <span>Memory Used</span>
            <MemoryStick className="h-3.5 w-3.5 text-[#7C8290]" aria-hidden="true" />
          </div>
          <div className="mt-1.5 font-mono text-2xl font-semibold tabular-nums text-[#F3F4F6]">
            {metrics.memoryUsedGb.toFixed(1)}{' '}
            <span className="text-sm font-normal text-[#888E9B]">
              / {metrics.memoryTotalGb.toFixed(0)} GB
            </span>
          </div>
          <div className="mt-2 text-xs text-[#888E9B] tabular-nums">
            {memoryPercent}% allocated · {metrics.memoryFreedMbSession} MB trimmed
          </div>
        </div>

        <div className="p-4">
          <div className="flex items-center justify-between text-xs text-[#9BA1AE]">
            <span>Estimated Boot</span>
            <Clock className="h-3.5 w-3.5 text-[#7C8290]" aria-hidden="true" />
          </div>
          <div className="mt-1.5 font-mono text-2xl font-semibold tabular-nums text-[#F3F4F6]">
            {metrics.estimatedBootSeconds.toFixed(1)}s
          </div>
          <button
            type="button"
            onClick={() => onNavigateTab('startup')}
            className="btn-press mt-2 inline-flex items-center gap-1 text-xs font-medium text-[var(--accent-text)] hover:underline"
          >
            <span>Manage Startup ({highImpactStartupCount} high)</span>
            <ArrowRight className="h-3 w-3" aria-hidden="true" />
          </button>
        </div>

        <div className="p-4">
          <div className="flex items-center justify-between text-xs text-[#9BA1AE]">
            <span>Space Reclaimed</span>
            <HardDrive className="h-3.5 w-3.5 text-[#7C8290]" aria-hidden="true" />
          </div>
          <div className="mt-1.5 font-mono text-2xl font-semibold tabular-nums text-[#F3F4F6]">
            {formatBytes(metrics.totalSpaceFreedBytes)}
          </div>
          <button
            type="button"
            onClick={() => onNavigateTab('junk')}
            className="btn-press mt-2 inline-flex items-center gap-1 text-xs font-medium text-[var(--accent-text)] hover:underline"
          >
            <span>
              {reclaimableJunkBytes > 0
                ? `${formatBytes(reclaimableJunkBytes)} ready to clean`
                : 'Inspect Junk Cleaner'}
            </span>
            <ArrowRight className="h-3 w-3" aria-hidden="true" />
          </button>
        </div>
      </section>

      {/* Optimization Preset Profiles */}
      <section aria-label="Optimization preset profiles" className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-semibold text-[#D1D5DB]">Quick Optimization Presets</h2>
          <span className="text-xs text-[#888E9B]">
            One-click workload tuning with automatic rollback snapshot
          </span>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {OPTIMIZATION_PRESETS.map((preset) => {
            const isActive = activePresetId === preset.id;
            const PresetIcon =
              preset.id === 'gaming-boost'
                ? Gamepad2
                : preset.id === 'max-battery'
                  ? BatteryCharging
                  : preset.id === 'quiet-private'
                    ? Shield
                    : Briefcase;
            return (
              <div
                key={preset.id}
                className={`flex flex-col justify-between rounded-xl border p-4 transition-colors ${
                  isActive
                    ? 'border-[var(--accent-primary)] bg-[#232730]'
                    : 'border-[#2E3138] bg-[#1C1E22] hover:bg-[#202329]'
                }`}
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <PresetIcon
                        className={`h-4 w-4 shrink-0 ${
                          isActive ? 'text-[var(--accent-text)]' : 'text-[#888E9B]'
                        }`}
                        aria-hidden="true"
                      />
                      <h3 className="text-sm font-semibold text-[#F3F4F6]">{preset.name}</h3>
                    </div>
                  </div>
                  <div className="mt-1 text-[11px] font-medium text-[var(--accent-text)]">
                    {preset.tagline}
                  </div>
                  <p className="mt-1.5 text-xs leading-relaxed text-[#9BA1AE]">
                    {preset.description}
                  </p>
                </div>

                <div className="mt-4 flex items-center justify-between gap-2 border-t border-[#2A2D34] pt-3">
                  <span className="font-mono text-[10px] uppercase tracking-wide text-[#7C8290]">
                    {preset.badgeText}
                  </span>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => onPreviewPresetDiff(preset.id)}
                      title={`Preview dry-run diff for ${preset.name}`}
                      aria-label={`Dry-run diff for ${preset.name}`}
                      className="btn-press inline-flex h-7 w-7 items-center justify-center rounded-md border border-[#343842] bg-[#202227] text-[#9BA1AE] hover:bg-[#2E323B] hover:text-white"
                    >
                      <Eye className="h-3 w-3" aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onApplyPreset(preset.id)}
                      className={`btn-press inline-flex h-7 items-center gap-1 rounded-md px-2.5 text-[11px] font-semibold whitespace-nowrap ${
                        isActive
                          ? 'border border-[#2F3B36] bg-[#1C2622] text-[#34D399]'
                          : 'border border-[#343842] bg-[#262930] text-[#E5E7EB] hover:border-[var(--accent-primary)] hover:bg-[var(--accent-primary)] hover:text-white'
                      }`}
                    >
                      {isActive && <CheckCircle2 className="h-3 w-3" aria-hidden="true" />}
                      <span>{isActive ? 'Active' : 'Apply Preset'}</span>
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Historical Health Score & Benchmark Trends */}
      <HealthTrendsCard history={healthHistory} remediationEvents={remediationEvents} />

      {/* Before vs After Optimization Benchmark Comparison */}
      <section
        aria-label="Before and after optimization benchmark comparison"
        className="rounded-xl border border-[#2E3138] bg-[#1C1E22] p-5"
      >
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#2A2D34] pb-3">
          <div className="flex items-center gap-2">
            <TrendingDown className="h-4 w-4 text-[#34D399]" aria-hidden="true" />
            <h2 className="text-sm font-semibold text-[#F3F4F6]">
              Before vs After Optimization Benchmark
            </h2>
          </div>
          <span className="text-xs text-[#888E9B]">Session baseline delta comparison</span>
        </div>

        <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div className="space-y-1">
            <div className="text-xs text-[#888E9B]">Boot Time Delay</div>
            <div className="flex items-baseline gap-2 font-mono text-sm tabular-nums">
              <span className="text-[#888E9B] line-through">{baseline.bootSeconds.toFixed(1)}s</span>
              <span className="font-semibold text-[#F3F4F6]">
                {metrics.estimatedBootSeconds.toFixed(1)}s
              </span>
              <span className="text-xs text-[#34D399]">-{bootSavedSec}s</span>
            </div>
          </div>

          <div className="space-y-1">
            <div className="text-xs text-[#888E9B]">Active Memory Footprint</div>
            <div className="flex items-baseline gap-2 font-mono text-sm tabular-nums">
              <span className="text-[#888E9B] line-through">{baseline.memoryUsedGb.toFixed(1)} GB</span>
              <span className="font-semibold text-[#F3F4F6]">
                {metrics.memoryUsedGb.toFixed(1)} GB
              </span>
              <span className="text-xs text-[#34D399]">-{ramSavedGb} GB</span>
            </div>
          </div>

          <div className="space-y-1">
            <div className="text-xs text-[#888E9B]">DNS Resolver Latency</div>
            <div className="flex items-baseline gap-2 font-mono text-sm tabular-nums">
              <span className="text-[#888E9B] line-through">{baseline.pingMs.toFixed(1)} ms</span>
              <span className="font-semibold text-[#F3F4F6]">{currentPingMs.toFixed(1)} ms</span>
              <span className="text-xs text-[#34D399]">-{pingSavedMs} ms</span>
            </div>
          </div>

          <div className="space-y-1">
            <div className="text-xs text-[#888E9B]">Disk Footprint Reclaimed</div>
            <div className="flex items-baseline gap-2 font-mono text-sm tabular-nums">
              <span className="font-semibold text-[#34D399]">
                +{formatBytes(metrics.totalSpaceFreedBytes)}
              </span>
              <span className="text-xs text-[#888E9B]">
                / {formatBytes(baseline.reclaimableJunkBytes)} initial
              </span>
            </div>
          </div>
        </div>
      </section>

      {/* Automated Optimization Modules Grid */}
      <section aria-label="Automated optimization modules" className="space-y-3">
        <h2 className="text-sm font-semibold text-[#D1D5DB]">Automated Optimization Pipeline</h2>
        <div className="grid grid-cols-1 gap-3.5 md:grid-cols-2">
          {modules.map((mod) => {
            const optimized = mod.status === 'optimized';
            return (
              <div
                key={mod.id}
                className="flex flex-col justify-between rounded-xl border border-[#2E3138] bg-[#202227] p-4"
              >
                <div>
                  <div className="flex items-center justify-between gap-3">
                    <h3 className="text-sm font-semibold text-[#F3F4F6]">{mod.title}</h3>
                    <span
                      className={`inline-flex items-center gap-1.5 text-xs font-medium whitespace-nowrap ${
                        optimized ? 'text-[#34D399]' : 'text-[#9BA1AE]'
                      }`}
                    >
                      {optimized ? (
                        <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                      ) : (
                        <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                      )}
                      <span>{optimized ? 'Optimized' : 'Pending'}</span>
                    </span>
                  </div>
                  <p className="mt-1.5 text-xs leading-relaxed text-[#9BA1AE]">{mod.description}</p>
                </div>

                <div className="mt-4 flex items-center justify-between border-t border-[#2A2D34] pt-3 text-xs">
                  <span className="text-[#7C8290]">Target impact</span>
                  <span className="font-mono font-medium tabular-nums text-[#D1D5DB]">
                    {mod.lastResult ?? mod.estimatedGain}
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Safety Guardrails & Rollback History */}
      <section aria-label="Safety backups and rollback history" className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-3">
            <div className="flex items-center gap-2">
              <ShieldCheck className="h-4 w-4 text-[#34D399]" aria-hidden="true" />
              <h2 className="text-sm font-semibold text-[#D1D5DB]">
                Safety Backups & Rollback History
              </h2>
            </div>
            <div className="flex flex-wrap items-center gap-2 text-[11px] text-[#888E9B]">
              <span>{settings.createRestorePointOnUninstall ? 'Restore Points: On' : 'Restore Points: Off'}</span>
              <span aria-hidden="true">·</span>
              <span>{settings.backupRegistryOnChange ? 'Registry Backups: On' : 'Registry Backups: Off'}</span>
              <span aria-hidden="true">·</span>
              <span>{settings.quarantineToRecycleBin ? 'Recycle Bin Quarantine: On' : 'Direct Delete'}</span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={onOpenRollbackHistory}
              className="btn-press inline-flex h-7 items-center gap-1.5 rounded-md border border-[#343842] bg-[#262930] px-2.5 text-[11px] font-medium text-[#E5E7EB] hover:bg-[#2E323B] whitespace-nowrap"
            >
              <History className="h-3.5 w-3.5 text-[var(--accent-text)]" aria-hidden="true" />
              <span>View Full History ({backups.length})</span>
            </button>
            <button
              type="button"
              onClick={() => onExportAuditReport('json')}
              className="btn-press inline-flex h-7 items-center gap-1.5 rounded-md border border-[#323640] bg-[#202227] px-2.5 text-[11px] font-medium text-[#D1D5DB] hover:bg-[#282B33] hover:text-white whitespace-nowrap"
            >
              <FileDown className="h-3.5 w-3.5 text-[var(--accent-text)]" aria-hidden="true" />
              <span>Export JSON</span>
            </button>
            <button
              type="button"
              onClick={() => onExportAuditReport('txt')}
              className="btn-press inline-flex h-7 items-center gap-1.5 rounded-md border border-[#323640] bg-[#202227] px-2.5 text-[11px] font-medium text-[#D1D5DB] hover:bg-[#282B33] hover:text-white whitespace-nowrap"
            >
              <FileDown className="h-3.5 w-3.5 text-[#34D399]" aria-hidden="true" />
              <span>Export TXT</span>
            </button>
          </div>
        </div>

        <div className="divide-y divide-[#262930] overflow-hidden rounded-xl border border-[#2E3138] bg-[#1C1E22]">
          {backups.length === 0 ? (
            <div className="px-4 py-5 text-xs text-[#888E9B]">
              No cleanup or registry modifications recorded yet. Automated Restore Points, Registry
              backups, and Recycle Bin quarantine logs will appear here when optimizations run.
            </div>
          ) : (
            backups.slice(0, 6).map((entry) => (
              <div
                key={entry.id}
                className="flex flex-col gap-2 px-4 py-3 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2 text-xs font-medium text-[#F3F4F6]">
                    <span>{entry.title}</span>
                    <span className="font-mono text-[11px] font-normal text-[#6E7480] tabular-nums">
                      ·{' '}
                      {new Date(entry.timestamp).toLocaleTimeString([], {
                        hour: '2-digit',
                        minute: '2-digit',
                        second: '2-digit',
                      })}
                    </span>
                  </div>
                  <div className="mt-0.5 text-xs text-[#9BA1AE]">{entry.detail}</div>
                </div>

                {entry.restorable && (
                  <button
                    type="button"
                    disabled={entry.restored}
                    onClick={() => onRestoreBackup(entry.id)}
                    className="btn-press inline-flex h-8 items-center gap-1.5 rounded-md border border-[#343842] bg-[#262930] px-3 text-xs font-medium text-[#E5E7EB] hover:bg-[#2E323B] disabled:opacity-50 whitespace-nowrap shrink-0"
                  >
                    <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>{entry.restored ? 'Restored' : 'Undo / Restore'}</span>
                  </button>
                )}
              </div>
            ))
          )}
        </div>
      </section>
    </div>
  );
};
