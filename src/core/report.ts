import { formatBytes } from './engine';
import type { ProcessEntry } from './telemetry';
import type { ToolboxState } from './types';
import { APP_VERSION } from './version';

export interface AuditReportData {
  product: string;
  version: string;
  generatedAt: string;
  environment: 'Native Windows Desktop (Electron)' | 'Web UI Preview';
  benchmarkComparison: {
    baselineBootSeconds: number;
    currentBootSeconds: number;
    bootSavedSeconds: number;
    baselineMemoryUsedGb: number;
    currentMemoryUsedGb: number;
    memorySavedGb: number;
    spaceFreedBytes: number;
    spaceFreedLabel: string;
  };
  activePowerPlan: string;
  privacyTweaksEnabled: number;
  remainingAppxBloatware: number;
  activeProcessesCount: number;
  backups: ToolboxState['backups'];
}

export function buildAuditReportData(
  state: ToolboxState,
  processes: ProcessEntry[],
  isNative: boolean,
  generatedAt = new Date().toISOString()
): AuditReportData {
  const activePlan = state.powerPlans.find((p) => p.active)?.name ?? 'Balanced';
  const bootSaved = Number(
    Math.max(0, state.baseline.bootSeconds - state.metrics.estimatedBootSeconds).toFixed(1)
  );
  const memSaved = Number(
    Math.max(0, state.baseline.memoryUsedGb - state.metrics.memoryUsedGb).toFixed(2)
  );

  return {
    product: 'RJSP Toolbox',
    version: APP_VERSION,
    generatedAt,
    environment: isNative ? 'Native Windows Desktop (Electron)' : 'Web UI Preview',
    benchmarkComparison: {
      baselineBootSeconds: state.baseline.bootSeconds,
      currentBootSeconds: state.metrics.estimatedBootSeconds,
      bootSavedSeconds: bootSaved,
      baselineMemoryUsedGb: state.baseline.memoryUsedGb,
      currentMemoryUsedGb: state.metrics.memoryUsedGb,
      memorySavedGb: memSaved,
      spaceFreedBytes: state.metrics.totalSpaceFreedBytes,
      spaceFreedLabel: formatBytes(state.metrics.totalSpaceFreedBytes),
    },
    activePowerPlan: activePlan,
    privacyTweaksEnabled: state.privacyTweaks.filter((t) => t.enabled).length,
    remainingAppxBloatware: state.appxPackages.length,
    activeProcessesCount: processes.length,
    backups: state.backups,
  };
}

export function formatAuditReportText(report: AuditReportData): string {
  const lines = [
    `=== RJSP Toolbox v${report.version} System Audit & Rollback Report ===`,
    `Generated: ${report.generatedAt}`,
    `Environment: ${report.environment}`,
    `Active Power Plan: ${report.activePowerPlan}`,
    `Privacy Tweaks Active: ${report.privacyTweaksEnabled}`,
    `Remaining Tracked Appx Bloatware: ${report.remainingAppxBloatware}`,
    `Tracked Processes: ${report.activeProcessesCount}`,
    '',
    '--- BEFORE VS AFTER BENCHMARK COMPARISON ---',
    `Boot Delay: ${report.benchmarkComparison.baselineBootSeconds}s -> ${report.benchmarkComparison.currentBootSeconds}s (-${report.benchmarkComparison.bootSavedSeconds}s)`,
    `Active RAM: ${report.benchmarkComparison.baselineMemoryUsedGb} GB -> ${report.benchmarkComparison.currentMemoryUsedGb} GB (-${report.benchmarkComparison.memorySavedGb} GB)`,
    `Total Space Reclaimed: ${report.benchmarkComparison.spaceFreedLabel}`,
    '',
    '--- ROLLBACK & AUDIT TRAIL ---',
  ];

  if (report.backups.length === 0) {
    lines.push('No safety backups or modifications logged yet.');
  } else {
    for (const entry of report.backups) {
      lines.push(
        `[${entry.timestamp}] (${entry.kind}${entry.restored ? ' · RESTORED' : ''}) ${entry.title} — ${entry.detail}`
      );
    }
  }

  return lines.join('\n');
}

export function triggerTextFileDownload(
  filename: string,
  content: string,
  mimeType: string
): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.style.display = 'none';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => URL.revokeObjectURL(url), 10_000);
}
