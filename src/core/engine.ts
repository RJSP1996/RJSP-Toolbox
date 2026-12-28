import type {
  AppSettings,
  AppxPackageItem,
  InstalledProgram,
  JunkCategory,
  OptimizationSummary,
  PowerPlanId,
  PowerPlanOption,
  PrivacyTweak,
  ScannedFileItem,
  StartupImpact,
  StartupItem,
  ToolboxState,
  UninstallResult,
} from './types';
import { DEFAULT_APP_SETTINGS } from './data';

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB', 'TB'];
  const exp = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), units.length - 1);
  const value = bytes / 1024 ** exp;
  if (exp === 0) return `${Math.round(value)} B`;
  return `${value.toFixed(value >= 100 ? 0 : value >= 10 ? 1 : 2)} ${units[exp]}`;
}

export function formatBootDelay(ms: number): string {
  if (ms >= 1000) return `${(ms / 1000).toFixed(1)}s`;
  return `${Math.round(ms)}ms`;
}

export function calculateEstimatedBootSeconds(items: StartupItem[]): number {
  const baseBootSeconds = 11.2;
  const activeDelayMs = items
    .filter((item) => item.enabled)
    .reduce((sum, item) => sum + item.bootDelayMs, 0);
  return Number((baseBootSeconds + activeDelayMs / 1000).toFixed(1));
}

export function calculateStartupSummary(items: StartupItem[]) {
  const total = items.length;
  const active = items.filter((item) => item.enabled).length;
  const highImpactActive = items.filter((item) => item.enabled && item.impact === 'high').length;
  const estimatedBootSeconds = calculateEstimatedBootSeconds(items);
  return { total, active, highImpactActive, estimatedBootSeconds };
}

export function toggleStartupItem(items: StartupItem[], id: string): StartupItem[] {
  return items.map((item) => (item.id === id ? { ...item, enabled: !item.enabled } : item));
}

export function autoOptimizeStartupItems(items: StartupItem[]): {
  items: StartupItem[];
  disabledIds: string[];
  disabledCount: number;
  bootSavedSeconds: number;
} {
  let disabledCount = 0;
  let savedMs = 0;
  const disabledIds: string[] = [];

  const next = items.map((item) => {
    if (item.enabled && !item.essential && (item.impact === 'high' || item.impact === 'medium')) {
      disabledCount += 1;
      savedMs += item.bootDelayMs;
      disabledIds.push(item.id);
      return { ...item, enabled: false };
    }
    return item;
  });

  return {
    items: next,
    disabledIds,
    disabledCount,
    bootSavedSeconds: Number((savedMs / 1000).toFixed(1)),
  };
}

export function filterStartupItems(
  items: StartupItem[],
  query: string,
  filter: 'all' | StartupImpact | 'enabled' | 'disabled'
): StartupItem[] {
  const q = query.trim().toLowerCase();
  return items.filter((item) => {
    const matchesQuery =
      q.length === 0 ||
      item.name.toLowerCase().includes(q) ||
      item.publisher.toLowerCase().includes(q) ||
      item.location.toLowerCase().includes(q);
    if (!matchesQuery) return false;
    if (filter === 'all') return true;
    if (filter === 'enabled') return item.enabled;
    if (filter === 'disabled') return !item.enabled;
    return item.impact === filter;
  });
}

export function toggleJunkCategory(categories: JunkCategory[], id: string): JunkCategory[] {
  return categories.map((cat) => (cat.id === id ? { ...cat, selected: !cat.selected } : cat));
}

export function selectSafeJunkCategories(categories: JunkCategory[]): JunkCategory[] {
  return categories.map((cat) => ({
    ...cat,
    selected: cat.safeAutoClean && cat.sizeBytes > 0,
  }));
}

export function calculateJunkSummary(categories: JunkCategory[]) {
  const totalBytes = categories.reduce((sum, cat) => sum + cat.sizeBytes, 0);
  const selectedBytes = categories
    .filter((cat) => cat.selected)
    .reduce((sum, cat) => sum + cat.sizeBytes, 0);
  const selectedFiles = categories
    .filter((cat) => cat.selected)
    .reduce((sum, cat) => sum + cat.fileCount, 0);
  return { totalBytes, selectedBytes, selectedFiles };
}

export function cleanSelectedJunk(categories: JunkCategory[]): {
  categories: JunkCategory[];
  cleanedBytes: number;
  filesRemoved: number;
} {
  let cleanedBytes = 0;
  let filesRemoved = 0;

  const next = categories.map((cat) => {
    if (cat.selected && cat.sizeBytes > 0) {
      cleanedBytes += cat.sizeBytes;
      filesRemoved += cat.fileCount;
      return {
        ...cat,
        sizeBytes: 0,
        fileCount: 0,
        selected: false,
      };
    }
    return cat;
  });

  return { categories: next, cleanedBytes, filesRemoved };
}

export function rescanJunkCategories(categories: JunkCategory[]): JunkCategory[] {
  const sampleSizes: Record<string, { sizeBytes: number; fileCount: number }> = {
    'jk-win-temp': { sizeBytes: 186_400_000, fileCount: 241 },
    'jk-browser-cache': { sizeBytes: 124_900_000, fileCount: 682 },
    'jk-win-update': { sizeBytes: 64_200_000, fileCount: 28 },
    'jk-shader': { sizeBytes: 98_500_000, fileCount: 155 },
    'jk-prefetch': { sizeBytes: 42_100_000, fileCount: 47 },
  };

  return categories.map((cat) => {
    if (cat.sizeBytes === 0 && sampleSizes[cat.id]) {
      return {
        ...cat,
        sizeBytes: sampleSizes[cat.id].sizeBytes,
        fileCount: sampleSizes[cat.id].fileCount,
        selected: cat.safeAutoClean,
      };
    }
    return cat;
  });
}

export function quarantineScannedFile(
  files: ScannedFileItem[],
  fileId: string
): { files: ScannedFileItem[]; quarantined: ScannedFileItem | null } {
  const target = files.find((f) => f.id === fileId) ?? null;
  if (!target) return { files, quarantined: null };
  return {
    files: files.filter((f) => f.id !== fileId),
    quarantined: target,
  };
}

export function quarantineDuplicateScannedFiles(files: ScannedFileItem[]): {
  files: ScannedFileItem[];
  removedCount: number;
  freedBytes: number;
  removedPaths: string[];
} {
  let removedCount = 0;
  let freedBytes = 0;
  const removedPaths: string[] = [];
  const remaining: ScannedFileItem[] = [];

  for (const file of files) {
    if (file.kind === 'duplicate') {
      removedCount += 1;
      freedBytes += file.sizeBytes;
      removedPaths.push(file.fullPath);
    } else {
      remaining.push(file);
    }
  }

  return { files: remaining, removedCount, freedBytes, removedPaths };
}

export function getProgramTotalFootprint(program: InstalledProgram): {
  leftoverBytes: number;
  totalBytes: number;
  leftoverCount: number;
} {
  const leftoverBytes = program.leftovers.reduce((sum, l) => sum + l.sizeBytes, 0);
  return {
    leftoverBytes,
    totalBytes: program.sizeBytes + leftoverBytes,
    leftoverCount: program.leftovers.length,
  };
}

export function filterPrograms(programs: InstalledProgram[], query: string): InstalledProgram[] {
  const q = query.trim().toLowerCase();
  if (!q) return programs;
  return programs.filter(
    (p) => p.name.toLowerCase().includes(q) || p.publisher.toLowerCase().includes(q)
  );
}

export function removeProgramAndLeftovers(
  programs: InstalledProgram[],
  programId: string,
  purgeLeftovers: boolean,
  safety?: { restorePointCreated?: boolean; registryBackupCreated?: boolean }
): { programs: InstalledProgram[]; result: UninstallResult | null } {
  const target = programs.find((p) => p.id === programId);
  if (!target) return { programs, result: null };

  const fp = getProgramTotalFootprint(target);
  const reclaimedBytes = purgeLeftovers ? fp.totalBytes : target.sizeBytes;
  const purgedLeftovers = purgeLeftovers ? fp.leftoverCount : 0;

  return {
    programs: programs.filter((p) => p.id !== programId),
    result: {
      programName: target.name,
      reclaimedBytes,
      purgedLeftovers,
      restorePointCreated: Boolean(safety?.restorePointCreated),
      registryBackupCreated: Boolean(safety?.registryBackupCreated && fp.leftoverCount > 0),
    },
  };
}

export function switchPowerPlan(plans: PowerPlanOption[], planId: PowerPlanId): PowerPlanOption[] {
  return plans.map((plan) => ({
    ...plan,
    active: plan.id === planId,
  }));
}

export function togglePrivacyTweak(tweaks: PrivacyTweak[], tweakId: string): PrivacyTweak[] {
  return tweaks.map((tweak) =>
    tweak.id === tweakId ? { ...tweak, enabled: !tweak.enabled } : tweak
  );
}

export function optimizeRecommendedPrivacyTweaks(tweaks: PrivacyTweak[]): {
  tweaks: PrivacyTweak[];
  appliedIds: string[];
} {
  const appliedIds: string[] = [];
  const next = tweaks.map((tweak) => {
    if (tweak.recommended && !tweak.enabled) {
      appliedIds.push(tweak.id);
      return { ...tweak, enabled: true };
    }
    return tweak;
  });
  return { tweaks: next, appliedIds };
}

export function removeAppxPackageEntry(
  packages: AppxPackageItem[],
  appxId: string
): { packages: AppxPackageItem[]; removed: AppxPackageItem | null } {
  const target = packages.find((p) => p.id === appxId) ?? null;
  if (!target) return { packages, removed: null };
  return {
    packages: packages.filter((p) => p.id !== appxId),
    removed: target,
  };
}

export function restoreSafetyBackup(state: ToolboxState, backupId: string): ToolboxState {
  const target = state.backups.find((b) => b.id === backupId);
  if (!target || !target.restorable || target.restored) {
    return state;
  }

  let nextStartup = state.startupItems;
  if (target.kind === 'startup-backup' && target.targetIds?.length) {
    const idSet = new Set(target.targetIds);
    nextStartup = state.startupItems.map((item) =>
      idSet.has(item.id) ? { ...item, enabled: true } : item
    );
  }

  let nextTweaks = state.privacyTweaks;
  if (target.kind === 'privacy-tweak-backup' && target.targetIds?.length) {
    const idSet = new Set(target.targetIds);
    nextTweaks = state.privacyTweaks.map((tw) =>
      idSet.has(tw.id) ? { ...tw, enabled: false } : tw
    );
  }

  return {
    ...state,
    startupItems: nextStartup,
    privacyTweaks: nextTweaks,
    backups: state.backups.map((b) => (b.id === backupId ? { ...b, restored: true } : b)),
    metrics: {
      ...state.metrics,
      estimatedBootSeconds: calculateEstimatedBootSeconds(nextStartup),
    },
  };
}

export function serializeSettingsProfile(settings: AppSettings, version: string): string {
  return JSON.stringify(
    {
      schema: 'rjsp-toolbox-profile-v1',
      version,
      exportedAt: new Date().toISOString(),
      settings,
    },
    null,
    2
  );
}

export function parseSettingsProfile(raw: string, fallback: AppSettings): AppSettings {
  const parsed = JSON.parse(raw) as { settings?: Partial<AppSettings> } & Partial<AppSettings>;
  const candidate = parsed.settings ?? parsed;
  if (!candidate || typeof candidate !== 'object') {
    throw new Error('Invalid profile object');
  }

  const validAccents = new Set(['blue', 'emerald', 'amber', 'indigo']);
  const validCadences = new Set(['off', '6h', 'daily']);

  return {
    accent: validAccents.has(String(candidate.accent))
      ? (candidate.accent as AppSettings['accent'])
      : fallback.accent,
    createRestorePointOnUninstall:
      typeof candidate.createRestorePointOnUninstall === 'boolean'
        ? candidate.createRestorePointOnUninstall
        : fallback.createRestorePointOnUninstall,
    backupRegistryOnChange:
      typeof candidate.backupRegistryOnChange === 'boolean'
        ? candidate.backupRegistryOnChange
        : fallback.backupRegistryOnChange,
    quarantineToRecycleBin:
      typeof candidate.quarantineToRecycleBin === 'boolean'
        ? candidate.quarantineToRecycleBin
        : fallback.quarantineToRecycleBin,
    toastAlertsEnabled:
      typeof candidate.toastAlertsEnabled === 'boolean'
        ? candidate.toastAlertsEnabled
        : fallback.toastAlertsEnabled,
    minimizeToTray:
      typeof candidate.minimizeToTray === 'boolean'
        ? candidate.minimizeToTray
        : fallback.minimizeToTray,
    launchAtStartupMinimized:
      typeof candidate.launchAtStartupMinimized === 'boolean'
        ? candidate.launchAtStartupMinimized
        : fallback.launchAtStartupMinimized,
    preserveBrowserSessions:
      typeof candidate.preserveBrowserSessions === 'boolean'
        ? candidate.preserveBrowserSessions
        : fallback.preserveBrowserSessions,
    deepLeftoverPurge:
      typeof candidate.deepLeftoverPurge === 'boolean'
        ? candidate.deepLeftoverPurge
        : fallback.deepLeftoverPurge,
    ramAlertThresholdPercent:
      typeof candidate.ramAlertThresholdPercent === 'number'
        ? Math.min(98, Math.max(50, candidate.ramAlertThresholdPercent))
        : fallback.ramAlertThresholdPercent,
    junkAlertThresholdGb:
      typeof candidate.junkAlertThresholdGb === 'number'
        ? Math.min(50, Math.max(0.5, candidate.junkAlertThresholdGb))
        : fallback.junkAlertThresholdGb,
    tempAlertThresholdC:
      typeof candidate.tempAlertThresholdC === 'number'
        ? Math.min(105, Math.max(60, candidate.tempAlertThresholdC))
        : fallback.tempAlertThresholdC,
    scheduledCleanup: validCadences.has(String(candidate.scheduledCleanup))
      ? (candidate.scheduledCleanup as AppSettings['scheduledCleanup'])
      : fallback.scheduledCleanup,
    duplicateScanFolders:
      Array.isArray(candidate.duplicateScanFolders) && candidate.duplicateScanFolders.length > 0
        ? candidate.duplicateScanFolders.map(String)
        : DEFAULT_APP_SETTINGS.duplicateScanFolders,
  };
}

export function runFullAutoOptimization(
  state: ToolboxState,
  nowIso: string
): { nextState: ToolboxState; summary: OptimizationSummary } {
  const safeCategories = state.junkCategories.map((c) =>
    c.safeAutoClean && c.sizeBytes > 0 ? { ...c, selected: true } : c
  );
  const junkRes = cleanSelectedJunk(safeCategories);
  const startupRes = autoOptimizeStartupItems(state.startupItems);
  const privacyRes = optimizeRecommendedPrivacyTweaks(state.privacyTweaks);

  const memoryFreedMb = Math.max(
    420,
    Math.round((state.metrics.memoryUsedGb - Math.max(4.8, state.metrics.memoryUsedGb - 1.3)) * 1024)
  );
  const nextMemoryUsedGb = Number(
    Math.max(4.8, state.metrics.memoryUsedGb - memoryFreedMb / 1024).toFixed(1)
  );
  const nextBootSeconds = calculateEstimatedBootSeconds(startupRes.items);
  const nextCpu = Math.max(9, state.metrics.cpuUsagePercent - 7);

  const newBackups = [...state.backups];
  if (startupRes.disabledCount > 0 && state.settings.backupRegistryOnChange) {
    newBackups.unshift({
      id: `bk-opt-startup-${nowIso}`,
      timestamp: nowIso,
      kind: 'startup-backup',
      title: `Backed Up ${startupRes.disabledCount} Startup Keys`,
      detail: `Saved Run registry values before disabling startup entries (-${startupRes.bootSavedSeconds}s boot)`,
      targetIds: startupRes.disabledIds,
      restorable: true,
      restored: false,
    });
  }
  if (privacyRes.appliedIds.length > 0 && state.settings.backupRegistryOnChange) {
    newBackups.unshift({
      id: `bk-opt-privacy-${nowIso}`,
      timestamp: nowIso,
      kind: 'privacy-tweak-backup',
      title: `Hardened ${privacyRes.appliedIds.length} Privacy & Service Tweaks`,
      detail: 'Saved registry & service baseline prior to telemetry reduction',
      targetIds: privacyRes.appliedIds,
      restorable: true,
      restored: false,
    });
  }
  if (junkRes.cleanedBytes > 0) {
    newBackups.unshift({
      id: `bk-opt-junk-${nowIso}`,
      timestamp: nowIso,
      kind: 'recycle-quarantine',
      title: state.settings.quarantineToRecycleBin
        ? 'Quarantined Junk to Recycle Bin'
        : 'Cleaned Temporary Caches',
      detail: `${junkRes.filesRemoved.toLocaleString()} files (${formatBytes(junkRes.cleanedBytes)}) processed silently`,
      restorable: false,
      restored: false,
    });
  }

  const nextModules = state.modules.map((mod) => {
    if (mod.id === 'disk-hygiene') {
      return {
        ...mod,
        status: 'optimized' as const,
        lastResult: `${formatBytes(junkRes.cleanedBytes)} reclaimed`,
      };
    }
    if (mod.id === 'boot-accel') {
      return {
        ...mod,
        status: 'optimized' as const,
        lastResult:
          startupRes.disabledCount > 0
            ? `${startupRes.disabledCount} delayed (-${startupRes.bootSavedSeconds}s)`
            : 'Boot sequence optimal',
      };
    }
    if (mod.id === 'ram-cache') {
      return {
        ...mod,
        status: 'optimized' as const,
        lastResult: `${memoryFreedMb} MB trimmed`,
      };
    }
    if (mod.id === 'privacy-hardening') {
      return {
        ...mod,
        status: 'optimized' as const,
        lastResult:
          privacyRes.appliedIds.length > 0
            ? `${privacyRes.appliedIds.length} tweaks active`
            : 'Hardening active',
      };
    }
    return mod;
  });

  const nextState: ToolboxState = {
    ...state,
    startupItems: startupRes.items,
    junkCategories: junkRes.categories,
    privacyTweaks: privacyRes.tweaks,
    modules: nextModules,
    backups: newBackups.slice(0, 20),
    metrics: {
      ...state.metrics,
      cpuUsagePercent: nextCpu,
      memoryUsedGb: nextMemoryUsedGb,
      estimatedBootSeconds: nextBootSeconds,
      totalSpaceFreedBytes: state.metrics.totalSpaceFreedBytes + junkRes.cleanedBytes,
      memoryFreedMbSession: state.metrics.memoryFreedMbSession + memoryFreedMb,
      lastFullOptimizeAt: nowIso,
    },
  };

  return {
    nextState,
    summary: {
      junkCleanedBytes: junkRes.cleanedBytes,
      filesRemoved: junkRes.filesRemoved,
      startupDisabledCount: startupRes.disabledCount,
      bootSavedSeconds: startupRes.bootSavedSeconds,
      memoryFreedMb,
      timestamp: nowIso,
    },
  };
}
