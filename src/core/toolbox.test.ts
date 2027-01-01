import test from 'node:test';
import assert from 'node:assert/strict';
import { createInitialToolboxState } from './data';
import {
  appendHealthSnapshot,
  applyOptimizationPreset,
  autoOptimizeStartupItems,
  calculateSystemHealthScore,
  cleanSelectedJunk,
  formatBytes,
  mergeInstalledPrograms,
  mergeStartupItems,
  OPTIMIZATION_PRESETS,
  optimizeRecommendedPrivacyTweaks,
  parseSettingsProfile,
  quarantineDuplicateScannedFiles,
  quarantineScannedFile,
  removeAppxPackageEntry,
  removeProgramAndLeftovers,
  rescanJunkCategories,
  restoreSafetyBackup,
  runFullAutoOptimization,
  runSelectedOptimizationSteps,
  selectSafeJunkCategories,
  serializeSettingsProfile,
  switchPowerPlan,
  togglePrivacyTweak,
} from './engine';
import {
  applyWingetUpgrades,
  buildChecklistDryRunDiffs,
  buildPresetDryRunDiffs,
  buildServicesDryRunDiffs,
  extractDryRunTargetsFromScript,
  findStorageNodeByPath,
  installWingetCatalogPackage,
  mergeWingetPackages,
  optimizeRecommendedServices,
  removeStorageNodeByPath,
  setWindowsServiceStartupType,
  simulatePowerShellExecution,
  toggleScheduledTaskState,
  toggleWindowsServiceStatus,
} from './powerTools';
import { buildWindowsDnsScript, computePingSummary, DNS_PROVIDERS } from './network';
import { buildAuditReportData, formatAuditReportText } from './report';
import { createInitialHardwareSpecs, formatUptime, REPAIR_TASKS } from './systemInfo';
import { APP_VERSION } from './version';
import {
  applyRegistryCleanResult,
  buildRegistryDryRunDiffs,
  calculateRegistrySummary,
  createInitialRegistryIssues,
  filterIgnoredRegistryIssues,
  filterRegistryIssues,
  getRegistryIgnoreSignature,
  selectAllRegistryIssues,
  selectSafeRegistryIssues,
  toggleRegistryIssueSelection,
} from './registry';
import {
  computeNextTelemetrySample,
  createInitialProcesses,
  createInitialTelemetryHistory,
  evaluateThresholdAlerts,
  filterAndSortProcesses,
  setProcessPriorityEntry,
  stepProcessesSample,
  terminateProcessEntry,
} from './telemetry';

test('formatBytes renders clean human-readable sizes', () => {
  assert.equal(formatBytes(0), '0 B');
  assert.equal(formatBytes(1024), '1.00 KB');
  assert.equal(formatBytes(1_048_576), '1.00 MB');
  assert.equal(formatBytes(2_147_483_648), '2.00 GB');
});

test('autoOptimizeStartupItems disables non-essential high/medium delays and creates rollback backup', () => {
  const initial = createInitialToolboxState();
  const res = autoOptimizeStartupItems(initial.startupItems);
  assert.ok(res.disabledCount > 0);
  assert.ok(res.bootSavedSeconds > 0);
  assert.ok(res.items.every((item) => !item.essential || item.enabled));
});

test('cleanSelectedJunk and rescanJunkCategories update byte totals cleanly', () => {
  const initial = createInitialToolboxState();
  const cleanRes = cleanSelectedJunk(initial.junkCategories);
  assert.ok(cleanRes.cleanedBytes > 0);
  assert.ok(cleanRes.filesRemoved > 0);

  const rescanned = rescanJunkCategories(cleanRes.categories);
  const tempCat = rescanned.find((c) => c.id === 'jk-win-temp');
  assert.ok(tempCat && tempCat.sizeBytes > 0);
});

test('removeProgramAndLeftovers purges traces and records safety flags', () => {
  const initial = createInitialToolboxState();
  const targetId = initial.programs[0].id;
  const { programs, result } = removeProgramAndLeftovers(initial.programs, targetId, true, {
    restorePointCreated: true,
    registryBackupCreated: true,
  });
  assert.equal(programs.length, initial.programs.length - 1);
  assert.ok(result && result.purgedLeftovers > 0);
  assert.equal(result.restorePointCreated, true);
  assert.equal(result.registryBackupCreated, true);
});

test('switchPowerPlan activates target Windows power plan cleanly', () => {
  const initial = createInitialToolboxState();
  const updated = switchPowerPlan(initial.powerPlans, 'ultimate-performance');
  const active = updated.find((p) => p.active);
  assert.equal(active?.id, 'ultimate-performance');
});

test('privacy tweaks toggle, batch-apply, and rollback cleanly', () => {
  const initial = createInitialToolboxState();
  const toggled = togglePrivacyTweak(initial.privacyTweaks, 'tw-diagtrack');
  assert.equal(toggled.find((t) => t.id === 'tw-diagtrack')?.enabled, true);

  const batch = optimizeRecommendedPrivacyTweaks(initial.privacyTweaks);
  assert.ok(batch.appliedIds.length >= 4);

  const nextState = {
    ...initial,
    privacyTweaks: batch.tweaks,
    backups: [
      {
        id: 'bk-tw-1',
        timestamp: '2026-12-28T06:00:00.000Z',
        kind: 'privacy-tweak-backup' as const,
        title: 'Applied tweaks',
        detail: 'Saved registry snapshot',
        targetIds: batch.appliedIds,
        restorable: true,
        restored: false,
      },
    ],
  };
  const restored = restoreSafetyBackup(nextState, 'bk-tw-1');
  assert.equal(restored.backups[0].restored, true);
  assert.equal(restored.privacyTweaks.find((t) => t.id === batch.appliedIds[0])?.enabled, false);
});

test('Appx bloatware removal removes target package', () => {
  const initial = createInitialToolboxState();
  const target = initial.appxPackages[0];
  const { packages, removed } = removeAppxPackageEntry(initial.appxPackages, target.id);
  assert.equal(packages.length, initial.appxPackages.length - 1);
  assert.equal(removed?.id, target.id);
});

test('Large & duplicate file scanner quarantine reclaims duplicate bytes cleanly', () => {
  const initial = createInitialToolboxState();
  const single = quarantineScannedFile(initial.scannedFiles, initial.scannedFiles[0].id);
  assert.equal(single.files.length, initial.scannedFiles.length - 1);
  assert.ok(single.quarantined);

  const dupRes = quarantineDuplicateScannedFiles(initial.scannedFiles);
  assert.ok(dupRes.removedCount >= 2);
  assert.ok(dupRes.freedBytes > 0);
  assert.ok(dupRes.files.every((f) => f.kind !== 'duplicate'));
});

test('Performance telemetry includes thermals, ping latency, process priority, and threshold alerts', () => {
  const history = createInitialTelemetryHistory(
    {
      baseCpu: 22,
      baseRamUsedGb: 9.2,
      ramTotalGb: 16,
      diskUsedGb: 248,
      diskTotalGb: 512,
      isOptimized: false,
    },
    10
  );
  const sample = computeNextTelemetrySample(history[history.length - 1], {
    baseCpu: 22,
    baseRamUsedGb: 14.5,
    ramTotalGb: 16,
    diskUsedGb: 248,
    diskTotalGb: 512,
    isOptimized: false,
    cpuTempCelsius: 86,
    tick: 12,
  });
  assert.ok(sample.pingDnsMs > 0);
  assert.ok(sample.gpuVramTotalGb > 0);
  assert.ok(sample.volumes.length >= 2);

  const alerts = evaluateThresholdAlerts(sample, 3 * 1024 ** 3, {
    toastAlertsEnabled: true,
    ramAlertThresholdPercent: 85,
    junkAlertThresholdGb: 2.0,
    tempAlertThresholdC: 82,
  });
  assert.equal(alerts.length, 3);

  const procs = createInitialProcesses();
  const sortedByName = filterAndSortProcesses(procs, '', 'name');
  assert.ok(sortedByName[0].name.localeCompare(sortedByName[1].name) <= 0);

  const userProc = procs.find((p) => !p.protectedProcess)!;
  const prioRes = setProcessPriorityEntry(procs, userProc.pid, 'High');
  assert.equal(prioRes.updated?.priority, 'High');

  const sysProc = procs.find((p) => p.protectedProcess)!;
  assert.equal(terminateProcessEntry(procs, sysProc.pid).terminated, null);

  const stepped = stepProcessesSample(procs, 4);
  assert.equal(stepped.length, procs.length);
});

test('Settings profile serialize & parse preserves validated configuration', () => {
  const initial = createInitialToolboxState();
  const modified = {
    ...initial.settings,
    accent: 'emerald' as const,
    ramAlertThresholdPercent: 78,
    launchAtStartupMinimized: false,
  };
  const json = serializeSettingsProfile(modified, APP_VERSION);
  const parsed = parseSettingsProfile(json, initial.settings);
  assert.equal(parsed.accent, 'emerald');
  assert.equal(parsed.ramAlertThresholdPercent, 78);
  assert.equal(parsed.launchAtStartupMinimized, false);
});

test('runFullAutoOptimization + buildAuditReportData generate complete benchmark & rollback reports', () => {
  const initial = createInitialToolboxState();
  const { nextState } = runFullAutoOptimization(initial, '2026-12-28T06:30:00.000Z');
  const report = buildAuditReportData(nextState, createInitialProcesses(), false, '2026-12-28T06:35:00.000Z');
  const text = formatAuditReportText(report);
  assert.equal(report.version, APP_VERSION);
  assert.ok(report.benchmarkComparison.bootSavedSeconds > 0);
  assert.ok(text.includes(`RJSP Toolbox v${APP_VERSION}`));
  assert.ok(text.includes('ROLLBACK & AUDIT TRAIL'));
});

test('calculateSystemHealthScore improves cleanly after optimization', () => {
  const initial = createInitialToolboxState();
  const before = calculateSystemHealthScore(initial);
  const { nextState } = runFullAutoOptimization(initial, '2026-12-28T07:00:00.000Z');
  const after = calculateSystemHealthScore(nextState);
  assert.ok(before.score >= 10 && before.score < 100);
  assert.ok(after.score > before.score);
  assert.equal(before.factors.length, 5);
});

test('applyOptimizationPreset applies Gaming Boost and rolls back cleanly', () => {
  const initial = createInitialToolboxState();
  const res = applyOptimizationPreset(initial, 'gaming-boost', '2026-12-28T07:10:00.000Z');
  assert.equal(res.nextState.activePresetId, 'gaming-boost');
  assert.equal(
    res.nextState.powerPlans.find((p) => p.id === 'ultimate-performance')?.active,
    true
  );
  const presetBackup = res.nextState.backups[0];
  assert.equal(presetBackup.kind, 'preset-profile');
  assert.equal(presetBackup.restorable, true);

  const rolledBack = restoreSafetyBackup(res.nextState, presetBackup.id);
  assert.equal(rolledBack.activePresetId, null);
  assert.equal(rolledBack.backups.find((b) => b.id === presetBackup.id)?.restored, true);
});

test('runSelectedOptimizationSteps honors preview checklist toggles', () => {
  const initial = createInitialToolboxState();
  const { nextState, summary } = runSelectedOptimizationSteps(
    initial,
    {
      cleanJunk: false,
      optimizeStartup: true,
      trimMemory: false,
      hardenPrivacy: false,
      flushDns: true,
    },
    '2026-12-28T07:20:00.000Z'
  );
  assert.equal(summary.junkCleanedBytes, 0);
  assert.equal(summary.memoryFreedMb, 0);
  assert.ok(summary.startupDisabledCount > 0);
  assert.ok(nextState.backups.some((b) => b.kind === 'network-dns'));
  assert.ok(nextState.backups.some((b) => b.kind === 'startup-backup'));
});

test('network helpers compute ping summary and generate PowerShell DNS script', () => {
  const ping = computePingSummary('cf', 'Cloudflare', '1.1.1.1', [10, 12, 11, 13]);
  assert.equal(ping.minMs, 10);
  assert.equal(ping.maxMs, 13);
  assert.equal(ping.avgMs, 11.5);
  assert.ok(ping.jitterMs > 0);

  const cf = DNS_PROVIDERS.find((p) => p.id === 'cloudflare')!;
  const script = buildWindowsDnsScript(cf);
  assert.ok(script.includes('1.1.1.1'));
  assert.ok(script.includes('ipconfig /flushdns'));
});

test('custom ignore lists protect startup items and junk categories during automation and presets', () => {
  const initial = createInitialToolboxState();
  const targetStartup = initial.startupItems.find((i) => !i.essential && i.enabled && i.impact !== 'low')!;
  const startupRes = autoOptimizeStartupItems(initial.startupItems, [targetStartup.id]);
  assert.equal(startupRes.items.find((i) => i.id === targetStartup.id)?.enabled, true);

  const safeJunk = selectSafeJunkCategories(initial.junkCategories, ['jk-win-temp']);
  assert.equal(safeJunk.find((c) => c.id === 'jk-win-temp')?.selected, false);

  const stateWithIgnores = {
    ...initial,
    settings: {
      ...initial.settings,
      ignoredStartupIds: [targetStartup.id],
      ignoredJunkCategoryIds: ['jk-win-temp'],
      ignoredPathPatterns: ['*.bak', 'Projects\\cache'],
    },
  };

  const presetRes = applyOptimizationPreset(stateWithIgnores, 'gaming-boost', '2026-12-28T08:00:00.000Z');
  assert.equal(
    presetRes.nextState.startupItems.find((i) => i.id === targetStartup.id)?.enabled,
    true
  );

  const checklistRes = runSelectedOptimizationSteps(
    stateWithIgnores,
    {
      cleanJunk: true,
      optimizeStartup: true,
      trimMemory: false,
      hardenPrivacy: false,
      flushDns: false,
    },
    '2026-12-28T08:05:00.000Z'
  );
  assert.equal(
    checklistRes.nextState.startupItems.find((i) => i.id === targetStartup.id)?.enabled,
    true
  );
  assert.ok(
    (checklistRes.nextState.junkCategories.find((c) => c.id === 'jk-win-temp')?.sizeBytes ?? 0) > 0
  );

  const serialized = serializeSettingsProfile(stateWithIgnores.settings, APP_VERSION);
  const parsed = parseSettingsProfile(serialized, initial.settings);
  assert.deepEqual(parsed.ignoredStartupIds, [targetStartup.id]);
  assert.deepEqual(parsed.ignoredJunkCategoryIds, ['jk-win-temp']);
  assert.deepEqual(parsed.ignoredPathPatterns, ['*.bak', 'Projects\\cache']);
});

test('systemInfo provides offline repair tasks, hardware specs snapshot, and uptime formatting', () => {
  assert.equal(REPAIR_TASKS.length, 6);
  assert.ok(REPAIR_TASKS.every((t) => t.simulatedOutput.length > 0 && t.command.length > 0));
  const specs = createInitialHardwareSpecs();
  assert.ok(specs.drives.length >= 2);
  assert.ok(specs.cpuCores > 0 && specs.ramTotalGb > 0);
  assert.equal(formatUptime(5.5), '5h 30m');
  assert.equal(formatUptime(26.25), '1d 2h 15m');
});

test('Windows Services & Scheduled Tasks optimize safely and support status/startup rollback', () => {
  const initial = createInitialToolboxState();
  const toggled = toggleWindowsServiceStatus(initial.services, 'svc-diagtrack');
  assert.equal(toggled.find((s) => s.id === 'svc-diagtrack')?.status, 'Stopped');

  const disabledSvc = setWindowsServiceStartupType(toggled, 'svc-diagtrack', 'Disabled');
  assert.equal(disabledSvc.find((s) => s.id === 'svc-diagtrack')?.startupType, 'Disabled');

  const tuned = optimizeRecommendedServices(initial.services);
  assert.ok(tuned.changedIds.length >= 3);
  assert.ok(tuned.ramSavedMb > 0);
  // Essential services like WinDefend remain untouched
  assert.equal(tuned.services.find((s) => s.id === 'svc-windefend')?.status, 'Running');

  const stateWithSvcBackup = {
    ...initial,
    services: tuned.services,
    backups: [
      {
        id: 'bk-svc-test',
        timestamp: '2026-12-28T09:00:00.000Z',
        kind: 'service-backup' as const,
        title: 'Tuned services',
        detail: 'Applied recommended startup policies',
        targetIds: tuned.changedIds,
        restorable: true,
        restored: false,
      },
    ],
  };
  const rolledBack = restoreSafetyBackup(stateWithSvcBackup, 'bk-svc-test');
  assert.equal(rolledBack.backups[0].restored, true);
  assert.equal(rolledBack.services.find((s) => s.id === 'svc-diagtrack')?.startupType, 'Automatic');

  const toggledTasks = toggleScheduledTaskState(initial.scheduledTasks, 'tsk-compat');
  assert.equal(toggledTasks.find((t) => t.id === 'tsk-compat')?.state, 'Disabled');
});

test('Winget bulk upgrade & package installation update catalog state cleanly', () => {
  const initial = createInitialToolboxState();
  const upgradableCount = initial.wingetPackages.filter((p) => p.installed && p.hasUpdate && p.selected).length;
  const upgraded = applyWingetUpgrades(initial.wingetPackages);
  assert.equal(upgraded.upgradedCount, upgradableCount);
  assert.ok(upgraded.upgradedNames.length > 0);

  const installed = installWingetCatalogPackage(upgraded.packages, 'voidtools.Everything');
  assert.equal(installed.installedPkg?.installed, true);

  const customInstalled = installWingetCatalogPackage(installed.packages, 'Microsoft.VisualStudioCode');
  assert.equal(customInstalled.installedPkg?.packageId, 'Microsoft.VisualStudioCode');
  assert.equal(customInstalled.packages.length, installed.packages.length + 1);
});

test('Storage treemap lookup & folder quarantine update parent folder sizes accurately', () => {
  const initial = createInitialToolboxState();
  const cRoot = initial.storageRoots.find((r) => r.path === 'C:\\')!;
  const targetPath = 'C:\\Users\\Admin\\Downloads\\Installers';
  const targetNode = findStorageNodeByPath(initial.storageRoots, targetPath);
  assert.ok(targetNode && targetNode.sizeBytes > 0);

  const { roots, removedNode } = removeStorageNodeByPath(initial.storageRoots, targetPath);
  assert.equal(removedNode?.path, targetPath);
  assert.equal(findStorageNodeByPath(roots, targetPath), null);
  const updatedC = roots.find((r) => r.path === 'C:\\')!;
  assert.equal(updatedC.sizeBytes, cRoot.sizeBytes - removedNode!.sizeBytes);
});

test('PowerShell dry-run extraction, simulator execution, and dry-run diffs produce accurate previews', () => {
  const targets = extractDryRunTargetsFromScript(
    `Set-ItemProperty -Path 'HKCU:\\Software\\Test' -Name 'Demo' -Value 1\nStop-Service DiagTrack`
  );
  assert.equal(targets[0].kind, 'registry');
  assert.equal(targets[1].kind, 'service');

  const initial = createInitialToolboxState();
  const sim = simulatePowerShellExecution(initial.powerShellSnippets[0]);
  assert.equal(sim.ok, true);
  assert.equal(sim.exitCode, 0);

  const checklistDiffs = buildChecklistDryRunDiffs(initial, {
    cleanJunk: true,
    optimizeStartup: true,
    trimMemory: true,
    hardenPrivacy: true,
    flushDns: true,
  });
  assert.ok(checklistDiffs.some((d) => d.kind === 'file'));
  assert.ok(checklistDiffs.some((d) => d.kind === 'startup'));

  const presetDiffs = buildPresetDryRunDiffs(initial, OPTIMIZATION_PRESETS[1]);
  assert.ok(presetDiffs.length >= 3);

  const svcDiffs = buildServicesDryRunDiffs(initial.services);
  assert.ok(svcDiffs.length >= 3);
});

test('Theme mode, autoRemediation settings, and historical health snapshots persist properly', () => {
  const initial = createInitialToolboxState();
  const customSettings = {
    ...initial.settings,
    themeMode: 'high-contrast' as const,
    autoRemediation: {
      enabled: true,
      autoTrimRam: true,
      autoCleanJunk: true,
      cooldownMinutes: 15,
    },
  };
  const json = serializeSettingsProfile(customSettings, APP_VERSION);
  const parsed = parseSettingsProfile(json, initial.settings);
  assert.equal(parsed.themeMode, 'high-contrast');
  assert.equal(parsed.autoRemediation.enabled, true);
  assert.equal(parsed.autoRemediation.autoCleanJunk, true);
  assert.equal(parsed.autoRemediation.cooldownMinutes, 15);

  const beforeLen = initial.healthHistory.length;
  const snapped = appendHealthSnapshot(initial, '2026-12-28T10:00:00.000Z', 'Manual Check');
  assert.equal(snapped.healthHistory.length, beforeLen + 1);
  assert.equal(snapped.healthHistory[snapped.healthHistory.length - 1].label, 'Manual Check');
});

test('Registry Cleaner helpers select safely, filter, generate dry-run diffs, and never drop failed items', () => {
  const issues = createInitialRegistryIssues();
  assert.ok(issues.length >= 6);

  const toggled = toggleRegistryIssueSelection(issues, issues[0].id);
  assert.equal(toggled[0].selected, !issues[0].selected);

  const safeOnly = selectSafeRegistryIssues(issues);
  assert.ok(safeOnly.every((i) => !i.selected || (i.risk === 'Safe' && i.category !== 'MRU & History')));

  const allSelected = selectAllRegistryIssues(issues, true);
  assert.equal(calculateRegistrySummary(allSelected).selectedCount, allSelected.length);

  const filteredDll = filterRegistryIssues(allSelected, 'codec', 'Shared DLLs');
  assert.equal(filteredDll.length, 1);
  assert.equal(filteredDll[0].hive, 'HKLM');

  const diffs = buildRegistryDryRunDiffs(safeOnly);
  assert.ok(diffs.length > 0 && diffs.every((d) => d.kind === 'registry' && d.reversible));

  // Verify applyRegistryCleanResult removes only verified cleanedIds and preserves failures with errors
  const cleanedTarget = allSelected[0].id;
  const failedTarget = allSelected.find((i) => i.hive === 'HKLM')!.id;
  const applied = applyRegistryCleanResult(allSelected, [cleanedTarget], [
    { id: failedTarget, error: 'Access denied: Run RJSP Toolbox as Administrator to modify HKLM.' },
  ]);
  assert.equal(applied.some((i) => i.id === cleanedTarget), false);
  const retainedFailed = applied.find((i) => i.id === failedTarget);
  assert.ok(retainedFailed);
  assert.ok(retainedFailed.lastError?.includes('Administrator'));
  assert.equal(calculateRegistrySummary(applied).failedCount, 1);
});

test('Registry ignore signatures, COM & Extensions category, and deeper Junk categories work end-to-end', () => {
  const initial = createInitialToolboxState();
  assert.ok(initial.junkCategories.some((c) => c.id === 'jk-thumb-cache'));
  assert.ok(initial.junkCategories.some((c) => c.id === 'jk-logs-wer'));

  const issues = createInitialRegistryIssues();
  const comIssue = issues.find((i) => i.category === 'COM & Extensions');
  assert.ok(comIssue);

  const sig = getRegistryIgnoreSignature(comIssue!);
  assert.ok(sig.startsWith('HKCU\\'));

  const filtered = filterIgnoredRegistryIssues(issues, [sig.toUpperCase()]);
  assert.equal(filtered.length, issues.length - 1);
  assert.equal(filtered.some((i) => i.id === comIssue!.id), false);

  const settingsWithRegIgnore = {
    ...initial.settings,
    ignoredRegistryKeys: [sig],
  };
  const json = serializeSettingsProfile(settingsWithRegIgnore, APP_VERSION);
  const parsed = parseSettingsProfile(json, initial.settings);
  assert.deepEqual(parsed.ignoredRegistryKeys, [sig]);
});

test('Expanded GPU shader caches, Defender logs, rescanJunkCategories, and UninstallResult.ok work cleanly', () => {
  const initial = createInitialToolboxState();

  const shaderCat = initial.junkCategories.find((c) => c.id === 'jk-shader');
  assert.ok(shaderCat);
  assert.ok(shaderCat!.paths.some((p) => p.includes('NVIDIA\\DXCache')));
  assert.ok(shaderCat!.paths.some((p) => p.includes('AMD\\DxCache')));
  assert.ok(shaderCat!.paths.some((p) => p.includes('Intel\\ShaderCache')));

  const defenderCat = initial.junkCategories.find((c) => c.id === 'jk-defender-logs');
  assert.ok(defenderCat);
  assert.ok(defenderCat!.paths.some((p) => p.includes('Windows Defender\\Scans\\History')));

  const cleaned = cleanSelectedJunk(initial.junkCategories);
  const rescanned = rescanJunkCategories(cleaned.categories);
  const rescannedDefender = rescanned.find((c) => c.id === 'jk-defender-logs');
  assert.ok(rescannedDefender && rescannedDefender.sizeBytes > 0);

  const uninstall = removeProgramAndLeftovers(
    initial.programs,
    initial.programs[0].id,
    true,
    { restorePointCreated: false, registryBackupCreated: true }
  );
  assert.equal(uninstall.result?.ok, true);
});

test('Auto-refresh software merge helpers preserve scanned leftovers, disabled startup items, and Winget catalog state', () => {
  const initial = createInitialToolboxState();

  // 1. mergeInstalledPrograms adds new apps, drops removed apps, and keeps existing leftovers
  const firstProg = initial.programs[0];
  const incomingPrograms = [
    { ...firstProg, leftovers: [] },
    {
      ...firstProg,
      id: 'prog-newly-installed',
      name: 'New Studio Tool',
      publisher: 'Acme Corp',
      version: '2.1.0',
      leftovers: [],
    },
  ];
  const mergedProgs = mergeInstalledPrograms(initial.programs, incomingPrograms);
  assert.equal(mergedProgs.length, 2);
  assert.equal(mergedProgs[0].leftovers.length, firstProg.leftovers.length);
  assert.equal(mergedProgs[1].id, 'prog-newly-installed');

  // 2. mergeStartupItems keeps disabled user-toggled items while picking up new active Run entries
  const disabledStartup = { ...initial.startupItems[0], enabled: false };
  const activeStartup = { ...initial.startupItems[1], enabled: true };
  const newStartup = {
    ...activeStartup,
    id: 'st-live-added',
    name: 'Live Tray Helper',
  };
  const mergedStartup = mergeStartupItems([disabledStartup, activeStartup], [newStartup]);
  assert.equal(mergedStartup.some((s) => s.id === 'st-live-added'), true);
  assert.equal(mergedStartup.some((s) => s.id === disabledStartup.id && !s.enabled), true);
  assert.equal(mergedStartup.some((s) => s.id === activeStartup.id), false);

  // 3. mergeWingetPackages clears outdated flags missing from live updates and adds newly discovered updates
  const existingOutdated = initial.wingetPackages.find((p) => p.hasUpdate)!;
  const newlyFoundUpdate = {
    id: 'wg-live-new-pkg',
    packageId: 'Acme.NewLiveApp',
    name: 'New Live App',
    publisher: 'Acme',
    installedVersion: '2.45.0',
    availableVersion: '2.47.1',
    installed: true,
    hasUpdate: true,
    category: 'Utilities' as const,
    selected: true,
    description: 'Newly discovered Winget package update',
  };
  const mergedWinget = mergeWingetPackages(initial.wingetPackages, [newlyFoundUpdate]);
  assert.equal(mergedWinget[0].packageId, 'Acme.NewLiveApp');
  const clearedOld = mergedWinget.find((p) => p.packageId === existingOutdated.packageId)!;
  assert.equal(clearedOld.hasUpdate, false);
  assert.equal(clearedOld.installedVersion, existingOutdated.availableVersion);
});
