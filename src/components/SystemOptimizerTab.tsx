import React from 'react';
import {
  Zap,
  CheckCircle2,
  Loader2,
  Cpu,
  HardDrive,
  Clock,
  MemoryStick,
  ArrowRight,
} from 'lucide-react';
import { formatBytes } from '../core/engine';
import type {
  OptimizationModule,
  OptimizationSummary,
  SystemMetrics,
  TabId,
} from '../core/types';

interface SystemOptimizerTabProps {
  metrics: SystemMetrics;
  modules: OptimizationModule[];
  reclaimableJunkBytes: number;
  highImpactStartupCount: number;
  isOptimizing: boolean;
  progressPercent: number;
  activeStepLabel: string;
  lastSummary: OptimizationSummary | null;
  onRunFullOptimize: () => void;
  onNavigateTab: (tab: TabId) => void;
}

export const SystemOptimizerTab: React.FC<SystemOptimizerTabProps> = ({
  metrics,
  modules,
  reclaimableJunkBytes,
  highImpactStartupCount,
  isOptimizing,
  progressPercent,
  activeStepLabel,
  lastSummary,
  onRunFullOptimize,
  onNavigateTab,
}) => {
  const allOptimized = modules.every((m) => m.status === 'optimized');
  const memoryPercent = Math.round((metrics.memoryUsedGb / metrics.memoryTotalGb) * 100);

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
            <div className="flex items-center gap-2 text-xs font-medium text-[#9BA1AE]">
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
                    Last run {new Date(metrics.lastFullOptimizeAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                  </span>
                </>
              )}
            </div>

            <h1 className="text-2xl font-semibold tracking-tight text-[#F3F4F6] text-balance">
              {allOptimized
                ? 'Your system is tuned for peak responsiveness'
                : 'Automated System Optimization'}
            </h1>

            <p className="text-sm leading-relaxed text-[#A1A7B3]">
              {reclaimableJunkBytes > 0 || highImpactStartupCount > 0
                ? `Detected ${formatBytes(reclaimableJunkBytes)} of safe temporary junk and ${highImpactStartupCount} high-impact startup delays. Run one-click automation to clean, accelerate boot, and reclaim standby memory.`
                : 'Temporary caches are cleared, non-essential startup delays are disabled, and memory pages are balanced.'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3 shrink-0">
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
              Freed <strong className="text-[#F3F4F6]">{formatBytes(lastSummary.junkCleanedBytes)}</strong> junk ({lastSummary.filesRemoved.toLocaleString()} files)
            </span>
            <span aria-hidden="true">·</span>
            <span className="tabular-nums">
              Disabled <strong className="text-[#F3F4F6]">{lastSummary.startupDisabledCount}</strong> startup delays (-{lastSummary.bootSavedSeconds}s boot)
            </span>
            <span aria-hidden="true">·</span>
            <span className="tabular-nums">
              Released <strong className="text-[#F3F4F6]">{lastSummary.memoryFreedMb} MB</strong> standby RAM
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
            {metrics.memoryUsedGb.toFixed(1)} <span className="text-sm font-normal text-[#888E9B]">/ {metrics.memoryTotalGb.toFixed(0)} GB</span>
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
            <span>{reclaimableJunkBytes > 0 ? `${formatBytes(reclaimableJunkBytes)} ready to clean` : 'Inspect Junk Cleaner'}</span>
            <ArrowRight className="h-3 w-3" aria-hidden="true" />
          </button>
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
    </div>
  );
};
