import React, { useEffect, useRef, useState } from 'react';
import {
  Minus,
  Square,
  Copy,
  X,
  Settings,
  Download,
  ShieldCheck,
  ShieldAlert,
  ArrowRight,
  Search,
} from 'lucide-react';
import { APP_VERSION } from '../core/version';
import type { SystemHealthScore, TabId } from '../core/types';

interface TitleBarProps {
  isMaximized: boolean;
  isNativeDesktop?: boolean;
  isAdmin?: boolean;
  showInstallerButton: boolean;
  healthScore: SystemHealthScore;
  onNavigateTab: (tab: TabId) => void;
  onRelaunchAsAdmin?: () => void;
  onMinimize: () => void;
  onToggleMaximize: () => void;
  onClose: () => void;
  onOpenSettings: () => void;
  onOpenCommandPalette: () => void;
  onOpenInstaller: () => void;
}

export const TitleBar: React.FC<TitleBarProps> = ({
  isMaximized,
  isNativeDesktop = false,
  isAdmin = false,
  showInstallerButton,
  healthScore,
  onNavigateTab,
  onRelaunchAsAdmin,
  onMinimize,
  onToggleMaximize,
  onClose,
  onOpenSettings,
  onOpenCommandPalette,
  onOpenInstaller,
}) => {
  const [popoverOpen, setPopoverOpen] = useState(false);
  const popoverRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!popoverOpen) return;
    const handleOutside = (e: MouseEvent) => {
      if (popoverRef.current && !popoverRef.current.contains(e.target as Node)) {
        setPopoverOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, [popoverOpen]);

  const scoreColor =
    healthScore.score >= 88
      ? 'text-[#34D399]'
      : healthScore.score >= 70
        ? 'text-[var(--accent-text)]'
        : healthScore.score >= 50
          ? 'text-[#FBBF24]'
          : 'text-[#F87171]';

  const scoreBarColor =
    healthScore.score >= 88
      ? '#10b981'
      : healthScore.score >= 70
        ? '#3b82f6'
        : healthScore.score >= 50
          ? '#f59e0b'
          : '#ef4444';

  return (
    <header
      className="app-drag flex h-11 shrink-0 items-center justify-between gap-4 border-b border-[#2C2F36] bg-[#1C1E22] px-3 select-none"
      aria-label="Application title bar"
    >
      <div className="flex items-center gap-2.5 min-w-0">
        <img
          src="./icon.png"
          alt="RJSP Toolbox icon"
          width={20}
          height={20}
          className="h-5 w-5 rounded shrink-0"
          draggable={false}
        />
        <span className="truncate text-[13px] font-semibold tracking-tight text-[#F3F4F6] whitespace-nowrap">
          RJSP Toolbox
        </span>
        <span className="hidden text-[11px] font-mono text-[#7C8290] sm:inline whitespace-nowrap">
          v{APP_VERSION}
        </span>

        {/* Compact System Health Score Header Badge */}
        <div ref={popoverRef} className="app-no-drag relative ml-1">
          <button
            type="button"
            onClick={() => setPopoverOpen((v) => !v)}
            aria-expanded={popoverOpen}
            aria-label={`System health score ${healthScore.score} out of 100 (${healthScore.grade})`}
            className="btn-press inline-flex h-7 items-center gap-1.5 rounded-md border border-[#30343D] bg-[#16181C] px-2.5 text-[11px] font-medium text-[#D1D5DB] hover:border-[#414754] hover:bg-[#22252C] whitespace-nowrap"
          >
            <ShieldCheck className={`h-3.5 w-3.5 ${scoreColor}`} aria-hidden="true" />
            <span className="hidden sm:inline text-[#9BA1AE]">Health</span>
            <span className={`font-mono font-semibold tabular-nums ${scoreColor}`}>
              {healthScore.score}
            </span>
            <span className="hidden md:inline text-[#7C8290]">· {healthScore.grade}</span>
          </button>

          {popoverOpen && (
            <div
              role="dialog"
              aria-label="System health score breakdown"
              className="absolute left-0 top-9 z-50 w-72 rounded-xl border border-[#343842] bg-[#1E2025] p-3.5 shadow-2xl"
            >
              <div className="flex items-center justify-between border-b border-[#2C2F37] pb-2.5">
                <div>
                  <div className="text-xs font-semibold text-[#F3F4F6]">System Health Score</div>
                  <div className={`text-[11px] font-medium ${scoreColor}`}>
                    {healthScore.grade}
                  </div>
                </div>
                <div className={`font-mono text-2xl font-bold tabular-nums ${scoreColor}`}>
                  {healthScore.score}
                  <span className="text-xs font-normal text-[#6E7480]">/100</span>
                </div>
              </div>

              <div className="mt-2.5 h-1.5 w-full overflow-hidden rounded-full bg-[#121316]">
                <div
                  className="h-full rounded-full transition-[width] duration-300"
                  style={{ width: `${healthScore.score}%`, backgroundColor: scoreBarColor }}
                />
              </div>

              <div className="mt-3 space-y-1.5">
                {healthScore.factors.map((f) => {
                  const dotColor =
                    f.status === 'good'
                      ? 'bg-[#10B981]'
                      : f.status === 'warn'
                        ? 'bg-[#F59E0B]'
                        : 'bg-[#EF4444]';
                  return (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => {
                        onNavigateTab(f.targetTab);
                        setPopoverOpen(false);
                      }}
                      className="flex w-full items-center justify-between gap-2 rounded-md px-2 py-1.5 text-left text-xs hover:bg-[#262930]"
                    >
                      <div className="flex min-w-0 items-center gap-2">
                        <span className={`h-2 w-2 shrink-0 rounded-full ${dotColor}`} />
                        <div className="min-w-0">
                          <div className="truncate font-medium text-[#E5E7EB]">{f.label}</div>
                          <div className="truncate text-[10px] text-[#888E9B]">{f.detail}</div>
                        </div>
                      </div>
                      <div className="flex shrink-0 items-center gap-1 font-mono text-[11px] tabular-nums text-[#9BA1AE]">
                        <span>{f.deduction > 0 ? `-${f.deduction}` : 'OK'}</span>
                        <ArrowRight className="h-3 w-3 text-[#6E7480]" aria-hidden="true" />
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </div>

      <div className="app-no-drag flex items-center gap-1 shrink-0">
        {isNativeDesktop && (
          isAdmin ? (
            <span
              title="Running with Windows Administrator privileges"
              className="mr-1 inline-flex h-7 items-center gap-1.5 rounded-md border border-[#2F3B36] bg-[#1C2622] px-2.5 text-[11px] font-semibold text-[#34D399] whitespace-nowrap"
            >
              <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Admin</span>
            </span>
          ) : (
            <button
              type="button"
              onClick={onRelaunchAsAdmin}
              title="Click to relaunch RJSP Toolbox with Windows Administrator UAC elevation"
              className="btn-press mr-1 inline-flex h-7 items-center gap-1.5 rounded-md border border-[#523D22] bg-[#271F14] px-2.5 text-[11px] font-semibold text-[#FBBF24] hover:border-[#F59E0B] hover:bg-[#332717] focus-visible:outline-2 focus-visible:outline-[#F59E0B] whitespace-nowrap"
            >
              <ShieldAlert className="h-3.5 w-3.5" aria-hidden="true" />
              <span className="sm:hidden">Elevate</span>
              <span className="hidden sm:inline">Relaunch as Admin</span>
            </button>
          )
        )}

        {showInstallerButton && (
          <button
            type="button"
            onClick={onOpenInstaller}
            className="btn-press mr-1 inline-flex h-7 items-center gap-1.5 rounded-md border border-[#343842] bg-[#252830] px-2.5 text-xs font-medium text-[#E5E7EB] hover:bg-[#2E323C] hover:text-white focus-visible:outline-2 focus-visible:outline-[var(--accent-primary)] whitespace-nowrap"
          >
            <Download className="h-3.5 w-3.5 text-[var(--accent-text)]" aria-hidden="true" />
            <span className="sm:hidden">Installer</span>
            <span className="hidden sm:inline">Windows Installer</span>
          </button>
        )}

        <button
          type="button"
          onClick={onOpenCommandPalette}
          aria-label="Open command palette (Ctrl+K)"
          title="Command Palette (Ctrl+K)"
          className="btn-press inline-flex h-7 items-center gap-1.5 rounded-md border border-[#30343D] bg-[#16181C] px-2 text-[11px] font-medium text-[#9BA1AE] hover:border-[#414754] hover:bg-[#22252C] hover:text-[#F3F4F6] focus-visible:outline-2 focus-visible:outline-[var(--accent-primary)]"
        >
          <Search className="h-3 w-3" aria-hidden="true" />
          <span className="hidden md:inline font-mono text-[10px]">Ctrl+K</span>
        </button>

        <button
          type="button"
          onClick={onOpenSettings}
          aria-label="Open settings"
          className="btn-press flex h-7 w-8 items-center justify-center rounded-md text-[#9BA1AE] hover:bg-[#2A2D34] hover:text-[#F3F4F6] focus-visible:outline-2 focus-visible:outline-[var(--accent-primary)]"
        >
          <Settings className="h-3.5 w-3.5" aria-hidden="true" />
        </button>

        <button
          type="button"
          onClick={onMinimize}
          aria-label="Minimize window"
          className="btn-press flex h-7 w-8 items-center justify-center rounded-md text-[#9BA1AE] hover:bg-[#2A2D34] hover:text-[#F3F4F6] focus-visible:outline-2 focus-visible:outline-[var(--accent-primary)]"
        >
          <Minus className="h-3.5 w-3.5" aria-hidden="true" />
        </button>

        <button
          type="button"
          onClick={onToggleMaximize}
          aria-label={isMaximized ? 'Restore window' : 'Maximize window'}
          className="btn-press flex h-7 w-8 items-center justify-center rounded-md text-[#9BA1AE] hover:bg-[#2A2D34] hover:text-[#F3F4F6] focus-visible:outline-2 focus-visible:outline-[var(--accent-primary)]"
        >
          {isMaximized ? (
            <Copy className="h-3.5 w-3.5" aria-hidden="true" />
          ) : (
            <Square className="h-3 w-3" aria-hidden="true" />
          )}
        </button>

        <button
          type="button"
          onClick={onClose}
          aria-label="Close window"
          className="btn-press flex h-7 w-8 items-center justify-center rounded-md text-[#9BA1AE] hover:bg-[#B91C1C] hover:text-white focus-visible:outline-2 focus-visible:outline-[#EF4444]"
        >
          <X className="h-3.5 w-3.5" aria-hidden="true" />
        </button>
      </div>
    </header>
  );
};
