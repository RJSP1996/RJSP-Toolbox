import test from 'node:test';
import assert from 'node:assert/strict';
import { createInitialToolboxState } from './data';
import {
  autoOptimizeStartupItems,
  cleanSelectedJunk,
  formatBytes,
  optimizeRecommendedPrivacyTweaks,
  parseSettingsProfile,
  quarantineDuplicateScannedFiles,
  quarantineScannedFile,
  removeAppxPackageEntry,
  removeProgramAndLeftovers,
  rescanJunkCategories,
  restoreSafetyBackup,
  runFullAutoOptimization,
  serializeSettingsProfile,
  switchPowerPlan,
  togglePrivacyTweak,
} from './engine';
import { buildAuditReportData, formatAuditReportText } from './report';
import { APP_VERSION } from './version';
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
