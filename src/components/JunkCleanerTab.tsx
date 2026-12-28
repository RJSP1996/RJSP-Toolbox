import React, { useMemo, useState } from 'react';
import {
  Trash2,
  RefreshCw,
  CheckCircle2,
  Loader2,
  CheckSquare,
  Square,
} from 'lucide-react';
import { calculateJunkSummary, formatBytes } from '../core/engine';
import type { JunkCategory } from '../core/types';

interface JunkCleanerTabProps {
  categories: JunkCategory[];
  totalSpaceFreedBytes: number;
  onToggleCategory: (id: string) => void;
  onSelectSafeDefaults: () => void;
  onCleanSelected: () => { cleanedBytes: number; filesRemoved: number };
  onRescan: () => void;
}

export const JunkCleanerTab: React.FC<JunkCleanerTabProps> = ({
  categories,
  totalSpaceFreedBytes,
  onToggleCategory,
  onSelectSafeDefaults,
  onCleanSelected,
  onRescan,
}) => {
  const [isScanning, setIsScanning] = useState(false);
  const [isCleaning, setIsCleaning] = useState(false);
  const [cleanResultBanner, setCleanResultBanner] = useState<string | null>(null);

  const summary = useMemo(() => calculateJunkSummary(categories), [categories]);

  const handleAutoScan = () => {
    setIsScanning(true);
    setCleanResultBanner(null);
    window.setTimeout(() => {
      onRescan();
      setIsScanning(false);
    }, 260);
  };

  const handleAutoClean = () => {
    if (summary.selectedBytes === 0) return;
    setIsCleaning(true);
    window.setTimeout(() => {
      const res = onCleanSelected();
      setIsCleaning(false);
      if (res.cleanedBytes > 0) {
        setCleanResultBanner(
          `Automated cleanup removed ${res.filesRemoved.toLocaleString()} temporary files and freed ${formatBytes(res.cleanedBytes)}.`
        );
      }
    }, 320);
  };

  return (
    <div
      id="panel-junk"
      role="tabpanel"
      aria-labelledby="tab-junk"
      className="space-y-5"
    >
      {/* Top Junk Summary & Primary Action */}
      <section className="flex flex-col gap-4 rounded-xl border border-[#2E3138] bg-[#202227] p-5 lg:flex-row lg:items-center lg:justify-between">
        <div className="space-y-1">
          <h1 className="text-lg font-semibold text-[#F3F4F6]">Automated Junk Cleaner</h1>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[#9BA1AE] tabular-nums">
            <span>
              Selected to clean:{' '}
              <strong className="font-mono text-[#F3F4F6]">
                {formatBytes(summary.selectedBytes)}
              </strong>{' '}
              ({summary.selectedFiles.toLocaleString()} files)
            </span>
            <span aria-hidden="true">·</span>
            <span>
              Total scanned: <strong className="font-mono text-[#D1D5DB]">{formatBytes(summary.totalBytes)}</strong>
            </span>
            <span aria-hidden="true">·</span>
            <span>
              Session freed: <strong className="font-mono text-[#34D399]">{formatBytes(totalSpaceFreedBytes)}</strong>
            </span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={handleAutoScan}
            disabled={isScanning || isCleaning}
            className="btn-press flex h-10 items-center gap-2 rounded-lg border border-[#343842] bg-[#262930] px-3.5 text-xs font-medium text-[#E5E7EB] hover:bg-[#2E323B] disabled:opacity-60 whitespace-nowrap"
          >
            <RefreshCw
              className={`h-3.5 w-3.5 ${isScanning ? 'animate-spin' : ''}`}
              aria-hidden="true"
            />
            <span>{isScanning ? 'Scanning...' : 'Quick Rescan'}</span>
          </button>

          <button
            type="button"
            onClick={handleAutoClean}
            disabled={isCleaning || isScanning || summary.selectedBytes === 0}
            className="btn-press flex h-10 items-center gap-2 rounded-lg bg-[var(--accent-primary)] px-4 text-xs font-semibold text-white hover:bg-[var(--accent-hover)] disabled:cursor-not-allowed disabled:opacity-50 whitespace-nowrap"
          >
            {isCleaning ? (
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
            ) : (
              <Trash2 className="h-4 w-4" aria-hidden="true" />
            )}
            <span>{isCleaning ? 'Cleaning...' : 'Clean Selected Junk'}</span>
          </button>
        </div>
      </section>

      {cleanResultBanner && (
        <div
          className="flex items-center justify-between gap-3 rounded-lg border border-[#2F3B36] bg-[#1C2622] px-4 py-2.5 text-xs text-[#A7F3D0]"
          aria-live="polite"
        >
          <div className="flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 shrink-0 text-[#34D399]" aria-hidden="true" />
            <span>{cleanResultBanner}</span>
          </div>
          <button
            type="button"
            onClick={() => setCleanResultBanner(null)}
            className="text-xs text-[#88A89A] hover:text-white"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Selection Helpers */}
      <div className="flex items-center justify-between text-xs text-[#9BA1AE]">
        <span>Safe automated targets are pre-selected by default.</span>
        <button
          type="button"
          onClick={onSelectSafeDefaults}
          className="btn-press font-medium text-[var(--accent-text)] hover:underline"
        >
          Select Safe Defaults
        </button>
      </div>

      {/* Junk Categories List */}
      <div className="divide-y divide-[#262930] overflow-hidden rounded-xl border border-[#2E3138] bg-[#1C1E22]">
        {categories.map((cat) => {
          const isEmpty = cat.sizeBytes === 0;
          return (
            <div
              key={cat.id}
              className={`flex flex-col gap-3 px-4 py-3.5 transition-colors hover:bg-[#22252B] sm:flex-row sm:items-center sm:justify-between ${
                isEmpty ? 'opacity-65' : ''
              }`}
            >
              <div className="flex items-start gap-3 min-w-0">
                <button
                  type="button"
                  role="checkbox"
                  aria-checked={cat.selected}
                  aria-label={`Select ${cat.name}`}
                  disabled={isEmpty}
                  onClick={() => onToggleCategory(cat.id)}
                  className="btn-press mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded text-[var(--accent-text)] disabled:cursor-not-allowed disabled:opacity-40 focus-visible:outline-2 focus-visible:outline-[var(--accent-primary)]"
                >
                  {cat.selected ? (
                    <CheckSquare className="h-4.5 w-4.5" aria-hidden="true" />
                  ) : (
                    <Square className="h-4.5 w-4.5 text-[#6E7480]" aria-hidden="true" />
                  )}
                </button>

                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-medium text-[#F3F4F6]">{cat.name}</span>
                    {!cat.safeAutoClean && (
                      <span className="text-[11px] font-medium text-[#FBBF24]">
                        · Manual confirmation
                      </span>
                    )}
                    {isEmpty && (
                      <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[#34D399]">
                        · Clean
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-[#9BA1AE]">{cat.description}</p>
                  <div className="font-mono text-[11px] text-[#6E7480] truncate">
                    {cat.paths.join(' · ')}
                  </div>
                </div>
              </div>

              <div className="flex items-center justify-between gap-4 pl-8 sm:justify-end sm:pl-0 shrink-0">
                <div className="text-right">
                  <div className="font-mono text-sm font-semibold tabular-nums text-[#F3F4F6]">
                    {formatBytes(cat.sizeBytes)}
                  </div>
                  <div className="font-mono text-[11px] tabular-nums text-[#888E9B]">
                    {cat.fileCount.toLocaleString()} files
                  </div>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
