import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Cpu,
  FileDown,
  HardDrive,
  Loader2,
  MemoryStick,
  Monitor,
  Play,
  RefreshCw,
  ShieldAlert,
  Terminal,
  Wrench,
} from 'lucide-react';
import { formatUptime, REPAIR_TASKS, type RepairTaskDefinition } from '../core/systemInfo';
import { triggerTextFileDownload } from '../core/report';
import type {
  HardwareSpecsSnapshot,
  RepairRunResult,
  RepairTaskId,
} from '../core/types';

interface RepairAndSpecsTabProps {
  specs: HardwareSpecsSnapshot;
  isRefreshingSpecs: boolean;
  onRefreshSpecs: () => void;
  onRunRepairTask: (taskId: RepairTaskId) => Promise<RepairRunResult>;
}

export const RepairAndSpecsTab: React.FC<RepairAndSpecsTabProps> = ({
  specs,
  isRefreshingSpecs,
  onRefreshSpecs,
  onRunRepairTask,
}) => {
  const [runningTaskId, setRunningTaskId] = useState<RepairTaskId | null>(null);
  const [livePercent, setLivePercent] = useState<number>(0);
  const [consoleLog, setConsoleLog] = useState<{
    taskTitle: string;
    command: string;
    ok: boolean;
    durationMs: number;
    lines: string[];
  } | null>(null);

  useEffect(() => {
    if (!runningTaskId) return;
    const unsub = window.rjspDesktop?.system.onOperationProgress?.((ev) => {
      if (ev.operation === 'repair' && (!ev.taskId || ev.taskId === runningTaskId)) {
        setLivePercent(ev.percent);
        if (ev.logLine) {
          setConsoleLog((prev) =>
            prev ? { ...prev, lines: [...prev.lines, ev.logLine!].slice(-250) } : prev
          );
        }
      }
    });
    return () => unsub?.();
  }, [runningTaskId]);

  const handleRunTask = async (task: RepairTaskDefinition) => {
    if (runningTaskId) return;
    setRunningTaskId(task.id);
    setLivePercent(5);
    setConsoleLog({
      taskTitle: task.title,
      command: task.command,
      ok: true,
      durationMs: 0,
      lines: [`Running: ${task.command}...`],
    });

    const res = await onRunRepairTask(task.id);
    setRunningTaskId(null);
    setLivePercent(100);
    setConsoleLog({
      taskTitle: task.title,
      command: task.command,
      ok: res.ok,
      durationMs: res.durationMs,
      lines: res.output.split(/\r?\n/).filter((l) => l.trim().length > 0),
    });
  };

  const handleExportSpecs = () => {
    triggerTextFileDownload(
      `RJSP-Hardware-Specs-${specs.hostname}.json`,
      JSON.stringify(specs, null, 2),
      'application/json'
    );
  };

  return (
    <div
      id="panel-repair"
      role="tabpanel"
      aria-labelledby="tab-repair"
      className="space-y-6"
    >
      {/* Top Header */}
      <section className="flex flex-col gap-4 rounded-xl border border-[#2E3138] bg-[#202227] p-5 lg:flex-row lg:items-center lg:justify-between">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2 text-xs text-[#9BA1AE]">
            <Wrench className="h-3.5 w-3.5 text-[var(--accent-text)]" aria-hidden="true" />
            <span>100% Offline-Ready Diagnostics</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono">{specs.hostname}</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono tabular-nums">Uptime {formatUptime(specs.uptimeHours)}</span>
          </div>
          <h1 className="text-lg font-semibold text-[#F3F4F6]">
            Windows Repair & Hardware Specs
          </h1>
          <p className="text-xs text-[#9BA1AE]">
            Run built-in Windows integrity & cache repair utilities and monitor local hardware inventory and drive SMART health offline.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handleExportSpecs}
            className="btn-press inline-flex h-9 items-center gap-1.5 rounded-lg border border-[#343842] bg-[#262930] px-3 text-xs font-medium text-[#E5E7EB] hover:bg-[#2E323B] whitespace-nowrap"
          >
            <FileDown className="h-3.5 w-3.5 text-[#34D399]" aria-hidden="true" />
            <span>Export Specs</span>
          </button>

          <button
            type="button"
            disabled={isRefreshingSpecs}
            onClick={onRefreshSpecs}
            className="btn-press inline-flex h-9 items-center gap-1.5 rounded-lg bg-[var(--accent-primary)] px-3.5 text-xs font-semibold text-white hover:bg-[var(--accent-hover)] disabled:opacity-60 whitespace-nowrap"
          >
            <RefreshCw
              className={`h-3.5 w-3.5 ${isRefreshingSpecs ? 'animate-spin' : ''}`}
              aria-hidden="true"
            />
            <span>{isRefreshingSpecs ? 'Reading...' : 'Refresh Hardware'}</span>
          </button>
        </div>
      </section>

      {/* Hardware Specs Summary Cards */}
      <section aria-label="Hardware specifications summary" className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-xl border border-[#2E3138] bg-[#1C1E22] p-4 space-y-1.5">
          <div className="flex items-center justify-between text-xs text-[#9BA1AE]">
            <span>Processor</span>
            <Cpu className="h-3.5 w-3.5 text-[var(--accent-text)]" aria-hidden="true" />
          </div>
          <div className="text-xs font-semibold text-[#F3F4F6] leading-snug">
            {specs.cpuModel}
          </div>
          <div className="font-mono text-[11px] tabular-nums text-[#888E9B]">
            {specs.cpuCores} Cores / {specs.cpuThreads} Threads · {specs.cpuBaseGhz} GHz
          </div>
        </div>

        <div className="rounded-xl border border-[#2E3138] bg-[#1C1E22] p-4 space-y-1.5">
          <div className="flex items-center justify-between text-xs text-[#9BA1AE]">
            <span>Memory</span>
            <MemoryStick className="h-3.5 w-3.5 text-[#34D399]" aria-hidden="true" />
          </div>
          <div className="font-mono text-sm font-semibold tabular-nums text-[#F3F4F6]">
            {specs.ramTotalGb.toFixed(0)} GB RAM
          </div>
          <div className="text-[11px] text-[#888E9B]">{specs.ramSummary}</div>
        </div>

        <div className="rounded-xl border border-[#2E3138] bg-[#1C1E22] p-4 space-y-1.5">
          <div className="flex items-center justify-between text-xs text-[#9BA1AE]">
            <span>Graphics</span>
            <Monitor className="h-3.5 w-3.5 text-[#FBBF24]" aria-hidden="true" />
          </div>
          <div className="text-xs font-semibold text-[#F3F4F6] leading-snug">
            {specs.gpuModel}
          </div>
          <div className="font-mono text-[11px] tabular-nums text-[#888E9B]">
            {specs.gpuVramGb > 0 ? `${specs.gpuVramGb} GB Dedicated VRAM` : 'Shared Video Memory'}
          </div>
        </div>

        <div className="rounded-xl border border-[#2E3138] bg-[#1C1E22] p-4 space-y-1.5">
          <div className="flex items-center justify-between text-xs text-[#9BA1AE]">
            <span>OS & Platform</span>
            <HardDrive className="h-3.5 w-3.5 text-[#818CF8]" aria-hidden="true" />
          </div>
          <div className="text-xs font-semibold text-[#F3F4F6] leading-snug">{specs.osName}</div>
          <div className="text-[11px] text-[#888E9B] truncate">
            {specs.motherboard} · BIOS {specs.biosVersion}
          </div>
        </div>
      </section>

      {/* Drive SMART Health Table */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold text-[#D1D5DB]">Physical Drives & SMART Health</h2>
          <span className="font-mono text-[11px] text-[#888E9B]">{specs.drives.length} drive(s)</span>
        </div>

        <div className="overflow-x-auto rounded-xl border border-[#2E3138] bg-[#1C1E22]">
          <table className="w-full min-w-[600px] border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-[#2A2D34] bg-[#181A1E] text-[11px] font-medium text-[#888E9B]">
                <th className="px-4 py-2.5">Drive Model</th>
                <th className="px-4 py-2.5">Interface / Type</th>
                <th className="px-4 py-2.5 text-right">Capacity</th>
                <th className="px-4 py-2.5 text-right">Temp</th>
                <th className="px-4 py-2.5 text-right">Wear</th>
                <th className="px-4 py-2.5 text-right">Power-On</th>
                <th className="px-4 py-2.5 text-right">Health</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#262930]">
              {specs.drives.map((drive) => {
                const statusColor =
                  drive.healthStatus === 'Healthy'
                    ? 'text-[#34D399]'
                    : drive.healthStatus === 'Warning'
                      ? 'text-[#FBBF24]'
                      : 'text-[#F87171]';
                return (
                  <tr key={drive.model} className="hover:bg-[#22252B]">
                    <td className="px-4 py-3 font-medium text-[#F3F4F6]">{drive.model}</td>
                    <td className="px-4 py-3 text-[#9BA1AE]">
                      {drive.interfaceType} · {drive.mediaType}
                    </td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums text-[#F3F4F6]">
                      {drive.sizeGb} GB
                    </td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums text-[#D1D5DB]">
                      {drive.temperatureC != null ? `${drive.temperatureC}°C` : '—'}
                    </td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums text-[#9BA1AE]">
                      {drive.wearPercent != null ? `${drive.wearPercent}%` : '—'}
                    </td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums text-[#9BA1AE]">
                      {drive.powerOnHours != null ? `${drive.powerOnHours.toLocaleString()}h` : '—'}
                    </td>
                    <td className={`px-4 py-3 text-right font-semibold ${statusColor}`}>
                      {drive.healthStatus}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      {/* Windows Repair Tools Grid */}
      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-semibold text-[#D1D5DB]">Windows Repair & Maintenance Tools</h2>
          <span className="text-xs text-[#888E9B]">
            Elevated utilities execute locally without external internet requirements
          </span>
        </div>

        <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3">
          {REPAIR_TASKS.map((task) => {
            const running = runningTaskId === task.id;
            return (
              <div
                key={task.id}
                className="flex flex-col justify-between rounded-xl border border-[#2E3138] bg-[#1C1E22] p-4"
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-sm font-semibold text-[#F3F4F6]">{task.title}</h3>
                    <span className="font-mono text-[10px] text-[#888E9B]">{task.category}</span>
                  </div>
                  <p className="mt-1.5 text-xs leading-relaxed text-[#9BA1AE]">
                    {task.description}
                  </p>
                  <div className="mt-3 rounded border border-[#2A2D34] bg-[#141619] px-2.5 py-1.5 font-mono text-[10px] text-[#9BA1AE] truncate">
                    {task.command}
                  </div>
                </div>

                <div className="mt-4 flex items-center justify-between border-t border-[#2A2D34] pt-3">
                  <span className="text-[11px] text-[#7C8290]">
                    ~{task.estimatedDuration}
                    {task.requiresAdmin ? ' · Admin' : ''}
                  </span>
                  <button
                    type="button"
                    disabled={Boolean(runningTaskId)}
                    onClick={() => handleRunTask(task)}
                    className="btn-press inline-flex h-8 items-center gap-1.5 rounded-md border border-[#343842] bg-[#262930] px-3 text-xs font-medium text-[#E5E7EB] hover:border-[var(--accent-primary)] hover:bg-[var(--accent-primary)] hover:text-white disabled:opacity-50 whitespace-nowrap"
                  >
                    {running ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                    ) : (
                      <Play className="h-3 w-3" aria-hidden="true" />
                    )}
                    <span>{running ? 'Running...' : 'Run Tool'}</span>
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Repair Console Output */}
      {consoleLog && (
        <section
          aria-live="polite"
          className="overflow-hidden rounded-xl border border-[#2E3138] bg-[#141619]"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#262930] bg-[#181A1E] px-4 py-2.5 text-xs">
            <div className="flex items-center gap-2">
              <Terminal className="h-3.5 w-3.5 text-[var(--accent-text)]" aria-hidden="true" />
              <span className="font-semibold text-[#F3F4F6]">{consoleLog.taskTitle}</span>
              {runningTaskId ? (
                <span className="text-[#FBBF24]">· Streaming ({livePercent}%)...</span>
              ) : consoleLog.ok ? (
                <span className="inline-flex items-center gap-1 text-[#34D399]">
                  <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                  Completed ({(consoleLog.durationMs / 1000).toFixed(1)}s)
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 text-[#FCA5A5]">
                  <ShieldAlert className="h-3.5 w-3.5" aria-hidden="true" />
                  Exited with warning
                </span>
              )}
            </div>
            <button
              type="button"
              onClick={() => setConsoleLog(null)}
              className="text-[11px] text-[#888E9B] hover:text-white"
            >
              Clear Output
            </button>
          </div>
          {runningTaskId && (
            <div className="h-1 w-full bg-[#1C1E22]">
              <div
                className="h-full bg-[var(--accent-primary)] transition-[width] duration-200 ease-out"
                style={{ width: `${livePercent}%` }}
              />
            </div>
          )}
          <pre className="max-h-60 overflow-y-auto p-4 font-mono text-xs leading-relaxed text-[#CBD5E1] whitespace-pre-wrap">
            {consoleLog.lines.join('\n')}
          </pre>
        </section>
      )}
    </div>
  );
};
