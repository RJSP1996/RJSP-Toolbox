import test from 'node:test';
import assert from 'node:assert/strict';
import { createInitialToolboxState } from './data';
import {
  computeNextTelemetrySample,
  createInitialTelemetryHistory,
} from './telemetry';
import {
  autoOptimizeStartupItems,
  calculateEstimatedBootSeconds,
  cleanSelectedJunk,
  filterPrograms,
  filterStartupItems,
  formatBytes,
  removeProgramAndLeftovers,
  rescanJunkCategories,
  runFullAutoOptimization,
  toggleStartupItem,
} from './engine';

test('formatBytes formats zero, KB, MB, and GB cleanly', () => {
  assert.equal(formatBytes(0), '0 B');
  assert.equal(formatBytes(1024), '1.00 KB');
  assert.equal(formatBytes(10 * 1024 * 1024), '10.0 MB');
  assert.equal(formatBytes(2.5 * 1024 * 1024 * 1024), '2.50 GB');
});

test('autoOptimizeStartupItems disables non-essential high and medium impact items while preserving essentials', () => {
  const state = createInitialToolboxState();
  const initialBoot = calculateEstimatedBootSeconds(state.startupItems);
  const { items, disabledCount, bootSavedSeconds } = autoOptimizeStartupItems(state.startupItems);

  assert.ok(disabledCount >= 5);
  assert.ok(bootSavedSeconds > 5);
  assert.ok(calculateEstimatedBootSeconds(items) < initialBoot);

  const essentials = items.filter((item) => item.essential);
  assert.ok(essentials.length > 0);
  assert.ok(essentials.every((item) => item.enabled === true));
});

test('toggleStartupItem and filterStartupItems update state and filter accurately', () => {
  const state = createInitialToolboxState();
  const target = state.startupItems[0];
  const toggled = toggleStartupItem(state.startupItems, target.id);
  assert.equal(toggled[0].enabled, !target.enabled);

  const highOnly = filterStartupItems(toggled, '', 'high');
  assert.ok(highOnly.every((item) => item.impact === 'high'));

  const searchAdobe = filterStartupItems(toggled, 'adobe', 'all');
  assert.equal(searchAdobe.length, 1);
  assert.equal(searchAdobe[0].id, 'st-adobe-updater');
});

test('cleanSelectedJunk zeroes selected categories and rescanJunkCategories detects fresh temp/cache items', () => {
  const state = createInitialToolboxState();
  const { categories, cleanedBytes, filesRemoved } = cleanSelectedJunk(state.junkCategories);

  assert.ok(cleanedBytes > 2_000_000_000);
  assert.ok(filesRemoved > 10_000);

  const cleanedCat = categories.find((c) => c.id === 'jk-win-temp');
  assert.equal(cleanedCat?.sizeBytes, 0);
  assert.equal(cleanedCat?.cleaned, true);

  // Unselected recycle bin should remain untouched
  const recycleBin = categories.find((c) => c.id === 'jk-recycle-bin');
  assert.ok((recycleBin?.sizeBytes ?? 0) > 0);

  const rescanned = rescanJunkCategories(categories);
  const rescannedTemp = rescanned.find((c) => c.id === 'jk-win-temp');
  assert.ok((rescannedTemp?.sizeBytes ?? 0) > 0);
});

test('removeProgramAndLeftovers removes program and reclaims install + leftover footprint', () => {
  const state = createInitialToolboxState();
  const target = state.programs[0];
  const expectedLeftovers = target.leftovers.length;
  const expectedTotal =
    target.installSizeBytes + target.leftovers.reduce((s, l) => s + l.sizeBytes, 0);

  const { programs, result } = removeProgramAndLeftovers(state.programs, target.id, true);
  assert.equal(programs.length, state.programs.length - 1);
  assert.equal(result?.programName, target.name);
  assert.equal(result?.purgedLeftovers, expectedLeftovers);
  assert.equal(result?.reclaimedBytes, expectedTotal);

  assert.equal(filterPrograms(programs, target.name).length, 0);
});

test('runFullAutoOptimization coordinates all modules and updates metrics', () => {
  const state = createInitialToolboxState();
  const { nextState, summary } = runFullAutoOptimization(state, '2026-12-28T12:00:00.000Z');

  assert.ok(summary.junkCleanedBytes > 0);
  assert.ok(summary.startupDisabledCount > 0);
  assert.ok(summary.memoryFreedMb > 0);
  assert.equal(nextState.metrics.totalSpaceFreedBytes, summary.junkCleanedBytes);
  assert.equal(nextState.metrics.lastFullOptimizeAt, '2026-12-28T12:00:00.000Z');
  assert.ok(nextState.modules.every((m) => m.status === 'optimized'));
});

test('createInitialTelemetryHistory and computeNextTelemetrySample produce bounded metrics', () => {
  const history = createInitialTelemetryHistory(
    {
      baseCpu: 20,
      baseRamUsedGb: 8.5,
      ramTotalGb: 16,
      diskUsedGb: 240,
      diskTotalGb: 512,
      isOptimized: false,
    },
    12,
    1_700_000_000_000
  );

  assert.equal(history.length, 12);
  for (const sample of history) {
    assert.ok(sample.cpuPercent >= 3 && sample.cpuPercent <= 96);
    assert.ok(sample.ramUsedGb > 0 && sample.ramUsedGb < sample.ramTotalGb);
    assert.ok(sample.diskUsagePercent > 0 && sample.diskUsagePercent < 100);
  }

  const next = computeNextTelemetrySample(
    history[history.length - 1],
    {
      baseCpu: 10,
      baseRamUsedGb: 6.2,
      ramTotalGb: 16,
      diskUsedGb: 235,
      diskTotalGb: 512,
      isOptimized: true,
      tick: 13,
    },
    1_700_000_001_000
  );
  assert.ok(next.ramStandbyGb < 1.0);
  assert.ok(next.diskUsagePercent < history[0].diskUsagePercent);
});
