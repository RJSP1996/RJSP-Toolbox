import React, { useRef, useState } from 'react';
import { X, RotateCcw, Check, Download, Loader2, Upload, FileDown, Plus, Trash2, Shield, Sun, Moon, Contrast, Zap } from 'lucide-react';
import { parseSettingsProfile, serializeSettingsProfile } from '../core/engine';
import { triggerTextFileDownload } from '../core/report';
import { APP_VERSION } from '../core/version';
import { downloadBuildKitArchive } from '../services/downloadBuildKit';
import type { AccentTheme, AppSettings, ThemeMode } from '../core/types';

interface SettingsModalProps {
  open: boolean;
  settings: AppSettings;
  showBuildKitButton?: boolean;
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
  showBuildKitButton = true,
  onUpdateSettings,
  onResetWorkspace,
  onClose,
}) => {
  const [isDownloading, setIsDownloading] = useState(false);
  const [newPatternInput, setNewPatternInput] = useState('');
  const [profileStatus, setProfileStatus] = useState<{
    type: 'ok' | 'err';
    text: string;
  } | null>(null);
  const importInputRef = useRef<HTMLInputElement | null>(null);

  if (!open) return null;

  const handleAddIgnorePattern = () => {
    const trimmed = newPatternInput.trim();
    if (!trimmed) return;
    if (settings.ignoredPathPatterns.includes(trimmed)) {
      setNewPatternInput('');
      return;
    }
    onUpdateSettings({
      ignoredPathPatterns: [...settings.ignoredPathPatterns, trimmed],
    });
    setNewPatternInput('');
  };

  const handleRemoveIgnorePattern = (pattern: string) => {
    onUpdateSettings({
      ignoredPathPatterns: settings.ignoredPathPatterns.filter((p) => p !== pattern),
    });
  };

  const handleDownloadKit = async () => {
    if (isDownloading) return;
    setIsDownloading(true);
    const res = await downloadBuildKitArchive();
    setIsDownloading(false);
    if (res.ok) {
      setProfileStatus({
        type: 'ok',
        text: `Download started for RJSP-Toolbox-BuildKit-v${APP_VERSION}.zip${res.sizeBytes ? ` (${(res.sizeBytes / 1024).toFixed(0)} KB)` : ''}.`,
      });
    } else {
      setProfileStatus({
        type: 'err',
        text: res.error ?? 'Could not download Build Kit archive.',
      });
    }
  };

  const handleExportProfile = () => {
    const json = serializeSettingsProfile(settings, APP_VERSION);
    triggerTextFileDownload(
      `RJSP-Toolbox-Profile-v${APP_VERSION}.json`,
      json,
      'application/json'
    );
    setProfileStatus({
      type: 'ok',
      text: `Exported safety profile RJSP-Toolbox-Profile-v${APP_VERSION}.json.`,
    });
  };

  const handleImportProfileFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const content = await file.text();
      const imported = parseSettingsProfile(content, settings);
      onUpdateSettings(imported);
      setProfileStatus({
        type: 'ok',
        text: `Imported settings profile from ${file.name}.`,
      });
    } catch {
      setProfileStatus({
        type: 'err',
        text: 'Invalid settings profile file. Choose a valid RJSP Toolbox JSON profile.',
      });
    } finally {
      e.target.value = '';
    }
  };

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
              Customize appearance, threshold Toast alerts, automation safety rules, and profiles.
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

        <div className="max-h-[70vh] space-y-5 overflow-y-auto px-5 py-5">
          <div className="space-y-3">
            <div>
              <span className="block text-xs font-semibold text-[#D1D5DB]">Display Theme Mode</span>
              <div className="mt-2 grid grid-cols-3 gap-2">
                {(
                  [
                    { id: 'dark', label: 'Dark Mode', icon: Moon },
                    { id: 'light', label: 'Light Mode', icon: Sun },
                    { id: 'high-contrast', label: 'High Contrast', icon: Contrast },
                  ] as const
                ).map((mode) => {
                  const Icon = mode.icon;
                  const selected = settings.themeMode === mode.id;
                  return (
                    <button
                      key={mode.id}
                      type="button"
                      onClick={() => onUpdateSettings({ themeMode: mode.id as ThemeMode })}
                      aria-pressed={selected}
                      className={`btn-press flex items-center justify-center gap-2 rounded-lg border px-3 py-2 text-xs font-medium whitespace-nowrap ${
                        selected
                          ? 'border-[var(--accent-primary)] bg-[#282B33] text-white'
                          : 'border-[#30343D] bg-[#1A1C20] text-[#9BA1AE] hover:border-[#424754] hover:text-[#E5E7EB]'
                      }`}
                    >
                      <Icon className="h-3.5 w-3.5 text-[var(--accent-text)]" aria-hidden="true" />
                      <span>{mode.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <span className="block text-xs font-semibold text-[#D1D5DB]">Accent Color</span>
              <div className="mt-2 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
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
          </div>

          <div className="divide-y divide-[#2C2F37] rounded-lg border border-[#2C2F37] bg-[#1A1C20]">
            {[
              {
                key: 'createRestorePointOnUninstall' as const,
                title: 'Create Windows Restore Point before uninstalling',
                desc: 'Automatically checkpoint Windows before silent program removal.',
              },
              {
                key: 'backupRegistryOnChange' as const,
                title: 'Back up Startup & Registry keys for rollback',
                desc: 'Export .reg snapshots before disabling startup entries or applying tweaks.',
              },
              {
                key: 'quarantineToRecycleBin' as const,
                title: 'Quarantine cleaned junk to Recycle Bin',
                desc: 'Move temporary junk safely to Recycle Bin instead of permanent deletion.',
              },
              {
                key: 'toastAlertsEnabled' as const,
                title: 'Windows Toast threshold alerts',
                desc: 'Alert when RAM usage, reclaimable junk, or CPU/GPU temperature exceeds limits.',
              },
              {
                key: 'minimizeToTray' as const,
                title: 'Minimize to Windows system tray on close',
                desc: 'Keep scheduled background cleanups active quietly in the system tray.',
              },
              {
                key: 'launchAtStartupMinimized' as const,
                title: 'Launch minimized to tray on Windows login',
                desc: 'Start silently in the Windows system tray at boot for automated maintenance.',
              },
              {
                key: 'preserveBrowserSessions' as const,
                title: 'Preserve browser cookies & active logins',
                desc: 'Clear media and shader caches while keeping saved authentication sessions.',
              },
              {
                key: 'deepLeftoverPurge' as const,
                title: 'Deep leftover purge on uninstall',
                desc: 'Remove AppData, ProgramData, and orphaned registry keys silently.',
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

          {/* Threshold Alert Values */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <label className="space-y-1">
              <span className="block text-[11px] font-medium text-[#9BA1AE]">RAM Alert (%)</span>
              <input
                type="number"
                min={50}
                max={98}
                value={settings.ramAlertThresholdPercent}
                onChange={(e) =>
                  onUpdateSettings({
                    ramAlertThresholdPercent: Math.min(98, Math.max(50, Number(e.target.value) || 85)),
                  })
                }
                className="h-8 w-full rounded-md border border-[#2E3138] bg-[#16171A] px-2.5 font-mono text-xs text-[#F3F4F6] focus:border-[var(--accent-primary)] focus:outline-none"
              />
            </label>

            <label className="space-y-1">
              <span className="block text-[11px] font-medium text-[#9BA1AE]">Junk Alert (GB)</span>
              <input
                type="number"
                min={0.5}
                max={50}
                step={0.5}
                value={settings.junkAlertThresholdGb}
                onChange={(e) =>
                  onUpdateSettings({
                    junkAlertThresholdGb: Math.min(50, Math.max(0.5, Number(e.target.value) || 2.0)),
                  })
                }
                className="h-8 w-full rounded-md border border-[#2E3138] bg-[#16171A] px-2.5 font-mono text-xs text-[#F3F4F6] focus:border-[var(--accent-primary)] focus:outline-none"
              />
            </label>

            <label className="space-y-1">
              <span className="block text-[11px] font-medium text-[#9BA1AE]">Thermal Alert (°C)</span>
              <input
                type="number"
                min={60}
                max={105}
                value={settings.tempAlertThresholdC}
                onChange={(e) =>
                  onUpdateSettings({
                    tempAlertThresholdC: Math.min(105, Math.max(60, Number(e.target.value) || 82)),
                  })
                }
                className="h-8 w-full rounded-md border border-[#2E3138] bg-[#16171A] px-2.5 font-mono text-xs text-[#F3F4F6] focus:border-[var(--accent-primary)] focus:outline-none"
              />
            </label>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <div className="text-xs font-semibold text-[#D1D5DB]">
                Scheduled Tray Maintenance
              </div>
              <div className="text-[11px] text-[#888E9B]">
                Run silent temp quarantine and memory trim in the background.
              </div>
            </div>
            <div
              role="group"
              aria-label="Scheduled cleanup cadence"
              className="flex items-center rounded-lg border border-[#2F333C] bg-[#17181C] p-0.5"
            >
              {(
                [
                  { id: 'off', label: 'Off' },
                  { id: '6h', label: 'Every 6h' },
                  { id: 'daily', label: 'Daily' },
                ] as const
              ).map((opt) => {
                const selected = settings.scheduledCleanup === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => onUpdateSettings({ scheduledCleanup: opt.id })}
                    aria-pressed={selected}
                    className={`btn-press rounded-md px-3 py-1 text-xs font-medium whitespace-nowrap ${
                      selected
                        ? 'bg-[#282B33] text-[#F3F4F6]'
                        : 'text-[#888E9B] hover:text-[#D1D5DB]'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Real-Time Auto-Remediation Rules */}
          <div className="space-y-3 rounded-lg border border-[#2C2F37] bg-[#1A1C20] px-4 py-3.5">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <Zap className="h-3.5 w-3.5 text-[var(--accent-text)]" aria-hidden="true" />
                <div>
                  <div className="text-xs font-semibold text-[#D1D5DB]">
                    Real-Time Auto-Remediation Rules
                  </div>
                  <div className="text-[11px] text-[#888E9B]">
                    Automatically mitigate threshold spikes in the background with tray notifications.
                  </div>
                </div>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={settings.autoRemediation.enabled}
                aria-label="Enable automatic threshold remediation"
                onClick={() =>
                  onUpdateSettings({
                    autoRemediation: {
                      ...settings.autoRemediation,
                      enabled: !settings.autoRemediation.enabled,
                    },
                  })
                }
                className={`btn-press relative inline-flex h-6 w-11 shrink-0 items-center rounded-full border transition-colors ${
                  settings.autoRemediation.enabled
                    ? 'border-[var(--accent-primary)] bg-[var(--accent-primary)]'
                    : 'border-[#3B3F4A] bg-[#262930]'
                }`}
              >
                <span
                  className={`inline-block h-4 w-4 rounded-full bg-white transition-transform duration-150 ${
                    settings.autoRemediation.enabled ? 'translate-x-5' : 'translate-x-1'
                  }`}
                />
              </button>
            </div>

            <div className="grid grid-cols-1 gap-2 sm:grid-cols-3 pt-1">
              <label className="flex items-center gap-2 rounded border border-[#282B33] bg-[#16171A] px-2.5 py-2 text-xs text-[#D1D5DB]">
                <input
                  type="checkbox"
                  checked={settings.autoRemediation.autoTrimRam}
                  onChange={(e) =>
                    onUpdateSettings({
                      autoRemediation: {
                        ...settings.autoRemediation,
                        autoTrimRam: e.target.checked,
                      },
                    })
                  }
                  className="accent-[var(--accent-primary)]"
                />
                <span>Auto-Trim Standby RAM</span>
              </label>

              <label className="flex items-center gap-2 rounded border border-[#282B33] bg-[#16171A] px-2.5 py-2 text-xs text-[#D1D5DB]">
                <input
                  type="checkbox"
                  checked={settings.autoRemediation.autoCleanJunk}
                  onChange={(e) =>
                    onUpdateSettings({
                      autoRemediation: {
                        ...settings.autoRemediation,
                        autoCleanJunk: e.target.checked,
                      },
                    })
                  }
                  className="accent-[var(--accent-primary)]"
                />
                <span>Auto-Quarantine Junk</span>
              </label>

              <label className="flex items-center justify-between gap-2 rounded border border-[#282B33] bg-[#16171A] px-2.5 py-1.5 text-xs text-[#9BA1AE]">
                <span>Cooldown (min)</span>
                <input
                  type="number"
                  min={1}
                  max={60}
                  value={settings.autoRemediation.cooldownMinutes}
                  onChange={(e) =>
                    onUpdateSettings({
                      autoRemediation: {
                        ...settings.autoRemediation,
                        cooldownMinutes: Math.min(60, Math.max(1, Number(e.target.value) || 10)),
                      },
                    })
                  }
                  className="h-6 w-14 rounded border border-[#343842] bg-[#121316] px-1.5 text-right font-mono text-xs text-[#F3F4F6]"
                />
              </label>
            </div>
          </div>

          {/* Custom Ignore Lists */}
          <div className="space-y-3 rounded-lg border border-[#2C2F37] bg-[#1A1C20] px-4 py-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Shield className="h-3.5 w-3.5 text-[#34D399]" aria-hidden="true" />
                <span className="text-xs font-semibold text-[#D1D5DB]">
                  Custom Ignore Lists
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-3 text-[11px] text-[#888E9B]">
                <span>
                  Startup protected:{' '}
                  <strong className="font-mono text-[#E5E7EB]">
                    {settings.ignoredStartupIds.length}
                  </strong>
                  {settings.ignoredStartupIds.length > 0 && (
                    <button
                      type="button"
                      onClick={() => onUpdateSettings({ ignoredStartupIds: [] })}
                      className="ml-1.5 text-[var(--accent-text)] hover:underline"
                    >
                      Clear
                    </button>
                  )}
                </span>
                <span>
                  Junk ignored:{' '}
                  <strong className="font-mono text-[#E5E7EB]">
                    {settings.ignoredJunkCategoryIds.length}
                  </strong>
                  {settings.ignoredJunkCategoryIds.length > 0 && (
                    <button
                      type="button"
                      onClick={() => onUpdateSettings({ ignoredJunkCategoryIds: [] })}
                      className="ml-1.5 text-[var(--accent-text)] hover:underline"
                    >
                      Clear
                    </button>
                  )}
                </span>
                <span>
                  Registry ignored:{' '}
                  <strong className="font-mono text-[#E5E7EB]">
                    {settings.ignoredRegistryKeys.length}
                  </strong>
                  {settings.ignoredRegistryKeys.length > 0 && (
                    <button
                      type="button"
                      onClick={() => onUpdateSettings({ ignoredRegistryKeys: [] })}
                      className="ml-1.5 text-[var(--accent-text)] hover:underline"
                    >
                      Clear
                    </button>
                  )}
                </span>
              </div>
            </div>

            <p className="text-[11px] text-[#888E9B]">
              Excluded startup items and junk categories are skipped by Auto-Optimize, Safe Defaults, and presets. Add custom path patterns (e.g. <span className="font-mono text-[#CBD5E1]">*.bak</span> or <span className="font-mono text-[#CBD5E1]">C:\Projects\cache</span>) to flag protected files.
            </p>

            <div className="flex items-center gap-2">
              <input
                type="text"
                value={newPatternInput}
                onChange={(e) => setNewPatternInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    handleAddIgnorePattern();
                  }
                }}
                placeholder="Add path or extension pattern (e.g. *.iso, Projects\)"
                aria-label="Add custom ignore path pattern"
                className="h-8 flex-1 rounded-md border border-[#2E3138] bg-[#16171A] px-2.5 font-mono text-xs text-[#F3F4F6] placeholder-[#6E7480] focus:border-[var(--accent-primary)] focus:outline-none"
              />
              <button
                type="button"
                onClick={handleAddIgnorePattern}
                className="btn-press inline-flex h-8 items-center gap-1 rounded-md border border-[#343842] bg-[#262930] px-3 text-xs font-medium text-[#E5E7EB] hover:bg-[#2E323B] whitespace-nowrap"
              >
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Add</span>
              </button>
            </div>

            {settings.ignoredPathPatterns.length > 0 && (
              <div className="space-y-1.5">
                {settings.ignoredPathPatterns.map((pattern) => (
                  <div
                    key={pattern}
                    className="flex items-center justify-between gap-2 rounded-md border border-[#2B2E36] bg-[#16171A] px-2.5 py-1.5 text-xs"
                  >
                    <span className="truncate font-mono text-[#D1D5DB]">{pattern}</span>
                    <button
                      type="button"
                      onClick={() => handleRemoveIgnorePattern(pattern)}
                      aria-label={`Remove ignore pattern ${pattern}`}
                      className="text-[#7C8290] hover:text-[#FCA5A5]"
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Exportable / Importable Settings & Safety Profile */}
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[#2C2F37] bg-[#1A1C20] px-4 py-3">
            <div>
              <div className="text-xs font-semibold text-[#D1D5DB]">
                Settings & Safety Profile
              </div>
              <div className="text-[11px] text-[#888E9B]">
                Back up or restore thresholds, tray rules, and safety configuration as JSON.
              </div>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleExportProfile}
                className="btn-press inline-flex h-8 items-center gap-1.5 rounded-md border border-[#343842] bg-[#262930] px-3 text-xs font-medium text-[#E5E7EB] hover:bg-[#2E323B]"
              >
                <FileDown className="h-3.5 w-3.5 text-[#34D399]" aria-hidden="true" />
                <span>Export Profile</span>
              </button>
              <button
                type="button"
                onClick={() => importInputRef.current?.click()}
                className="btn-press inline-flex h-8 items-center gap-1.5 rounded-md border border-[#343842] bg-[#262930] px-3 text-xs font-medium text-[#E5E7EB] hover:bg-[#2E323B]"
              >
                <Upload className="h-3.5 w-3.5 text-[var(--accent-text)]" aria-hidden="true" />
                <span>Import Profile</span>
              </button>
              <input
                ref={importInputRef}
                type="file"
                accept="application/json,.json"
                aria-label="Import settings profile JSON file"
                onChange={handleImportProfileFile}
                className="sr-only"
              />
            </div>
          </div>

          {profileStatus && (
            <div
              role="status"
              className={`rounded-md border px-3 py-2 text-xs ${
                profileStatus.type === 'ok'
                  ? 'border-[#2F3B36] bg-[#1C2622] text-[#A7F3D0]'
                  : 'border-[#542D30] bg-[#2A191B] text-[#FCA5A5]'
              }`}
            >
              {profileStatus.text}
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#2C2F37] px-5 py-3.5">
          <div className="flex items-center gap-2.5">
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

            {showBuildKitButton && (
              <button
                type="button"
                disabled={isDownloading}
                onClick={handleDownloadKit}
                className="btn-press inline-flex items-center gap-1.5 rounded-md border border-[#343842] bg-[#1A1C20] px-3 py-1.5 text-xs font-medium text-[#E5E7EB] hover:bg-[#262930] disabled:opacity-60"
              >
                {isDownloading ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin text-[var(--accent-text)]" aria-hidden="true" />
                ) : (
                  <Download className="h-3.5 w-3.5 text-[var(--accent-text)]" aria-hidden="true" />
                )}
                <span>{isDownloading ? 'Downloading...' : `Build Kit v${APP_VERSION}`}</span>
              </button>
            )}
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
