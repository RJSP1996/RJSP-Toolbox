import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  CornerDownLeft,
  Cpu,
  DatabaseZap,
  Download,
  FolderTree,
  Gamepad2,
  Gauge,
  History,
  ListChecks,
  PackageCheck,
  PackageMinus,
  Power,
  Search,
  Settings,
  Shield,
  Terminal,
  Trash2,
  Wifi,
  Wrench,
  X,
  Zap,
} from 'lucide-react';

export interface CommandPaletteAction {
  id: string;
  label: string;
  group: 'Navigation' | 'Optimization' | 'Network & Repair' | 'Workspace';
  keywords?: string;
  shortcut?: string;
  icon:
    | 'optimizer'
    | 'monitor'
    | 'startup'
    | 'services'
    | 'winget'
    | 'junk'
    | 'registry'
    | 'storage'
    | 'scripts'
    | 'network'
    | 'repair'
    | 'uninstaller'
    | 'privacy'
    | 'optimize'
    | 'checklist'
    | 'history'
    | 'preset'
    | 'settings'
    | 'installer';
  run: () => void;
}

interface CommandPaletteModalProps {
  open: boolean;
  actions: CommandPaletteAction[];
  onClose: () => void;
}

function renderActionIcon(icon: CommandPaletteAction['icon']) {
  const cls = 'h-4 w-4 shrink-0 text-[#888E9B]';
  switch (icon) {
    case 'optimizer':
      return <Gauge className={cls} aria-hidden="true" />;
    case 'monitor':
      return <Activity className={cls} aria-hidden="true" />;
    case 'startup':
      return <Power className={cls} aria-hidden="true" />;
    case 'services':
      return <Cpu className={cls} aria-hidden="true" />;
    case 'winget':
      return <PackageCheck className={cls} aria-hidden="true" />;
    case 'junk':
      return <Trash2 className={cls} aria-hidden="true" />;
    case 'registry':
      return <DatabaseZap className={cls} aria-hidden="true" />;
    case 'storage':
      return <FolderTree className={cls} aria-hidden="true" />;
    case 'scripts':
      return <Terminal className={cls} aria-hidden="true" />;
    case 'network':
      return <Wifi className={cls} aria-hidden="true" />;
    case 'repair':
      return <Wrench className={cls} aria-hidden="true" />;
    case 'uninstaller':
      return <PackageMinus className={cls} aria-hidden="true" />;
    case 'privacy':
      return <Shield className={cls} aria-hidden="true" />;
    case 'optimize':
      return <Zap className="h-4 w-4 shrink-0 text-[var(--accent-text)]" aria-hidden="true" />;
    case 'checklist':
      return <ListChecks className={cls} aria-hidden="true" />;
    case 'history':
      return <History className={cls} aria-hidden="true" />;
    case 'preset':
      return <Gamepad2 className="h-4 w-4 shrink-0 text-[#34D399]" aria-hidden="true" />;
    case 'settings':
      return <Settings className={cls} aria-hidden="true" />;
    case 'installer':
      return <Download className={cls} aria-hidden="true" />;
  }
}

export const CommandPaletteModal: React.FC<CommandPaletteModalProps> = ({
  open,
  actions,
  onClose,
}) => {
  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement | null>(null);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return actions;
    return actions.filter(
      (a) =>
        a.label.toLowerCase().includes(q) ||
        a.group.toLowerCase().includes(q) ||
        (a.keywords ?? '').toLowerCase().includes(q)
    );
  }, [actions, query]);

  useEffect(() => {
    if (!open) return;
    setQuery('');
    setActiveIndex(0);
    window.setTimeout(() => inputRef.current?.focus(), 0);
  }, [open]);

  useEffect(() => {
    if (activeIndex >= filtered.length) {
      setActiveIndex(Math.max(0, filtered.length - 1));
    }
  }, [filtered.length, activeIndex]);

  if (!open) return null;

  const execute = (action: CommandPaletteAction | undefined) => {
    if (!action) return;
    onClose();
    action.run();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center bg-black/70 px-4 pt-[12vh]"
      role="presentation"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Command palette"
        className="w-full max-w-lg overflow-hidden rounded-xl border border-[#343842] bg-[#1E2025] shadow-2xl"
      >
        <div className="flex items-center gap-2.5 border-b border-[#2C2F37] px-4 py-3">
          <Search className="h-4 w-4 shrink-0 text-[#7C8290]" aria-hidden="true" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setActiveIndex(0);
            }}
            onKeyDown={(e) => {
              if (e.key === 'ArrowDown') {
                e.preventDefault();
                setActiveIndex((prev) =>
                  filtered.length === 0 ? 0 : (prev + 1) % filtered.length
                );
              } else if (e.key === 'ArrowUp') {
                e.preventDefault();
                setActiveIndex((prev) =>
                  filtered.length === 0 ? 0 : (prev - 1 + filtered.length) % filtered.length
                );
              } else if (e.key === 'Enter') {
                e.preventDefault();
                execute(filtered[activeIndex]);
              } else if (e.key === 'Escape') {
                e.preventDefault();
                onClose();
              }
            }}
            placeholder="Type a command or jump to a tab..."
            className="w-full bg-transparent text-sm text-[#F3F4F6] placeholder-[#6E7480] focus:outline-none"
          />
          <button
            type="button"
            onClick={onClose}
            aria-label="Close command palette"
            className="rounded p-1 text-[#7C8290] hover:bg-[#2A2D34] hover:text-white"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div className="max-h-80 overflow-y-auto py-1.5">
          {filtered.length === 0 ? (
            <div className="px-4 py-8 text-center text-xs text-[#888E9B]">
              No commands matching "{query}".
            </div>
          ) : (
            filtered.map((action, idx) => {
              const selected = idx === activeIndex;
              return (
                <button
                  key={action.id}
                  type="button"
                  onMouseEnter={() => setActiveIndex(idx)}
                  onClick={() => execute(action)}
                  className={`flex w-full items-center justify-between gap-3 px-4 py-2.5 text-left text-xs transition-colors ${
                    selected ? 'bg-[#282C36] text-white' : 'text-[#D1D5DB] hover:bg-[#242730]'
                  }`}
                >
                  <div className="flex min-w-0 items-center gap-2.5">
                    {renderActionIcon(action.icon)}
                    <div className="min-w-0">
                      <div className="truncate font-medium">{action.label}</div>
                      <div className="text-[10px] text-[#7C8290]">{action.group}</div>
                    </div>
                  </div>
                  <div className="flex shrink-0 items-center gap-1.5">
                    {action.shortcut && (
                      <kbd className="rounded border border-[#343842] bg-[#141619] px-1.5 py-0.5 font-mono text-[10px] text-[#9BA1AE]">
                        {action.shortcut}
                      </kbd>
                    )}
                    {selected && (
                      <CornerDownLeft className="h-3.5 w-3.5 text-[var(--accent-text)]" aria-hidden="true" />
                    )}
                  </div>
                </button>
              );
            })
          )}
        </div>

        <div className="flex items-center justify-between border-t border-[#2C2F37] bg-[#17191D] px-4 py-2 text-[10px] text-[#7C8290]">
          <span>↑↓ Navigate · Enter Run · Esc Close</span>
          <span className="font-mono">Ctrl+K</span>
        </div>
      </div>
    </div>
  );
};
