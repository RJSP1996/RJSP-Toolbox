import React from 'react';
import { X, RotateCcw, Check } from 'lucide-react';
import type { AccentTheme, AppSettings } from '../core/types';

interface SettingsModalProps {
  open: boolean;
  settings: AppSettings;
  onUpdateSettings: (partial: Partial<AppSettings>) => void;
  onResetWorkspace: () => void;
  onClose: () => void;
}

const ACCENT_OPTIONS: { id: AccentTheme; label: string; swatch: string }[] = [
  { id: 'blue', label: 'Steel Blue', swatch: '#3B82F6' },
  { id: 'emerald', label: 'Slate Emerald', swatch: '#10B981' },
  { id: 'amber', label: 'Warm Amber', swatch: '#F59E0B' },
  { id: 'indigo', label: 'Cool Indigo', swatch: '#6366F1' },
];

export const SettingsModal: React.FC<SettingsModalProps> = ({
  open,
  settings,
  onUpdateSettings,
  onResetWorkspace,
  onClose,
}) => {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4"
      role="presentation"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="settings-modal-title"
        className="w-full max-w-xl rounded-xl border border-[#32353D] bg-[#202227] shadow-2xl"
      >
        <div className="flex items-center justify-between border-b border-[#2C2F37] px-5 py-4">
          <div>
            <h2 id="settings-modal-title" className="text-base font-semibold text-[#F3F4F6]">
              RJSP Toolbox Settings
            </h2>
            <p className="mt-0.5 text-xs text-[#9BA1AE]">
              Customize appearance, automation rules, and cleanup safety behavior.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close settings"
            className="btn-press flex h-8 w-8 items-center justify-center rounded-md text-[#9BA1AE] hover:bg-[#2C2F37] hover:text-white focus-visible:outline-2 focus-visible:outline-[var(--accent-primary)]"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div className="space-y-5 px-5 py-5">
          <div>
            <span className="block text-xs font-semibold text-[#D1D5DB]">Accent Color</span>
            <div className="mt-2.5 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
              {ACCENT_OPTIONS.map((option) => {
                const selected = settings.accent === option.id;
                return (
                  <button
                    key={option.id}
                    type="button"
                    onClick={() => onUpdateSettings({ accent: option.id })}
                    aria-pressed={selected}
                    className={`btn-press flex items-center gap-2 rounded-lg border px-3 py-2 text-xs font-medium whitespace-nowrap ${
                      selected
                        ? 'border-[var(--accent-primary)] bg-[#282B33] text-white'
                        : 'border-[#30343D] bg-[#1A1C20] text-[#9BA1AE] hover:border-[#424754] hover:text-[#E5E7EB]'
                    }`}
                  >
                    <span
                      className="flex h-3.5 w-3.5 shrink-0 items-center justify-center rounded-full"
                      style={{ backgroundColor: option.swatch }}
                    >
                      {selected && <Check className="h-2.5 w-2.5 text-white" aria-hidden="true" />}
                    </span>
                    <span>{option.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="divide-y divide-[#2C2F37] rounded-lg border border-[#2C2F37] bg-[#1A1C20]">
            {[
              {
                key: 'autoScanOnLaunch' as const,
                title: 'Auto-scan junk targets on launch',
                desc: 'Automatically refresh temporary file sizes when opening RJSP Toolbox.',
              },
              {
                key: 'preserveBrowserSessions' as const,
                title: 'Preserve browser cookies & active logins',
                desc: 'Clear media and shader caches while keeping saved authentication sessions.',
              },
              {
                key: 'deepLeftoverPurge' as const,
                title: 'Deep leftover purge on uninstall',
                desc: 'Remove AppData, ProgramData, and orphaned registry keys after uninstalling.',
              },
              {
                key: 'rememberWindowBounds' as const,
                title: 'Remember window size & monitor position',
                desc: 'Restore previous window dimensions within visible monitor bounds on startup.',
              },
            ].map((item) => {
              const checked = settings[item.key];
              return (
                <div key={item.key} className="flex items-center justify-between gap-4 px-4 py-3">
                  <div className="min-w-0">
                    <div className="text-[13px] font-medium text-[#E5E7EB]">{item.title}</div>
                    <div className="text-xs text-[#888E9B]">{item.desc}</div>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={checked}
                    aria-label={item.title}
                    onClick={() => onUpdateSettings({ [item.key]: !checked })}
                    className={`btn-press relative inline-flex h-6 w-11 shrink-0 items-center rounded-full border transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent-primary)] ${
                      checked
                        ? 'border-[var(--accent-primary)] bg-[var(--accent-primary)]'
                        : 'border-[#3B3F4A] bg-[#262930]'
                    }`}
                  >
                    <span
                      className={`inline-block h-4 w-4 rounded-full bg-white transition-transform duration-150 ${
                        checked ? 'translate-x-5' : 'translate-x-1'
                      }`}
                    />
                  </button>
                </div>
              );
            })}
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#2C2F37] px-5 py-3.5">
          <button
            type="button"
            onClick={() => {
              onResetWorkspace();
              onClose();
            }}
            className="btn-press flex items-center gap-1.5 rounded-md border border-[#343842] bg-[#262930] px-3 py-1.5 text-xs font-medium text-[#D1D5DB] hover:bg-[#2E323B] hover:text-white"
          >
            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Reset Diagnostic Data</span>
          </button>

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
