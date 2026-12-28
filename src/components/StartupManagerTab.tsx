import React, { useMemo, useState } from 'react';
import {
  Zap,
  Search,
  AlertTriangle,
  ShieldCheck,
  Clock,
  CheckCircle2,
} from 'lucide-react';
import {
  calculateStartupSummary,
  filterStartupItems,
  formatBootDelay,
} from '../core/engine';
import type { StartupImpact, StartupItem } from '../core/types';

interface StartupManagerTabProps {
  items: StartupItem[];
  onToggleItem: (id: string) => void;
  onAutoOptimizeStartup: () => { disabledCount: number; bootSavedSeconds: number };
}

type FilterOption = 'all' | StartupImpact | 'enabled' | 'disabled';

export const StartupManagerTab: React.FC<StartupManagerTabProps> = ({
  items,
  onToggleItem,
  onAutoOptimizeStartup,
}) => {
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<FilterOption>('all');
  const [lastBanner, setLastBanner] = useState<string | null>(null);

  const summary = useMemo(() => calculateStartupSummary(items), [items]);
  const visibleItems = useMemo(
    () => filterStartupItems(items, query, filter),
    [items, query, filter]
  );

  const handleAutoOptimize = () => {
    const res = onAutoOptimizeStartup();
    if (res.disabledCount > 0) {
      setLastBanner(
        `Automatically disabled ${res.disabledCount} non-essential startup entries, saving ${res.bootSavedSeconds}s per boot.`
      );
    } else {
      setLastBanner('All non-essential high and medium impact startup entries are already disabled.');
    }
  };

  return (
    <div
      id="panel-startup"
      role="tabpanel"
      aria-labelledby="tab-startup"
      className="space-y-5"
    >
      {/* Top Automation Header */}
      <section className="flex flex-col gap-4 rounded-xl border border-[#2E3138] bg-[#202227] p-5 lg:flex-row lg:items-center lg:justify-between">
        <div className="space-y-1">
          <h1 className="text-lg font-semibold text-[#F3F4F6]">Startup Manager</h1>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[#9BA1AE] tabular-nums">
            <span>
              <strong className="text-[#F3F4F6]">{summary.active}</strong> of {summary.total} enabled
            </span>
            <span aria-hidden="true">·</span>
            <span>
              <strong className="text-[#F3F4F6]">{summary.highImpactActive}</strong> high-impact delays
            </span>
            <span aria-hidden="true">·</span>
            <span>
              Estimated boot time <strong className="font-mono text-[#F3F4F6]">{summary.estimatedBootSeconds}s</strong>
            </span>
          </div>
        </div>

        <button
          type="button"
          onClick={handleAutoOptimize}
          className="btn-press flex h-10 items-center gap-2 rounded-lg bg-[var(--accent-primary)] px-4 text-xs font-semibold text-white hover:bg-[var(--accent-hover)] whitespace-nowrap shrink-0"
        >
          <Zap className="h-4 w-4" aria-hidden="true" />
          <span>Auto-Optimize Startup</span>
        </button>
      </section>

      {lastBanner && (
        <div
          className="flex items-center justify-between gap-3 rounded-lg border border-[#2F3B36] bg-[#1C2622] px-4 py-2.5 text-xs text-[#A7F3D0]"
          aria-live="polite"
        >
          <div className="flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 shrink-0 text-[#34D399]" aria-hidden="true" />
            <span>{lastBanner}</span>
          </div>
          <button
            type="button"
            onClick={() => setLastBanner(null)}
            className="text-xs text-[#88A89A] hover:text-white"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Search and Filter Controls */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative w-full sm:max-w-xs">
          <Search
            className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-[#7C8290]"
            aria-hidden="true"
          />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Filter startup programs..."
            aria-label="Filter startup programs"
            className="h-9 w-full rounded-lg border border-[#2E3138] bg-[#1C1E22] pl-8.5 pr-3 text-xs text-[#F3F4F6] placeholder-[#6E7480] focus:border-[var(--accent-primary)] focus:outline-none"
          />
        </div>

        <div
          role="group"
          aria-label="Filter startup items by status or impact"
          className="flex flex-wrap items-center gap-1 rounded-lg border border-[#2E3138] bg-[#1A1C20] p-1"
        >
          {(
            [
              { id: 'all', label: 'All' },
              { id: 'high', label: 'High Impact' },
              { id: 'medium', label: 'Medium' },
              { id: 'low', label: 'Low' },
              { id: 'enabled', label: 'Enabled' },
              { id: 'disabled', label: 'Disabled' },
            ] as const
          ).map((opt) => {
            const selected = filter === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => setFilter(opt.id)}
                aria-pressed={selected}
                className={`btn-press rounded-md px-2.5 py-1 text-xs font-medium whitespace-nowrap ${
                  selected
                    ? 'bg-[#2A2E36] text-[#F3F4F6]'
                    : 'text-[#888E9B] hover:text-[#D1D5DB]'
                }`}
              >
                {opt.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Startup Items Table */}
      <div className="overflow-hidden rounded-xl border border-[#2E3138] bg-[#1C1E22]">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-[#2A2D34] text-[#888E9B]">
                <th className="px-4 py-3 font-medium">Program</th>
                <th className="px-4 py-3 font-medium">Registry / Source</th>
                <th className="px-4 py-3 font-medium">Boot Impact</th>
                <th className="px-4 py-3 text-right font-medium">Delay</th>
                <th className="px-4 py-3 text-right font-medium">Startup State</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#262930]">
              {visibleItems.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-4 py-10 text-center text-xs text-[#888E9B]">
                    No startup items match your current filter.
                  </td>
                </tr>
              ) : (
                visibleItems.map((item) => (
                  <tr
                    key={item.id}
                    className={`transition-colors hover:bg-[#22252B] ${
                      !item.enabled ? 'opacity-65' : ''
                    }`}
                  >
                    <td className="px-4 py-3">
                      <div className="font-medium text-[#F3F4F6]">{item.name}</div>
                      <div className="mt-0.5 text-[11px] text-[#888E9B]">
                        {item.publisher}
                        {item.essential && (
                          <span className="ml-2 inline-flex items-center gap-1 text-[#93C5FD]">
                            <ShieldCheck className="h-3 w-3" aria-hidden="true" />
                            System essential
                          </span>
                        )}
                      </div>
                    </td>

                    <td className="px-4 py-3 font-mono text-[11px] text-[#888E9B] max-w-[260px] truncate">
                      {item.location}
                    </td>

                    <td className="px-4 py-3 whitespace-nowrap">
                      {item.impact === 'high' && (
                        <span className="inline-flex items-center gap-1.5 font-medium text-[#F87171]">
                          <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
                          High impact
                        </span>
                      )}
                      {item.impact === 'medium' && (
                        <span className="inline-flex items-center gap-1.5 font-medium text-[#FBBF24]">
                          <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                          Medium impact
                        </span>
                      )}
                      {item.impact === 'low' && (
                        <span className="inline-flex items-center gap-1.5 font-medium text-[#34D399]">
                          <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                          Low impact
                        </span>
                      )}
                    </td>

                    <td className="px-4 py-3 text-right font-mono tabular-nums text-[#D1D5DB] whitespace-nowrap">
                      {formatBootDelay(item.bootDelayMs)}
                    </td>

                    <td className="px-4 py-3 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-2.5">
                        <span className="text-[11px] text-[#9BA1AE]">
                          {item.enabled ? 'Enabled' : 'Disabled'}
                        </span>
                        <button
                          type="button"
                          role="switch"
                          aria-checked={item.enabled}
                          aria-label={`Toggle startup for ${item.name}`}
                          onClick={() => onToggleItem(item.id)}
                          className={`btn-press relative inline-flex h-5 w-9 shrink-0 items-center rounded-full border transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent-primary)] ${
                            item.enabled
                              ? 'border-[var(--accent-primary)] bg-[var(--accent-primary)]'
                              : 'border-[#3B3F4A] bg-[#262930]'
                          }`}
                        >
                          <span
                            className={`inline-block h-3.5 w-3.5 rounded-full bg-white transition-transform duration-150 ${
                              item.enabled ? 'translate-x-4' : 'translate-x-0.5'
                            }`}
                          />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
