import React from 'react';
import {
  ArrowRight,
  Cpu,
  FileCode2,
  HardDrive,
  Power,
  ShieldCheck,
  Terminal,
  X,
  Zap,
} from 'lucide-react';
import type { DryRunDiffItem } from '../core/types';

interface DryRunDiffModalProps {
  open: boolean;
  title: string;
  subtitle: string;
  confirmLabel?: string;
  diffs: DryRunDiffItem[];
  onConfirm: () => void;
  onClose: () => void;
}

function renderKindBadge(kind: DryRunDiffItem['kind']) {
  switch (kind) {
    case 'registry':
      return (
        <span className="inline-flex items-center gap-1 rounded border border-[#3B4254] bg-[#1E2430] px-1.5 py-0.5 font-mono text-[10px] text-[#93C5FD]">
          <FileCode2 className="h-3 w-3" aria-hidden="true" />
          REG
        </span>
      );
    case 'service':
      return (
        <span className="inline-flex items-center gap-1 rounded border border-[#433827] bg-[#292218] px-1.5 py-0.5 font-mono text-[10px] text-[#FCD34D]">
          <Cpu className="h-3 w-3" aria-hidden="true" />
          SVC
        </span>
      );
    case 'file':
      return (
        <span className="inline-flex items-center gap-1 rounded border border-[#4C2A2D] bg-[#2B191B] px-1.5 py-0.5 font-mono text-[10px] text-[#FCA5A5]">
          <HardDrive className="h-3 w-3" aria-hidden="true" />
          FILE
        </span>
      );
    case 'startup':
      return (
        <span className="inline-flex items-center gap-1 rounded border border-[#2D3B35] bg-[#192420] px-1.5 py-0.5 font-mono text-[10px] text-[#6EE7B7]">
          <Power className="h-3 w-3" aria-hidden="true" />
          RUN
        </span>
      );
    case 'command':
      return (
        <span className="inline-flex items-center gap-1 rounded border border-[#343842] bg-[#1A1C20] px-1.5 py-0.5 font-mono text-[10px] text-[#D1D5DB]">
          <Terminal className="h-3 w-3" aria-hidden="true" />
          CMD
        </span>
      );
  }
}

export const DryRunDiffModal: React.FC<DryRunDiffModalProps> = ({
  open,
  title,
  subtitle,
  confirmLabel = 'Apply Verified Changes',
  diffs,
  onConfirm,
  onClose,
}) => {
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
        aria-labelledby="dry-run-diff-title"
        className="w-full max-w-2xl rounded-xl border border-[#32353D] bg-[#202227] shadow-2xl"
      >
        <div className="flex items-center justify-between border-b border-[#2C2F37] px-5 py-4">
          <div>
            <div className="flex items-center gap-2">
              <span className="rounded border border-[var(--accent-primary)]/40 bg-[var(--accent-soft)] px-2 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-wide text-[var(--accent-text)]">
                Dry-Run Diff
              </span>
              <h2 id="dry-run-diff-title" className="text-base font-semibold text-[#F3F4F6]">
                {title}
              </h2>
            </div>
            <p className="mt-1 text-xs text-[#9BA1AE]">{subtitle}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close dry-run diff preview"
            className="btn-press flex h-8 w-8 items-center justify-center rounded-md text-[#9BA1AE] hover:bg-[#2C2F37] hover:text-white"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div className="max-h-[60vh] divide-y divide-[#282B33] overflow-y-auto">
          {diffs.length === 0 ? (
            <div className="px-5 py-8 text-center text-xs text-[#888E9B]">
              No pending registry, service, or file modifications detected — your system already matches this target state.
            </div>
          ) : (
            diffs.map((diff) => (
              <div key={diff.id} className="space-y-2 px-5 py-3.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    {renderKindBadge(diff.kind)}
                    <span className="truncate text-xs font-semibold text-[#F3F4F6]">
                      {diff.impact}
                    </span>
                  </div>
                  <span className="text-[11px] font-medium text-[#9BA1AE]">{diff.action}</span>
                </div>

                <div className="truncate rounded bg-[#141619] px-2.5 py-1.5 font-mono text-[11px] text-[#CBD5E1]">
                  {diff.target}
                </div>

                <div className="grid grid-cols-1 gap-2 sm:grid-cols-[1fr_auto_1fr] sm:items-center">
                  <div className="rounded border border-[#3E282A] bg-[#241819] px-2.5 py-1.5 font-mono text-[11px] text-[#FCA5A5]">
                    - {diff.before}
                  </div>
                  <ArrowRight
                    className="hidden h-3.5 w-3.5 text-[#6E7480] sm:block"
                    aria-hidden="true"
                  />
                  <div className="rounded border border-[#263C32] bg-[#16231D] px-2.5 py-1.5 font-mono text-[11px] text-[#6EE7B7]">
                    + {diff.after}
                  </div>
                </div>
              </div>
            ))
          )}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#2C2F37] bg-[#1A1C20] px-5 py-3.5">
          <div className="flex items-center gap-2 text-[11px] text-[#9BA1AE]">
            <ShieldCheck className="h-3.5 w-3.5 text-[#34D399]" aria-hidden="true" />
            <span>
              {diffs.filter((d) => d.reversible).length}/{diffs.length} change(s) support instant rollback or Recycle Bin recovery
            </span>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="btn-press rounded-md border border-[#343842] bg-[#262930] px-3.5 py-2 text-xs font-medium text-[#D1D5DB] hover:bg-[#2E323B]"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={diffs.length === 0}
              onClick={() => {
                onConfirm();
                onClose();
              }}
              className="btn-press inline-flex items-center gap-1.5 rounded-md bg-[var(--accent-primary)] px-4 py-2 text-xs font-semibold text-white hover:bg-[var(--accent-hover)] disabled:cursor-not-allowed disabled:opacity-50"
            >
              <Zap className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{confirmLabel}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
