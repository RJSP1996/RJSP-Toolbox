import type {
  InstalledProgram,
  JunkCategory,
  OptimizationSummary,
  StartupImpact,
  StartupItem,
  ToolboxState,
  UninstallResult,
} from './types';

const BASE_OS_BOOT_SECONDS = 8.6;

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB', 'TB'];
  const exp = Math.min(units.length - 1, Math.floor(Math.log(bytes) / Math.log(1024)));
  const value = bytes / 1024 ** exp;
  return `${value >= 100 || exp === 0 ? value.toFixed(0) : value.toFixed(value >= 10 ? 1 : 2)} ${units[exp]}`;
}

export function formatBootDelay(ms: number): string {
  if (ms < 1000) return `${ms} ms`;
  return `${(ms / 1000).toFixed(2)} s`;
}

export function calculateEstimatedBootSeconds(items: StartupItem[]): number {
  const activeDelayMs = items
    .filter((item) => item.enabled)
    .reduce((sum, item) => sum + item.bootDelayMs, 0);
  return Number((BASE_OS_BOOT_SECONDS + activeDelayMs / 1000).toFixed(1));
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
  disabledCount: number;
  bootSavedSeconds: number;
} {
  const beforeBoot = calculateEstimatedBootSeconds(items);
  let disabledCount = 0;

  const updated = items.map((item) => {
    if (item.enabled && !item.essential && (item.impact === 'high' || item.impact === 'medium')) {
      disabledCount += 1;
      return { ...item, enabled: false };
    }
    return item;
  });

  const afterBoot = calculateEstimatedBootSeconds(updated);
  const bootSavedSeconds = Number(Math.max(0, beforeBoot - afterBoot).toFixed(1));

  return { items: updated, disabledCount, bootSavedSeconds };
}

export function filterStartupItems(
  items: StartupItem[],
  query: string,
  impactFilter: 'all' | StartupImpact | 'enabled' | 'disabled'
): StartupItem[] {
  const normalized = query.trim().toLowerCase();
  return items.filter((item) => {
    const matchesQuery =
      normalized.length === 0 ||
      item.name.toLowerCase().includes(normalized) ||
      item.publisher.toLowerCase().includes(normalized) ||
      item.location.toLowerCase().includes(normalized);

    if (!matchesQuery) return false;
    if (impactFilter === 'enabled') return item.enabled;
    if (impactFilter === 'disabled') return !item.enabled;
    if (impactFilter === 'high' || impactFilter === 'medium' || impactFilter === 'low') {
      return item.impact === impactFilter;
    }
    return true;
  });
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

export function toggleJunkCategory(categories: JunkCategory[], id: string): JunkCategory[] {
  return categories.map((cat) => (cat.id === id ? { ...cat, selected: !cat.selected } : cat));
}

export function selectSafeJunkCategories(categories: JunkCategory[]): JunkCategory[] {
  return categories.map((cat) => ({
    ...cat,
    selected: cat.safeAutoClean && cat.sizeBytes > 0,
  }));
}

export function cleanSelectedJunk(categories: JunkCategory[]): {
  categories: JunkCategory[];
  cleanedBytes: number;
  filesRemoved: number;
} {
  let cleanedBytes = 0;
  let filesRemoved = 0;

  const updated = categories.map((cat) => {
    if (cat.selected && cat.sizeBytes > 0) {
      cleanedBytes += cat.sizeBytes;
      filesRemoved += cat.fileCount;
      return {
        ...cat,
        sizeBytes: 0,
        fileCount: 0,
        selected: false,
        cleaned: true,
      };
    }
    return cat;
  });

  return { categories: updated, cleanedBytes, filesRemoved };
}

export function rescanJunkCategories(categories: JunkCategory[]): JunkCategory[] {
  // Deterministic lightweight scan refresh for cleaned items or existing targets
  return categories.map((cat) => {
    if (cat.sizeBytes === 0 && cat.id === 'jk-win-temp') {
      return {
        ...cat,
        sizeBytes: 18_432_000,
        fileCount: 64,
        selected: cat.safeAutoClean,
        cleaned: false,
      };
    }
    if (cat.sizeBytes === 0 && cat.id === 'jk-browser-cache') {
      return {
        ...cat,
        sizeBytes: 31_457_280,
        fileCount: 210,
        selected: cat.safeAutoClean,
        cleaned: false,
      };
    }
    return cat;
  });
}

export function getProgramTotalFootprint(program: InstalledProgram): {
  leftoverBytes: number;
  totalBytes: number;
  leftoverCount: number;
} {
  const leftoverBytes = program.leftovers.reduce((sum, item) => sum + item.sizeBytes, 0);
  return {
    leftoverBytes,
    totalBytes: program.installSizeBytes + leftoverBytes,
    leftoverCount: program.leftovers.length,
  };
}

export function filterPrograms(programs: InstalledProgram[], query: string): InstalledProgram[] {
  const normalized = query.trim().toLowerCase();
  if (!normalized) return programs;
  return programs.filter(
    (p) =>
      p.name.toLowerCase().includes(normalized) ||
      p.publisher.toLowerCase().includes(normalized) ||
      p.installPath.toLowerCase().includes(normalized)
  );
}

export function removeProgramAndLeftovers(
  programs: InstalledProgram[],
  programId: string,
  purgeLeftovers: boolean
): {
  programs: InstalledProgram[];
  result: UninstallResult | null;
} {
  const target = programs.find((p) => p.id === programId);
  if (!target) {
    return { programs, result: null };
  }

  const leftoverBytes = purgeLeftovers
    ? target.leftovers.reduce((sum, l) => sum + l.sizeBytes, 0)
    : 0;
  const purgedLeftovers = purgeLeftovers ? target.leftovers.length : 0;

  return {
    programs: programs.filter((p) => p.id !== programId),
    result: {
      programName: target.name,
      reclaimedBytes: target.installSizeBytes + leftoverBytes,
      purgedLeftovers,
    },
  };
}

export function runFullAutoOptimization(
  state: ToolboxState,
  timestampIso: string
): {
  nextState: ToolboxState;
  summary: OptimizationSummary;
} {
  // 1. Auto-select safe junk and clean it
  const preparedJunk = state.junkCategories.map((cat) =>
    cat.safeAutoClean && cat.sizeBytes > 0 ? { ...cat, selected: true } : cat
  );
  const junkResult = cleanSelectedJunk(preparedJunk);

  // 2. Auto-optimize startup items
  const startupResult = autoOptimizeStartupItems(state.startupItems);

  // 3. Reclaim standby memory & drop CPU overhead
  const targetMemoryUsed = Math.max(4.6, Number((state.metrics.memoryUsedGb - 1.9).toFixed(1)));
  const memoryFreedMb = Math.max(
    180,
    Math.round((state.metrics.memoryUsedGb - targetMemoryUsed) * 1024)
  );
  const nextCpu = Math.max(6, Math.round(state.metrics.cpuUsagePercent * 0.55));
  const nextBootSeconds = calculateEstimatedBootSeconds(startupResult.items);

  const nextModules = state.modules.map((mod) => {
    if (mod.id === 'ram-cache') {
      return {
        ...mod,
        status: 'optimized' as const,
        lastResult: `Released ${memoryFreedMb} MB standby memory`,
      };
    }
    if (mod.id === 'disk-hygiene') {
      return {
        ...mod,
        status: 'optimized' as const,
        lastResult:
          junkResult.cleanedBytes > 0
            ? `Cleaned ${formatBytes(junkResult.cleanedBytes)} (${junkResult.filesRemoved.toLocaleString()} files)`
            : 'All temporary caches already clean',
      };
    }
    if (mod.id === 'boot-accel') {
      return {
        ...mod,
        status: 'optimized' as const,
        lastResult:
          startupResult.disabledCount > 0
            ? `Disabled ${startupResult.disabledCount} startup items (-${startupResult.bootSavedSeconds}s boot)`
            : 'Startup sequence already tuned',
      };
    }
    return {
      ...mod,
      status: 'optimized' as const,
      lastResult: 'DNS cache flushed & foreground priority active',
    };
  });

  const nextState: ToolboxState = {
    ...state,
    startupItems: startupResult.items,
    junkCategories: junkResult.categories,
    modules: nextModules,
    metrics: {
      ...state.metrics,
      cpuUsagePercent: nextCpu,
      memoryUsedGb: targetMemoryUsed,
      memoryFreedMbSession: state.metrics.memoryFreedMbSession + memoryFreedMb,
      estimatedBootSeconds: nextBootSeconds,
      totalSpaceFreedBytes: state.metrics.totalSpaceFreedBytes + junkResult.cleanedBytes,
      lastFullOptimizeAt: timestampIso,
    },
  };

  return {
    nextState,
    summary: {
      junkCleanedBytes: junkResult.cleanedBytes,
      filesRemoved: junkResult.filesRemoved,
      startupDisabledCount: startupResult.disabledCount,
      bootSavedSeconds: startupResult.bootSavedSeconds,
      memoryFreedMb,
    },
  };
}
