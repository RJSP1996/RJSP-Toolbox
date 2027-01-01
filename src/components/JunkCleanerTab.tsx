import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Trash2,
  RefreshCw,
  CheckCircle2,
  Loader2,
  CheckSquare,
  Square,
  FolderSearch,
  Copy,
  HardDrive,
  Shield,
  ShieldOff,
} from 'lucide-react';
import { calculateJunkSummary, formatBytes } from '../core/engine';
import type {
  InstalledProgram,
  JunkCategory,
  JunkCleanResult,
  ScannedFileItem,
  TabId,
} from '../core/types';
import { DiskUsageBreakdown } from './DiskUsageBreakdown';

interface JunkCleanerTabProps {
  categories: JunkCategory[];
  scannedFiles: ScannedFileItem[];
  programs: InstalledProgram[];
  totalDiskGb: number;
  usedDiskGb: number;
  scanFolders: string[];
  ignoredJunkCategoryIds: string[];
  ignoredPathPatterns: string[];
  totalSpaceFreedBytes: number;
  quarantineToRecycleBin: boolean;
  onToggleCategory: (id: string) => void;
  onToggleIgnoreJunkCategory: (id: string) => void;
  onSelectSafeDefaults: () => void;
  onCleanSelected: () => Promise<JunkCleanResult>;
  onRescan: () => Promise<void> | void;
  onToggleScanFolder: (folder: string) => void;
  onScanLargeAndDuplicates: () => void;
  onQuarantineScannedFile: (fileId: string) => ScannedFileItem | null;
  onQuarantineAllDuplicates: () => { removedCount: number; freedBytes: number };
  onNavigateTab: (tab: TabId) => void;
}

const AVAILABLE_SCAN_FOLDERS = [
  '%USERPROFILE%\\Downloads',
  '%USERPROFILE%\\Desktop',
  '%USERPROFILE%\\Documents',
  '%USERPROFILE%\\Videos',
];

export const JunkCleanerTab: React.FC<JunkCleanerTabProps> = ({
  categories,
  scannedFiles,
  programs,
  totalDiskGb,
  usedDiskGb,
  scanFolders,
  ignoredJunkCategoryIds,
  ignoredPathPatterns,
  totalSpaceFreedBytes,
  quarantineToRecycleBin,
  onToggleCategory,
  onToggleIgnoreJunkCategory,
  onSelectSafeDefaults,
  onCleanSelected,
  onRescan,
  onToggleScanFolder,
  onScanLargeAndDuplicates,
  onQuarantineScannedFile,
  onQuarantineAllDuplicates,
  onNavigateTab,
}) => {
  const [isScanning, setIsScanning] = useState(false);
  const [isCleaning, setIsCleaning] = useState(false);
  const [isDeepScanning, setIsDeepScanning] = useState(false);
  const [cleanProgress, setCleanProgress] = useState<{ percent: number; message: string } | null>(null);
  const [cleanResultBanner, setCleanResultBanner] = useState<{
    type: 'ok' | 'warn';
    text: string;
  } | null>(null);

  useEffect(() => {
    const unsub = window.rjspDesktop?.system.onOperationProgress?.((ev) => {
      if (ev.operation === 'junk-clean') {
        setCleanProgress({ percent: ev.percent, message: ev.message });
      }
    });
    return () => unsub?.();
  }, []);

  const ignoredSet = useMemo(() => new Set(ignoredJunkCategoryIds), [ignoredJunkCategoryIds]);
  const summary = useMemo(() => calculateJunkSummary(categories), [categories]);

  const matchesIgnoredPattern = (fullPath: string): boolean => {
    if (ignoredPathPatterns.length === 0) return false;
    const lowerPath = fullPath.toLowerCase();
    return ignoredPathPatterns.some((raw) => {
      const pattern = raw.trim().toLowerCase();
      if (!pattern) return false;
      if (pattern.startsWith('*.')) return lowerPath.endsWith(pattern.slice(1));
      return lowerPath.includes(pattern);
    });
  };

  const duplicateFiles = useMemo(
    () => scannedFiles.filter((f) => f.kind === 'duplicate'),
    [scannedFiles]
  );
  const duplicateBytes = useMemo(
    () => duplicateFiles.reduce((sum, f) => sum + f.sizeBytes, 0),
    [duplicateFiles]
  );

  const handleAutoScan = async () => {
    if (isScanning || isCleaning) return;
    setIsScanning(true);
    setCleanResultBanner(null);
    try {
      await onRescan();
    } finally {
      setIsScanning(false);
    }
  };

  const handleAutoClean = async () => {
    if (summary.selectedBytes === 0 || isCleaning || isScanning) return;
    setIsCleaning(true);
    setCleanProgress({ percent: 10, message: 'Preparing selected targets...' });
    try {
      const res = await onCleanSelected();
      if (res.error) {
        setCleanResultBanner({ type: 'warn', text: res.error });
      } else if (res.skippedLockedCount > 0) {
        setCleanResultBanner({
          type: 'warn',
          text: `Verified ${formatBytes(res.cleanedBytes)} freed (${res.filesRemoved.toLocaleString()} files). ${res.skippedLockedCount} locked/in-use item(s) could not be deleted while open.`,
        });
      } else if (res.cleanedBytes > 0) {
        setCleanResultBanner({
          type: 'ok',
          text: quarantineToRecycleBin
            ? `Verified ${res.filesRemoved.toLocaleString()} files (${formatBytes(res.cleanedBytes)}) quarantined to Recycle Bin.`
            : `Verified ${res.filesRemoved.toLocaleString()} temporary files removed (${formatBytes(res.cleanedBytes)} freed).`,
        });
      } else {
        setCleanResultBanner({
          type: 'warn',
          text: '0 bytes removed — selected cache files are either empty or locked by running processes.',
        });
      }
    } finally {
      setIsCleaning(false);
      setCleanProgress(null);
    }
  };

  const handleDeepScan = () => {
    setIsDeepScanning(true);
    window.setTimeout(() => {
      onScanLargeAndDuplicates();
      setIsDeepScanning(false);
      setCleanResultBanner({
        type: 'ok',
        text: `Scanned ${scanFolders.length} folder(s) for SHA-256 duplicates and oversized files.`,
      });
    }, 280);
  };

  const handleQuarantineFile = (fileId: string) => {
    const res = onQuarantineScannedFile(fileId);
    if (res) {
      setCleanResultBanner({
        type: 'ok',
        text: `Quarantined ${res.name} (${formatBytes(res.sizeBytes)}) to Recycle Bin.`,
      });
    }
  };

  const handleQuarantineDuplicates = () => {
    const res = onQuarantineAllDuplicates();
    if (res.removedCount > 0) {
      setCleanResultBanner({
        type: 'ok',
        text: `Quarantined ${res.removedCount} duplicate file(s) (${formatBytes(res.freedBytes)}) cleanly.`,
      });
    }
  };

  return (
    <div
      id="panel-junk"
      role="tabpanel"
      aria-labelledby="tab-junk"
      className="space-y-6"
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
              Mode:{' '}
              <strong className="text-[#34D399]">
                {quarantineToRecycleBin ? 'Recycle Bin Quarantine' : 'Permanent Delete'}
              </strong>
            </span>
            <span aria-hidden="true">·</span>
            <span>
              Session freed:{' '}
              <strong className="font-mono text-[#34D399]">
                {formatBytes(totalSpaceFreedBytes)}
              </strong>
            </span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={() => void handleAutoScan()}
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
            onClick={() => void handleAutoClean()}
            disabled={isCleaning || isScanning || summary.selectedBytes === 0}
            className="btn-press flex h-10 items-center gap-2 rounded-lg bg-[var(--accent-primary)] px-4 text-xs font-semibold text-white hover:bg-[var(--accent-hover)] disabled:cursor-not-allowed disabled:opacity-50 whitespace-nowrap"
          >
            {isCleaning ? (
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
            ) : (
              <Trash2 className="h-4 w-4" aria-hidden="true" />
            )}
            <span>{isCleaning ? 'Cleaning & Verifying...' : 'Clean Selected Junk'}</span>
          </button>
        </div>
      </section>

      {isCleaning && cleanProgress && (
        <div
          className="space-y-1.5 rounded-xl border border-[#2E3138] bg-[#1C1E22] px-4 py-3 text-xs"
          aria-live="polite"
        >
          <div className="flex items-center justify-between text-[#9BA1AE]">
            <span>{cleanProgress.message}</span>
            <span className="font-mono tabular-nums text-[#F3F4F6]">{cleanProgress.percent}%</span>
          </div>
          <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#141619]">
            <div
              className="h-full rounded-full bg-[var(--accent-primary)] transition-[width] duration-150 ease-out"
              style={{ width: `${cleanProgress.percent}%` }}
            />
          </div>
        </div>
      )}

      {cleanResultBanner && (
        <div
          className={`flex items-center justify-between gap-3 rounded-lg border px-4 py-2.5 text-xs ${
            cleanResultBanner.type === 'warn'
              ? 'border-[#543E27] bg-[#241D15] text-[#FDE68A]'
              : 'border-[#2F3B36] bg-[#1C2622] text-[#A7F3D0]'
          }`}
          aria-live="polite"
        >
          <div className="flex items-center gap-2">
            {cleanResultBanner.type === 'warn' ? (
              <AlertTriangle className="h-4 w-4 shrink-0 text-[#FBBF24]" aria-hidden="true" />
            ) : (
              <CheckCircle2 className="h-4 w-4 shrink-0 text-[#34D399]" aria-hidden="true" />
            )}
            <span>{cleanResultBanner.text}</span>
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

      {/* Interactive Visual Disk Space Map */}
      <DiskUsageBreakdown
        totalDiskGb={totalDiskGb}
        usedDiskGb={usedDiskGb}
        junkCategories={categories}
        scannedFiles={scannedFiles}
        programs={programs}
        onNavigateTab={(tab) => onNavigateTab(tab)}
        onFocusJunkSection={() => {
          document.getElementById('junk-categories-list')?.scrollIntoView({
            behavior: 'smooth',
            block: 'start',
          });
        }}
      />

      {/* Selection Helpers */}
      <div id="junk-categories-list" className="flex items-center justify-between text-xs text-[#9BA1AE]">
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
          const isIgnored = ignoredSet.has(cat.id);
          return (
            <div
              key={cat.id}
              className={`flex flex-col gap-3 px-4 py-3.5 transition-colors hover:bg-[#22252B] sm:flex-row sm:items-center sm:justify-between ${
                isEmpty || isIgnored ? 'opacity-65' : ''
              }`}
            >
              <div className="flex items-start gap-3 min-w-0">
                <button
                  type="button"
                  role="checkbox"
                  aria-checked={cat.selected}
                  aria-label={`Select ${cat.name}`}
                  disabled={isEmpty || isIgnored}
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
                    {isIgnored && (
                      <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[#FBBF24]">
                        · Ignored by auto-clean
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

              <div className="flex items-center justify-between gap-3 pl-8 sm:justify-end sm:pl-0 shrink-0">
                <button
                  type="button"
                  onClick={() => onToggleIgnoreJunkCategory(cat.id)}
                  aria-pressed={isIgnored}
                  title={
                    isIgnored
                      ? 'Excluded from Safe Defaults and Auto-Optimize (click to include)'
                      : 'Exclude this category from Safe Defaults and Auto-Optimize'
                  }
                  className={`btn-press inline-flex h-7 items-center gap-1.5 rounded-md border px-2 text-[11px] font-medium whitespace-nowrap ${
                    isIgnored
                      ? 'border-[#4D3B1E] bg-[#261F13] text-[#FBBF24]'
                      : 'border-[#2E3138] bg-[#181A1E] text-[#888E9B] hover:border-[#3B3F4A] hover:text-[#D1D5DB]'
                  }`}
                >
                  {isIgnored ? (
                    <ShieldOff className="h-3 w-3" aria-hidden="true" />
                  ) : (
                    <Shield className="h-3 w-3" aria-hidden="true" />
                  )}
                  <span>{isIgnored ? 'Ignored' : 'Ignore'}</span>
                </button>

                <div className="text-right min-w-[78px]">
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

      {/* Multi-Folder Large & Duplicate File Scanner */}
      <section
        aria-label="Multi-folder large and duplicate file scanner"
        className="space-y-3"
      >
        <div className="flex flex-col gap-3 rounded-xl border border-[#2E3138] bg-[#202227] p-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <div className="flex items-center gap-2 text-sm font-semibold text-[#F3F4F6]">
              <FolderSearch className="h-4 w-4 text-[var(--accent-text)]" aria-hidden="true" />
              <span>Multi-Folder Large & Duplicate File Scanner</span>
            </div>
            <p className="mt-0.5 text-xs text-[#9BA1AE]">
              SHA-256 exact duplicate detection and large file discovery across user folders.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleDeepScan}
              disabled={isDeepScanning || scanFolders.length === 0}
              className="btn-press inline-flex h-8 items-center gap-1.5 rounded-md border border-[#343842] bg-[#262930] px-3 text-xs font-medium text-[#E5E7EB] hover:bg-[#2E323B] disabled:opacity-50 whitespace-nowrap"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${isDeepScanning ? 'animate-spin' : ''}`}
                aria-hidden="true"
              />
              <span>{isDeepScanning ? 'Hashing...' : 'Scan Large & Duplicate Files'}</span>
            </button>

            {duplicateFiles.length > 0 && (
              <button
                type="button"
                onClick={handleQuarantineDuplicates}
                className="btn-press inline-flex h-8 items-center gap-1.5 rounded-md bg-[var(--accent-primary)] px-3 text-xs font-semibold text-white hover:bg-[var(--accent-hover)] whitespace-nowrap"
              >
                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                <span>
                  Quarantine Duplicates ({formatBytes(duplicateBytes)})
                </span>
              </button>
            )}
          </div>
        </div>

        {/* Folder Scope Buttons */}
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="text-[#888E9B]">Target folders:</span>
          {AVAILABLE_SCAN_FOLDERS.map((folder) => {
            const active = scanFolders.includes(folder);
            const shortLabel = folder.replace('%USERPROFILE%\\', '');
            return (
              <button
                key={folder}
                type="button"
                aria-pressed={active}
                onClick={() => onToggleScanFolder(folder)}
                className={`btn-press rounded-md border px-2.5 py-1 text-xs font-medium ${
                  active
                    ? 'border-[var(--accent-primary)] bg-[#252A34] text-[#F3F4F6]'
                    : 'border-[#2E3138] bg-[#1C1E22] text-[#888E9B] hover:text-[#D1D5DB]'
                }`}
              >
                {shortLabel}
              </button>
            );
          })}
        </div>

        {/* Results Table */}
        <div className="divide-y divide-[#262930] overflow-hidden rounded-xl border border-[#2E3138] bg-[#1C1E22]">
          {scannedFiles.length === 0 ? (
            <div className="px-5 py-6 text-center text-xs text-[#888E9B]">
              No duplicate or oversized files remaining in the selected folders.
            </div>
          ) : (
            scannedFiles.map((file) => {
              const pathIgnored = matchesIgnoredPattern(file.fullPath);
              return (
                <div
                  key={file.id}
                  className={`flex flex-col gap-3 px-4 py-3 hover:bg-[#22252B] sm:flex-row sm:items-center sm:justify-between ${
                    pathIgnored ? 'opacity-60' : ''
                  }`}
                >
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2 text-xs font-medium text-[#F3F4F6]">
                      {file.kind === 'duplicate' ? (
                        <Copy className="h-3.5 w-3.5 shrink-0 text-[#FBBF24]" aria-hidden="true" />
                      ) : (
                        <HardDrive
                          className="h-3.5 w-3.5 shrink-0 text-[var(--accent-text)]"
                          aria-hidden="true"
                        />
                      )}
                      <span>{file.name}</span>
                      <span
                        className={`text-[11px] font-normal ${
                          file.kind === 'duplicate' ? 'text-[#FBBF24]' : 'text-[#9BA1AE]'
                        }`}
                      >
                        ·{' '}
                        {file.kind === 'duplicate'
                          ? `Exact duplicate (${file.duplicateCount ?? 2} copies · ${file.hashGroup})`
                          : 'Large file (>100 MB)'}
                      </span>
                      {pathIgnored && (
                        <span className="text-[11px] font-medium text-[#34D399]">
                          · Matches Ignore Rule
                        </span>
                      )}
                    </div>
                    <div className="font-mono text-[11px] text-[#6E7480] truncate">
                      {file.fullPath} · Modified {file.modifiedDate}
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-4 sm:justify-end shrink-0">
                    <span className="font-mono text-xs font-semibold tabular-nums text-[#F3F4F6]">
                      {formatBytes(file.sizeBytes)}
                    </span>
                    <button
                      type="button"
                      onClick={() => handleQuarantineFile(file.id)}
                      aria-label={`Quarantine ${file.name}`}
                      className="btn-press inline-flex h-8 items-center gap-1.5 rounded-md border border-[#343842] bg-[#262930] px-3 text-xs font-medium text-[#E5E7EB] hover:bg-[#2E323B] whitespace-nowrap"
                    >
                      <Trash2 className="h-3.5 w-3.5 text-[#FCA5A5]" aria-hidden="true" />
                      <span>Quarantine</span>
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </section>
    </div>
  );
};
