import React from 'react';
import { Minus, Square, Copy, X, Settings } from 'lucide-react';

interface TitleBarProps {
  isMaximized: boolean;
  onMinimize: () => void;
  onToggleMaximize: () => void;
  onClose: () => void;
  onOpenSettings: () => void;
}

export const TitleBar: React.FC<TitleBarProps> = ({
  isMaximized,
  onMinimize,
  onToggleMaximize,
  onClose,
  onOpenSettings,
}) => {
  return (
    <header className="app-drag-region flex h-11 shrink-0 items-center justify-between border-b border-[#2A2D34] bg-[#1C1E22] pl-3.5 pr-1 select-none">
      <div className="flex items-center gap-2.5 min-w-0">
        <img
          src="./icon.png"
          alt="RJSP Toolbox icon"
          width={20}
          height={20}
          referrerPolicy="no-referrer"
          className="h-5 w-5 shrink-0 rounded-[4px] object-contain"
        />
        <span className="text-[13px] font-semibold text-[#F3F4F6] whitespace-nowrap shrink-0">
          RJSP Toolbox
        </span>
      </div>

      <div className="app-no-drag flex items-center gap-1 shrink-0">
        <button
          type="button"
          onClick={onOpenSettings}
          aria-label="Open settings"
          title="Settings"
          className="btn-press flex h-8 items-center gap-1.5 rounded-md px-2.5 text-xs font-medium text-[#A1A7B3] hover:bg-[#282B32] hover:text-[#F3F4F6] focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[var(--accent-primary)] whitespace-nowrap shrink-0"
        >
          <Settings className="h-3.5 w-3.5" aria-hidden="true" />
          <span className="hidden sm:inline">Settings</span>
        </button>

        <div className="mx-1 h-4 w-px bg-[#2E3138]" aria-hidden="true" />

        <button
          type="button"
          onClick={onMinimize}
          aria-label="Minimize window"
          title="Minimize"
          className="btn-press flex h-8 w-9 items-center justify-center rounded-md text-[#A1A7B3] hover:bg-[#2A2D34] hover:text-[#F3F4F6] focus-visible:outline-2 focus-visible:outline-[var(--accent-primary)]"
        >
          <Minus className="h-3.5 w-3.5" aria-hidden="true" />
        </button>

        <button
          type="button"
          onClick={onToggleMaximize}
          aria-label={isMaximized ? 'Restore window' : 'Maximize window'}
          title={isMaximized ? 'Restore' : 'Maximize'}
          className="btn-press flex h-8 w-9 items-center justify-center rounded-md text-[#A1A7B3] hover:bg-[#2A2D34] hover:text-[#F3F4F6] focus-visible:outline-2 focus-visible:outline-[var(--accent-primary)]"
        >
          {isMaximized ? (
            <Copy className="h-3 w-3" aria-hidden="true" />
          ) : (
            <Square className="h-3 w-3" aria-hidden="true" />
          )}
        </button>

        <button
          type="button"
          onClick={onClose}
          aria-label="Close window"
          title="Close"
          className="btn-press flex h-8 w-9 items-center justify-center rounded-md text-[#A1A7B3] hover:bg-[#DC2626] hover:text-white focus-visible:outline-2 focus-visible:outline-[#DC2626]"
        >
          <X className="h-3.5 w-3.5" aria-hidden="true" />
        </button>
      </div>
    </header>
  );
};
