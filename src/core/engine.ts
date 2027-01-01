import type {
  AppSettings,
  AppxPackageItem,
  HealthHistoryPoint,
  InstalledProgram,
  JunkCategory,
  OptimizationChecklistOptions,
  OptimizationPreset,
  OptimizationPresetId,
  OptimizationSummary,
  PowerPlanId,
  PowerPlanOption,
  PrivacyTweak,
  ScannedFileItem,
  StartupImpact,
  StartupItem,
  SystemHealthScore,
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

export function autoOptimizeStartupItems(
  items: StartupItem[],
  ignoredIds: string[] = []
): {
  items: StartupItem[];
  disabledIds: string[];
  disabledCount: number;
  bootSavedSeconds: number;
} {
  let disabledCount = 0;
  let savedMs = 0;
  const disabledIds: string[] = [];
  const ignoredSet = new Set(ignoredIds);

  const next = items.map((item) => {
    if (
      item.enabled &&
      !item.essential &&
      !ignoredSet.has(item.id) &&
      (item.impact === 'high' || item.impact === 'medium')
    ) {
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

export function selectSafeJunkCategories(
  categories: JunkCategory[],
  ignoredCategoryIds: string[] = []
): JunkCategory[] {
  const ignoredSet = new Set(ignoredCategoryIds);
  return categories.map((cat) => ({
    ...cat,
    selected: cat.safeAutoClean && cat.sizeBytes > 0 && !ignoredSet.has(cat.id),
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
    'jk-thumb-cache': { sizeBytes: 28_400_000, fileCount: 18 },
    'jk-logs-wer': { sizeBytes: 19_600_000, fileCount: 24 },
    'jk-defender-logs': { sizeBytes: 14_200_000, fileCount: 16 },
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

export function mergeInstalledPrograms(
  current: InstalledProgram[],
  incoming: InstalledProgram[]
): InstalledProgram[] {
  const currentMap = new Map<string, InstalledProgram>(
    current.map((p) => [p.id, p])
  );
  return incoming.map((item) => {
    const existing = currentMap.get(item.id);
    if (existing && existing.leftovers.length > 0 && item.leftovers.length === 0) {
      return { ...item, leftovers: existing.leftovers };
    }
    return item;
  });
}

export function mergeStartupItems(
  current: StartupItem[],
  incoming: StartupItem[]
): StartupItem[] {
  const incomingIds = new Set(incoming.map((item) => item.id));
  const preservedDisabled = current.filter(
    (item) => !item.enabled && !incomingIds.has(item.id)
  );
  return [...incoming, ...preservedDisabled];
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
      ok: true,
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
  if (
    (target.kind === 'startup-backup' || target.kind === 'preset-profile') &&
    target.targetIds?.length
  ) {
    const idSet = new Set(target.targetIds);
    nextStartup = state.startupItems.map((item) =>
      idSet.has(item.id) ? { ...item, enabled: true } : item
    );
  }

  let nextTweaks = state.privacyTweaks;
  if (
    (target.kind === 'privacy-tweak-backup' || target.kind === 'preset-profile') &&
    target.targetIds?.length
  ) {
    const idSet = new Set(target.targetIds);
    nextTweaks = state.privacyTweaks.map((tw) =>
      idSet.has(tw.id) ? { ...tw, enabled: false } : tw
    );
  }

  let nextServices = state.services;
  if (target.kind === 'service-backup' && target.targetIds?.length) {
    const idSet = new Set(target.targetIds);
    nextServices = state.services.map((svc) =>
      idSet.has(svc.id)
        ? { ...svc, startupType: 'Automatic', status: 'Running' }
        : svc
    );
  }

  return {
    ...state,
    activePresetId: target.kind === 'preset-profile' ? null : state.activePresetId,
    startupItems: nextStartup,
    privacyTweaks: nextTweaks,
    services: nextServices,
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
  const validThemes = new Set(['dark', 'light', 'high-contrast']);
  const validCadences = new Set(['off', '6h', 'daily']);

  const candAuto = (candidate.autoRemediation ?? {}) as Partial<AppSettings['autoRemediation']>;

  return {
    accent: validAccents.has(String(candidate.accent))
      ? (candidate.accent as AppSettings['accent'])
      : fallback.accent,
    themeMode: validThemes.has(String(candidate.themeMode))
      ? (candidate.themeMode as AppSettings['themeMode'])
      : fallback.themeMode,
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
    autoRemediation: {
      enabled:
        typeof candAuto.enabled === 'boolean'
          ? candAuto.enabled
          : fallback.autoRemediation.enabled,
      autoTrimRam:
        typeof candAuto.autoTrimRam === 'boolean'
          ? candAuto.autoTrimRam
          : fallback.autoRemediation.autoTrimRam,
      autoCleanJunk:
        typeof candAuto.autoCleanJunk === 'boolean'
          ? candAuto.autoCleanJunk
          : fallback.autoRemediation.autoCleanJunk,
      cooldownMinutes:
        typeof candAuto.cooldownMinutes === 'number'
          ? Math.min(60, Math.max(1, candAuto.cooldownMinutes))
          : fallback.autoRemediation.cooldownMinutes,
    },
    duplicateScanFolders:
      Array.isArray(candidate.duplicateScanFolders) && candidate.duplicateScanFolders.length > 0
        ? candidate.duplicateScanFolders.map(String)
        : DEFAULT_APP_SETTINGS.duplicateScanFolders,
    ignoredStartupIds: Array.isArray(candidate.ignoredStartupIds)
      ? candidate.ignoredStartupIds.map(String)
      : fallback.ignoredStartupIds,
    ignoredJunkCategoryIds: Array.isArray(candidate.ignoredJunkCategoryIds)
      ? candidate.ignoredJunkCategoryIds.map(String)
      : fallback.ignoredJunkCategoryIds,
    ignoredRegistryKeys: Array.isArray(candidate.ignoredRegistryKeys)
      ? candidate.ignoredRegistryKeys.map(String)
      : fallback.ignoredRegistryKeys,
    ignoredPathPatterns: Array.isArray(candidate.ignoredPathPatterns)
      ? candidate.ignoredPathPatterns.map(String)
      : fallback.ignoredPathPatterns,
  };
}

export const OPTIMIZATION_PRESETS: OptimizationPreset[] = [
  {
    id: 'balanced-work',
    name: 'Balanced Work',
    tagline: 'Quiet & responsive productivity',
    description: 'Balances CPU boost with cool thermals, trims standby RAM, and disables heavy background updaters while keeping cloud sync active.',
    powerPlanId: 'balanced',
    enableTweakIds: ['tw-ad-id', 'tw-bing-search'],
    disableStartupIds: ['st-adobe'],
    trimMemory: true,
    flushDns: true,
    badgeText: 'Balanced',
  },
  {
    id: 'gaming-boost',
    name: 'Gaming Boost',
    tagline: 'Lowest latency & peak clocks',
    description: 'Activates Ultimate Performance power plan, pauses non-essential startup launchers, disables SysMain & telemetry overhead, flushes DNS, and trims RAM.',
    powerPlanId: 'ultimate-performance',
    enableTweakIds: ['tw-diagtrack', 'tw-sysmain', 'tw-wersvc', 'tw-bing-search'],
    disableStartupIds: ['st-adobe', 'st-teams', 'st-spotify', 'st-onedrive'],
    trimMemory: true,
    flushDns: true,
    badgeText: 'Performance',
  },
  {
    id: 'max-battery',
    name: 'Max Battery',
    tagline: 'Extended laptop runtime',
    description: 'Switches to Power Saver scheme, silences background telemetry and crash uploads, and disables heavy startup entries to cut idle drain.',
    powerPlanId: 'power-saver',
    enableTweakIds: ['tw-diagtrack', 'tw-wersvc', 'tw-suggestions', 'tw-ad-id'],
    disableStartupIds: ['st-adobe', 'st-teams', 'st-steam', 'st-spotify'],
    trimMemory: true,
    flushDns: false,
    badgeText: 'Efficiency',
  },
  {
    id: 'quiet-private',
    name: 'Quiet & Private',
    tagline: 'Minimal telemetry & tracking',
    description: 'Applies all recommended Windows privacy hardening rules, disables promoted content and Bing Start web lookups, and keeps fans quiet on Balanced power.',
    powerPlanId: 'balanced',
    enableTweakIds: ['tw-diagtrack', 'tw-ad-id', 'tw-bing-search', 'tw-wersvc', 'tw-suggestions'],
    disableStartupIds: ['st-adobe', 'st-teams'],
    trimMemory: false,
    flushDns: true,
    badgeText: 'Hardened',
  },
];

export function calculateSystemHealthScore(state: ToolboxState): SystemHealthScore {
  const junkBytes = state.junkCategories.reduce((sum, c) => sum + c.sizeBytes, 0);
  const junkGb = junkBytes / 1024 ** 3;
  const junkDeduction = Math.min(25, Math.round(junkGb * 6));

  const highStartup = state.startupItems.filter((s) => s.enabled && s.impact === 'high').length;
  const medStartup = state.startupItems.filter((s) => s.enabled && s.impact === 'medium' && !s.essential).length;
  const startupDeduction = Math.min(25, highStartup * 8 + medStartup * 4);

  const memPct = state.metrics.memoryTotalGb > 0
    ? (state.metrics.memoryUsedGb / state.metrics.memoryTotalGb) * 100
    : 0;
  const memDeduction = memPct <= 50 ? 0 : Math.min(20, Math.round((memPct - 50) * 0.55));

  const recommendedTweaks = state.privacyTweaks.filter((t) => t.recommended);
  const unappliedRecommended = recommendedTweaks.filter((t) => !t.enabled).length;
  const privacyDeduction =
    recommendedTweaks.length > 0
      ? Math.round((unappliedRecommended / recommendedTweaks.length) * 20)
      : 0;

  const duplicateCount = state.scannedFiles.filter((f) => f.kind === 'duplicate').length;
  const dupDeduction = Math.min(10, duplicateCount * 3);

  const score = Math.max(
    10,
    Math.min(100, 100 - junkDeduction - startupDeduction - memDeduction - privacyDeduction - dupDeduction)
  );

  const grade: SystemHealthScore['grade'] =
    score >= 88 ? 'Optimal' : score >= 70 ? 'Good' : score >= 50 ? 'Fair' : 'Needs Attention';

  return {
    score,
    grade,
    factors: [
      {
        id: 'junk',
        label: 'Temporary Junk',
        deduction: junkDeduction,
        maxDeduction: 25,
        status: junkDeduction === 0 ? 'good' : junkDeduction <= 12 ? 'warn' : 'critical',
        detail: junkBytes > 0 ? `${formatBytes(junkBytes)} reclaimable` : 'Clean',
        targetTab: 'junk',
      },
      {
        id: 'startup',
        label: 'Startup Impact',
        deduction: startupDeduction,
        maxDeduction: 25,
        status: startupDeduction === 0 ? 'good' : startupDeduction <= 12 ? 'warn' : 'critical',
        detail:
          highStartup > 0
            ? `${highStartup} high-impact active`
            : medStartup > 0
              ? `${medStartup} medium active`
              : 'Boot tuned',
        targetTab: 'startup',
      },
      {
        id: 'memory',
        label: 'Memory Pressure',
        deduction: memDeduction,
        maxDeduction: 20,
        status: memDeduction <= 4 ? 'good' : memDeduction <= 12 ? 'warn' : 'critical',
        detail: `${Math.round(memPct)}% allocated`,
        targetTab: 'monitor',
      },
      {
        id: 'privacy',
        label: 'Privacy Hardening',
        deduction: privacyDeduction,
        maxDeduction: 20,
        status: privacyDeduction === 0 ? 'good' : privacyDeduction <= 10 ? 'warn' : 'critical',
        detail:
          unappliedRecommended === 0
            ? 'All recommended active'
            : `${unappliedRecommended} recommended off`,
        targetTab: 'privacy',
      },
      {
        id: 'duplicates',
        label: 'Duplicate Files',
        deduction: dupDeduction,
        maxDeduction: 10,
        status: dupDeduction === 0 ? 'good' : 'warn',
        detail: duplicateCount === 0 ? 'No duplicates found' : `${duplicateCount} duplicate(s)`,
        targetTab: 'junk',
      },
    ],
  };
}

export function applyOptimizationPreset(
  state: ToolboxState,
  presetId: OptimizationPresetId,
  nowIso: string
): { nextState: ToolboxState; preset: OptimizationPreset; changedSummary: string } {
  const preset = OPTIMIZATION_PRESETS.find((p) => p.id === presetId) ?? OPTIMIZATION_PRESETS[0];

  const nextPlans = switchPowerPlan(state.powerPlans, preset.powerPlanId);

  const enableSet = new Set(preset.enableTweakIds);
  const newlyEnabledTweaks: string[] = [];
  const nextTweaks = state.privacyTweaks.map((tw) => {
    if (enableSet.has(tw.id) && !tw.enabled) {
      newlyEnabledTweaks.push(tw.id);
      return { ...tw, enabled: true };
    }
    return tw;
  });

  const disableSet = new Set(preset.disableStartupIds);
  const ignoredStartupSet = new Set(state.settings.ignoredStartupIds);
  const newlyDisabledStartup: string[] = [];
  const nextStartup = state.startupItems.map((item) => {
    if (
      disableSet.has(item.id) &&
      item.enabled &&
      !item.essential &&
      !ignoredStartupSet.has(item.id)
    ) {
      newlyDisabledStartup.push(item.id);
      return { ...item, enabled: false };
    }
    return item;
  });

  const memoryFreedMb = preset.trimMemory
    ? Math.max(
        260,
        Math.round((state.metrics.memoryUsedGb - Math.max(4.6, state.metrics.memoryUsedGb - 0.9)) * 1024)
      )
    : 0;
  const nextMemoryUsedGb = Number(
    Math.max(4.6, state.metrics.memoryUsedGb - memoryFreedMb / 1024).toFixed(1)
  );
  const nextBootSeconds = calculateEstimatedBootSeconds(nextStartup);
  const planName = nextPlans.find((p) => p.id === preset.powerPlanId)?.name ?? preset.powerPlanId;

  const parts: string[] = [`Power: ${planName}`];
  if (newlyEnabledTweaks.length > 0) parts.push(`${newlyEnabledTweaks.length} tweaks applied`);
  if (newlyDisabledStartup.length > 0) parts.push(`${newlyDisabledStartup.length} startups paused`);
  if (memoryFreedMb > 0) parts.push(`${memoryFreedMb} MB RAM trimmed`);
  if (preset.flushDns) parts.push('DNS flushed');

  const changedSummary = parts.join(' · ');

  const newBackups = [
    {
      id: `bk-preset-${presetId}-${nowIso}`,
      timestamp: nowIso,
      kind: 'preset-profile' as const,
      title: `Applied Preset: ${preset.name}`,
      detail: changedSummary,
      targetIds: [...newlyDisabledStartup, ...newlyEnabledTweaks],
      restorable: newlyDisabledStartup.length > 0 || newlyEnabledTweaks.length > 0,
      restored: false,
    },
    ...state.backups,
  ].slice(0, 100);

  const nextBaseState: ToolboxState = {
    ...state,
    activePresetId: presetId,
    powerPlans: nextPlans,
    privacyTweaks: nextTweaks,
    startupItems: nextStartup,
    backups: newBackups,
    metrics: {
      ...state.metrics,
      memoryUsedGb: nextMemoryUsedGb,
      memoryFreedMbSession: state.metrics.memoryFreedMbSession + memoryFreedMb,
      estimatedBootSeconds: nextBootSeconds,
      cpuUsagePercent:
        presetId === 'gaming-boost'
          ? Math.max(8, state.metrics.cpuUsagePercent - 4)
          : presetId === 'max-battery'
            ? Math.max(6, state.metrics.cpuUsagePercent - 6)
            : state.metrics.cpuUsagePercent,
    },
  };

  return {
    preset,
    changedSummary,
    nextState: appendHealthSnapshot(nextBaseState, nowIso, preset.name),
  };
}

export function appendHealthSnapshot(
  state: ToolboxState,
  nowIso: string,
  label: string
): ToolboxState {
  const health = calculateSystemHealthScore(state);
  const junkGb = Number(
    (state.junkCategories.reduce((sum, c) => sum + c.sizeBytes, 0) / 1024 ** 3).toFixed(2)
  );
  const point: HealthHistoryPoint = {
    id: `hh-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    timestamp: nowIso,
    label,
    score: health.score,
    bootSeconds: state.metrics.estimatedBootSeconds,
    memoryUsedGb: state.metrics.memoryUsedGb,
    junkGb,
  };
  return {
    ...state,
    healthHistory: [...(state.healthHistory ?? []), point].slice(-24),
  };
}

export function runSelectedOptimizationSteps(
  state: ToolboxState,
  options: OptimizationChecklistOptions,
  nowIso: string
): { nextState: ToolboxState; summary: OptimizationSummary } {
  let nextJunk = state.junkCategories;
  let junkCleanedBytes = 0;
  let filesRemoved = 0;

  if (options.cleanJunk) {
    const ignoredJunkSet = new Set(state.settings.ignoredJunkCategoryIds);
    const safeCategories = state.junkCategories.map((c) =>
      c.safeAutoClean && c.sizeBytes > 0 && !ignoredJunkSet.has(c.id)
        ? { ...c, selected: true }
        : { ...c, selected: false }
    );
    const junkRes = cleanSelectedJunk(safeCategories);
    nextJunk = junkRes.categories;
    junkCleanedBytes = junkRes.cleanedBytes;
    filesRemoved = junkRes.filesRemoved;
  }

  let nextStartup = state.startupItems;
  let disabledIds: string[] = [];
  let disabledCount = 0;
  let bootSavedSeconds = 0;

  if (options.optimizeStartup) {
    const startupRes = autoOptimizeStartupItems(
      state.startupItems,
      state.settings.ignoredStartupIds
    );
    nextStartup = startupRes.items;
    disabledIds = startupRes.disabledIds;
    disabledCount = startupRes.disabledCount;
    bootSavedSeconds = startupRes.bootSavedSeconds;
  }

  let nextTweaks = state.privacyTweaks;
  let appliedTweakIds: string[] = [];

  if (options.hardenPrivacy) {
    const privacyRes = optimizeRecommendedPrivacyTweaks(state.privacyTweaks);
    nextTweaks = privacyRes.tweaks;
    appliedTweakIds = privacyRes.appliedIds;
  }

  const memoryFreedMb = options.trimMemory
    ? Math.max(
        420,
        Math.round((state.metrics.memoryUsedGb - Math.max(4.8, state.metrics.memoryUsedGb - 1.3)) * 1024)
      )
    : 0;
  const nextMemoryUsedGb = Number(
    Math.max(4.8, state.metrics.memoryUsedGb - memoryFreedMb / 1024).toFixed(1)
  );
  const nextBootSeconds = calculateEstimatedBootSeconds(nextStartup);
  const nextCpu = options.optimizeStartup || options.trimMemory
    ? Math.max(9, state.metrics.cpuUsagePercent - 7)
    : state.metrics.cpuUsagePercent;

  const newBackups = [...state.backups];
  if (disabledCount > 0 && state.settings.backupRegistryOnChange) {
    newBackups.unshift({
      id: `bk-opt-startup-${nowIso}`,
      timestamp: nowIso,
      kind: 'startup-backup',
      title: `Backed Up ${disabledCount} Startup Keys`,
      detail: `Saved Run registry values before disabling startup entries (-${bootSavedSeconds}s boot)`,
      targetIds: disabledIds,
      restorable: true,
      restored: false,
    });
  }
  if (appliedTweakIds.length > 0 && state.settings.backupRegistryOnChange) {
    newBackups.unshift({
      id: `bk-opt-privacy-${nowIso}`,
      timestamp: nowIso,
      kind: 'privacy-tweak-backup',
      title: `Hardened ${appliedTweakIds.length} Privacy & Service Tweaks`,
      detail: 'Saved registry & service baseline prior to telemetry reduction',
      targetIds: appliedTweakIds,
      restorable: true,
      restored: false,
    });
  }
  if (junkCleanedBytes > 0) {
    newBackups.unshift({
      id: `bk-opt-junk-${nowIso}`,
      timestamp: nowIso,
      kind: 'recycle-quarantine',
      title: state.settings.quarantineToRecycleBin
        ? 'Quarantined Junk to Recycle Bin'
        : 'Cleaned Temporary Caches',
      detail: `${filesRemoved.toLocaleString()} files (${formatBytes(junkCleanedBytes)}) processed silently`,
      restorable: false,
      restored: false,
    });
  }
  if (options.flushDns) {
    newBackups.unshift({
      id: `bk-opt-dns-${nowIso}`,
      timestamp: nowIso,
      kind: 'network-dns',
      title: 'Flushed Windows DNS Resolver Cache',
      detail: 'Cleared stale DNS entries (ipconfig /flushdns) for cleaner routing',
      restorable: false,
      restored: false,
    });
  }

  const nextModules = state.modules.map((mod) => {
    if (mod.id === 'disk-hygiene' && options.cleanJunk) {
      return {
        ...mod,
        status: 'optimized' as const,
        lastResult: `${formatBytes(junkCleanedBytes)} reclaimed`,
      };
    }
    if (mod.id === 'boot-accel' && options.optimizeStartup) {
      return {
        ...mod,
        status: 'optimized' as const,
        lastResult:
          disabledCount > 0 ? `${disabledCount} delayed (-${bootSavedSeconds}s)` : 'Boot sequence optimal',
      };
    }
    if (mod.id === 'ram-cache' && options.trimMemory) {
      return {
        ...mod,
        status: 'optimized' as const,
        lastResult: `${memoryFreedMb} MB trimmed`,
      };
    }
    if (mod.id === 'privacy-hardening' && options.hardenPrivacy) {
      return {
        ...mod,
        status: 'optimized' as const,
        lastResult:
          appliedTweakIds.length > 0 ? `${appliedTweakIds.length} tweaks active` : 'Hardening active',
      };
    }
    return mod;
  });

  const nextState: ToolboxState = appendHealthSnapshot(
    {
      ...state,
      startupItems: nextStartup,
      junkCategories: nextJunk,
      privacyTweaks: nextTweaks,
      modules: nextModules,
      backups: newBackups.slice(0, 100),
      metrics: {
        ...state.metrics,
        cpuUsagePercent: nextCpu,
        memoryUsedGb: nextMemoryUsedGb,
        estimatedBootSeconds: nextBootSeconds,
        totalSpaceFreedBytes: state.metrics.totalSpaceFreedBytes + junkCleanedBytes,
        memoryFreedMbSession: state.metrics.memoryFreedMbSession + memoryFreedMb,
        lastFullOptimizeAt: nowIso,
      },
    },
    nowIso,
    'Auto-Optimize'
  );

  return {
    nextState,
    summary: {
      junkCleanedBytes,
      filesRemoved,
      startupDisabledCount: disabledCount,
      bootSavedSeconds,
      memoryFreedMb,
      timestamp: nowIso,
    },
  };
}

export function runFullAutoOptimization(
  state: ToolboxState,
  nowIso: string
): { nextState: ToolboxState; summary: OptimizationSummary } {
  return runSelectedOptimizationSteps(
    state,
    {
      cleanJunk: true,
      optimizeStartup: true,
      trimMemory: true,
      hardenPrivacy: true,
      flushDns: true,
    },
    nowIso
  );
}
