import React, { useMemo, useState } from 'react';
import {
  FileDown,
  History,
  RotateCcw,
  Search,
  ShieldCheck,
  X,
} from 'lucide-react';
import type { BackupEntry } from '../core/types';

interface RollbackHistoryModalProps {
  open: boolean;
  backups: BackupEntry[];
  onRestoreBackup: (backupId: string) => void;
  onExportAuditReport: (format: 'json' | 'txt') => void;
  onClose: () => void;
}

type HistoryFilter =
  | 'all'
  | 'restorable'
  | 'preset-profile'
  | 'startup-backup'
  | 'service-backup'
  | 'privacy-tweak-backup'
  | 'winget-action'
  | 'script-run'
  | 'auto-remediation'
  | 'recycle-quarantine'
  | 'network-dns'
  | 'system-repair'
  | 'registry-clean'
  | 'registry-backup'
  | 'restore-point';

const FILTER_OPTIONS: { id: HistoryFilter; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'restorable', label: 'Restorable' },
  { id: 'preset-profile', label: 'Presets' },
  { id: 'startup-backup', label: 'Startup' },
  { id: 'service-backup', label: 'Services' },
  { id: 'privacy-tweak-backup', label: 'Privacy' },
  { id: 'winget-action', label: 'Winget' },
  { id: 'script-run', label: 'Scripts' },
  { id: 'auto-remediation', label: 'Auto-Rules' },
  { id: 'recycle-quarantine', label: 'Quarantine' },
  { id: 'registry-clean', label: 'Reg Clean' },
  { id: 'network-dns', label: 'Network' },
  { id: 'system-repair', label: 'Repair' },
  { id: 'registry-backup', label: 'Registry' },
  { id: 'restore-point', label: 'Restore Pts' },
];

const KIND_LABELS: Record<BackupEntry['kind'], string> = {
  'startup-backup': 'Startup Backup',
  'registry-backup': 'Registry Backup',
  'registry-clean': 'Registry Clean',
  'restore-point': 'Restore Point',
  'recycle-quarantine': 'Recycle Bin',
  'privacy-tweak-backup': 'Privacy Tweak',
  'appx-remove': 'Appx Removed',
  'power-plan': 'Power Plan',
  'preset-profile': 'Preset Profile',
  'network-dns': 'Network & DNS',
  'system-repair': 'System Repair',
  'service-backup': 'Service Policy',
  'winget-action': 'Winget Package',
  'script-run': 'PowerShell Script',
  'auto-remediation': 'Auto-Remediation',
};

export const RollbackHistoryModal: React.FC<RollbackHistoryModalProps> = ({
  open,
  backups,
  onRestoreBackup,
  onExportAuditReport,
  onClose,
}) => {
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<HistoryFilter>('all');

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return backups.filter((entry) => {
      if (filter === 'restorable' && (!entry.restorable || entry.restored)) return false;
      if (filter !== 'all' && filter !== 'restorable' && entry.kind !== filter) return false;
      if (!q) return true;
      return (
        entry.title.toLowerCase().includes(q) ||
        entry.detail.toLowerCase().includes(q) ||
        KIND_LABELS[entry.kind].toLowerCase().includes(q)
      );
    });
  }, [backups, query, filter]);

  const restorableCount = useMemo(
    () => backups.filter((b) => b.restorable && !b.restored).length,
    [backups]
  );

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4"
      role="presentation"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="rollback-history-title"
        className="flex max-h-[85vh] w-full max-w-3xl flex-col rounded-xl border border-[#32353D] bg-[#202227] shadow-2xl"
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[#2C2F37] px-5 py-4">
          <div className="flex items-center gap-2.5">
            <History className="h-4.5 w-4.5 text-[var(--accent-text)]" aria-hidden="true" />
            <div>
              <h2 id="rollback-history-title" className="text-base font-semibold text-[#F3F4F6]">
                Full Backup & Rollback History
              </h2>
              <p className="text-xs text-[#9BA1AE] tabular-nums">
                {backups.length} recorded event(s) · {restorableCount} restorable snapshot(s)
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close rollback history"
            className="btn-press flex h-8 w-8 items-center justify-center rounded-md text-[#9BA1AE] hover:bg-[#2C2F37] hover:text-white"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        {/* Search & Filters */}
        <div className="space-y-3 border-b border-[#2C2F37] bg-[#1A1C20] px-5 py-3.5">
          <div className="relative">
            <Search
              className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-[#6E7480]"
              aria-hidden="true"
            />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search backups, presets, registry keys, or DNS changes..."
              aria-label="Search backup and rollback history"
              className="h-9 w-full rounded-lg border border-[#2F333C] bg-[#141619] pr-3 pl-9 text-xs text-[#F3F4F6] placeholder-[#6E7480] focus:border-[var(--accent-primary)] focus:outline-none"
            />
          </div>

          <div className="no-scrollbar flex items-center gap-1.5 overflow-x-auto pb-0.5">
            {FILTER_OPTIONS.map((opt) => {
              const active = filter === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setFilter(opt.id)}
                  className={`btn-press shrink-0 rounded-md border px-2.5 py-1 text-[11px] font-medium whitespace-nowrap ${
                    active
                      ? 'border-[var(--accent-primary)] bg-[#252A34] text-white'
                      : 'border-[#2E3138] bg-[#16171A] text-[#888E9B] hover:text-[#D1D5DB]'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Event List */}
        <div className="flex-1 divide-y divide-[#262930] overflow-y-auto bg-[#1C1E22]">
          {filtered.length === 0 ? (
            <div className="flex flex-col items-center justify-center px-6 py-12 text-center">
              <ShieldCheck className="h-7 w-7 text-[#4B5160]" aria-hidden="true" />
              <div className="mt-2 text-xs font-medium text-[#D1D5DB]">
                No matching backup records
              </div>
              <p className="mt-1 max-w-sm text-xs text-[#888E9B]">
                {backups.length === 0
                  ? 'Run an optimization, apply a preset, or switch DNS resolvers to build your rollback timeline.'
                  : 'Try clearing your search query or switching to the All filter.'}
              </p>
            </div>
          ) : (
            filtered.map((entry) => (
              <div
                key={entry.id}
                className="flex flex-col gap-2.5 px-5 py-3.5 hover:bg-[#22252B] sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <span className="font-semibold text-[#F3F4F6]">{entry.title}</span>
                    <span className="rounded border border-[#323640] bg-[#16171A] px-1.5 py-0.5 font-mono text-[10px] text-[#9BA1AE]">
                      {KIND_LABELS[entry.kind]}
                    </span>
                    <span className="font-mono text-[11px] tabular-nums text-[#6E7480]">
                      {new Date(entry.timestamp).toLocaleString([], {
                        month: 'short',
                        day: 'numeric',
                        hour: '2-digit',
                        minute: '2-digit',
                        second: '2-digit',
                      })}
                    </span>
                  </div>
                  <div className="text-xs text-[#9BA1AE]">{entry.detail}</div>
                </div>

                {entry.restorable ? (
                  <button
                    type="button"
                    disabled={entry.restored}
                    onClick={() => onRestoreBackup(entry.id)}
                    className="btn-press inline-flex h-8 shrink-0 items-center gap-1.5 rounded-md border border-[#343842] bg-[#262930] px-3 text-xs font-medium text-[#E5E7EB] hover:bg-[#2E323B] disabled:opacity-50 whitespace-nowrap"
                  >
                    <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>{entry.restored ? 'Restored' : 'Undo / Restore'}</span>
                  </button>
                ) : (
                  <span className="shrink-0 font-mono text-[11px] text-[#6E7480]">Logged</span>
                )}
              </div>
            ))
          )}
        </div>

        {/* Footer */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#2C2F37] px-5 py-3">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => onExportAuditReport('json')}
              className="btn-press inline-flex h-8 items-center gap-1.5 rounded-md border border-[#323640] bg-[#262930] px-3 text-xs font-medium text-[#D1D5DB] hover:bg-[#2E323B]"
            >
              <FileDown className="h-3.5 w-3.5 text-[var(--accent-text)]" aria-hidden="true" />
              <span>Export JSON</span>
            </button>
            <button
              type="button"
              onClick={() => onExportAuditReport('txt')}
              className="btn-press inline-flex h-8 items-center gap-1.5 rounded-md border border-[#323640] bg-[#262930] px-3 text-xs font-medium text-[#D1D5DB] hover:bg-[#2E323B]"
            >
              <FileDown className="h-3.5 w-3.5 text-[#34D399]" aria-hidden="true" />
              <span>Export TXT</span>
            </button>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="btn-press rounded-md bg-[var(--accent-primary)] px-4 py-1.5 text-xs font-semibold text-white hover:bg-[var(--accent-hover)]"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
};
