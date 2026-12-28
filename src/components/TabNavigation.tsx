import React from 'react';
import { Activity, Gauge, Power, Trash2, PackageX } from 'lucide-react';
import type { TabId } from '../core/types';

interface TabNavigationProps {
  activeTab: TabId;
  onSelectTab: (tab: TabId) => void;
  activeStartupCount: number;
  reclaimableJunkLabel: string;
  installedAppsCount: number;
}

interface TabDef {
  id: TabId;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  meta?: string;
}

export const TabNavigation: React.FC<TabNavigationProps> = ({
  activeTab,
  onSelectTab,
  activeStartupCount,
  reclaimableJunkLabel,
  installedAppsCount,
}) => {
  const tabs: TabDef[] = [
    { id: 'optimizer', label: 'System Optimizer', icon: Gauge },
    { id: 'monitor', label: 'Performance Monitor', icon: Activity },
    { id: 'startup', label: 'Startup Manager', icon: Power, meta: `${activeStartupCount}` },
    { id: 'junk', label: 'Junk Cleaner', icon: Trash2, meta: reclaimableJunkLabel },
    { id: 'uninstaller', label: 'Program Uninstaller', icon: PackageX, meta: `${installedAppsCount}` },
  ];

  return (
    <nav
      aria-label="RJSP Toolbox tools"
      className="shrink-0 border-b border-[#2A2D34] bg-[#191B1F] px-3 sm:px-5"
    >
      <div
        role="tablist"
        aria-label="Toolbox panels"
        className="flex flex-wrap items-center gap-1 py-1.5 sm:flex-nowrap sm:overflow-x-auto no-scrollbar"
      >
        {tabs.map((tab) => {
          const Icon = tab.icon;
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              id={`tab-${tab.id}`}
              aria-selected={isActive}
              aria-controls={`panel-${tab.id}`}
              onClick={() => onSelectTab(tab.id)}
              className={`btn-press relative flex h-9 items-center gap-2 rounded-md px-3 text-[13px] font-medium whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[var(--accent-primary)] ${
                isActive
                  ? 'bg-[#262930] text-[#F3F4F6] border border-[#363A43]'
                  : 'border border-transparent text-[#9BA1AE] hover:bg-[#21242A] hover:text-[#E5E7EB]'
              }`}
            >
              <Icon
                className={`h-4 w-4 shrink-0 ${
                  isActive ? 'text-[var(--accent-text)]' : 'text-[#7C8290]'
                }`}
                aria-hidden="true"
              />
              <span>{tab.label}</span>
              {tab.meta !== undefined && (
                <span
                  className={`font-mono text-[11px] tabular-nums ${
                    isActive ? 'text-[var(--accent-text)]' : 'text-[#6E7480]'
                  }`}
                >
                  · {tab.meta}
                </span>
              )}
            </button>
          );
        })}
      </div>
    </nav>
  );
};
