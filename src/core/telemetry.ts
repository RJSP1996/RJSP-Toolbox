import type { AppSettings } from './types';

export type ProcessPriorityClass = 'Below Normal' | 'Normal' | 'Above Normal' | 'High';

export interface ProcessEntry {
  pid: number;
  name: string;
  category: 'System' | 'Browser' | 'Background' | 'App';
  cpuPercent: number;
  memoryMb: number;
  priority: ProcessPriorityClass;
  protectedProcess: boolean;
}

export interface DiskVolumeInfo {
  mount: string;
  label: string;
  usedGb: number;
  totalGb: number;
  freeGb: number;
  healthStatus: 'Healthy' | 'Warning';
  mediaType: string;
}

export interface TelemetrySample {
  timestamp: number;
  cpuPercent: number;
  cpuTempCelsius: number;
  ramUsedGb: number;
  ramTotalGb: number;
  ramPercent: number;
  diskActivityPercent: number;
  diskUsedGb: number;
  diskTotalGb: number;
  gpuPercent: number;
  gpuTempCelsius: number;
  gpuVramUsedGb: number;
  gpuVramTotalGb: number;
  gpuName: string;
  netDownMbps: number;
  netUpMbps: number;
  netAdapterName: string;
  pingGatewayMs: number;
  pingDnsMs: number;
  packetLossPercent: number;
  volumes: DiskVolumeInfo[];
}

export interface ThresholdAlert {
  id: 'ram-high' | 'junk-high' | 'temp-high';
  severity: 'warning' | 'critical';
  title: string;
  message: string;
}

export interface TelemetryStepConfig {
  baseCpu: number;
  cpuTempCelsius?: number;
  baseRamUsedGb: number;
  ramTotalGb: number;
  diskUsedGb: number;
  diskTotalGb: number;
  isOptimized: boolean;
  gpuPercent?: number;
  gpuTempCelsius?: number;
  gpuVramUsedGb?: number;
  gpuVramTotalGb?: number;
  gpuName?: string;
  netDownMbps?: number;
  netUpMbps?: number;
  netAdapterName?: string;
  pingGatewayMs?: number;
  pingDnsMs?: number;
  packetLossPercent?: number;
  volumes?: DiskVolumeInfo[];
  tick: number;
}

function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}

export function createInitialTelemetryVolumes(
  diskUsedGb = 248.4,
  diskTotalGb = 512
): DiskVolumeInfo[] {
  const cFree = Math.max(0, Number((diskTotalGb - diskUsedGb).toFixed(1)));
  return [
    {
      mount: 'C:',
      label: 'Windows NVMe',
      usedGb: Number(diskUsedGb.toFixed(1)),
      totalGb: Number(diskTotalGb.toFixed(1)),
      freeGb: cFree,
      healthStatus: cFree / Math.max(1, diskTotalGb) < 0.08 ? 'Warning' : 'Healthy',
      mediaType: 'NVMe SSD',
    },
    {
      mount: 'D:',
      label: 'Projects & Games',
      usedGb: 412.6,
      totalGb: 1000,
      freeGb: 587.4,
      healthStatus: 'Healthy',
      mediaType: 'PCIe Gen4 SSD',
    },
  ];
}

export function computeNextTelemetrySample(
  prev: TelemetrySample | null,
  cfg: TelemetryStepConfig,
  now = Date.now()
): TelemetrySample {
  const waveA = Math.sin(cfg.tick * 0.45);
  const waveB = Math.cos(cfg.tick * 0.31);

  const cpu = clamp(
    Number(
      (
        cfg.baseCpu +
        waveA * (cfg.isOptimized ? 3.2 : 6.4) +
        waveB * 2.1
      ).toFixed(1)
    ),
    2,
    99
  );

  const cpuTempCelsius =
    typeof cfg.cpuTempCelsius === 'number'
      ? Number(cfg.cpuTempCelsius.toFixed(1))
      : clamp(Number((42 + cpu * 0.44 + Math.abs(waveB) * 2.5).toFixed(1)), 35, 98);

  const ramUsedGb = clamp(
    Number((cfg.baseRamUsedGb + waveB * 0.16).toFixed(2)),
    2.4,
    cfg.ramTotalGb - 0.5
  );
  const ramPercent = clamp(Math.round((ramUsedGb / Math.max(1, cfg.ramTotalGb)) * 100), 10, 99);

  const diskActivityPercent = clamp(
    Number(
      (
        (cfg.isOptimized ? 6 : 14) +
        Math.abs(waveA * 9) +
        (cfg.tick % 7 === 0 ? 11 : 0)
      ).toFixed(1)
    ),
    1,
    98
  );

  const gpuPercent =
    typeof cfg.gpuPercent === 'number'
      ? clamp(Number(cfg.gpuPercent.toFixed(1)), 0, 100)
      : clamp(Number(((cfg.isOptimized ? 12 : 19) + Math.abs(waveB * 14)).toFixed(1)), 2, 99);

  const gpuTempCelsius =
    typeof cfg.gpuTempCelsius === 'number'
      ? Number(cfg.gpuTempCelsius.toFixed(1))
      : clamp(Number((39 + gpuPercent * 0.42 + Math.abs(waveA) * 2.1).toFixed(1)), 32, 96);

  const gpuVramTotalGb = cfg.gpuVramTotalGb ?? 8.0;
  const gpuVramUsedGb =
    typeof cfg.gpuVramUsedGb === 'number'
      ? Number(cfg.gpuVramUsedGb.toFixed(2))
      : clamp(Number((1.65 + gpuPercent * 0.032).toFixed(2)), 0.6, gpuVramTotalGb);

  const netDownMbps =
    typeof cfg.netDownMbps === 'number'
      ? Number(cfg.netDownMbps.toFixed(1))
      : clamp(Number((8.4 + Math.abs(waveA * 22.5) + (cfg.tick % 5) * 1.4).toFixed(1)), 0.2, 940);

  const netUpMbps =
    typeof cfg.netUpMbps === 'number'
      ? Number(cfg.netUpMbps.toFixed(1))
      : clamp(Number((1.8 + Math.abs(waveB * 6.2)).toFixed(1)), 0.1, 450);

  const pingGatewayMs =
    typeof cfg.pingGatewayMs === 'number'
      ? Number(cfg.pingGatewayMs.toFixed(1))
      : clamp(Number((1.2 + Math.abs(waveA) * 0.8).toFixed(1)), 0.4, 25);

  const pingDnsMs =
    typeof cfg.pingDnsMs === 'number'
      ? Number(cfg.pingDnsMs.toFixed(1))
      : clamp(
          Number(((cfg.isOptimized ? 11.4 : 17.8) + Math.abs(waveB) * 4.2).toFixed(1)),
          4,
          120
        );

  const packetLossPercent =
    typeof cfg.packetLossPercent === 'number'
      ? Number(cfg.packetLossPercent.toFixed(1))
      : 0;

  return {
    timestamp: now,
    cpuPercent: prev ? Number((prev.cpuPercent * 0.25 + cpu * 0.75).toFixed(1)) : cpu,
    cpuTempCelsius,
    ramUsedGb,
    ramTotalGb: cfg.ramTotalGb,
    ramPercent,
    diskActivityPercent,
    diskUsedGb: cfg.diskUsedGb,
    diskTotalGb: cfg.diskTotalGb,
    gpuPercent,
    gpuTempCelsius,
    gpuVramUsedGb,
    gpuVramTotalGb,
    gpuName: cfg.gpuName ?? 'NVIDIA GeForce RTX 4060',
    netDownMbps,
    netUpMbps,
    netAdapterName: cfg.netAdapterName ?? 'Intel Ethernet I225-V',
    pingGatewayMs,
    pingDnsMs,
    packetLossPercent,
    volumes:
      cfg.volumes && cfg.volumes.length > 0
        ? cfg.volumes
        : createInitialTelemetryVolumes(cfg.diskUsedGb, cfg.diskTotalGb),
  };
}

export function createInitialTelemetryHistory(
  cfg: Omit<TelemetryStepConfig, 'tick'>,
  count = 24
): TelemetrySample[] {
  const now = Date.now();
  const list: TelemetrySample[] = [];
  let prev: TelemetrySample | null = null;
  for (let i = 0; i < count; i++) {
    const sample = computeNextTelemetrySample(
      prev,
      { ...cfg, tick: i + 1 },
      now - (count - 1 - i) * 1000
    );
    list.push(sample);
    prev = sample;
  }
  return list;
}

export function createInitialProcesses(): ProcessEntry[] {
  return [
    {
      pid: 4120,
      name: 'msedge.exe',
      category: 'Browser',
      cpuPercent: 5.8,
      memoryMb: 1140,
      priority: 'Normal',
      protectedProcess: false,
    },
    {
      pid: 8912,
      name: 'Creative Cloud.exe',
      category: 'Background',
      cpuPercent: 4.2,
      memoryMb: 684,
      priority: 'Normal',
      protectedProcess: false,
    },
    {
      pid: 5544,
      name: 'Teams.exe',
      category: 'App',
      cpuPercent: 3.1,
      memoryMb: 612,
      priority: 'Normal',
      protectedProcess: false,
    },
    {
      pid: 7104,
      name: 'SearchIndexer.exe',
      category: 'System',
      cpuPercent: 2.4,
      memoryMb: 298,
      priority: 'Below Normal',
      protectedProcess: true,
    },
    {
      pid: 3318,
      name: 'Spotify.exe',
      category: 'App',
      cpuPercent: 1.7,
      memoryMb: 264,
      priority: 'Normal',
      protectedProcess: false,
    },
    {
      pid: 1024,
      name: 'dwm.exe',
      category: 'System',
      cpuPercent: 2.1,
      memoryMb: 188,
      priority: 'High',
      protectedProcess: true,
    },
    {
      pid: 6208,
      name: 'OneDrive.exe',
      category: 'Background',
      cpuPercent: 0.9,
      memoryMb: 152,
      priority: 'Below Normal',
      protectedProcess: false,
    },
  ];
}

export function stepProcessesSample(processes: ProcessEntry[], tick: number): ProcessEntry[] {
  return processes.map((proc, idx) => {
    const deltaCpu = Math.sin((tick + idx) * 0.65) * 0.8;
    const deltaMem = Math.round(Math.cos((tick + idx) * 0.45) * 8);
    return {
      ...proc,
      cpuPercent: clamp(Number((proc.cpuPercent + deltaCpu).toFixed(1)), 0.1, 45),
      memoryMb: Math.max(42, proc.memoryMb + deltaMem),
    };
  });
}

export function terminateProcessEntry(
  processes: ProcessEntry[],
  pid: number
): { processes: ProcessEntry[]; terminated: ProcessEntry | null } {
  const target = processes.find((p) => p.pid === pid);
  if (!target || target.protectedProcess) {
    return { processes, terminated: null };
  }
  return {
    processes: processes.filter((p) => p.pid !== pid),
    terminated: target,
  };
}

export function setProcessPriorityEntry(
  processes: ProcessEntry[],
  pid: number,
  priority: ProcessPriorityClass
): { processes: ProcessEntry[]; updated: ProcessEntry | null } {
  let updated: ProcessEntry | null = null;
  const next = processes.map((p) => {
    if (p.pid === pid && !p.protectedProcess) {
      updated = { ...p, priority };
      return updated;
    }
    return p;
  });
  return { processes: next, updated };
}

export function filterAndSortProcesses(
  processes: ProcessEntry[],
  query: string,
  sortBy: 'ram' | 'cpu' | 'name'
): ProcessEntry[] {
  const q = query.trim().toLowerCase();
  const filtered = q
    ? processes.filter(
        (p) =>
          p.name.toLowerCase().includes(q) ||
          p.category.toLowerCase().includes(q) ||
          String(p.pid).includes(q)
      )
    : [...processes];

  filtered.sort((a, b) => {
    if (sortBy === 'cpu') return b.cpuPercent - a.cpuPercent;
    if (sortBy === 'name') return a.name.localeCompare(b.name);
    return b.memoryMb - a.memoryMb;
  });
  return filtered;
}

export function evaluateThresholdAlerts(
  sample: TelemetrySample,
  reclaimableJunkBytes: number,
  settings: Pick<
    AppSettings,
    | 'toastAlertsEnabled'
    | 'ramAlertThresholdPercent'
    | 'junkAlertThresholdGb'
    | 'tempAlertThresholdC'
  >
): ThresholdAlert[] {
  if (!settings.toastAlertsEnabled) return [];
  const alerts: ThresholdAlert[] = [];

  if (sample.ramPercent >= settings.ramAlertThresholdPercent) {
    alerts.push({
      id: 'ram-high',
      severity: sample.ramPercent >= 94 ? 'critical' : 'warning',
      title: 'High Memory Utilization',
      message: `RAM usage reached ${sample.ramPercent}% (${sample.ramUsedGb.toFixed(1)} / ${sample.ramTotalGb.toFixed(0)} GB), above your ${settings.ramAlertThresholdPercent}% threshold.`,
    });
  }

  const junkGb = reclaimableJunkBytes / 1024 ** 3;
  if (junkGb >= settings.junkAlertThresholdGb) {
    alerts.push({
      id: 'junk-high',
      severity: 'warning',
      title: 'Reclaimable Junk Accumulated',
      message: `${junkGb.toFixed(2)} GB of temporary junk exceeded your ${settings.junkAlertThresholdGb.toFixed(1)} GB alert threshold.`,
    });
  }

  const peakTemp = Math.max(sample.cpuTempCelsius, sample.gpuTempCelsius);
  if (peakTemp >= settings.tempAlertThresholdC) {
    alerts.push({
      id: 'temp-high',
      severity: peakTemp >= 92 ? 'critical' : 'warning',
      title: 'Thermal Threshold Alert',
      message: `Package thermal sensor hit ${peakTemp.toFixed(0)} °C (CPU ${sample.cpuTempCelsius.toFixed(0)} °C / GPU ${sample.gpuTempCelsius.toFixed(0)} °C), exceeding ${settings.tempAlertThresholdC} °C.`,
    });
  }

  return alerts;
}
