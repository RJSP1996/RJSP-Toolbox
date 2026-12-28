import React from 'react';
import { Minus, Square, Copy, X, Settings, Download } from 'lucide-react';
import { APP_VERSION } from '../core/version';

interface TitleBarProps {
  isMaximized: boolean;
  showInstallerButton: boolean;
  onMinimize: () => void;
  onToggleMaximize: () => void;
  onClose: () => void;
  onOpenSettings: () => void;
  onOpenInstaller: () => void;
}

export const TitleBar: React.FC<TitleBarProps> = ({
  isMaximized,
  showInstallerButton,
  onMinimize,
  onToggleMaximize,
  onClose,
  onOpenSettings,
  onOpenInstaller,
}) => {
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
      </div>

      <div className="app-no-drag flex items-center gap-1 shrink-0">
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
