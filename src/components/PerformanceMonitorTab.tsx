import React, { useMemo, useState } from 'react';
import {
  Activity,
  Cpu,
  HardDrive,
  MemoryStick,
  Pause,
  Play,
  ArrowRight,
  PowerOff,
  Search,
  CheckCircle2,
  Thermometer,
  Wifi,
  AlertTriangle,
} from 'lucide-react';
import {
  filterAndSortProcesses,
  type ProcessEntry,
  type ProcessPriorityClass,
  type TelemetrySample,
} from '../core/telemetry';
import type { TabId } from '../core/types';
import { SparklineChart } from './SparklineChart';

interface PerformanceMonitorTabProps {
  history: TelemetrySample[];
  processes: ProcessEntry[];
  sampleIntervalMs: 1000 | 2000 | 5000;
  isPaused: boolean;
  activeStartupCount: number;
  reclaimableJunkLabel: string;
  tempAlertThresholdC: number;
  onChangeInterval: (ms: 1000 | 2000 | 5000) => void;
  onTogglePause: () => void;
  onTrimMemory: () => Promise<{ ok: boolean; trimmedMb?: number }> | void;
  onEndProcess: (pid: number) => Promise<{ ok: boolean; entry?: ProcessEntry; error?: string }>;
  onChangeProcessPriority: (
    pid: number,
    priority: ProcessPriorityClass
  ) => Promise<{ ok: boolean; entry?: ProcessEntry; error?: string }>;
  onNavigateTab: (tab: TabId) => void;
}

const PRIORITY_OPTIONS: ProcessPriorityClass[] = [
  'Below Normal',
  'Normal',
  'Above Normal',
  'High',
];

export const PerformanceMonitorTab: React.FC<PerformanceMonitorTabProps> = ({
  history,
  processes,
  sampleIntervalMs,
  isPaused,
  activeStartupCount,
  reclaimableJunkLabel,
  tempAlertThresholdC,
  onChangeInterval,
  onTogglePause,
  onTrimMemory,
  onEndProcess,
  onChangeProcessPriority,
  onNavigateTab,
}) => {
  const [procQuery, setProcQuery] = useState('');
  const [sortBy, setSortBy] = useState<'ram' | 'cpu' | 'name'>('ram');
  const [busyPid, setBusyPid] = useState<number | null>(null);
  const [actionBanner, setActionBanner] = useState<{ tone: 'ok' | 'warn'; text: string } | null>(null);

  const latest = history[history.length - 1];
  const cpuSeries = useMemo(() => history.map((h) => h.cpuPercent), [history]);
  const ramSeries = useMemo(() => history.map((h) => h.ramPercent), [history]);
  const gpuSeries = useMemo(() => history.map((h) => h.gpuPercent), [history]);
  const netSeries = useMemo(
    () => history.map((h) => Number((h.netDownMbps + h.netUpMbps).toFixed(1))),
    [history]
  );
  const pingSeries = useMemo(() => history.map((h) => h.pingDnsMs), [history]);

  const peakNet = useMemo(() => Math.max(50, ...netSeries), [netSeries]);
  const peakPing = useMemo(() => Math.max(40, ...pingSeries), [pingSeries]);

  const visibleProcesses = useMemo(
    () => filterAndSortProcesses(processes, procQuery, sortBy),
    [processes, procQuery, sortBy]
  );

  if (!latest) return null;

  const isCpuHot = latest.cpuTempCelsius >= tempAlertThresholdC;
  const isGpuHot = latest.gpuTempCelsius >= tempAlertThresholdC;
  const thermalWarning = isCpuHot || isGpuHot;

  const handleTerminate = async (pid: number) => {
    if (busyPid !== null) return;
    setBusyPid(pid);
    try {
      const res = await onEndProcess(pid);
      if (res.ok && res.entry) {
        setActionBanner({
          tone: 'ok',
          text: `Terminated ${res.entry.name} (PID ${res.entry.pid}) and reclaimed ${res.entry.memoryMb} MB active RAM.`,
        });
      } else {
        setActionBanner({
          tone: 'warn',
          text: res.error || `Failed to terminate PID ${pid} (protected process or requires Administrator).`,
        });
      }
    } finally {
      setBusyPid(null);
    }
  };

  const handlePriorityChange = async (pid: number, priority: ProcessPriorityClass) => {
    if (busyPid !== null) return;
    setBusyPid(pid);
    try {
      const res = await onChangeProcessPriority(pid, priority);
      if (res.ok && res.entry) {
        setActionBanner({
          tone: 'ok',
          text: `Updated ${res.entry.name} (PID ${res.entry.pid}) scheduling to ${priority}.`,
        });
      } else {
        setActionBanner({
          tone: 'warn',
          text: res.error || `Unable to update priority for PID ${pid} (Administrator privileges may be required).`,
        });
      }
    } finally {
      setBusyPid(null);
    }
  };

  return (
    <div
      id="panel-monitor"
      role="tabpanel"
      aria-labelledby="tab-monitor"
      className="space-y-5"
    >
      {/* Controls Header */}
      <section className="flex flex-col gap-4 rounded-xl border border-[#2E3138] bg-[#202227] p-5 lg:flex-row lg:items-center lg:justify-between">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <Activity className="h-4 w-4 text-[var(--accent-text)]" aria-hidden="true" />
            <h1 className="text-lg font-semibold text-[#F3F4F6]">Live Performance Monitor</h1>
          </div>
          <p className="text-xs text-[#9BA1AE] tabular-nums">
            {isPaused
              ? 'Telemetry sampling paused'
              : `Live hardware sampling every ${sampleIntervalMs / 1000}s`}{' '}
            · CPU {latest.cpuTempCelsius.toFixed(0)} °C · GPU {latest.gpuTempCelsius.toFixed(0)} °C
            · DNS {latest.pingDnsMs.toFixed(1)} ms
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <div
            role="group"
            aria-label="Telemetry polling interval"
            className="flex items-center rounded-lg border border-[#2F333C] bg-[#17181C] p-0.5"
          >
            {([1000, 2000, 5000] as const).map((ms) => {
              const selected = sampleIntervalMs === ms;
              return (
                <button
                  key={ms}
                  type="button"
                  onClick={() => onChangeInterval(ms)}
                  aria-pressed={selected}
                  className={`btn-press rounded-md px-2.5 py-1 font-mono text-xs font-medium ${
                    selected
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
            className="btn-press flex h-9 items-center gap-1.5 rounded-lg border border-[#343842] bg-[#262930] px-3 text-xs font-medium text-[#E5E7EB] hover:bg-[#2E323B] whitespace-nowrap"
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
            onClick={async () => {
              const res = await onTrimMemory();
              const trimmedText =
                res && typeof res.trimmedMb === 'number' && res.trimmedMb > 0
                  ? `Trimmed ${res.trimmedMb} MB standby working-set memory.`
                  : 'Trimmed standby working-set memory across background pages.';
              setActionBanner({
                tone: res && res.ok === false ? 'warn' : 'ok',
                text: res && res.ok === false ? 'Standby memory trim failed.' : trimmedText,
              });
            }}
            className="btn-press flex h-9 items-center gap-1.5 rounded-lg bg-[var(--accent-primary)] px-3.5 text-xs font-semibold text-white hover:bg-[var(--accent-hover)] whitespace-nowrap"
          >
            <MemoryStick className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Trim Standby RAM</span>
          </button>
        </div>
      </section>

      {thermalWarning && (
        <div
          role="status"
          className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[#523D22] bg-[#271F14] px-4 py-2.5 text-xs text-[#FDE68A]"
        >
          <div className="flex items-center gap-2">
            <AlertTriangle className="h-4 w-4 shrink-0 text-[#FBBF24]" aria-hidden="true" />
            <span>
              Thermal Watch: CPU {latest.cpuTempCelsius.toFixed(0)} °C / GPU{' '}
              {latest.gpuTempCelsius.toFixed(0)} °C crossed your {tempAlertThresholdC} °C threshold.
              Consider switching to Balanced Power Plan or trimming heavy background tasks.
            </span>
          </div>
          <button
            type="button"
            onClick={() => onNavigateTab('privacy')}
            className="font-medium text-[var(--accent-text)] hover:underline whitespace-nowrap"
          >
            Adjust Power Plan
          </button>
        </div>
      )}

      {actionBanner && (
        <div
          className={`flex items-center justify-between gap-3 rounded-lg border px-4 py-2.5 text-xs ${
            actionBanner.tone === 'warn'
              ? 'border-[#523D22] bg-[#271F14] text-[#FDE68A]'
              : 'border-[#2F3B36] bg-[#1C2622] text-[#A7F3D0]'
          }`}
          aria-live="polite"
        >
          <div className="flex items-center gap-2">
            {actionBanner.tone === 'warn' ? (
              <AlertTriangle className="h-4 w-4 shrink-0 text-[#FBBF24]" aria-hidden="true" />
            ) : (
              <CheckCircle2 className="h-4 w-4 shrink-0 text-[#34D399]" aria-hidden="true" />
            )}
            <span>{actionBanner.text}</span>
          </div>
          <button
            type="button"
            onClick={() => setActionBanner(null)}
            className="text-xs opacity-75 hover:opacity-100"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Row 1: CPU + RAM + GPU Telemetry Charts with Thermal Readouts */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <section className="rounded-xl border border-[#2E3138] bg-[#1C1E22] p-5 space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 text-xs font-medium text-[#9BA1AE]">
              <Cpu className="h-4 w-4 text-[var(--accent-text)]" aria-hidden="true" />
              <span>CPU Utilization &amp; Thermals</span>
            </div>
            <div className="flex items-center gap-2 font-mono tabular-nums">
              <span
                className={`inline-flex items-center gap-1 text-xs ${
                  isCpuHot ? 'text-[#FBBF24]' : 'text-[#9BA1AE]'
                }`}
              >
                <Thermometer className="h-3.5 w-3.5" aria-hidden="true" />
                {latest.cpuTempCelsius.toFixed(0)} °C
              </span>
              <span className="text-lg font-semibold text-[#F3F4F6]">
                {latest.cpuPercent.toFixed(1)}%
              </span>
            </div>
          </div>
          <SparklineChart
            values={cpuSeries}
            maxValue={100}
            strokeColor="var(--accent-primary)"
            fillColor="var(--accent-soft)"
            label="CPU utilization trend chart"
          />
          <div className="flex items-center justify-between text-[11px] text-[#7C8290]">
            <span>{isCpuHot ? 'Thermal Status: Elevated' : 'Thermal Status: Nominal'}</span>
            <button
              type="button"
              onClick={() => onNavigateTab('startup')}
              className="inline-flex items-center gap-1 font-medium text-[var(--accent-text)] hover:underline"
            >
              <span>Startup ({activeStartupCount})</span>
              <ArrowRight className="h-3 w-3" aria-hidden="true" />
            </button>
          </div>
        </section>

        <section className="rounded-xl border border-[#2E3138] bg-[#1C1E22] p-5 space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 text-xs font-medium text-[#9BA1AE]">
              <MemoryStick className="h-4 w-4 text-[#34D399]" aria-hidden="true" />
              <span>Memory Allocation</span>
            </div>
            <span className="font-mono text-lg font-semibold tabular-nums text-[#F3F4F6]">
              {latest.ramUsedGb.toFixed(1)}{' '}
              <span className="text-xs font-normal text-[#888E9B]">
                / {latest.ramTotalGb.toFixed(0)} GB ({latest.ramPercent}%)
              </span>
            </span>
          </div>
          <SparklineChart
            values={ramSeries}
            maxValue={100}
            strokeColor="#10B981"
            fillColor="rgba(16, 185, 129, 0.16)"
            label="Memory allocation trend chart"
          />
          <div className="flex items-center justify-between text-[11px] text-[#7C8290]">
            <span>Paged &amp; working-set pages tracked</span>
            <span>Real-time allocation</span>
          </div>
        </section>

        <section className="rounded-xl border border-[#2E3138] bg-[#1C1E22] p-5 space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 text-xs font-medium text-[#9BA1AE]">
              <Activity className="h-4 w-4 text-[#818CF8]" aria-hidden="true" />
              <span>GPU Core, VRAM &amp; Thermals</span>
            </div>
            <div className="flex items-center gap-2 font-mono tabular-nums">
              <span
                className={`inline-flex items-center gap-1 text-xs ${
                  isGpuHot ? 'text-[#FBBF24]' : 'text-[#9BA1AE]'
                }`}
              >
                <Thermometer className="h-3.5 w-3.5" aria-hidden="true" />
                {latest.gpuTempCelsius.toFixed(0)} °C
              </span>
              <span className="text-lg font-semibold text-[#F3F4F6]">
                {latest.gpuPercent.toFixed(0)}%
              </span>
            </div>
          </div>
          <SparklineChart
            values={gpuSeries}
            maxValue={100}
            strokeColor="#818CF8"
            fillColor="rgba(129, 140, 248, 0.18)"
            label="GPU utilization trend chart"
          />
          <div className="flex items-center justify-between text-[11px] text-[#7C8290] tabular-nums">
            <span className="truncate pr-2">{latest.gpuName}</span>
            <span className="font-mono text-[#D1D5DB] shrink-0">
              VRAM {latest.gpuVramUsedGb.toFixed(1)} / {latest.gpuVramTotalGb.toFixed(0)} GB
            </span>
          </div>
        </section>
      </div>

      {/* Row 2: Network Throughput + Gateway & DNS Ping Latency + Multi-Drive Storage */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <section className="rounded-xl border border-[#2E3138] bg-[#1C1E22] p-5 space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 text-xs font-medium text-[#9BA1AE]">
              <Wifi className="h-4 w-4 text-[#FBBF24]" aria-hidden="true" />
              <span>Network Throughput</span>
            </div>
            <span className="font-mono text-xs font-semibold tabular-nums text-[#F3F4F6]">
              ↓ {latest.netDownMbps.toFixed(1)} Mbps · ↑ {latest.netUpMbps.toFixed(1)} Mbps
            </span>
          </div>
          <SparklineChart
            values={netSeries}
            maxValue={peakNet}
            strokeColor="#F59E0B"
            fillColor="rgba(245, 158, 11, 0.16)"
            label="Network throughput trend chart"
          />
          <div className="flex items-center justify-between text-[11px] text-[#7C8290]">
            <span className="truncate">{latest.netAdapterName}</span>
            <span>IPv4 active link</span>
          </div>
        </section>

        <section className="rounded-xl border border-[#2E3138] bg-[#1C1E22] p-5 space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 text-xs font-medium text-[#9BA1AE]">
              <Activity className="h-4 w-4 text-[#38BDF8]" aria-hidden="true" />
              <span>Gateway &amp; DNS Ping</span>
            </div>
            <span className="font-mono text-xs font-semibold tabular-nums text-[#F3F4F6]">
              GW {latest.pingGatewayMs.toFixed(1)}ms · DNS {latest.pingDnsMs.toFixed(1)}ms
            </span>
          </div>
          <SparklineChart
            values={pingSeries}
            maxValue={peakPing}
            strokeColor="#38BDF8"
            fillColor="rgba(56, 189, 248, 0.16)"
            label="DNS latency ping trend chart"
          />
          <div className="flex items-center justify-between text-[11px] text-[#7C8290] tabular-nums">
            <span>Target: 1.1.1.1 Resolver</span>
            <span
              className={
                latest.packetLossPercent > 0 ? 'font-mono text-[#FBBF24]' : 'font-mono text-[#34D399]'
              }
            >
              {latest.packetLossPercent.toFixed(1)}% loss
            </span>
          </div>
        </section>

        <section className="rounded-xl border border-[#2E3138] bg-[#1C1E22] p-5 space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 text-xs font-medium text-[#9BA1AE]">
              <HardDrive className="h-4 w-4 text-[var(--accent-text)]" aria-hidden="true" />
              <span>Storage Volumes &amp; Drive Health</span>
            </div>
            <button
              type="button"
              onClick={() => onNavigateTab('junk')}
              className="inline-flex items-center gap-1 text-xs font-medium text-[var(--accent-text)] hover:underline whitespace-nowrap"
            >
              <span>Junk ({reclaimableJunkLabel})</span>
              <ArrowRight className="h-3 w-3" aria-hidden="true" />
            </button>
          </div>

          <div className="space-y-3">
            {latest.volumes.map((vol) => {
              const pct = Math.min(100, Math.round((vol.usedGb / Math.max(1, vol.totalGb)) * 100));
              return (
                <div key={vol.mount} className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs tabular-nums">
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="font-mono font-semibold text-[#F3F4F6]">{vol.mount}</span>
                      <span className="truncate text-[#9BA1AE]">{vol.label}</span>
                    </div>
                    <div className="flex items-center gap-2 shrink-0 font-mono text-[11px]">
                      <span
                        className={
                          vol.healthStatus === 'Healthy' ? 'text-[#34D399]' : 'text-[#FBBF24]'
                        }
                      >
                        {vol.healthStatus}
                      </span>
                      <span className="text-[#D1D5DB]">
                        {vol.usedGb.toFixed(0)}/{vol.totalGb.toFixed(0)} GB ({pct}%)
                      </span>
                    </div>
                  </div>
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#262930]">
                    <div
                      className="h-full rounded-full bg-[var(--accent-primary)] transition-[width] duration-300"
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      </div>

      {/* Live Per-Process Monitor with Search, Sort & Priority Controls */}
      <section aria-label="Live active processes" className="space-y-3">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-sm font-semibold text-[#D1D5DB]">
              Active Processes ({visibleProcesses.length})
            </h2>
            <p className="text-xs text-[#888E9B]">
              Search processes, sort by CPU/RAM/Name, tune scheduling priority, or end tasks.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative w-full sm:w-56">
              <Search
                className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-[#7C8290]"
                aria-hidden="true"
              />
              <input
                type="search"
                value={procQuery}
                onChange={(e) => setProcQuery(e.target.value)}
                placeholder="Filter processes or PID..."
                aria-label="Filter processes"
                className="h-8 w-full rounded-lg border border-[#2E3138] bg-[#1C1E22] pl-8 pr-3 text-xs text-[#F3F4F6] placeholder-[#6E7480] focus:border-[var(--accent-primary)] focus:outline-none"
              />
            </div>

            <div
              role="group"
              aria-label="Sort active processes"
              className="flex items-center rounded-lg border border-[#2E3138] bg-[#1C1E22] p-0.5"
            >
              {(
                [
                  { id: 'ram', label: 'RAM' },
                  { id: 'cpu', label: 'CPU' },
                  { id: 'name', label: 'Name' },
                ] as const
              ).map((opt) => {
                const selected = sortBy === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    aria-pressed={selected}
                    onClick={() => setSortBy(opt.id)}
                    className={`btn-press rounded-md px-2.5 py-1 text-xs font-medium ${
                      selected ? 'bg-[#282B33] text-[#F3F4F6]' : 'text-[#888E9B] hover:text-[#D1D5DB]'
                    }`}
                  >
                    Sort: {opt.label}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        <div className="divide-y divide-[#262930] overflow-hidden rounded-xl border border-[#2E3138] bg-[#1C1E22]">
          {visibleProcesses.length === 0 ? (
            <div className="px-4 py-6 text-center text-xs text-[#888E9B]">
              No active processes match your filter.
            </div>
          ) : (
            visibleProcesses.map((proc) => (
              <div
                key={proc.pid}
                className="flex flex-col gap-3 px-4 py-3 hover:bg-[#22252B] sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-medium text-[#F3F4F6] truncate">
                        {proc.name}
                      </span>
                      <span className="font-mono text-[11px] text-[#7C8290] tabular-nums">
                        PID {proc.pid}
                      </span>
                      <span className="text-[11px] text-[#888E9B]">· {proc.category}</span>
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-4 sm:justify-end shrink-0">
                  <div className="flex items-center gap-4 font-mono text-xs tabular-nums">
                    <span className="w-16 text-right text-[#D1D5DB]">
                      {proc.cpuPercent.toFixed(1)}% CPU
                    </span>
                    <span className="w-20 text-right text-[#F3F4F6] font-semibold">
                      {proc.memoryMb} MB
                    </span>
                  </div>

                  <label className="flex items-center gap-1.5 text-[11px] text-[#888E9B]">
                    <span className="sr-only">Priority for {proc.name}</span>
                    <select
                      aria-label={`Priority for ${proc.name}`}
                      disabled={proc.protectedProcess || busyPid === proc.pid}
                      value={proc.priority}
                      onChange={(e) =>
                        void handlePriorityChange(proc.pid, e.target.value as ProcessPriorityClass)
                      }
                      className="h-7 rounded-md border border-[#323640] bg-[#17181C] px-2 text-[11px] font-medium text-[#D1D5DB] focus:border-[var(--accent-primary)] focus:outline-none disabled:opacity-45"
                    >
                      {PRIORITY_OPTIONS.map((p) => (
                        <option key={p} value={p}>
                          {p}
                        </option>
                      ))}
                    </select>
                  </label>

                  <button
                    type="button"
                    disabled={proc.protectedProcess || busyPid === proc.pid}
                    onClick={() => void handleTerminate(proc.pid)}
                    aria-label={`End task ${proc.name}`}
                    className="btn-press inline-flex h-8 items-center gap-1.5 rounded-md border border-[#3B3E47] bg-[#252830] px-3 text-xs font-medium text-[#E5E7EB] hover:border-[#7F363B] hover:bg-[#3A2225] hover:text-white disabled:cursor-not-allowed disabled:opacity-40 whitespace-nowrap"
                  >
                    <PowerOff className="h-3.5 w-3.5 text-[#FCA5A5]" aria-hidden="true" />
                    <span>{proc.protectedProcess ? 'System' : 'End Task'}</span>
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      </section>
    </div>
  );
};
