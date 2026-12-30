import React from 'react';
import {
  Activity,
  ChevronLeft,
  ChevronRight,
  Cpu,
  DatabaseZap,
  FolderTree,
  Gauge,
  History,
  PackageCheck,
  PackageMinus,
  Power,
  Shield,
  ShieldCheck,
  Terminal,
  Trash2,
  Wifi,
  Wrench,
} from 'lucide-react';
import type { TabId } from '../core/types';

interface SidebarNavigationProps {
  activeTab: TabId;
  collapsed: boolean;
  onToggleCollapse: () => void;
  onSelectTab: (tab: TabId) => void;
  onOpenRollbackHistory: () => void;
  activeStartupCount: number;
  runningServicesCount: number;
  wingetUpdatesCount: number;
  reclaimableJunkLabel: string;
  registryIssuesCount: number;
  currentPingMs: number;
  installedAppsCount: number;
  appxCount: number;
  backupsCount: number;
  autoRemediationEnabled: boolean;
}

interface NavItem {
  id: TabId;
  label: string;
  meta?: string;
  badgeAlert?: boolean;
  icon: React.ComponentType<{ className?: string; 'aria-hidden'?: boolean }>;
}

interface NavGroup {
  title: string;
  items: NavItem[];
}

export const SidebarNavigation: React.FC<SidebarNavigationProps> = ({
  activeTab,
  collapsed,
  onToggleCollapse,
  onSelectTab,
  onOpenRollbackHistory,
  activeStartupCount,
  runningServicesCount,
  wingetUpdatesCount,
  reclaimableJunkLabel,
  registryIssuesCount,
  currentPingMs,
  installedAppsCount,
  appxCount,
  backupsCount,
  autoRemediationEnabled,
}) => {
  const groups: NavGroup[] = [
    {
      title: 'Core & Tuning',
      items: [
        { id: 'optimizer', label: 'System Optimizer', icon: Gauge },
        { id: 'monitor', label: 'Performance Monitor', icon: Activity },
      ],
    },
    {
      title: 'System & Apps',
      items: [
        {
          id: 'startup',
          label: 'Startup Manager',
          meta: String(activeStartupCount),
          icon: Power,
        },
        {
          id: 'services',
          label: 'Services & Tasks',
          meta: String(runningServicesCount),
          icon: Cpu,
        },
        {
          id: 'winget',
          label: 'Winget Updater',
          meta: wingetUpdatesCount > 0 ? String(wingetUpdatesCount) : undefined,
          badgeAlert: wingetUpdatesCount > 0,
          icon: PackageCheck,
        },
        {
          id: 'uninstaller',
          label: 'Uninstaller',
          meta: String(installedAppsCount),
          icon: PackageMinus,
        },
      ],
    },
    {
      title: 'Storage & Network',
      items: [
        {
          id: 'junk',
          label: 'Junk Cleaner',
          meta: reclaimableJunkLabel,
          icon: Trash2,
        },
        {
          id: 'registry',
          label: 'Registry Cleaner',
          meta: registryIssuesCount > 0 ? String(registryIssuesCount) : undefined,
          badgeAlert: registryIssuesCount > 0,
          icon: DatabaseZap,
        },
        {
          id: 'storage',
          label: 'Storage Treemap',
          icon: FolderTree,
        },
        {
          id: 'network',
          label: 'Network & DNS',
          meta: `${currentPingMs.toFixed(0)}ms`,
          icon: Wifi,
        },
      ],
    },
    {
      title: 'Power Tools',
      items: [
        {
          id: 'scripts',
          label: 'PowerShell Runner',
          icon: Terminal,
        },
        {
          id: 'repair',
          label: 'Repair & Specs',
          icon: Wrench,
        },
        {
          id: 'privacy',
          label: 'Privacy & Tweaks',
          meta: appxCount > 0 ? String(appxCount) : undefined,
          icon: Shield,
        },
      ],
    },
  ];

  const flatItems = groups.flatMap((g) => g.items);

  return (
    <>
      {/* Mobile / Narrow Viewport Compact Horizontal Bar */}
      <nav
        role="tablist"
        aria-label="RJSP Toolbox modules"
        className="no-scrollbar flex shrink-0 items-center gap-1 overflow-x-auto border-b border-[#2C2F36] bg-[#181A1E] px-3 md:hidden"
      >
        {flatItems.map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => onSelectTab(tab.id)}
              className={`btn-press relative flex h-10 shrink-0 items-center gap-1.5 border-b-2 px-2.5 text-xs font-medium whitespace-nowrap ${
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
            </button>
          );
        })}
      </nav>

      {/* Desktop Grouped Left Sidebar */}
      <aside
        aria-label="RJSP Toolbox navigation sidebar"
        className={`hidden md:flex shrink-0 flex-col border-r border-[#2C2F36] bg-[#181A1E] transition-[width] duration-150 ${
          collapsed ? 'w-[60px]' : 'w-[216px] lg:w-[236px]'
        }`}
      >
        <div className="flex items-center justify-between border-b border-[#262930] px-3 py-2.5">
          {!collapsed && (
            <span className="text-[10px] font-semibold uppercase tracking-wider text-[#7C8290]">
              Toolbox Modules
            </span>
          )}
          <button
            type="button"
            onClick={onToggleCollapse}
            aria-label={collapsed ? 'Expand sidebar navigation' : 'Collapse sidebar navigation'}
            title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            className={`btn-press flex h-6 w-6 items-center justify-center rounded text-[#888E9B] hover:bg-[#262930] hover:text-[#F3F4F6] ${
              collapsed ? 'mx-auto' : ''
            }`}
          >
            {collapsed ? (
              <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
            ) : (
              <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
            )}
          </button>
        </div>

        <nav
          role="tablist"
          aria-orientation="vertical"
          aria-label="Toolbox module groups"
          className="flex-1 space-y-4 overflow-y-auto px-2 py-3"
        >
          {groups.map((group) => (
            <div key={group.title} className="space-y-1">
              {!collapsed ? (
                <div className="px-2.5 pb-0.5 text-[10px] font-semibold uppercase tracking-wider text-[#6E7480]">
                  {group.title}
                </div>
              ) : (
                <div className="mx-2 my-1 border-t border-[#262930]" />
              )}

              {group.items.map((item) => {
                const Icon = item.icon;
                const active = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    id={`tab-${item.id}`}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    aria-controls={`panel-${item.id}`}
                    title={collapsed ? `${item.label}${item.meta ? ` (${item.meta})` : ''}` : undefined}
                    onClick={() => onSelectTab(item.id)}
                    className={`btn-press group relative flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-xs font-medium transition-colors focus-visible:outline-2 focus-visible:outline-[var(--accent-primary)] ${
                      active
                        ? 'bg-[#232730] text-[#F3F4F6] ring-1 ring-inset ring-[var(--accent-primary)]/40'
                        : 'text-[#9BA1AE] hover:bg-[#202329] hover:text-[#E5E7EB]'
                    } ${collapsed ? 'justify-center px-0' : 'justify-between'}`}
                  >
                    <div className="flex min-w-0 items-center gap-2.5">
                      <Icon
                        className={`h-4 w-4 shrink-0 ${
                          active
                            ? 'text-[var(--accent-text)]'
                            : 'text-[#7C8290] group-hover:text-[#D1D5DB]'
                        }`}
                        aria-hidden={true}
                      />
                      {!collapsed && <span className="truncate">{item.label}</span>}
                    </div>

                    {!collapsed && item.meta && (
                      <span
                        className={`shrink-0 rounded px-1.5 py-0.5 font-mono text-[10px] tabular-nums ${
                          item.badgeAlert
                            ? 'bg-[var(--accent-soft)] text-[var(--accent-text)] font-semibold'
                            : active
                              ? 'text-[var(--accent-text)]'
                              : 'text-[#7C8290]'
                        }`}
                      >
                        {item.meta}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          ))}
        </nav>

        {/* Sidebar Footer: Rollback Quick Access & Auto-Remediation Pill */}
        <div className="border-t border-[#262930] p-2 space-y-1.5">
          <button
            type="button"
            onClick={onOpenRollbackHistory}
            title={collapsed ? `Rollback History (${backupsCount})` : undefined}
            className={`btn-press flex w-full items-center gap-2 rounded-lg border border-[#2C2F37] bg-[#1C1E22] px-2.5 py-2 text-xs text-[#D1D5DB] hover:bg-[#24272E] ${
              collapsed ? 'justify-center px-0' : 'justify-between'
            }`}
          >
            <span className="flex items-center gap-2 min-w-0">
              <History className="h-3.5 w-3.5 shrink-0 text-[var(--accent-text)]" aria-hidden="true" />
              {!collapsed && <span className="truncate font-medium">Rollback Log</span>}
            </span>
            {!collapsed && (
              <span className="font-mono text-[10px] tabular-nums text-[#888E9B]">
                {backupsCount}
              </span>
            )}
          </button>

          {!collapsed && (
            <div className="flex items-center justify-between rounded-lg bg-[#141619] px-2.5 py-1.5 text-[10px] text-[#888E9B]">
              <span className="flex items-center gap-1.5">
                <ShieldCheck
                  className={`h-3 w-3 shrink-0 ${
                    autoRemediationEnabled ? 'text-[#34D399]' : 'text-[#6E7480]'
                  }`}
                  aria-hidden="true"
                />
                <span>Auto-Remediate</span>
              </span>
              <span
                className={`font-mono font-semibold ${
                  autoRemediationEnabled ? 'text-[#34D399]' : 'text-[#6E7480]'
                }`}
              >
                {autoRemediationEnabled ? 'ON' : 'OFF'}
              </span>
            </div>
          )}
        </div>
      </aside>
    </>
  );
};
