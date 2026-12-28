import React, { useMemo, useState } from 'react';
import { HardDrive, ArrowRight, Trash2, Copy, PackageMinus } from 'lucide-react';
import { formatBytes } from '../core/engine';
import type { InstalledProgram, JunkCategory, ScannedFileItem } from '../core/types';

interface DiskUsageBreakdownProps {
  totalDiskGb: number;
  usedDiskGb: number;
  junkCategories: JunkCategory[];
  scannedFiles: ScannedFileItem[];
  programs: InstalledProgram[];
  onNavigateTab?: (tab: 'uninstaller' | 'junk') => void;
  onFocusJunkSection?: () => void;
}

interface DiskSegment {
  id: string;
  label: string;
  bytes: number;
  color: string;
  description: string;
  items: { name: string; sizeBytes: number; meta?: string }[];
  actionLabel?: string;
  actionKind?: 'uninstaller' | 'junk';
}

const GB = 1024 ** 3;

export const DiskUsageBreakdown: React.FC<DiskUsageBreakdownProps> = ({
  totalDiskGb,
  usedDiskGb,
  junkCategories,
  scannedFiles,
  programs,
  onNavigateTab,
  onFocusJunkSection,
}) => {
  const [selectedSegmentId, setSelectedSegmentId] = useState<string>('junk');

  const { segments, totalBytes, freeBytes } = useMemo(() => {
    const total = totalDiskGb * GB;
    const junkBytes = junkCategories.reduce((sum, c) => sum + c.sizeBytes, 0);
    const scannedBytes = scannedFiles.reduce((sum, f) => sum + f.sizeBytes, 0);
    const programBytes = programs.reduce(
      (sum, p) => sum + p.sizeBytes + p.leftovers.reduce((ls, l) => ls + l.sizeBytes, 0),
      0
    );

    const osBytes = 58.4 * GB;
    const usedTarget = Math.min(total - 20 * GB, Math.max(usedDiskGb * GB, osBytes + junkBytes + scannedBytes + programBytes));
    const userMediaBytes = Math.max(12 * GB, usedTarget - osBytes - junkBytes - scannedBytes - programBytes);
    const free = Math.max(0, total - (osBytes + programBytes + userMediaBytes + scannedBytes + junkBytes));

    const segs: DiskSegment[] = [
      {
        id: 'os',
        label: 'Windows & System',
        bytes: osBytes,
        color: '#6366f1',
        description: 'Core operating system binaries, drivers, WinSxS store, and recovery image.',
        items: [
          { name: 'C:\\Windows\\System32 & Drivers', sizeBytes: 26.8 * GB },
          { name: 'C:\\Windows\\WinSxS Component Store', sizeBytes: 18.2 * GB },
          { name: 'Pagefile & Hibernation Reserve', sizeBytes: 13.4 * GB },
        ],
      },
      {
        id: 'apps',
        label: 'Installed Programs',
        bytes: programBytes,
        color: '#3b82f6',
        description: 'Desktop software packages and detectable leftover AppData/ProgramData folders.',
        items: [...programs]
          .sort((a, b) => b.sizeBytes - a.sizeBytes)
          .slice(0, 5)
          .map((p) => ({
            name: p.name,
            sizeBytes: p.sizeBytes + p.leftovers.reduce((s, l) => s + l.sizeBytes, 0),
            meta: `${p.leftovers.length} leftover(s)`,
          })),
        actionLabel: 'Open Uninstaller',
        actionKind: 'uninstaller',
      },
      {
        id: 'media',
        label: 'User Files & Media',
        bytes: userMediaBytes,
        color: '#64748b',
        description: 'Documents, projects, photos, videos, and local workspace caches.',
        items: [
          { name: '%USERPROFILE%\\Videos & Projects', sizeBytes: userMediaBytes * 0.48 },
          { name: '%USERPROFILE%\\Documents', sizeBytes: userMediaBytes * 0.31 },
          { name: '%USERPROFILE%\\Pictures & Audio', sizeBytes: userMediaBytes * 0.21 },
        ],
      },
      {
        id: 'scanned',
        label: 'Large & Duplicate Files',
        bytes: scannedBytes,
        color: '#f59e0b',
        description: 'Exact SHA-256 duplicates and >100 MB files surfaced in user folders.',
        items: [...scannedFiles]
          .sort((a, b) => b.sizeBytes - a.sizeBytes)
          .slice(0, 5)
          .map((f) => ({
            name: f.name,
            sizeBytes: f.sizeBytes,
            meta: f.kind === 'duplicate' ? 'Duplicate' : 'Large file',
          })),
      },
      {
        id: 'junk',
        label: 'Reclaimable Junk',
        bytes: junkBytes,
        color: '#ef4444',
        description: 'Safe temporary files, browser caches, shader bloat, and update leftovers.',
        items: [...junkCategories]
          .filter((c) => c.sizeBytes > 0)
          .sort((a, b) => b.sizeBytes - a.sizeBytes)
          .slice(0, 5)
          .map((c) => ({
            name: c.name,
            sizeBytes: c.sizeBytes,
            meta: `${c.fileCount.toLocaleString()} files`,
          })),
        actionLabel: 'Jump to Categories',
        actionKind: 'junk',
      },
    ];

    return { segments: segs, totalBytes: total, freeBytes: free };
  }, [totalDiskGb, usedDiskGb, junkCategories, scannedFiles, programs]);

  const activeSegment =
    segments.find((s) => s.id === selectedSegmentId) ?? segments[segments.length - 1];
  const usedPercent = Math.round(((totalBytes - freeBytes) / totalBytes) * 100);

  return (
    <section
      aria-label="Interactive visual disk usage breakdown"
      className="rounded-xl border border-[#2E3138] bg-[#202227] p-5 space-y-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <HardDrive className="h-4 w-4 text-[var(--accent-text)]" aria-hidden="true" />
          <h2 className="text-sm font-semibold text-[#F3F4F6]">
            Interactive Disk Space Map (C:\)
          </h2>
        </div>
        <div className="font-mono text-xs tabular-nums text-[#9BA1AE]">
          <strong className="text-[#F3F4F6]">{formatBytes(totalBytes - freeBytes)}</strong> used of{' '}
          {formatBytes(totalBytes)} ({usedPercent}%) ·{' '}
          <span className="text-[#34D399]">{formatBytes(freeBytes)} free</span>
        </div>
      </div>

      {/* Stacked Proportional Bar */}
      <div
        role="group"
        aria-label="Disk storage segments"
        className="flex h-7 w-full overflow-hidden rounded-lg border border-[#2F333C] bg-[#16171A]"
      >
        {segments.map((seg) => {
          const pct = Math.max(seg.bytes > 0 ? 1.5 : 0, (seg.bytes / totalBytes) * 100);
          const isSelected = seg.id === activeSegment.id;
          return (
            <button
              key={seg.id}
              type="button"
              onClick={() => setSelectedSegmentId(seg.id)}
              aria-pressed={isSelected}
              title={`${seg.label}: ${formatBytes(seg.bytes)}`}
              style={{
                width: `${pct}%`,
                backgroundColor: seg.color,
                opacity: isSelected ? 1 : 0.62,
              }}
              className={`h-full transition-opacity hover:opacity-95 focus-visible:outline-2 focus-visible:outline-white ${
                isSelected ? 'ring-1 ring-inset ring-white/50' : ''
              }`}
            />
          );
        })}
        <div
          className="h-full flex-1 bg-[#181A1F]"
          title={`Free Space: ${formatBytes(freeBytes)}`}
        />
      </div>

      {/* Legend Tiles */}
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-5">
        {segments.map((seg) => {
          const isSelected = seg.id === activeSegment.id;
          const pct = ((seg.bytes / totalBytes) * 100).toFixed(1);
          return (
            <button
              key={seg.id}
              type="button"
              onClick={() => setSelectedSegmentId(seg.id)}
              className={`btn-press rounded-lg border px-3 py-2 text-left transition-colors ${
                isSelected
                  ? 'border-[var(--accent-primary)] bg-[#262A34]'
                  : 'border-[#2C2F37] bg-[#1A1C20] hover:bg-[#22252C]'
              }`}
            >
              <div className="flex items-center gap-1.5 text-[11px] font-medium text-[#D1D5DB]">
                <span
                  className="h-2.5 w-2.5 shrink-0 rounded-sm"
                  style={{ backgroundColor: seg.color }}
                />
                <span className="truncate">{seg.label}</span>
              </div>
              <div className="mt-1 flex items-baseline justify-between font-mono text-xs tabular-nums">
                <span className="font-semibold text-[#F3F4F6]">{formatBytes(seg.bytes)}</span>
                <span className="text-[10px] text-[#888E9B]">{pct}%</span>
              </div>
            </button>
          );
        })}
      </div>

      {/* Selected Segment Drill-Down */}
      <div className="rounded-lg border border-[#2A2D34] bg-[#181A1E] p-4">
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#262930] pb-3">
          <div className="min-w-0">
            <div className="flex items-center gap-2 text-xs font-semibold text-[#F3F4F6]">
              <span
                className="h-2.5 w-2.5 rounded-sm"
                style={{ backgroundColor: activeSegment.color }}
              />
              <span>{activeSegment.label}</span>
              <span className="font-mono font-normal text-[#9BA1AE]">
                · {formatBytes(activeSegment.bytes)}
              </span>
            </div>
            <p className="mt-1 text-xs text-[#888E9B]">{activeSegment.description}</p>
          </div>

          {activeSegment.actionLabel && activeSegment.actionKind === 'uninstaller' && onNavigateTab && (
            <button
              type="button"
              onClick={() => onNavigateTab('uninstaller')}
              className="btn-press inline-flex h-7 items-center gap-1.5 rounded-md border border-[#343842] bg-[#24272E] px-2.5 text-[11px] font-medium text-[#E5E7EB] hover:bg-[#2E323B] whitespace-nowrap"
            >
              <PackageMinus className="h-3.5 w-3.5 text-[var(--accent-text)]" aria-hidden="true" />
              <span>{activeSegment.actionLabel}</span>
              <ArrowRight className="h-3 w-3" aria-hidden="true" />
            </button>
          )}
          {activeSegment.actionLabel && activeSegment.actionKind === 'junk' && onFocusJunkSection && (
            <button
              type="button"
              onClick={onFocusJunkSection}
              className="btn-press inline-flex h-7 items-center gap-1.5 rounded-md border border-[#343842] bg-[#24272E] px-2.5 text-[11px] font-medium text-[#E5E7EB] hover:bg-[#2E323B] whitespace-nowrap"
            >
              <Trash2 className="h-3.5 w-3.5 text-[#FCA5A5]" aria-hidden="true" />
              <span>{activeSegment.actionLabel}</span>
            </button>
          )}
        </div>

        <div className="mt-3 space-y-2">
          {activeSegment.items.length === 0 ? (
            <div className="text-xs text-[#888E9B]">
              No items detected in this category right now.
            </div>
          ) : (
            activeSegment.items.map((item) => {
              const barPct =
                activeSegment.bytes > 0
                  ? Math.min(100, Math.max(4, (item.sizeBytes / activeSegment.bytes) * 100))
                  : 0;
              return (
                <div key={item.name} className="space-y-1">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <div className="flex min-w-0 items-center gap-2">
                      {activeSegment.id === 'scanned' && (
                        <Copy className="h-3 w-3 shrink-0 text-[#FBBF24]" aria-hidden="true" />
                      )}
                      <span className="truncate text-[#D1D5DB]">{item.name}</span>
                      {item.meta && (
                        <span className="shrink-0 text-[11px] text-[#7C8290]">· {item.meta}</span>
                      )}
                    </div>
                    <span className="shrink-0 font-mono text-[11px] tabular-nums text-[#F3F4F6]">
                      {formatBytes(item.sizeBytes)}
                    </span>
                  </div>
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#121316]">
                    <div
                      className="h-full rounded-full transition-[width] duration-200"
                      style={{ width: `${barPct}%`, backgroundColor: activeSegment.color }}
                    />
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>
    </section>
  );
};
