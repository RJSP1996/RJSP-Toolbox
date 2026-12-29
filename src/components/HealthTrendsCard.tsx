import React, { useMemo, useState } from 'react';
import { Activity, ShieldCheck, TrendingUp } from 'lucide-react';
import type { AutoRemediationEvent, HealthHistoryPoint } from '../core/types';

interface HealthTrendsCardProps {
  history: HealthHistoryPoint[];
  remediationEvents: AutoRemediationEvent[];
}

type TrendMetric = 'score' | 'bootSeconds' | 'memoryUsedGb';

export const HealthTrendsCard: React.FC<HealthTrendsCardProps> = ({
  history,
  remediationEvents,
}) => {
  const [metric, setMetric] = useState<TrendMetric>('score');
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);

  const series = useMemo(() => {
    const points = history.slice(-14);
    return points.map((pt) => ({
      ...pt,
      value:
        metric === 'score'
          ? pt.score
          : metric === 'bootSeconds'
            ? pt.bootSeconds
            : pt.memoryUsedGb,
    }));
  }, [history, metric]);

  const { minVal, maxVal, pathD, areaD, coords } = useMemo(() => {
    if (series.length === 0) {
      return { minVal: 0, maxVal: 100, pathD: '', areaD: '', coords: [] as { x: number; y: number }[] };
    }
    const vals = series.map((s) => s.value);
    const rawMin = Math.min(...vals);
    const rawMax = Math.max(...vals);
    const pad = metric === 'score' ? 6 : 1.2;
    const min = metric === 'score' ? Math.max(0, rawMin - pad) : Math.max(0, rawMin - pad);
    const max = metric === 'score' ? Math.min(100, Math.max(rawMax + pad, min + 10)) : rawMax + pad;
    const span = Math.max(0.1, max - min);

    const w = 520;
    const h = 130;
    const pts = series.map((s, i) => {
      const x = series.length === 1 ? w / 2 : (i / (series.length - 1)) * (w - 24) + 12;
      const y = h - 14 - ((s.value - min) / span) * (h - 28);
      return { x, y };
    });

    const line = pts.map((p, idx) => `${idx === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(' ');
    const area =
      pts.length > 0
        ? `${line} L ${pts[pts.length - 1].x.toFixed(1)} ${h} L ${pts[0].x.toFixed(1)} ${h} Z`
        : '';

    return { minVal: min, maxVal: max, pathD: line, areaD: area, coords: pts };
  }, [series, metric]);

  const activePoint =
    hoverIdx !== null && series[hoverIdx] ? series[hoverIdx] : series[series.length - 1];
  const firstPoint = series[0];
  const delta =
    activePoint && firstPoint ? Number((activePoint.value - firstPoint.value).toFixed(1)) : 0;

  const strokeColor =
    metric === 'score' ? '#10b981' : metric === 'bootSeconds' ? '#3b82f6' : '#f59e0b';

  const unit = metric === 'score' ? '/100' : metric === 'bootSeconds' ? 's' : ' GB';

  return (
    <section
      aria-label="Historical health score and benchmark trends"
      className="rounded-xl border border-[#2E3138] bg-[#1C1E22] p-5 space-y-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <TrendingUp className="h-4 w-4 text-[#34D399]" aria-hidden="true" />
          <h2 className="text-sm font-semibold text-[#F3F4F6]">
            Historical Health Score & Benchmark Trends
          </h2>
        </div>

        <div
          role="group"
          aria-label="Trend metric selector"
          className="inline-flex rounded-lg border border-[#2E3138] bg-[#16171A] p-0.5"
        >
          {(
            [
              { id: 'score', label: 'Health Score' },
              { id: 'bootSeconds', label: 'Boot Time' },
              { id: 'memoryUsedGb', label: 'Memory Footprint' },
            ] as const
          ).map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => setMetric(opt.id)}
              className={`btn-press rounded-md px-2.5 py-1 text-[11px] font-medium ${
                metric === opt.id
                  ? 'bg-[#282B33] text-[#F3F4F6]'
                  : 'text-[#888E9B] hover:text-[#D1D5DB]'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <div className="lg:col-span-8 rounded-lg border border-[#282B33] bg-[#141619] p-3">
          {activePoint && (
            <div className="mb-2 flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="flex items-center gap-2">
                <span className="font-semibold text-[#F3F4F6]">{activePoint.label}</span>
                <span className="font-mono text-[#888E9B]">
                  {new Date(activePoint.timestamp).toLocaleTimeString([], {
                    hour: '2-digit',
                    minute: '2-digit',
                  })}
                </span>
              </div>
              <div className="flex items-center gap-2 font-mono tabular-nums">
                <span className="font-semibold text-[#F3F4F6]">
                  {activePoint.value}
                  {unit}
                </span>
                <span
                  className={`text-[11px] ${
                    (metric === 'score' && delta >= 0) || (metric !== 'score' && delta <= 0)
                      ? 'text-[#34D399]'
                      : 'text-[#FBBF24]'
                  }`}
                >
                  {delta >= 0 ? `+${delta}` : delta}
                  {unit === '/100' ? ' pts' : unit} vs start
                </span>
              </div>
            </div>
          )}

          <svg
            viewBox="0 0 520 130"
            className="h-32 w-full overflow-visible"
            role="img"
            aria-label="Optimization trend sparkline chart"
          >
            <defs>
              <linearGradient id={`grad-${metric}`} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor={strokeColor} stopOpacity="0.28" />
                <stop offset="100%" stopColor={strokeColor} stopOpacity="0.02" />
              </linearGradient>
            </defs>

            {/* Subtle horizontal guide lines */}
            <line x1="0" y1="20" x2="520" y2="20" stroke="#262930" strokeDasharray="3 3" />
            <line x1="0" y1="65" x2="520" y2="65" stroke="#262930" strokeDasharray="3 3" />
            <line x1="0" y1="110" x2="520" y2="110" stroke="#262930" strokeDasharray="3 3" />

            {areaD && <path d={areaD} fill={`url(#grad-${metric})`} />}
            {pathD && (
              <path
                d={pathD}
                fill="none"
                stroke={strokeColor}
                strokeWidth="2.2"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            )}

            {coords.map((pt, idx) => (
              <g key={series[idx].id}>
                <circle
                  cx={pt.x}
                  cy={pt.y}
                  r={hoverIdx === idx ? 5 : 3.2}
                  fill={strokeColor}
                  stroke="#141619"
                  strokeWidth="1.5"
                />
                <circle
                  cx={pt.x}
                  cy={pt.y}
                  r={12}
                  fill="transparent"
                  className="cursor-pointer"
                  onMouseEnter={() => setHoverIdx(idx)}
                  onMouseLeave={() => setHoverIdx(null)}
                />
              </g>
            ))}
          </svg>

          <div className="mt-1 flex items-center justify-between font-mono text-[10px] text-[#6E7480]">
            <span>{series[0]?.label ?? ''}</span>
            <span>
              Range: {minVal.toFixed(metric === 'score' ? 0 : 1)} –{' '}
              {maxVal.toFixed(metric === 'score' ? 0 : 1)}
              {unit}
            </span>
            <span>{series[series.length - 1]?.label ?? ''}</span>
          </div>
        </div>

        {/* Auto-Remediation Feed */}
        <div className="lg:col-span-4 rounded-lg border border-[#282B33] bg-[#141619] p-3.5 flex flex-col justify-between space-y-2.5">
          <div className="flex items-center justify-between">
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#F3F4F6]">
              <ShieldCheck className="h-3.5 w-3.5 text-[#34D399]" aria-hidden="true" />
              Auto-Remediation Feed
            </span>
            <span className="font-mono text-[10px] text-[#888E9B]">
              {remediationEvents.length} event(s)
            </span>
          </div>

          {remediationEvents.length === 0 ? (
            <div className="flex flex-1 flex-col items-center justify-center py-4 text-center text-[11px] text-[#888E9B]">
              <Activity className="mb-1.5 h-4 w-4 text-[#6E7480]" aria-hidden="true" />
              <span>
                No threshold auto-remediations triggered yet. Enable Auto-Remediation in Settings to auto-trim RAM or clean safe junk on threshold alerts.
              </span>
            </div>
          ) : (
            <div className="max-h-32 space-y-2 overflow-y-auto pr-1">
              {remediationEvents.slice(0, 5).map((ev) => (
                <div
                  key={ev.id}
                  className="rounded border border-[#262930] bg-[#1C1E22] px-2.5 py-2 text-[11px]"
                >
                  <div className="flex items-center justify-between gap-2 font-semibold text-[#E5E7EB]">
                    <span className="truncate">{ev.title}</span>
                    <span className="font-mono text-[10px] text-[#34D399] shrink-0">
                      {ev.metricBefore} → {ev.metricAfter}
                    </span>
                  </div>
                  <div className="mt-0.5 text-[10px] text-[#888E9B]">{ev.detail}</div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </section>
  );
};
