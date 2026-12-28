export interface TelemetrySample {
  timestamp: number;
  label: string;
  cpuPercent: number;
  cpuClockGhz: number;
  ramUsedGb: number;
  ramTotalGb: number;
  ramStandbyGb: number;
  diskUsagePercent: number;
  diskUsedGb: number;
  diskTotalGb: number;
  diskReadMbPerSec: number;
  diskWriteMbPerSec: number;
}

export interface TelemetryOptions {
  baseCpu: number;
  baseRamUsedGb: number;
  ramTotalGb: number;
  diskUsedGb: number;
  diskTotalGb: number;
  isOptimized: boolean;
  tick: number;
}

export function formatTimeLabel(timestampMs: number): string {
  const date = new Date(timestampMs);
  const hh = String(date.getHours()).padStart(2, '0');
  const mm = String(date.getMinutes()).padStart(2, '0');
  const ss = String(date.getSeconds()).padStart(2, '0');
  return `${hh}:${mm}:${ss}`;
}

export function clampNumber(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

/**
 * Generates a deterministic, realistic live telemetry sample anchored to current
 * system optimization state so CPU/RAM/Disk react immediately when the user
 * runs System Optimizer, Junk Cleaner, or Startup Manager.
 */
export function computeNextTelemetrySample(
  prev: TelemetrySample | null,
  options: TelemetryOptions,
  nowMs = Date.now()
): TelemetrySample {
  const { baseCpu, baseRamUsedGb, ramTotalGb, diskUsedGb, diskTotalGb, isOptimized, tick } =
    options;

  // Deterministic multi-harmonic micro-variation (no Math.random jitter)
  const waveA = Math.sin(tick * 0.72) * 2.4 + Math.cos(tick * 0.31) * 1.4;
  const waveB = Math.cos(tick * 0.54) * 0.18 + Math.sin(tick * 0.23) * 0.08;
  const waveDisk = Math.abs(Math.sin(tick * 0.63) * 14 + Math.cos(tick * 0.29) * 6);

  const prevCpu = prev ? prev.cpuPercent : baseCpu;
  const targetCpu = clampNumber(baseCpu + waveA, 3, 96);
  const cpuPercent = Number(clampNumber(prevCpu * 0.55 + targetCpu * 0.45, 3, 96).toFixed(1));

  const cpuClockGhz = Number(
    clampNumber((isOptimized ? 3.4 : 3.85) + (cpuPercent / 100) * 0.9, 2.2, 4.9).toFixed(2)
  );

  const ramUsedGb = Number(
    clampNumber(baseRamUsedGb + waveB, 2.4, ramTotalGb - 0.6).toFixed(2)
  );
  const ramStandbyGb = Number(
    clampNumber(isOptimized ? 0.65 : 2.15 + Math.sin(tick * 0.2) * 0.12, 0.3, 4.2).toFixed(2)
  );

  const safeDiskTotal = Math.max(128, diskTotalGb);
  const safeDiskUsed = clampNumber(diskUsedGb, 20, safeDiskTotal - 5);
  const diskUsagePercent = Number(((safeDiskUsed / safeDiskTotal) * 100).toFixed(1));

  const diskReadMbPerSec = Number((isOptimized ? waveDisk * 0.45 : waveDisk * 0.9 + 4.2).toFixed(1));
  const diskWriteMbPerSec = Number((isOptimized ? waveDisk * 0.22 : waveDisk * 0.45 + 1.8).toFixed(1));

  return {
    timestamp: nowMs,
    label: formatTimeLabel(nowMs),
    cpuPercent,
    cpuClockGhz,
    ramUsedGb,
    ramTotalGb,
    ramStandbyGb,
    diskUsagePercent,
    diskUsedGb: Number(safeDiskUsed.toFixed(1)),
    diskTotalGb: safeDiskTotal,
    diskReadMbPerSec,
    diskWriteMbPerSec,
  };
}

export function createInitialTelemetryHistory(
  options: Omit<TelemetryOptions, 'tick'>,
  length = 24,
  nowMs = Date.now()
): TelemetrySample[] {
  const history: TelemetrySample[] = [];
  let prev: TelemetrySample | null = null;
  for (let i = 0; i < length; i++) {
    const ts = nowMs - (length - 1 - i) * 1000;
    const sample = computeNextTelemetrySample(prev, { ...options, tick: i }, ts);
    history.push(sample);
    prev = sample;
  }
  return history;
}
