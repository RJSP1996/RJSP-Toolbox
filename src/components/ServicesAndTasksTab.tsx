import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CalendarClock,
  CheckCircle2,
  Cpu,
  Eye,
  Play,
  RefreshCw,
  Search,
  ShieldAlert,
  Square,
  Zap,
} from 'lucide-react';
import type {
  ActionResult,
  ScheduledTaskItem,
  ServiceStartupType,
  WindowsServiceItem,
} from '../core/types';

interface ServicesAndTasksTabProps {
  services: WindowsServiceItem[];
  scheduledTasks: ScheduledTaskItem[];
  onToggleServiceStatus: (serviceId: string) => Promise<ActionResult>;
  onChangeServiceStartup: (serviceId: string, startupType: ServiceStartupType) => Promise<ActionResult>;
  onPreviewTuneServices: () => void;
  onTuneRecommendedServices: () => Promise<ActionResult>;
  onToggleScheduledTask: (taskId: string) => Promise<ActionResult>;
  onRefreshServicesAndTasks: () => Promise<void> | void;
}

export const ServicesAndTasksTab: React.FC<ServicesAndTasksTabProps> = ({
  services,
  scheduledTasks,
  onToggleServiceStatus,
  onChangeServiceStartup,
  onPreviewTuneServices,
  onTuneRecommendedServices,
  onToggleScheduledTask,
  onRefreshServicesAndTasks,
}) => {
  const [section, setSection] = useState<'services' | 'tasks'>('services');
  const [query, setQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<string>('All');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [banner, setBanner] = useState<{ tone: 'ok' | 'warn'; text: string } | null>(null);

  const runningCount = useMemo(
    () => services.filter((s) => s.status === 'Running').length,
    [services]
  );
  const tunableCount = useMemo(
    () =>
      services.filter(
        (s) =>
          s.safeToDisable &&
          s.recommendedStartupType &&
          s.startupType !== s.recommendedStartupType
      ).length,
    [services]
  );
  const activeTasksCount = useMemo(
    () => scheduledTasks.filter((t) => t.state !== 'Disabled').length,
    [scheduledTasks]
  );

  const filteredServices = useMemo(() => {
    const q = query.trim().toLowerCase();
    return services.filter((svc) => {
      const matchesCategory = categoryFilter === 'All' || svc.category === categoryFilter;
      const matchesQuery =
        q.length === 0 ||
        svc.displayName.toLowerCase().includes(q) ||
        svc.name.toLowerCase().includes(q) ||
        svc.description.toLowerCase().includes(q);
      return matchesCategory && matchesQuery;
    });
  }, [services, query, categoryFilter]);

  const filteredTasks = useMemo(() => {
    const q = query.trim().toLowerCase();
    return scheduledTasks.filter(
      (t) =>
        q.length === 0 ||
        t.name.toLowerCase().includes(q) ||
        t.taskPath.toLowerCase().includes(q) ||
        t.publisher.toLowerCase().includes(q)
    );
  }, [scheduledTasks, query]);

  return (
    <div
      id="panel-services"
      role="tabpanel"
      aria-labelledby="tab-services"
      className="space-y-5"
    >
      {/* Header Banner */}
      <section className="flex flex-col gap-4 rounded-xl border border-[#2E3138] bg-[#202227] p-5 lg:flex-row lg:items-center lg:justify-between">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2 text-xs text-[#9BA1AE]">
            <Cpu className="h-3.5 w-3.5 text-[var(--accent-text)]" aria-hidden="true" />
            <span>
              <strong className="text-[#F3F4F6] tabular-nums">{runningCount}</strong> running services
            </span>
            <span aria-hidden="true">·</span>
            <span>
              <strong className="text-[#F3F4F6] tabular-nums">{activeTasksCount}</strong> active scheduled tasks
            </span>
            <span aria-hidden="true">·</span>
            <span className="text-[#34D399] tabular-nums">
              {tunableCount} safe optimization(s) available
            </span>
          </div>
          <h1 className="text-lg font-semibold text-[#F3F4F6]">
            Windows Services & Scheduled Tasks Manager
          </h1>
          <p className="text-xs text-[#9BA1AE]">
            Inspect background Windows services, switch startup types (Automatic / Manual / Disabled), and silence heavy telemetry scheduled tasks with rollback protection.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            disabled={busyId !== null}
            onClick={async () => {
              setBusyId('refresh');
              try {
                await onRefreshServicesAndTasks();
                setBanner({
                  tone: 'ok',
                  text: 'Refreshed Windows Service Control Manager and Task Scheduler state.',
                });
              } finally {
                setBusyId(null);
              }
            }}
            className="btn-press inline-flex h-9 items-center gap-1.5 rounded-lg border border-[#343842] bg-[#262930] px-3 text-xs font-medium text-[#E5E7EB] hover:bg-[#2E323B] disabled:opacity-50 whitespace-nowrap"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${busyId === 'refresh' ? 'animate-spin' : ''}`} aria-hidden="true" />
            <span>Refresh</span>
          </button>

          <button
            type="button"
            disabled={tunableCount === 0 || busyId !== null}
            onClick={onPreviewTuneServices}
            className="btn-press inline-flex h-9 items-center gap-1.5 rounded-lg border border-[#343842] bg-[#262930] px-3 text-xs font-medium text-[#E5E7EB] hover:bg-[#2E323B] disabled:opacity-50 whitespace-nowrap"
          >
            <Eye className="h-3.5 w-3.5 text-[var(--accent-text)]" aria-hidden="true" />
            <span>Dry-Run Diff</span>
          </button>

          <button
            type="button"
            disabled={tunableCount === 0 || busyId !== null}
            onClick={async () => {
              setBusyId('tune');
              try {
                const res = await onTuneRecommendedServices();
                setBanner({
                  tone: res.ok ? 'ok' : 'warn',
                  text: res.ok
                    ? res.output || 'Tuned safe background services and recorded a service rollback snapshot.'
                    : res.error || 'Could not update Windows services (Administrator privileges may be required).',
                });
              } finally {
                setBusyId(null);
              }
            }}
            className="btn-press inline-flex h-9 items-center gap-1.5 rounded-lg bg-[var(--accent-primary)] px-3.5 text-xs font-semibold text-white hover:bg-[var(--accent-hover)] disabled:opacity-50 whitespace-nowrap"
          >
            <Zap className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Tune Safe Services ({tunableCount})</span>
          </button>
        </div>
      </section>

      {banner && (
        <div
          role="status"
          className={`flex items-center justify-between gap-2 rounded-lg border px-4 py-2.5 text-xs ${
            banner.tone === 'warn'
              ? 'border-[#523D22] bg-[#271F14] text-[#FDE68A]'
              : 'border-[#2F3B36] bg-[#1C2622] text-[#A7F3D0]'
          }`}
        >
          <div className="flex items-center gap-2">
            {banner.tone === 'warn' ? (
              <AlertTriangle className="h-4 w-4 shrink-0 text-[#FBBF24]" aria-hidden="true" />
            ) : (
              <CheckCircle2 className="h-4 w-4 shrink-0 text-[#34D399]" aria-hidden="true" />
            )}
            <span>{banner.text}</span>
          </div>
          <button
            type="button"
            onClick={() => setBanner(null)}
            className="text-xs opacity-75 hover:opacity-100 shrink-0"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Mode Switcher & Search */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap items-center gap-2">
          <div
            role="group"
            aria-label="Manager view switcher"
            className="inline-flex rounded-lg border border-[#2E3138] bg-[#1C1E22] p-0.5"
          >
            <button
              type="button"
              onClick={() => setSection('services')}
              className={`btn-press inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium ${
                section === 'services'
                  ? 'bg-[#282B33] text-[#F3F4F6]'
                  : 'text-[#888E9B] hover:text-[#D1D5DB]'
              }`}
            >
              <Cpu className="h-3.5 w-3.5 text-[var(--accent-text)]" aria-hidden="true" />
              <span>Windows Services ({services.length})</span>
            </button>
            <button
              type="button"
              onClick={() => setSection('tasks')}
              className={`btn-press inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium ${
                section === 'tasks'
                  ? 'bg-[#282B33] text-[#F3F4F6]'
                  : 'text-[#888E9B] hover:text-[#D1D5DB]'
              }`}
            >
              <CalendarClock className="h-3.5 w-3.5 text-[var(--accent-text)]" aria-hidden="true" />
              <span>Scheduled Tasks ({scheduledTasks.length})</span>
            </button>
          </div>

          {section === 'services' && (
            <div className="flex flex-wrap items-center gap-1">
              {['All', 'Telemetry', 'Performance', 'Networking', 'Update', 'System'].map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setCategoryFilter(cat)}
                  className={`btn-press rounded-md px-2.5 py-1 text-[11px] font-medium ${
                    categoryFilter === cat
                      ? 'bg-[var(--accent-soft)] text-[var(--accent-text)]'
                      : 'text-[#888E9B] hover:bg-[#202227] hover:text-[#D1D5DB]'
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>
          )}
        </div>

        <label className="relative block sm:w-64">
          <Search
            className="pointer-events-none absolute left-2.5 top-2.5 h-3.5 w-3.5 text-[#7C8290]"
            aria-hidden="true"
          />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={
              section === 'services' ? 'Search services...' : 'Search scheduled tasks...'
            }
            className="h-8 w-full rounded-lg border border-[#2E3138] bg-[#1C1E22] pl-8 pr-3 text-xs text-[#F3F4F6] placeholder-[#6E7480] focus:border-[var(--accent-primary)] focus:outline-none"
          />
        </label>
      </div>

      {/* Services List */}
      {section === 'services' ? (
        <div className="divide-y divide-[#262930] overflow-hidden rounded-xl border border-[#2E3138] bg-[#1C1E22]">
          {filteredServices.map((svc) => {
            const running = svc.status === 'Running';
            const isProtected = !svc.safeToDisable;
            return (
              <div
                key={svc.id}
                className="flex flex-col gap-3 px-4 py-3.5 lg:flex-row lg:items-center lg:justify-between"
              >
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-semibold text-[#F3F4F6]">{svc.displayName}</span>
                    <span className="rounded bg-[#141619] px-1.5 py-0.5 font-mono text-[10px] text-[#9BA1AE]">
                      {svc.name}
                    </span>
                    <span className="rounded border border-[#2E3138] bg-[#202227] px-1.5 py-0.5 text-[10px] text-[#9BA1AE]">
                      {svc.category}
                    </span>
                    {isProtected && (
                      <span className="inline-flex items-center gap-1 text-[10px] font-medium text-[#FBBF24]">
                        <ShieldAlert className="h-3 w-3" aria-hidden="true" />
                        Core Windows
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-[#888E9B]">{svc.description}</p>
                </div>

                <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                  <span className="font-mono text-[11px] tabular-nums text-[#9BA1AE]">
                    ~{svc.ramMb} MB
                  </span>

                  <span
                    className={`inline-flex items-center gap-1.5 rounded-md border px-2 py-1 text-[11px] font-medium ${
                      running
                        ? 'border-[#2F3B36] bg-[#1C2622] text-[#34D399]'
                        : 'border-[#2E3138] bg-[#181A1E] text-[#888E9B]'
                    }`}
                  >
                    <span
                      className={`h-1.5 w-1.5 rounded-full ${
                        running ? 'bg-[#34D399]' : 'bg-[#6E7480]'
                      }`}
                    />
                    {svc.status}
                  </span>

                  <select
                    aria-label={`Startup type for ${svc.displayName}`}
                    value={svc.startupType}
                    disabled={isProtected || busyId === svc.id}
                    onChange={async (e) => {
                      const nextType = e.target.value as ServiceStartupType;
                      setBusyId(svc.id);
                      try {
                        const res = await onChangeServiceStartup(svc.id, nextType);
                        setBanner({
                          tone: res.ok ? 'ok' : 'warn',
                          text: res.ok
                            ? `Updated ${svc.displayName} startup type to ${nextType}.`
                            : res.error || `Failed to change startup type for ${svc.displayName}.`,
                        });
                      } finally {
                        setBusyId(null);
                      }
                    }}
                    className="h-8 rounded-md border border-[#343842] bg-[#262930] px-2 text-xs text-[#E5E7EB] focus:border-[var(--accent-primary)] focus:outline-none disabled:opacity-50"
                  >
                    <option value="Automatic">Automatic</option>
                    <option value="Manual">Manual</option>
                    <option value="Disabled">Disabled</option>
                  </select>

                  <button
                    type="button"
                    disabled={isProtected || svc.startupType === 'Disabled' || busyId === svc.id}
                    onClick={async () => {
                      setBusyId(svc.id);
                      try {
                        const res = await onToggleServiceStatus(svc.id);
                        setBanner({
                          tone: res.ok ? 'ok' : 'warn',
                          text: res.ok
                            ? `${running ? 'Stopped' : 'Started'} ${svc.displayName}.`
                            : res.error || `Unable to ${running ? 'stop' : 'start'} ${svc.displayName}.`,
                        });
                      } finally {
                        setBusyId(null);
                      }
                    }}
                    className="btn-press inline-flex h-8 items-center gap-1.5 rounded-md border border-[#343842] bg-[#262930] px-2.5 text-xs font-medium text-[#E5E7EB] hover:bg-[#2E323B] disabled:cursor-not-allowed disabled:opacity-50 whitespace-nowrap"
                  >
                    {running ? (
                      <>
                        <Square className="h-3 w-3 text-[#FCA5A5]" aria-hidden="true" />
                        <span>Stop</span>
                      </>
                    ) : (
                      <>
                        <Play className="h-3 w-3 text-[#34D399]" aria-hidden="true" />
                        <span>Start</span>
                      </>
                    )}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        /* Scheduled Tasks List */
        <div className="divide-y divide-[#262930] overflow-hidden rounded-xl border border-[#2E3138] bg-[#1C1E22]">
          {filteredTasks.map((task) => {
            const disabled = task.state === 'Disabled';
            return (
              <div
                key={task.id}
                className="flex flex-col gap-3 px-4 py-3.5 lg:flex-row lg:items-center lg:justify-between"
              >
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-semibold text-[#F3F4F6]">{task.name}</span>
                    <span
                      className={`rounded px-1.5 py-0.5 text-[10px] font-semibold uppercase ${
                        task.impact === 'high'
                          ? 'bg-[#2B191B] text-[#FCA5A5]'
                          : task.impact === 'medium'
                            ? 'bg-[#292218] text-[#FCD34D]'
                            : 'bg-[#192420] text-[#6EE7B7]'
                      }`}
                    >
                      {task.impact} impact
                    </span>
                    {!task.safeToDisable && (
                      <span className="inline-flex items-center gap-1 text-[10px] font-medium text-[#FBBF24]">
                        <ShieldAlert className="h-3 w-3" aria-hidden="true" />
                        Essential Maintenance
                      </span>
                    )}
                  </div>
                  <div className="truncate font-mono text-[11px] text-[#7C8290]">
                    {task.taskPath}
                  </div>
                  <div className="flex flex-wrap items-center gap-3 text-[11px] text-[#888E9B]">
                    <span>Trigger: {task.trigger}</span>
                    <span aria-hidden="true">·</span>
                    <span>Last run: {task.lastRun}</span>
                    <span aria-hidden="true">·</span>
                    <span>Next: {disabled ? 'Disabled' : task.nextRun}</span>
                  </div>
                </div>

                <div className="flex items-center gap-3 shrink-0">
                  <span
                    className={`rounded-md border px-2.5 py-1 text-[11px] font-medium ${
                      disabled
                        ? 'border-[#2E3138] bg-[#181A1E] text-[#888E9B]'
                        : 'border-[#2F3B36] bg-[#1C2622] text-[#34D399]'
                    }`}
                  >
                    {task.state}
                  </span>

                  <button
                    type="button"
                    disabled={!task.safeToDisable || busyId === task.id}
                    onClick={async () => {
                      setBusyId(task.id);
                      try {
                        const res = await onToggleScheduledTask(task.id);
                        setBanner({
                          tone: res.ok ? 'ok' : 'warn',
                          text: res.ok
                            ? `${disabled ? 'Enabled' : 'Disabled'} scheduled task ${task.name}.`
                            : res.error || `Unable to update scheduled task ${task.name}.`,
                        });
                      } finally {
                        setBusyId(null);
                      }
                    }}
                    className="btn-press inline-flex h-8 items-center gap-1.5 rounded-md border border-[#343842] bg-[#262930] px-3 text-xs font-medium text-[#E5E7EB] hover:bg-[#2E323B] disabled:cursor-not-allowed disabled:opacity-50 whitespace-nowrap"
                  >
                    <span>{disabled ? 'Enable Task' : 'Disable Task'}</span>
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
