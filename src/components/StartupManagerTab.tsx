import React, { useMemo, useState } from 'react';
import { Search, Zap, CheckCircle2, Lock, Shield, ShieldCheck, RefreshCw } from 'lucide-react';
import {
  calculateStartupSummary,
  filterStartupItems,
  formatBootDelay,
} from '../core/engine';
import type { StartupImpact, StartupItem } from '../core/types';

interface StartupManagerTabProps {
  items: StartupItem[];
  ignoredStartupIds: string[];
  onToggleItem: (id: string) => void;
  onToggleIgnoreStartup: (id: string) => void;
  onAutoOptimizeStartup: () => { disabledCount: number; bootSavedSeconds: number };
  onRefreshStartup?: () => Promise<void>;
}

export const StartupManagerTab: React.FC<StartupManagerTabProps> = ({
  items,
  ignoredStartupIds,
  onToggleItem,
  onToggleIgnoreStartup,
  onAutoOptimizeStartup,
  onRefreshStartup,
}) => {
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<'all' | StartupImpact | 'enabled' | 'disabled'>('all');
  const [bannerMessage, setBannerMessage] = useState<string | null>(null);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const ignoredSet = useMemo(() => new Set(ignoredStartupIds), [ignoredStartupIds]);

  const summary = useMemo(() => calculateStartupSummary(items), [items]);
  const filteredItems = useMemo(
    () => filterStartupItems(items, query, filter),
    [items, query, filter]
  );

  const handleAutoOptimize = () => {
    const res = onAutoOptimizeStartup();
    if (res.disabledCount > 0) {
      const protectedNote =
        ignoredStartupIds.length > 0 ? ` (${ignoredStartupIds.length} protected item(s) skipped)` : '';
      setBannerMessage(
        `Backed up and disabled ${res.disabledCount} high/medium-impact startup apps, saving ${res.bootSavedSeconds}s boot time${protectedNote}.`
      );
    } else {
      setBannerMessage('All unprotected non-essential high-impact startup apps are already disabled.');
    }
  };

  return (
    <div
      id="panel-startup"
      role="tabpanel"
      aria-labelledby="tab-startup"
      className="space-y-5"
    >
      <section className="flex flex-col gap-4 rounded-xl border border-[#2E3138] bg-[#202227] p-5 lg:flex-row lg:items-center lg:justify-between">
        <div className="space-y-1">
          <h1 className="text-lg font-semibold text-[#F3F4F6]">Startup Manager</h1>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[#9BA1AE] tabular-nums">
            <span>
              <strong className="font-mono text-[#F3F4F6]">{summary.active}</strong> of{' '}
              {summary.total} enabled
            </span>
            <span aria-hidden="true">·</span>
            <span>
              High impact:{' '}
              <strong className="font-mono text-[#FBBF24]">{summary.highImpactActive}</strong>
            </span>
            <span aria-hidden="true">·</span>
            <span>
              Estimated boot delay:{' '}
              <strong className="font-mono text-[#34D399]">{summary.estimatedBootSeconds}s</strong>
            </span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {onRefreshStartup && (
            <button
              type="button"
              disabled={isRefreshing}
              onClick={async () => {
                setIsRefreshing(true);
                try {
                  await onRefreshStartup();
                  setBannerMessage('Refreshed live Windows startup entries.');
                } finally {
                  setIsRefreshing(false);
                }
              }}
              aria-label="Refresh startup entries"
              className="btn-press inline-flex h-10 items-center gap-1.5 rounded-lg border border-[#343842] bg-[#262930] px-3 text-xs font-medium text-[#E5E7EB] hover:bg-[#2E323B] disabled:opacity-50 whitespace-nowrap"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${isRefreshing ? 'animate-spin' : ''}`}
                aria-hidden="true"
              />
              <span>Refresh</span>
            </button>
          )}
          <button
            type="button"
            onClick={handleAutoOptimize}
            className="btn-press flex h-10 items-center gap-2 rounded-lg bg-[var(--accent-primary)] px-4 text-xs font-semibold text-white hover:bg-[var(--accent-hover)] whitespace-nowrap"
          >
            <Zap className="h-4 w-4" aria-hidden="true" />
            <span>Auto-Optimize Startup</span>
          </button>
        </div>
      </section>

      {bannerMessage && (
        <div
          className="flex items-center justify-between gap-3 rounded-lg border border-[#2F3B36] bg-[#1C2622] px-4 py-2.5 text-xs text-[#A7F3D0]"
          aria-live="polite"
        >
          <div className="flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 shrink-0 text-[#34D399]" aria-hidden="true" />
            <span>{bannerMessage}</span>
          </div>
          <button
            type="button"
            onClick={() => setBannerMessage(null)}
            className="text-xs text-[#88A89A] hover:text-white"
          >
            Dismiss
          </button>
        </div>
      )}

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
            placeholder="Search startup entries..."
            aria-label="Search startup entries"
            className="h-9 w-full rounded-lg border border-[#2E3138] bg-[#1C1E22] pl-8 pr-3 text-xs text-[#F3F4F6] placeholder-[#6E7480] focus:border-[var(--accent-primary)] focus:outline-none"
          />
        </div>

        <div
          role="group"
          aria-label="Filter startup items"
          className="flex flex-wrap items-center gap-1 rounded-lg border border-[#2E3138] bg-[#1C1E22] p-1"
        >
          {(
            [
              { id: 'all', label: 'All' },
              { id: 'high', label: 'High Impact' },
              { id: 'medium', label: 'Medium' },
              { id: 'enabled', label: 'Enabled' },
              { id: 'disabled', label: 'Disabled' },
            ] as const
          ).map((tab) => {
            const selected = filter === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setFilter(tab.id)}
                aria-pressed={selected}
                className={`btn-press rounded-md px-2.5 py-1 text-xs font-medium whitespace-nowrap ${
                  selected ? 'bg-[#2A2D35] text-[#F3F4F6]' : 'text-[#888E9B] hover:text-[#D1D5DB]'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>
      </div>

      <div className="divide-y divide-[#262930] overflow-hidden rounded-xl border border-[#2E3138] bg-[#1C1E22]">
        {filteredItems.length === 0 ? (
          <div className="px-5 py-8 text-center text-xs text-[#888E9B]">
            No startup entries match your current filter.
          </div>
        ) : (
          filteredItems.map((item) => {
            const isProtected = ignoredSet.has(item.id);
            return (
              <div
                key={item.id}
                className="flex flex-col gap-3 px-4 py-3.5 hover:bg-[#22252B] sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-medium text-[#F3F4F6]">{item.name}</span>
                    <span className="text-xs text-[#888E9B]">· {item.publisher}</span>
                    {item.essential && (
                      <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[#93C5FD]">
                        <Lock className="h-3 w-3" aria-hidden="true" />
                        Core
                      </span>
                    )}
                    {isProtected && !item.essential && (
                      <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[#34D399]">
                        <ShieldCheck className="h-3 w-3" aria-hidden="true" />
                        Protected
                      </span>
                    )}
                  </div>
                  <div className="font-mono text-[11px] text-[#7C8290] truncate">{item.location}</div>
                </div>

                <div className="flex items-center justify-between gap-3 sm:justify-end shrink-0">
                  {!item.essential && (
                    <button
                      type="button"
                      onClick={() => onToggleIgnoreStartup(item.id)}
                      aria-pressed={isProtected}
                      title={
                        isProtected
                          ? 'Protected from Auto-Optimize and presets (click to unprotect)'
                          : 'Protect this item from Auto-Optimize and presets'
                      }
                      className={`btn-press inline-flex h-7 items-center gap-1.5 rounded-md border px-2 text-[11px] font-medium whitespace-nowrap ${
                        isProtected
                          ? 'border-[#2F3B36] bg-[#1C2622] text-[#34D399]'
                          : 'border-[#2E3138] bg-[#181A1E] text-[#888E9B] hover:border-[#3B3F4A] hover:text-[#D1D5DB]'
                      }`}
                    >
                      {isProtected ? (
                        <ShieldCheck className="h-3 w-3" aria-hidden="true" />
                      ) : (
                        <Shield className="h-3 w-3" aria-hidden="true" />
                      )}
                      <span>{isProtected ? 'Protected' : 'Protect'}</span>
                    </button>
                  )}

                  <div className="text-right font-mono text-xs tabular-nums min-w-[78px]">
                    <div
                      className={
                        item.impact === 'high'
                          ? 'text-[#FBBF24]'
                          : item.impact === 'medium'
                            ? 'text-[#E5E7EB]'
                            : 'text-[#34D399]'
                      }
                    >
                      {item.impact === 'high' ? 'High' : item.impact === 'medium' ? 'Medium' : 'Low'}{' '}
                      impact
                    </div>
                    <div className="text-[11px] text-[#888E9B]">{formatBootDelay(item.bootDelayMs)}</div>
                  </div>

                  <button
                    type="button"
                    role="switch"
                    aria-checked={item.enabled}
                    aria-label={`Toggle ${item.name} startup launch`}
                    onClick={() => onToggleItem(item.id)}
                    className={`btn-press relative inline-flex h-6 w-11 shrink-0 items-center rounded-full border transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent-primary)] ${
                      item.enabled
                        ? 'border-[var(--accent-primary)] bg-[var(--accent-primary)]'
                        : 'border-[#3B3F4A] bg-[#262930]'
                    }`}
                  >
                    <span
                      className={`inline-block h-4 w-4 rounded-full bg-white transition-transform duration-150 ${
                        item.enabled ? 'translate-x-5' : 'translate-x-1'
                      }`}
                    />
                  </button>
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
};
