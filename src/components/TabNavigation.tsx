import React from 'react';
import {
  Gauge,
  Activity,
  Power,
  Trash2,
  PackageMinus,
  Shield,
  Wifi,
  Wrench,
} from 'lucide-react';
import type { TabId } from '../core/types';

interface TabNavigationProps {
  activeTab: TabId;
  onSelectTab: (tab: TabId) => void;
  activeStartupCount: number;
  reclaimableJunkLabel: string;
  currentPingMs: number;
  installedAppsCount: number;
  appxCount: number;
}

export const TabNavigation: React.FC<TabNavigationProps> = ({
  activeTab,
  onSelectTab,
  activeStartupCount,
  reclaimableJunkLabel,
  currentPingMs,
  installedAppsCount,
  appxCount,
}) => {
  const tabs: {
    id: TabId;
    label: string;
    meta?: string;
    icon: React.ComponentType<{ className?: string; 'aria-hidden'?: boolean }>;
  }[] = [
    { id: 'optimizer', label: 'System Optimizer', icon: Gauge },
    { id: 'monitor', label: 'Performance Monitor', icon: Activity },
    {
      id: 'startup',
      label: 'Startup Manager',
      meta: String(activeStartupCount),
      icon: Power,
    },
    {
      id: 'junk',
      label: 'Junk Cleaner',
      meta: reclaimableJunkLabel,
      icon: Trash2,
    },
    {
      id: 'network',
      label: 'Network & DNS',
      meta: `${currentPingMs.toFixed(0)}ms`,
      icon: Wifi,
    },
    {
      id: 'repair',
      label: 'Repair & Specs',
      icon: Wrench,
    },
    {
      id: 'uninstaller',
      label: 'Uninstaller',
      meta: String(installedAppsCount),
      icon: PackageMinus,
    },
    {
      id: 'privacy',
      label: 'Privacy & Tweaks',
      meta: appxCount > 0 ? String(appxCount) : undefined,
      icon: Shield,
    },
  ];

  return (
    <nav
      role="tablist"
      aria-label="RJSP Toolbox modules"
      className="no-scrollbar flex shrink-0 items-center gap-1 overflow-x-auto border-b border-[#2C2F36] bg-[#181A1E] px-3 sm:px-5"
    >
      {tabs.map((tab) => {
        const Icon = tab.icon;
        const active = activeTab === tab.id;
        return (
          <button
            key={tab.id}
            id={`tab-${tab.id}`}
            type="button"
            role="tab"
            aria-selected={active}
            aria-controls={`panel-${tab.id}`}
            onClick={() => onSelectTab(tab.id)}
            className={`btn-press relative flex h-11 shrink-0 items-center gap-2 border-b-2 px-3 text-xs font-medium whitespace-nowrap focus-visible:outline-2 focus-visible:outline-[var(--accent-primary)] ${
              active
                ? 'border-[var(--accent-primary)] text-[#F3F4F6]'
                : 'border-transparent text-[#888E9B] hover:text-[#D1D5DB]'
            }`}
          >
            <Icon
              className={`h-3.5 w-3.5 shrink-0 ${
                active ? 'text-[var(--accent-text)]' : 'text-[#7C8290]'
              }`}
              aria-hidden={true}
            />
            <span>{tab.label}</span>
            {tab.meta && (
              <span
                className={`font-mono text-[11px] tabular-nums ${
                  active ? 'text-[var(--accent-text)]' : 'text-[#6E7480]'
                }`}
              >
                ({tab.meta})
              </span>
            )}
          </button>
        );
      })}
    </nav>
  );
};
