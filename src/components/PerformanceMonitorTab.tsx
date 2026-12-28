import React from 'react';
import {
  Cpu,
  MemoryStick,
  HardDrive,
  Pause,
  Play,
  Sparkles,
  ArrowRight,
} from 'lucide-react';
import type { TelemetrySample } from '../core/telemetry';
import type { TabId } from '../core/types';
import { SparklineChart } from './SparklineChart';

interface PerformanceMonitorTabProps {
  history: TelemetrySample[];
  sampleIntervalMs: 1000 | 2000 | 5000;
  isPaused: boolean;
  activeStartupCount: number;
  reclaimableJunkLabel: string;
  onChangeInterval: (ms: 1000 | 2000 | 5000) => void;
  onTogglePause: () => void;
  onTrimMemory: () => void;
  onNavigateTab: (tab: TabId) => void;
}

export const PerformanceMonitorTab: React.FC<PerformanceMonitorTabProps> = ({
  history,
  sampleIntervalMs,
  isPaused,
  activeStartupCount,
  reclaimableJunkLabel,
  onChangeInterval,
  onTogglePause,
  onTrimMemory,
  onNavigateTab,
}) => {
  const latest = history[history.length - 1];
  if (!latest) return null;

  const cpuSeries = history.map((s) => s.cpuPercent);
  const ramSeries = history.map((s) => Math.round((s.ramUsedGb / s.ramTotalGb) * 100));
  const diskIoSeries = history.map((s) =>
    Math.min(100, Math.round((s.diskReadMbPerSec + s.diskWriteMbPerSec) * 2.2))
  );

  const ramPercent = Math.round((latest.ramUsedGb / latest.ramTotalGb) * 100);
  const ramAvailableGb = Math.max(0, latest.ramTotalGb - latest.ramUsedGb).toFixed(2);
  const diskFreeGb = Math.max(0, latest.diskTotalGb - latest.diskUsedGb).toFixed(1);

  return (
    <div
      id="panel-monitor"
      role="tabpanel"
      aria-labelledby="tab-monitor"
      className="space-y-6"
    >
      {/* Top Toolbar */}
      <section className="flex flex-col gap-4 rounded-xl border border-[#2E3138] bg-[#202227] p-5 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-lg font-semibold text-[#F3F4F6]">
            Real-Time System Performance Monitor
          </h1>
          <p className="mt-0.5 text-xs text-[#9BA1AE] tabular-nums">
            Live CPU, RAM, and Disk telemetry · Last sample {latest.label} · {isPaused ? 'Paused' : `Polling every ${sampleIntervalMs / 1000}s`}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <div
            role="group"
            aria-label="Sampling interval"
            className="flex items-center rounded-lg border border-[#2F333C] bg-[#17181C] p-0.5"
          >
            {([1000, 2000, 5000] as const).map((ms) => {
              const active = sampleIntervalMs === ms;
              return (
                <button
                  key={ms}
                  type="button"
                  onClick={() => onChangeInterval(ms)}
                  aria-pressed={active}
                  className={`btn-press rounded-md px-2.5 py-1 font-mono text-xs font-medium tabular-nums ${
                    active
                      ? 'bg-[#282B33] text-[#F3F4F6]'
                      : 'text-[#888E9B] hover:text-[#D1D5DB]'
                  }`}
                >
                  {ms / 1000}s
                </button>
              );
            })}
          </div>

          <button
            type="button"
            onClick={onTogglePause}
            className="btn-press flex h-8 items-center gap-1.5 rounded-lg border border-[#323640] bg-[#262930] px-3 text-xs font-medium text-[#E5E7EB] hover:bg-[#2E323B] whitespace-nowrap"
          >
            {isPaused ? (
              <>
                <Play className="h-3.5 w-3.5 text-[#34D399]" aria-hidden="true" />
                <span>Resume</span>
              </>
            ) : (
              <>
                <Pause className="h-3.5 w-3.5 text-[#FBBF24]" aria-hidden="true" />
                <span>Pause</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={onTrimMemory}
            className="btn-press flex h-8 items-center gap-1.5 rounded-lg bg-[var(--accent-primary)] px-3.5 text-xs font-semibold text-white hover:bg-[var(--accent-hover)] whitespace-nowrap"
          >
            <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Trim Standby RAM</span>
          </button>
        </div>
      </section>

      {/* Three Primary Live Metric Cards */}
      <section
        aria-label="Live CPU, RAM, and Disk graphs"
        className="grid grid-cols-1 gap-4 lg:grid-cols-3"
      >
        {/* CPU Panel */}
        <article className="flex flex-col justify-between rounded-xl border border-[#2E3138] bg-[#202227] p-5">
          <div>
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-xs font-semibold text-[#D1D5DB]">
                <Cpu className="h-4 w-4 text-[var(--accent-text)]" aria-hidden="true" />
                <span>CPU Utilization</span>
              </div>
              <span className="font-mono text-xs tabular-nums text-[#9BA1AE]">
                {latest.cpuClockGhz.toFixed(2)} GHz
              </span>
            </div>

            <div className="mt-3 flex items-baseline justify-between">
              <div
                data-testid="live-cpu-value"
                className="font-mono text-3xl font-semibold tabular-nums text-[#F3F4F6]"
              >
                {latest.cpuPercent.toFixed(1)}%
              </div>
              <span className="text-xs text-[#888E9B] tabular-nums">
                {latest.cpuPercent < 25 ? 'Low load' : latest.cpuPercent < 65 ? 'Moderate load' : 'High load'}
              </span>
            </div>
          </div>

          <div className="mt-4">
            <SparklineChart
              values={cpuSeries}
              maxValue={100}
              strokeColor="var(--accent-text)"
              fillColor="var(--accent-soft)"
              label="CPU utilization live history chart"
            />
          </div>

          <div className="mt-3 flex items-center justify-between border-t border-[#2A2D34] pt-3 text-xs text-[#9BA1AE]">
            <span>Active startup services</span>
            <span className="font-mono tabular-nums text-[#E5E7EB]">{activeStartupCount} running</span>
          </div>
        </article>

        {/* RAM Panel */}
        <article className="flex flex-col justify-between rounded-xl border border-[#2E3138] bg-[#202227] p-5">
          <div>
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-xs font-semibold text-[#D1D5DB]">
                <MemoryStick className="h-4 w-4 text-[#34D399]" aria-hidden="true" />
                <span>Memory (RAM)</span>
              </div>
              <span className="font-mono text-xs tabular-nums text-[#9BA1AE]">
                {latest.ramTotalGb.toFixed(0)} GB DDR5
              </span>
            </div>

            <div className="mt-3 flex items-baseline justify-between">
              <div
                data-testid="live-ram-value"
                className="font-mono text-3xl font-semibold tabular-nums text-[#F3F4F6]"
              >
                {latest.ramUsedGb.toFixed(1)}{' '}
                <span className="text-base font-normal text-[#888E9B]">GB</span>
              </div>
              <span className="font-mono text-xs tabular-nums text-[#34D399]">
                {ramPercent}% used
              </span>
            </div>
          </div>

          <div className="mt-4">
            <SparklineChart
              values={ramSeries}
              maxValue={100}
              strokeColor="#34D399"
              fillColor="rgba(16, 185, 129, 0.14)"
              label="Memory usage live history chart"
            />
          </div>

          <div className="mt-3 flex items-center justify-between border-t border-[#2A2D34] pt-3 text-xs text-[#9BA1AE]">
            <span>Available · Standby cache</span>
            <span className="font-mono tabular-nums text-[#E5E7EB]">
              {ramAvailableGb} GB · {latest.ramStandbyGb.toFixed(2)} GB
            </span>
          </div>
        </article>

        {/* Disk Panel */}
        <article className="flex flex-col justify-between rounded-xl border border-[#2E3138] bg-[#202227] p-5">
          <div>
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-xs font-semibold text-[#D1D5DB]">
                <HardDrive className="h-4 w-4 text-[#FBBF24]" aria-hidden="true" />
                <span>Disk Usage (C:\)</span>
              </div>
              <span className="font-mono text-xs tabular-nums text-[#9BA1AE]">
                {latest.diskTotalGb.toFixed(0)} GB NVMe
              </span>
            </div>

            <div className="mt-3 flex items-baseline justify-between">
              <div
                data-testid="live-disk-value"
                className="font-mono text-3xl font-semibold tabular-nums text-[#F3F4F6]"
              >
                {latest.diskUsagePercent.toFixed(1)}%
              </div>
              <span className="font-mono text-xs tabular-nums text-[#9BA1AE]">
                {diskFreeGb} GB free
              </span>
            </div>
          </div>

          <div className="mt-4">
            <SparklineChart
              values={diskIoSeries}
              maxValue={100}
              strokeColor="#FBBF24"
              fillColor="rgba(245, 158, 11, 0.14)"
              label="Disk throughput live history chart"
            />
          </div>

          <div className="mt-3 flex items-center justify-between border-t border-[#2A2D34] pt-3 text-xs text-[#9BA1AE]">
            <span>Read / Write I/O</span>
            <span className="font-mono tabular-nums text-[#E5E7EB]">
              {latest.diskReadMbPerSec.toFixed(1)} / {latest.diskWriteMbPerSec.toFixed(1)} MB/s
            </span>
          </div>
        </article>
      </section>

      {/* Detailed Hardware & Resource Breakdown Table */}
      <section className="overflow-hidden rounded-xl border border-[#2E3138] bg-[#1C1E22]">
        <div className="flex items-center justify-between border-b border-[#2A2D34] px-5 py-3.5">
          <h2 className="text-sm font-semibold text-[#E5E7EB]">Live Subsystem Breakdown</h2>
          <span className="text-xs text-[#888E9B]">Updated automatically</span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-[#2A2D34] text-[#888E9B]">
                <th className="px-5 py-3 font-medium">Subsystem</th>
                <th className="px-5 py-3 font-medium">Current Reading</th>
                <th className="px-5 py-3 font-medium">Capacity / Headroom</th>
                <th className="px-5 py-3 text-right font-medium">Quick Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#262930] text-[#D1D5DB]">
              <tr className="hover:bg-[#22252B]">
                <td className="px-5 py-3 font-medium text-[#F3F4F6]">Processor & Background Tasks</td>
                <td className="px-5 py-3 font-mono tabular-nums">
                  {latest.cpuPercent.toFixed(1)}% · {latest.cpuClockGhz.toFixed(2)} GHz
                </td>
                <td className="px-5 py-3 font-mono tabular-nums text-[#9BA1AE]">
                  {activeStartupCount} active login items
                </td>
                <td className="px-5 py-3 text-right">
                  <button
                    type="button"
                    onClick={() => onNavigateTab('startup')}
                    className="btn-press inline-flex items-center gap-1 font-medium text-[var(--accent-text)] hover:underline whitespace-nowrap"
                  >
                    <span>Tune Startup</span>
                    <ArrowRight className="h-3 w-3" aria-hidden="true" />
                  </button>
                </td>
              </tr>

              <tr className="hover:bg-[#22252B]">
                <td className="px-5 py-3 font-medium text-[#F3F4F6]">Physical & Standby Memory</td>
                <td className="px-5 py-3 font-mono tabular-nums">
                  {latest.ramUsedGb.toFixed(2)} GB ({ramPercent}%)
                </td>
                <td className="px-5 py-3 font-mono tabular-nums text-[#9BA1AE]">
                  {ramAvailableGb} GB free · {latest.ramStandbyGb.toFixed(2)} GB standby
                </td>
                <td className="px-5 py-3 text-right">
                  <button
                    type="button"
                    onClick={onTrimMemory}
                    className="btn-press inline-flex items-center gap-1 font-medium text-[var(--accent-text)] hover:underline whitespace-nowrap"
                  >
                    <span>Trim Standby</span>
                    <ArrowRight className="h-3 w-3" aria-hidden="true" />
                  </button>
                </td>
              </tr>

              <tr className="hover:bg-[#22252B]">
                <td className="px-5 py-3 font-medium text-[#F3F4F6]">Primary System Volume (C:\)</td>
                <td className="px-5 py-3 font-mono tabular-nums">
                  {latest.diskUsedGb.toFixed(1)} / {latest.diskTotalGb.toFixed(0)} GB ({latest.diskUsagePercent.toFixed(1)}%)
                </td>
                <td className="px-5 py-3 font-mono tabular-nums text-[#9BA1AE]">
                  {reclaimableJunkLabel} reclaimable junk
                </td>
                <td className="px-5 py-3 text-right">
                  <button
                    type="button"
                    onClick={() => onNavigateTab('junk')}
                    className="btn-press inline-flex items-center gap-1 font-medium text-[var(--accent-text)] hover:underline whitespace-nowrap"
                  >
                    <span>Clean Disk</span>
                    <ArrowRight className="h-3 w-3" aria-hidden="true" />
                  </button>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
};
