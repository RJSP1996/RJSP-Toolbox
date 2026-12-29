import type { HardwareSpecsSnapshot, RepairTaskId } from './types';

export interface RepairTaskDefinition {
  id: RepairTaskId;
  title: string;
  category: 'Integrity' | 'Updates' | 'Cache' | 'Services';
  command: string;
  description: string;
  estimatedDuration: string;
  requiresAdmin: boolean;
  simulatedOutput: string[];
}

export const REPAIR_TASKS: RepairTaskDefinition[] = [
  {
    id: 'sfc-scan',
    title: 'System File Checker (SFC)',
    category: 'Integrity',
    command: 'sfc /scannow',
    description: 'Scans and repairs corrupted or missing protected Windows system files using the local WinSxS component store.',
    estimatedDuration: '2–5 min',
    requiresAdmin: true,
    simulatedOutput: [
      'Beginning system scan. This process will take some time.',
      'Beginning verification phase of system scan.',
      'Verification 34% complete.',
      'Verification 68% complete.',
      'Verification 100% complete.',
      'Windows Resource Protection did not find any integrity violations.',
    ],
  },
  {
    id: 'dism-restore',
    title: 'DISM Component Store Repair',
    category: 'Integrity',
    command: 'DISM /Online /Cleanup-Image /RestoreHealth',
    description: 'Checks the Windows component image health and repairs damaged servicing manifests (works with local source or offline image).',
    estimatedDuration: '3–8 min',
    requiresAdmin: true,
    simulatedOutput: [
      'Deployment Image Servicing and Management tool',
      'Version: 10.0.19045.5011',
      'Image Version: 10.0.19045.5011',
      '[==========================100.0%==========================]',
      'The restore operation completed successfully.',
      'The operation completed successfully.',
    ],
  },
  {
    id: 'wu-reset',
    title: 'Windows Update Cache Reset',
    category: 'Updates',
    command: 'net stop wuauserv; net stop bits; clear SoftwareDistribution\\Download; net start bits; net start wuauserv',
    description: 'Stops Windows Update & BITS services, clears stuck SoftwareDistribution downloads, and restarts services cleanly.',
    estimatedDuration: '15–30s',
    requiresAdmin: true,
    simulatedOutput: [
      'Stopping Background Intelligent Transfer Service (BITS)...',
      'Stopping Windows Update service (wuauserv)...',
      'Clearing C:\\Windows\\SoftwareDistribution\\Download cache...',
      'Restarting BITS and wuauserv services...',
      'Windows Update cache reset completed cleanly.',
    ],
  },
  {
    id: 'icon-cache',
    title: 'Rebuild Explorer Icon & Thumbnail Cache',
    category: 'Cache',
    command: 'Clear %LOCALAPPDATA%\\Microsoft\\Windows\\Explorer\\iconcache_*.db & thumbcache_*.db',
    description: 'Fixes blank, corrupted, or stale desktop and File Explorer icons by clearing local icon/thumbnail caches.',
    estimatedDuration: '5–10s',
    requiresAdmin: false,
    simulatedOutput: [
      'Locating Explorer icon and thumbnail cache databases...',
      'Removing stale iconcache_*.db and thumbcache_*.db entries...',
      'Shell icon database cleared; Windows Explorer will rebuild cleanly.',
    ],
  },
  {
    id: 'font-cache',
    title: 'Restart Windows Font Cache Service',
    category: 'Cache',
    command: 'Restart-Service FontCache; clear FontCache *.dat',
    description: 'Resolves garbled or missing UI fonts across desktop apps by cycling the local FontCache service.',
    estimatedDuration: '5–10s',
    requiresAdmin: true,
    simulatedOutput: [
      'Stopping Windows Font Cache Service (FontCache)...',
      'Flushing stale local font cache tables...',
      'Starting FontCache service...',
      'Font cache service restarted successfully.',
    ],
  },
  {
    id: 'temp-spooler',
    title: 'Flush Stuck Print Spooler Queue',
    category: 'Services',
    command: 'Stop-Service Spooler; remove C:\\Windows\\System32\\spool\\PRINTERS\\*; Start-Service Spooler',
    description: 'Clears stuck offline print jobs blocking new print tasks and restarts the Windows Print Spooler.',
    estimatedDuration: '5s',
    requiresAdmin: true,
    simulatedOutput: [
      'Stopping Print Spooler service...',
      'Checking C:\\Windows\\System32\\spool\\PRINTERS for stalled jobs...',
      'Starting Print Spooler service...',
      'Print queue cleared cleanly.',
    ],
  },
];

export function createInitialHardwareSpecs(): HardwareSpecsSnapshot {
  return {
    hostname: 'WORKSTATION-WIN11',
    osName: 'Microsoft Windows 11 Pro (x64)',
    osBuild: '10.0.22631 · Offline Diagnostic Snapshot',
    architecture: 'x64 (AMD64)',
    uptimeHours: 14.6,
    cpuModel: 'AMD Ryzen 7 7800X3D 8-Core Processor',
    cpuCores: 8,
    cpuThreads: 16,
    cpuBaseGhz: 4.2,
    ramTotalGb: 16,
    ramSummary: '2 × 8 GB DDR5 @ 5600 MT/s (Dual Channel)',
    motherboard: 'B650 Workstation ATX',
    biosVersion: 'UEFI v2.18 (Secure Boot Enabled)',
    gpuModel: 'NVIDIA GeForce RTX 4070',
    gpuVramGb: 12,
    drives: [
      {
        model: 'Samsung SSD 990 PRO 1TB',
        interfaceType: 'NVMe PCIe 4.0',
        mediaType: 'SSD',
        sizeGb: 512,
        healthStatus: 'Healthy',
        temperatureC: 38,
        wearPercent: 4,
        powerOnHours: 1420,
      },
      {
        model: 'WD Blue SN580 1TB',
        interfaceType: 'NVMe PCIe 4.0',
        mediaType: 'SSD',
        sizeGb: 1000,
        healthStatus: 'Healthy',
        temperatureC: 35,
        wearPercent: 2,
        powerOnHours: 890,
      },
    ],
    collectedAt: new Date().toISOString(),
  };
}

export function formatUptime(hours: number): string {
  const safe = Math.max(0, hours);
  const days = Math.floor(safe / 24);
  const remHours = Math.floor(safe % 24);
  const mins = Math.round((safe - Math.floor(safe)) * 60);
  if (days > 0) return `${days}d ${remHours}h ${mins}m`;
  return `${remHours}h ${mins}m`;
}
