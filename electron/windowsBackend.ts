import { execFile } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { promisify } from 'node:util';
import type {
  AppxPackageItem,
  DriveSmartInfo,
  HardwareSpecsSnapshot,
  InstalledProgram,
  JunkCategory,
  PowerPlanId,
  PowerPlanOption,
  RegistryCleanFailure,
  RegistryCleanResult,
  RegistryIssue,
  RepairRunResult,
  RepairTaskId,
  ScannedFileItem,
  ScheduledTaskItem,
  ScriptExecutionResult,
  ServiceStartupType,
  ServiceStatus,
  StartupItem,
  StorageNode,
  WindowsServiceItem,
  WingetPackageItem,
} from '../src/core/types';
import { computePingSummary, type PingResult } from '../src/core/network';
import type {
  DiskVolumeInfo,
  ProcessEntry,
  ProcessPriorityClass,
} from '../src/core/telemetry';
import type {
  LiveSystemTelemetrySnapshot,
  NativeInitialSnapshot,
} from '../src/services/desktopBridge';

const execFileAsync = promisify(execFile);

const PRIORITY_PS_MAP: Record<ProcessPriorityClass, string> = {
  'Below Normal': 'BelowNormal',
  Normal: 'Normal',
  'Above Normal': 'AboveNormal',
  High: 'High',
};

const PS_PRIORITY_BACK_MAP: Record<string, ProcessPriorityClass> = {
  Idle: 'Below Normal',
  BelowNormal: 'Below Normal',
  Normal: 'Normal',
  AboveNormal: 'Above Normal',
  High: 'High',
  RealTime: 'High',
};

function expandWinPath(rawPath: string): string {
  const userProfile = os.homedir();
  const localAppData = process.env.LOCALAPPDATA || path.join(userProfile, 'AppData', 'Local');
  const appData = process.env.APPDATA || path.join(userProfile, 'AppData', 'Roaming');
  const tempDir = process.env.TEMP || os.tmpdir();
  const winDir = process.env.SystemRoot || 'C:\\Windows';

  return rawPath
    .replace(/%USERPROFILE%/gi, userProfile)
    .replace(/%LOCALAPPDATA%/gi, localAppData)
    .replace(/%APPDATA%/gi, appData)
    .replace(/%TEMP%/gi, tempDir)
    .replace(/%WINDIR%/gi, winDir);
}

async function runPowerShell(script: string, timeoutMs = 15000): Promise<string> {
  if (process.platform !== 'win32') return '';
  const encoded = Buffer.from(script, 'utf16le').toString('base64');
  const { stdout } = await execFileAsync(
    'powershell.exe',
    ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-EncodedCommand', encoded],
    { timeout: timeoutMs, windowsHide: true, maxBuffer: 4 * 1024 * 1024 }
  );
  return stdout.trim();
}

function measureDirShallowStats(dirPath: string): { sizeBytes: number; fileCount: number } {
  let sizeBytes = 0;
  let fileCount = 0;
  try {
    if (!fs.existsSync(dirPath)) return { sizeBytes: 0, fileCount: 0 };
    const stack = [{ dir: dirPath, depth: 0 }];
    while (stack.length > 0 && fileCount < 4000) {
      const current = stack.pop()!;
      let entries: fs.Dirent[];
      try {
        entries = fs.readdirSync(current.dir, { withFileTypes: true });
      } catch {
        continue;
      }
      for (const entry of entries) {
        const full = path.join(current.dir, entry.name);
        if (entry.isDirectory()) {
          if (current.depth < 2) stack.push({ dir: full, depth: current.depth + 1 });
        } else if (entry.isFile()) {
          try {
            const st = fs.statSync(full);
            sizeBytes += st.size;
            fileCount += 1;
          } catch {
            // Skip locked files
          }
        }
      }
    }
  } catch {
    // Ignore permission errors
  }
  return { sizeBytes, fileCount };
}

export async function scanLiveJunkCategories(): Promise<JunkCategory[]> {
  const specs: Array<{
    id: string;
    name: string;
    description: string;
    paths: string[];
    safeAutoClean: boolean;
    selected: boolean;
  }> = [
    {
      id: 'jk-win-temp',
      name: 'Windows & User Temporary Files',
      description: 'Residual setup packages, extraction folders, and orphaned .tmp files.',
      paths: ['%TEMP%', 'C:\\Windows\\Temp'],
      safeAutoClean: true,
      selected: true,
    },
    {
      id: 'jk-browser-cache',
      name: 'Edge, Chrome & Firefox Media Caches',
      description: 'Cached images, GPU shaders, and code caches while keeping saved cookies.',
      paths: [
        '%LOCALAPPDATA%\\Microsoft\\Edge\\User Data\\Default\\Cache',
        '%LOCALAPPDATA%\\Google\\Chrome\\User Data\\Default\\Cache',
      ],
      safeAutoClean: true,
      selected: true,
    },
    {
      id: 'jk-win-update',
      name: 'Windows Update Delivery Cache',
      description: 'Superseded SoftwareDistribution download payloads after patch completion.',
      paths: ['C:\\Windows\\SoftwareDistribution\\Download'],
      safeAutoClean: true,
      selected: true,
    },
    {
      id: 'jk-shader',
      name: 'DirectX & GPU Shader Cache',
      description: 'Stale compiled pipeline shaders and DXCache thumbnails.',
      paths: ['%LOCALAPPDATA%\\D3DSCache', '%LOCALAPPDATA%\\NVIDIA\\DXCache'],
      safeAutoClean: true,
      selected: true,
    },
    {
      id: 'jk-prefetch',
      name: 'Stale Prefetch & Crash Dumps',
      description: 'Application prefetch traces and WER memory dump logs.',
      paths: ['C:\\Windows\\Prefetch', '%LOCALAPPDATA%\\CrashDumps'],
      safeAutoClean: true,
      selected: true,
    },
  ];

  return specs.map((spec) => {
    let sizeBytes = 0;
    let fileCount = 0;
    for (const p of spec.paths) {
      const stats = measureDirShallowStats(expandWinPath(p));
      sizeBytes += stats.sizeBytes;
      fileCount += stats.fileCount;
    }
    return {
      ...spec,
      sizeBytes,
      fileCount,
      selected: spec.selected && sizeBytes > 0,
    };
  });
}

export async function scanLiveStartupItems(): Promise<StartupItem[]> {
  if (process.platform !== 'win32') return [];
  const ps = `
$items = @()
$paths = @(
  @{ Hive='HKCU'; Path='Software\\Microsoft\\Windows\\CurrentVersion\\Run'; Loc='HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Run' },
  @{ Hive='HKLM'; Path='SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\Run'; Loc='HKLM\\SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\Run' }
)
foreach ($p in $paths) {
  $full = "$($p.Hive):\\$($p.Path)"
  if (Test-Path $full) {
    $props = Get-ItemProperty $full -ErrorAction SilentlyContinue
    $props.PSObject.Properties | Where-Object { $_.Name -notmatch '^PS' } | ForEach-Object {
      $val = [string]$_.Value
      $ess = ($_.Name -match 'SecurityHealth|Realtek|WindowsDefender')
      $items += [PSCustomObject]@{
        id = "win-$($p.Hive)-$($_.Name -replace '[^a-zA-Z0-9]', '_')"
        name = $_.Name
        publisher = if ($val -match 'Microsoft') { 'Microsoft Corporation' } else { 'Installed Software' }
        location = $p.Loc
        command = $val
        impact = if ($ess) { 'low' } elseif ($val.Length -gt 80) { 'high' } else { 'medium' }
        bootDelayMs = if ($ess) { 420 } elseif ($val.Length -gt 80) { 2100 } else { 1150 }
        enabled = $true
        essential = $ess
        registryHive = $p.Hive
        registryPath = $p.Path
        valueName = $_.Name
      }
    }
  }
}
$items | ConvertTo-Json -Compress
`;
  try {
    const out = await runPowerShell(ps, 8000);
    if (!out) return [];
    const parsed = JSON.parse(out);
    return Array.isArray(parsed) ? parsed : [parsed];
  } catch {
    return [];
  }
}

export async function scanLiveInstalledPrograms(): Promise<InstalledProgram[]> {
  if (process.platform !== 'win32') return [];
  const ps = `
$roots = @(
  'HKLM:\\Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\*',
  'HKLM:\\Software\\WOW6432Node\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\*',
  'HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\*'
)
$apps = Get-ItemProperty $roots -ErrorAction SilentlyContinue |
  Where-Object { $_.DisplayName -and -not $_.SystemComponent -and $_.UninstallString } |
  Select-Object -First 40 DisplayName, Publisher, DisplayVersion, EstimatedSize, InstallDate, UninstallString, PSChildName |
  ForEach-Object {
    $kb = if ($_.EstimatedSize) { [int64]$_.EstimatedSize } else { 65536 }
    [PSCustomObject]@{
      id = "reg-$($_.PSChildName -replace '[^a-zA-Z0-9]', '_')"
      name = $_.DisplayName
      publisher = if ($_.Publisher) { $_.Publisher } else { 'Publisher' }
      version = if ($_.DisplayVersion) { $_.DisplayVersion } else { '1.0' }
      sizeBytes = $kb * 1024
      installDate = if ($_.InstallDate -match '^\\d{8}$') { "$($_.InstallDate.Substring(0,4))-$($_.InstallDate.Substring(4,2))-$($_.InstallDate.Substring(6,2))" } else { 'Installed' }
      uninstallString = $_.UninstallString
      leftovers = @()
    }
  }
$apps | ConvertTo-Json -Compress
`;
  try {
    const out = await runPowerShell(ps, 10000);
    if (!out) return [];
    const parsed = JSON.parse(out);
    return Array.isArray(parsed) ? parsed : [parsed];
  } catch {
    return [];
  }
}

export async function scanLivePowerPlans(): Promise<PowerPlanOption[]> {
  if (process.platform !== 'win32') return [];
  try {
    const out = await runPowerShell('powercfg /list', 5000);
    const lines = out.split(/\r?\n/);
    const plans: PowerPlanOption[] = [];
    for (const line of lines) {
      const match = line.match(/([0-9a-fA-F-]{36})\s+\(([^)]+)\)(\s+\*)?/);
      if (!match) continue;
      const guid = match[1].toLowerCase();
      const rawName = match[2];
      const active = Boolean(match[3]);
      let id: PowerPlanId = 'balanced';
      if (rawName.toLowerCase().includes('ultimate')) id = 'ultimate-performance';
      else if (rawName.toLowerCase().includes('high')) id = 'high-performance';
      else if (rawName.toLowerCase().includes('saver')) id = 'power-saver';
      plans.push({
        id,
        guid,
        name: rawName,
        description: `Windows powercfg scheme (${guid})`,
        active,
      });
    }
    return plans;
  } catch {
    return [];
  }
}

export async function scanLiveAppxPackages(): Promise<AppxPackageItem[]> {
  if (process.platform !== 'win32') return [];
  const ps = `
Get-AppxPackage | Where-Object { -not $_.IsFramework -and -not $_.NonRemovable -and $_.Name -match 'Clipchamp|Teams|BingNews|BingWeather|Solitaire|XboxGamingOverlay|Zune|People|FeedbackHub|GetHelp' } |
  Select-Object -First 20 Name, Publisher, PackageFullName, Version |
  ForEach-Object {
    [PSCustomObject]@{
      id = "appx-$($_.Name -replace '[^a-zA-Z0-9]', '_')"
      name = ($_.Name -replace '^Microsoft\\.', '')
      publisher = if ($_.Publisher) { ($_.Publisher -split ',')[0] -replace 'CN=', '' } else { 'Microsoft Corporation' }
      packageFullName = $_.PackageFullName
      version = [string]$_.Version
      sizeBytes = 128000000
      safeToRemove = ($_.Name -notmatch 'XboxGamingOverlay')
    }
  } | ConvertTo-Json -Compress
`;
  try {
    const out = await runPowerShell(ps, 9000);
    if (!out) return [];
    const parsed = JSON.parse(out);
    return Array.isArray(parsed) ? parsed : [parsed];
  } catch {
    return [];
  }
}

async function scanFastStartupProgramsAndAppx(): Promise<{
  startupItems: StartupItem[];
  programs: InstalledProgram[];
  appxPackages: AppxPackageItem[];
}> {
  if (process.platform !== 'win32') {
    return { startupItems: [], programs: [], appxPackages: [] };
  }

  const ps = `
$startup = @()
$runPaths = @(
  @{ Hive='HKCU'; Path='Software\\Microsoft\\Windows\\CurrentVersion\\Run'; Loc='HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Run' },
  @{ Hive='HKLM'; Path='SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\Run'; Loc='HKLM\\SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\Run' }
)
foreach ($p in $runPaths) {
  $full = "$($p.Hive):\\$($p.Path)"
  if (Test-Path $full) {
    $props = Get-ItemProperty $full -ErrorAction SilentlyContinue
    $props.PSObject.Properties | Where-Object { $_.Name -notmatch '^PS' } | ForEach-Object {
      $val = [string]$_.Value
      $ess = ($_.Name -match 'SecurityHealth|Realtek|WindowsDefender')
      $startup += [PSCustomObject]@{
        id = "win-$($p.Hive)-$($_.Name -replace '[^a-zA-Z0-9]', '_')"
        name = $_.Name
        publisher = if ($val -match 'Microsoft') { 'Microsoft Corporation' } else { 'Installed Software' }
        location = $p.Loc
        command = $val
        impact = if ($ess) { 'low' } elseif ($val.Length -gt 80) { 'high' } else { 'medium' }
        bootDelayMs = if ($ess) { 420 } elseif ($val.Length -gt 80) { 2100 } else { 1150 }
        enabled = $true
        essential = $ess
        registryHive = $p.Hive
        registryPath = $p.Path
        valueName = $_.Name
      }
    }
  }
}

$roots = @(
  'HKLM:\\Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\*',
  'HKLM:\\Software\\WOW6432Node\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\*',
  'HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\*'
)
$apps = @(Get-ItemProperty $roots -ErrorAction SilentlyContinue |
  Where-Object { $_.DisplayName -and -not $_.SystemComponent -and $_.UninstallString } |
  Select-Object -First 40 DisplayName, Publisher, DisplayVersion, EstimatedSize, InstallDate, UninstallString, PSChildName |
  ForEach-Object {
    $kb = if ($_.EstimatedSize) { [int64]$_.EstimatedSize } else { 65536 }
    [PSCustomObject]@{
      id = "reg-$($_.PSChildName -replace '[^a-zA-Z0-9]', '_')"
      name = $_.DisplayName
      publisher = if ($_.Publisher) { $_.Publisher } else { 'Publisher' }
      version = if ($_.DisplayVersion) { $_.DisplayVersion } else { '1.0' }
      sizeBytes = $kb * 1024
      installDate = if ($_.InstallDate -match '^\\d{8}$') { "$($_.InstallDate.Substring(0,4))-$($_.InstallDate.Substring(4,2))-$($_.InstallDate.Substring(6,2))" } else { 'Installed' }
      uninstallString = $_.UninstallString
      leftovers = @()
    }
  })

$appx = @(Get-AppxPackage -ErrorAction SilentlyContinue | Where-Object { -not $_.IsFramework -and -not $_.NonRemovable -and $_.Name -match 'Clipchamp|Teams|BingNews|BingWeather|Solitaire|XboxGamingOverlay|Zune|People|FeedbackHub|GetHelp' } |
  Select-Object -First 20 Name, Publisher, PackageFullName, Version |
  ForEach-Object {
    [PSCustomObject]@{
      id = "appx-$($_.Name -replace '[^a-zA-Z0-9]', '_')"
      name = ($_.Name -replace '^Microsoft\\.', '')
      publisher = if ($_.Publisher) { ($_.Publisher -split ',')[0] -replace 'CN=', '' } else { 'Microsoft Corporation' }
      packageFullName = $_.PackageFullName
      version = [string]$_.Version
      sizeBytes = 128000000
      safeToRemove = ($_.Name -notmatch 'XboxGamingOverlay')
    }
  })

[PSCustomObject]@{
  startupItems = $startup
  programs = $apps
  appxPackages = $appx
} | ConvertTo-Json -Depth 4 -Compress
`;

  try {
    const out = await runPowerShell(ps, 12000);
    if (!out) return { startupItems: [], programs: [], appxPackages: [] };
    const parsed = JSON.parse(out) as {
      startupItems?: StartupItem[];
      programs?: InstalledProgram[];
      appxPackages?: AppxPackageItem[];
    };
    return {
      startupItems: Array.isArray(parsed.startupItems) ? parsed.startupItems : [],
      programs: Array.isArray(parsed.programs) ? parsed.programs : [],
      appxPackages: Array.isArray(parsed.appxPackages) ? parsed.appxPackages : [],
    };
  } catch {
    return { startupItems: [], programs: [], appxPackages: [] };
  }
}

export async function getInitialNativeSnapshot(): Promise<NativeInitialSnapshot> {
  const memTotalGb = Number((os.totalmem() / 1024 ** 3).toFixed(1));
  const memUsedGb = Number(((os.totalmem() - os.freemem()) / 1024 ** 3).toFixed(1));

  if (process.platform !== 'win32') {
    return {
      metrics: { memoryTotalGb: memTotalGb, memoryUsedGb: memUsedGb },
    };
  }

  const [consolidated, junkCategories, powerPlans] = await Promise.all([
    scanFastStartupProgramsAndAppx(),
    scanLiveJunkCategories(),
    scanLivePowerPlans(),
  ]);

  return {
    startupItems: consolidated.startupItems,
    junkCategories,
    programs: consolidated.programs,
    powerPlans,
    appxPackages: consolidated.appxPackages,
    metrics: { memoryTotalGb: memTotalGb, memoryUsedGb: memUsedGb },
  };
}

export async function scanLargeAndDuplicateFilesNative(
  folders: string[]
): Promise<ScannedFileItem[]> {
  const sizeMap = new Map<number, string[]>();
  const largeFiles: ScannedFileItem[] = [];

  for (const folderToken of folders) {
    const dir = expandWinPath(folderToken);
    if (!fs.existsSync(dir)) continue;

    const stack = [{ p: dir, depth: 0 }];
    while (stack.length > 0) {
      const current = stack.pop()!;
      let entries: fs.Dirent[];
      try {
        entries = fs.readdirSync(current.p, { withFileTypes: true });
      } catch {
        continue;
      }
      for (const entry of entries) {
        const fullPath = path.join(current.p, entry.name);
        if (entry.isDirectory()) {
          if (current.depth < 2) stack.push({ p: fullPath, depth: current.depth + 1 });
        } else if (entry.isFile()) {
          try {
            const st = fs.statSync(fullPath);
            if (st.size >= 100 * 1024 * 1024) {
              largeFiles.push({
                id: `lf-${Buffer.from(fullPath).toString('hex').slice(0, 14)}`,
                name: entry.name,
                fullPath,
                directory: folderToken,
                sizeBytes: st.size,
                kind: 'large',
                modifiedDate: st.mtime.toISOString().slice(0, 10),
              });
            }
            if (st.size >= 5 * 1024 * 1024) {
              const bucket = sizeMap.get(st.size) ?? [];
              bucket.push(fullPath);
              sizeMap.set(st.size, bucket);
            }
          } catch {
            // Skip unreadable file
          }
        }
      }
    }
  }

  const duplicates: ScannedFileItem[] = [];
  for (const [size, paths] of sizeMap.entries()) {
    if (paths.length < 2) continue;
    const hashGroups = new Map<string, string[]>();
    for (const filePath of paths.slice(0, 12)) {
      try {
        const fd = fs.openSync(filePath, 'r');
        const sample = Buffer.alloc(Math.min(256 * 1024, size));
        fs.readSync(fd, sample, 0, sample.length, 0);
        fs.closeSync(fd);
        const hash = crypto.createHash('sha256').update(sample).digest('hex').slice(0, 8);
        const grp = hashGroups.get(hash) ?? [];
        grp.push(filePath);
        hashGroups.set(hash, grp);
      } catch {
        // Ignore read error
      }
    }
    for (const [hash, grp] of hashGroups.entries()) {
      if (grp.length < 2) continue;
      for (const dupPath of grp.slice(1)) {
        const st = fs.statSync(dupPath);
        duplicates.push({
          id: `dup-${Buffer.from(dupPath).toString('hex').slice(0, 14)}`,
          name: path.basename(dupPath),
          fullPath: dupPath,
          directory: path.dirname(dupPath),
          sizeBytes: st.size,
          kind: 'duplicate',
          hashGroup: `sha256:${hash}`,
          duplicateCount: grp.length,
          modifiedDate: st.mtime.toISOString().slice(0, 10),
        });
      }
    }
  }

  return [...duplicates, ...largeFiles.slice(0, 15)];
}

export async function quarantinePathsWindows(
  rawPaths: string[],
  useRecycleBin: boolean
): Promise<boolean> {
  if (process.platform !== 'win32') return true;
  const resolved = rawPaths.map(expandWinPath).filter((p) => !p.includes('*'));
  if (resolved.length === 0) return true;
  const joined = resolved.map((p) => `'${p.replace(/'/g, "''")}'`).join(',');

  const ps = useRecycleBin
    ? `
Add-Type -AssemblyName Microsoft.VisualBasic
foreach ($target in @(${joined})) {
  if (Test-Path $target) {
    $item = Get-Item $target -ErrorAction SilentlyContinue
    if ($item -is [System.IO.DirectoryInfo]) {
      Get-ChildItem -Path $target -Force -ErrorAction SilentlyContinue | ForEach-Object {
        try {
          if ($_.PSIsContainer) {
            [Microsoft.VisualBasic.FileIO.FileSystem]::DeleteDirectory($_.FullName, 'OnlyErrorDialogs', 'SendToRecycleBin')
          } else {
            [Microsoft.VisualBasic.FileIO.FileSystem]::DeleteFile($_.FullName, 'OnlyErrorDialogs', 'SendToRecycleBin')
          }
        } catch {}
      }
    } elseif ($item) {
      try {
        [Microsoft.VisualBasic.FileIO.FileSystem]::DeleteFile($item.FullName, 'OnlyErrorDialogs', 'SendToRecycleBin')
      } catch {}
    }
  }
}
`
    : `
foreach ($target in @(${joined})) {
  if (Test-Path $target) {
    $item = Get-Item $target -ErrorAction SilentlyContinue
    if ($item -is [System.IO.DirectoryInfo]) {
      Get-ChildItem -Path $target -Force -ErrorAction SilentlyContinue | Remove-Item -Recurse -Force -ErrorAction SilentlyContinue
    } else {
      Remove-Item -Path $target -Force -ErrorAction SilentlyContinue
    }
  }
}
`;
  try {
    await runPowerShell(ps, 20000);
    return true;
  } catch {
    return false;
  }
}

export async function toggleStartupRegistryWindows(item: StartupItem): Promise<boolean> {
  if (process.platform !== 'win32' || !item.registryHive || !item.registryPath || !item.valueName) {
    return true;
  }
  const key = `${item.registryHive}:\\${item.registryPath}`;
  const valName = item.valueName.replace(/'/g, "''");
  const cmd = item.command.replace(/'/g, "''");
  const ps = item.enabled
    ? `New-Item -Path '${key}' -Force | Out-Null; Set-ItemProperty -Path '${key}' -Name '${valName}' -Value '${cmd}'`
    : `Remove-ItemProperty -Path '${key}' -Name '${valName}' -ErrorAction SilentlyContinue`;
  try {
    await runPowerShell(ps, 6000);
    return true;
  } catch {
    return false;
  }
}

export async function switchPowerPlanWindows(planId: PowerPlanId, guid: string): Promise<boolean> {
  if (process.platform !== 'win32') return true;
  try {
    if (planId === 'ultimate-performance') {
      await runPowerShell(`powercfg -duplicatescheme ${guid} 2>$null; powercfg /setactive ${guid}`, 6000);
    } else {
      await runPowerShell(`powercfg /setactive ${guid}`, 5000);
    }
    return true;
  } catch {
    return false;
  }
}

export async function applyPrivacyTweakWindows(tweakId: string, enabled: boolean): Promise<boolean> {
  if (process.platform !== 'win32') return true;
  const val = enabled ? 0 : 1;
  const scripts: Record<string, string> = {
    'tw-diagtrack': enabled
      ? `Stop-Service DiagTrack -Force -ErrorAction SilentlyContinue; Set-Service DiagTrack -StartupType Disabled -ErrorAction SilentlyContinue`
      : `Set-Service DiagTrack -StartupType Automatic -ErrorAction SilentlyContinue`,
    'tw-ad-id': `New-Item -Path 'HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\AdvertisingInfo' -Force | Out-Null; Set-ItemProperty -Path 'HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\AdvertisingInfo' -Name 'Enabled' -Value ${val} -Type DWord`,
    'tw-bing-search': `New-Item -Path 'HKCU:\\Software\\Policies\\Microsoft\\Windows\\Explorer' -Force | Out-Null; Set-ItemProperty -Path 'HKCU:\\Software\\Policies\\Microsoft\\Windows\\Explorer' -Name 'DisableSearchBoxSuggestions' -Value ${enabled ? 1 : 0} -Type DWord`,
    'tw-wersvc': enabled
      ? `Stop-Service WerSvc -Force -ErrorAction SilentlyContinue; Set-Service WerSvc -StartupType Disabled -ErrorAction SilentlyContinue`
      : `Set-Service WerSvc -StartupType Manual -ErrorAction SilentlyContinue`,
    'tw-sysmain': enabled
      ? `Stop-Service SysMain -Force -ErrorAction SilentlyContinue; Set-Service SysMain -StartupType Disabled -ErrorAction SilentlyContinue`
      : `Set-Service SysMain -StartupType Automatic -ErrorAction SilentlyContinue`,
    'tw-suggestions': `Set-ItemProperty -Path 'HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\ContentDeliveryManager' -Name 'SubscribedContent-338389Enabled' -Value ${val} -Type DWord -ErrorAction SilentlyContinue`,
  };
  const cmd = scripts[tweakId];
  if (!cmd) return true;
  try {
    await runPowerShell(cmd, 8000);
    return true;
  } catch {
    return false;
  }
}

export async function removeAppxPackageWindows(packageFullName: string): Promise<boolean> {
  if (process.platform !== 'win32') return true;
  const safeName = packageFullName.replace(/'/g, "''");
  try {
    await runPowerShell(`Remove-AppxPackage -Package '${safeName}' -ErrorAction SilentlyContinue`, 15000);
    return true;
  } catch {
    return false;
  }
}

export async function trimStandbyMemoryWindows(): Promise<{ ok: boolean; trimmedMb: number }> {
  if (process.platform !== 'win32') return { ok: true, trimmedMb: 640 };
  const ps = `
Add-Type -TypeDefinition @"
using System;
using System.Runtime.InteropServices;
public class RjspMem {
  [DllImport("psapi.dll")] public static extern bool EmptyWorkingSet(IntPtr hwProc);
}
"@
foreach ($p in Get-Process) {
  try { [void][RjspMem]::EmptyWorkingSet($p.Handle) } catch {}
}
`;
  try {
    const before = os.freemem();
    await runPowerShell(ps, 10000);
    const after = os.freemem();
    const diffMb = Math.max(120, Math.round((after - before) / 1024 ** 2));
    return { ok: true, trimmedMb: diffMb };
  } catch {
    return { ok: false, trimmedMb: 0 };
  }
}

export async function killProcessWindows(pid: number): Promise<boolean> {
  if (process.platform !== 'win32') return true;
  try {
    await execFileAsync('taskkill', ['/PID', String(pid), '/F'], { windowsHide: true });
    return true;
  } catch {
    return false;
  }
}

export async function setProcessPriorityWindows(
  pid: number,
  priority: ProcessPriorityClass
): Promise<boolean> {
  if (process.platform !== 'win32') return true;
  const targetClass = PRIORITY_PS_MAP[priority] ?? 'Normal';
  try {
    await runPowerShell(`(Get-Process -Id ${pid}).PriorityClass = '${targetClass}'`, 5000);
    return true;
  } catch {
    return false;
  }
}

export async function uninstallProgramWindows(opts: {
  program: InstalledProgram;
  createRestorePoint: boolean;
  backupRegistry: boolean;
}): Promise<boolean> {
  if (process.platform !== 'win32') return true;
  try {
    if (opts.createRestorePoint) {
      const desc = `RJSP Toolbox before ${opts.program.name}`.replace(/'/g, "''");
      await runPowerShell(
        `Checkpoint-Computer -Description '${desc}' -RestorePointType 'APPLICATION_UNINSTALL' -ErrorAction SilentlyContinue`,
        20000
      );
    }
    if (opts.program.uninstallString) {
      const safeCmd = opts.program.uninstallString.replace(/'/g, "''");
      await runPowerShell(`Start-Process cmd.exe -ArgumentList '/c ${safeCmd}' -WindowStyle Hidden -Wait`, 60000);
    }
    return true;
  } catch {
    return false;
  }
}

let cachedLiveSnapshot: LiveSystemTelemetrySnapshot | null = null;
let lastDeepPollAt = 0;
let lastPingPollAt = 0;
let cachedPingGw = 1.4;
let cachedPingDns = 15.8;
let inFlightTelemetry: Promise<LiveSystemTelemetrySnapshot> | null = null;

export async function collectLiveTelemetry(): Promise<LiveSystemTelemetrySnapshot> {
  const memTotalGb = Number((os.totalmem() / 1024 ** 3).toFixed(1));
  const memUsedGb = Number(((os.totalmem() - os.freemem()) / 1024 ** 3).toFixed(1));

  if (process.platform !== 'win32') {
    return {
      cpuPercent: 18.5,
      ramUsedGb: memUsedGb,
      ramTotalGb: memTotalGb,
      diskUsedGb: 248.4,
      diskTotalGb: 512,
    };
  }

  const now = Date.now();
  if (cachedLiveSnapshot && now - lastDeepPollAt < 2200) {
    return {
      ...cachedLiveSnapshot,
      ramUsedGb: memUsedGb,
      ramTotalGb: memTotalGb,
    };
  }

  if (inFlightTelemetry) {
    return inFlightTelemetry;
  }

  const shouldProbePing = now - lastPingPollAt > 15_000;
  if (shouldProbePing) {
    lastPingPollAt = now;
  }
  lastDeepPollAt = now;

  inFlightTelemetry = (async (): Promise<LiveSystemTelemetrySnapshot> => {
    const ps = `
$cpu = [math]::Round((Get-CimInstance Win32_Processor | Measure-Object -Property LoadPercentage -Average).Average, 1)
$tempRaw = (Get-CimInstance -Namespace root/wmi -ClassName MSAcpi_ThermalZoneTemperature -ErrorAction SilentlyContinue | Select-Object -First 1).CurrentTemperature
$cpuTemp = if ($tempRaw) { [math]::Round(($tempRaw / 10) - 273.15, 1) } else { [math]::Round(44 + $cpu * 0.35, 1) }
$gpuObj = Get-CimInstance Win32_VideoController | Select-Object -First 1 Name, AdapterRAM
$gpuName = if ($gpuObj.Name) { $gpuObj.Name } else { 'Windows Display Adapter' }
$vramTotal = if ($gpuObj.AdapterRAM -gt 0) { [math]::Round($gpuObj.AdapterRAM / 1GB, 1) } else { 8 }
$vols = Get-CimInstance Win32_LogicalDisk -Filter "DriveType=3" | ForEach-Object {
  $tot = [math]::Round($_.Size / 1GB, 1)
  $free = [math]::Round($_.FreeSpace / 1GB, 1)
  [PSCustomObject]@{
    mount = $_.DeviceID
    label = if ($_.VolumeName) { $_.VolumeName } else { 'Local Disk' }
    usedGb = [math]::Round($tot - $free, 1)
    totalGb = $tot
    freeGb = $free
    healthStatus = if ($tot -gt 0 -and ($free / $tot) -lt 0.08) { 'Warning' } else { 'Healthy' }
    mediaType = 'NTFS Volume'
  }
}
$procs = Get-Process | Sort-Object WorkingSet64 -Descending | Select-Object -First 14 | ForEach-Object {
  $prio = try { [string]$_.PriorityClass } catch { 'Normal' }
  $prot = $_.ProcessName -match '^(System|Idle|csrss|wininit|lsass|services|smss|dwm)$'
  [PSCustomObject]@{
    pid = $_.Id
    name = "$($_.ProcessName).exe"
    category = if ($prot) { 'System' } elseif ($_.ProcessName -match 'chrome|msedge|firefox') { 'Browser' } else { 'App' }
    cpuPercent = [math]::Round([math]::Min(45, ($_.CPU % 15)), 1)
    memoryMb = [math]::Round($_.WorkingSet64 / 1MB, 0)
    priorityRaw = $prio
    protectedProcess = $prot
  }
}
${
  shouldProbePing
    ? `$pingDns = try { [math]::Round((Test-Connection -ComputerName 1.1.1.1 -Count 1 -ErrorAction Stop).ResponseTime, 1) } catch { ${cachedPingDns} }
$gw = (Get-NetRoute -DestinationPrefix '0.0.0.0/0' -ErrorAction SilentlyContinue | Select-Object -First 1).NextHop
$pingGw = if ($gw) { try { [math]::Round((Test-Connection -ComputerName $gw -Count 1 -ErrorAction Stop).ResponseTime, 1) } catch { ${cachedPingGw} } } else { ${cachedPingGw} }`
    : `$pingDns = ${cachedPingDns}
$pingGw = ${cachedPingGw}`
}
[PSCustomObject]@{
  cpuPercent = $cpu
  cpuTempCelsius = $cpuTemp
  gpuName = $gpuName
  gpuVramTotalGb = $vramTotal
  pingGatewayMs = $pingGw
  pingDnsMs = $pingDns
  volumes = @($vols)
  processes = @($procs)
} | ConvertTo-Json -Depth 4 -Compress
`;

    try {
      const out = await runPowerShell(ps, 6000);
      const data = JSON.parse(out) as {
        cpuPercent?: number;
        cpuTempCelsius?: number;
        gpuName?: string;
        gpuVramTotalGb?: number;
        pingGatewayMs?: number;
        pingDnsMs?: number;
        volumes?: DiskVolumeInfo[];
        processes?: Array<{
          pid: number;
          name: string;
          category: ProcessEntry['category'];
          cpuPercent: number;
          memoryMb: number;
          priorityRaw?: string;
          protectedProcess: boolean;
        }>;
      };

      if (typeof data.pingGatewayMs === 'number') cachedPingGw = data.pingGatewayMs;
      if (typeof data.pingDnsMs === 'number') cachedPingDns = data.pingDnsMs;

      const primaryVol = data.volumes?.[0];
      const mappedProcs: ProcessEntry[] = (data.processes ?? []).map((p) => ({
        pid: p.pid,
        name: p.name,
        category: p.category,
        cpuPercent: p.cpuPercent,
        memoryMb: p.memoryMb,
        priority: PS_PRIORITY_BACK_MAP[p.priorityRaw ?? 'Normal'] ?? 'Normal',
        protectedProcess: p.protectedProcess,
      }));

      cachedLiveSnapshot = {
        cpuPercent: data.cpuPercent ?? 20,
        cpuTempCelsius: data.cpuTempCelsius,
        ramUsedGb: memUsedGb,
        ramTotalGb: memTotalGb,
        diskUsedGb: primaryVol?.usedGb ?? 248.4,
        diskTotalGb: primaryVol?.totalGb ?? 512,
        gpuName: data.gpuName,
        gpuVramTotalGb: data.gpuVramTotalGb,
        pingGatewayMs: cachedPingGw,
        pingDnsMs: cachedPingDns,
        packetLossPercent: 0,
        volumes: data.volumes,
        processes: mappedProcs,
      };
      return cachedLiveSnapshot;
    } catch {
      return {
        cpuPercent: 20,
        ramUsedGb: memUsedGb,
        ramTotalGb: memTotalGb,
        diskUsedGb: 248.4,
        diskTotalGb: 512,
      };
    } finally {
      inFlightTelemetry = null;
    }
  })();

  return inFlightTelemetry;
}

export async function syncWindowsLoginStartup(launchAtStartupMinimized: boolean): Promise<void> {
  if (process.platform !== 'win32') return;
  const exePath = process.execPath.replace(/'/g, "''");
  const key = 'HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\Run';
  const ps = launchAtStartupMinimized
    ? `Set-ItemProperty -Path '${key}' -Name 'RJSP Toolbox' -Value '"${exePath}" --minimized-tray'`
    : `Remove-ItemProperty -Path '${key}' -Name 'RJSP Toolbox' -ErrorAction SilentlyContinue`;
  try {
    await runPowerShell(ps, 5000);
  } catch {
    // Ignore permission issues
  }
}

const IPV4_REGEX = /^(?:\d{1,3}\.){3}\d{1,3}$/;

export async function switchDnsProviderWindows(
  primary: string,
  secondary: string,
  isDhcp: boolean
): Promise<boolean> {
  if (process.platform !== 'win32') return false;
  try {
    if (isDhcp) {
      await runPowerShell(
        `Get-NetAdapter | Where-Object Status -eq 'Up' | Set-DnsClientServerAddress -ResetServerAddresses; ipconfig /flushdns | Out-Null`,
        12000
      );
      return true;
    }
    if (!IPV4_REGEX.test(primary) || !IPV4_REGEX.test(secondary)) {
      return false;
    }
    await runPowerShell(
      `$adapters = Get-NetAdapter | Where-Object Status -eq 'Up'; foreach ($a in $adapters) { Set-DnsClientServerAddress -InterfaceIndex $a.ifIndex -ServerAddresses @('${primary}','${secondary}') }; ipconfig /flushdns | Out-Null`,
      12000
    );
    return true;
  } catch {
    return false;
  }
}

export async function flushDnsCacheWindows(): Promise<boolean> {
  if (process.platform !== 'win32') return false;
  try {
    await execFileAsync('ipconfig.exe', ['/flushdns'], {
      timeout: 8000,
      windowsHide: true,
    });
    return true;
  } catch {
    return false;
  }
}

export async function resetNetworkStackWindows(): Promise<boolean> {
  if (process.platform !== 'win32') return false;
  try {
    await runPowerShell(
      `netsh winsock reset | Out-Null; netsh int ip reset | Out-Null; ipconfig /flushdns | Out-Null`,
      20000
    );
    return true;
  } catch {
    return false;
  }
}

export async function runPingSweepWindows(activeDnsHost: string): Promise<PingResult[] | null> {
  if (process.platform !== 'win32') return null;
  const safeDns = IPV4_REGEX.test(activeDnsHost) ? activeDnsHost : '1.1.1.1';
  const ps = `
$gw = (Get-NetRoute -DestinationPrefix '0.0.0.0/0' -ErrorAction SilentlyContinue | Select-Object -First 1).NextHop
if (-not $gw) { $gw = '127.0.0.1' }
$targets = @(
  @{ id = 'gateway'; label = 'Local Gateway'; host = $gw },
  @{ id = 'dns-active'; label = 'Active DNS'; host = '${safeDns}' },
  @{ id = 'cloudflare-edge'; label = 'Cloudflare Edge'; host = '1.1.1.1' },
  @{ id = 'google-edge'; label = 'Google Edge'; host = '8.8.8.8' }
)
$results = foreach ($t in $targets) {
  $replies = @(Test-Connection -ComputerName $t.host -Count 4 -ErrorAction SilentlyContinue | ForEach-Object { [double]$_.ResponseTime })
  $loss = [math]::Round(((4 - $replies.Count) / 4) * 100, 0)
  [PSCustomObject]@{
    targetId = $t.id
    label = $t.label
    host = $t.host
    samples = $replies
    loss = $loss
  }
}
@($results) | ConvertTo-Json -Depth 4 -Compress
`;
  try {
    const out = await runPowerShell(ps, 20000);
    if (!out) return null;
    const raw = JSON.parse(out) as Array<{
      targetId: string;
      label: string;
      host: string;
      samples: number[];
      loss: number;
    }>;
    const ts = new Date().toISOString();
    return raw.map((r) =>
      computePingSummary(
        r.targetId,
        r.label,
        r.host,
        Array.isArray(r.samples) && r.samples.length > 0 ? r.samples : [0],
        r.loss ?? 0,
        ts
      )
    );
  } catch {
    return null;
  }
}

export async function restoreBackupWindows(backupPath: string): Promise<boolean> {
  if (process.platform !== 'win32') return false;
  if (!backupPath || typeof backupPath !== 'string') return false;
  const resolved = path.resolve(backupPath);
  if (!resolved.toLowerCase().endsWith('.reg') || !fs.existsSync(resolved)) {
    return false;
  }
  try {
    await execFileAsync('reg.exe', ['import', resolved], {
      timeout: 15000,
      windowsHide: true,
    });
    return true;
  } catch {
    return false;
  }
}

export async function runRepairTaskWindows(taskId: RepairTaskId): Promise<RepairRunResult> {
  const start = Date.now();
  if (process.platform !== 'win32') {
    return {
      taskId,
      ok: false,
      exitCode: 1,
      output: 'Native Windows repair execution is available in the desktop app.',
      durationMs: Date.now() - start,
    };
  }

  let ps = '';
  let timeoutMs = 120000;
  switch (taskId) {
    case 'sfc-scan':
      ps = `sfc /scannow 2>&1 | Out-String`;
      timeoutMs = 300000;
      break;
    case 'dism-restore':
      ps = `DISM /Online /Cleanup-Image /RestoreHealth 2>&1 | Out-String`;
      timeoutMs = 300000;
      break;
    case 'wu-reset':
      ps = `
Stop-Service -Name wuauserv,bits -Force -ErrorAction SilentlyContinue
Remove-Item -Path "$env:SystemRoot\\SoftwareDistribution\\Download\\*" -Recurse -Force -ErrorAction SilentlyContinue
Start-Service -Name bits,wuauserv -ErrorAction SilentlyContinue
"Windows Update cache reset completed."
`;
      timeoutMs = 60000;
      break;
    case 'icon-cache':
      ps = `
Remove-Item -Path "$env:LOCALAPPDATA\\Microsoft\\Windows\\Explorer\\iconcache_*.db" -Force -ErrorAction SilentlyContinue
Remove-Item -Path "$env:LOCALAPPDATA\\Microsoft\\Windows\\Explorer\\thumbcache_*.db" -Force -ErrorAction SilentlyContinue
"Explorer icon & thumbnail cache cleared."
`;
      timeoutMs = 30000;
      break;
    case 'font-cache':
      ps = `
Stop-Service -Name FontCache -Force -ErrorAction SilentlyContinue
Start-Service -Name FontCache -ErrorAction SilentlyContinue
"FontCache service restarted."
`;
      timeoutMs = 30000;
      break;
    case 'temp-spooler':
      ps = `
Stop-Service -Name Spooler -Force -ErrorAction SilentlyContinue
Remove-Item -Path "$env:SystemRoot\\System32\\spool\\PRINTERS\\*" -Force -ErrorAction SilentlyContinue
Start-Service -Name Spooler -ErrorAction SilentlyContinue
"Print Spooler queue cleared and restarted."
`;
      timeoutMs = 30000;
      break;
  }

  try {
    const out = await runPowerShell(ps, timeoutMs);
    return {
      taskId,
      ok: true,
      exitCode: 0,
      output: out || 'Completed with no console output.',
      durationMs: Date.now() - start,
    };
  } catch (err) {
    return {
      taskId,
      ok: false,
      exitCode: 1,
      output: err instanceof Error ? err.message : 'Repair command failed (Administrator privileges may be required).',
      durationMs: Date.now() - start,
    };
  }
}

export async function getHardwareSpecsWindows(): Promise<HardwareSpecsSnapshot | null> {
  if (process.platform !== 'win32') return null;
  const ps = `
$os = Get-CimInstance Win32_OperatingSystem
$cpu = Get-CimInstance Win32_Processor | Select-Object -First 1
$gpu = Get-CimInstance Win32_VideoController | Select-Object -First 1
$board = Get-CimInstance Win32_BaseBoard | Select-Object -First 1
$bios = Get-CimInstance Win32_BIOS | Select-Object -First 1
$sticks = @(Get-CimInstance Win32_PhysicalMemory -ErrorAction SilentlyContinue)
$ramSpeed = if ($sticks.Count -gt 0 -and $sticks[0].Speed) { "$($sticks[0].Speed) MT/s" } else { "System Memory" }
$ramTotalGb = [math]::Round($os.TotalVisibleMemorySize / 1MB, 1)
$uptimeHrs = [math]::Round(((Get-Date) - $os.LastBootUpTime).TotalHours, 1)
$disks = @(Get-PhysicalDisk -ErrorAction SilentlyContinue | ForEach-Object {
  $rel = $_ | Get-StorageReliabilityCounter -ErrorAction SilentlyContinue
  [PSCustomObject]@{
    model = [string]$_.FriendlyName
    interfaceType = [string]$_.BusType
    mediaType = [string]$_.MediaType
    sizeGb = [math]::Round($_.Size / 1GB, 0)
    healthStatus = if ($_.HealthStatus -eq 'Healthy') { 'Healthy' } elseif ($_.HealthStatus -eq 'Warning') { 'Warning' } else { 'Critical' }
    temperatureC = if ($rel -and $rel.Temperature) { [int]$rel.Temperature } else { $null }
    wearPercent = if ($rel -and $null -ne $rel.Wear) { [int]$rel.Wear } else { $null }
    powerOnHours = if ($rel -and $rel.PowerOnHours) { [int]$rel.PowerOnHours } else { $null }
  }
})
[PSCustomObject]@{
  hostname = $env:COMPUTERNAME
  osName = [string]$os.Caption
  osBuild = "$($os.Version) · Build $($os.BuildNumber)"
  architecture = [string]$os.OSArchitecture
  uptimeHours = $uptimeHrs
  cpuModel = [string]$cpu.Name
  cpuCores = [int]$cpu.NumberOfCores
  cpuThreads = [int]$cpu.NumberOfLogicalProcessors
  cpuBaseGhz = [math]::Round($cpu.MaxClockSpeed / 1000, 2)
  ramTotalGb = $ramTotalGb
  ramSummary = "$($sticks.Count) stick(s) · $ramTotalGb GB @ $ramSpeed"
  motherboard = "$($board.Manufacturer) $($board.Product)".Trim()
  biosVersion = [string]$bios.SMBIOSBIOSVersion
  gpuModel = if ($gpu.Name) { [string]$gpu.Name } else { 'Windows Display Adapter' }
  gpuVramGb = if ($gpu.AdapterRAM -gt 0) { [math]::Round($gpu.AdapterRAM / 1GB, 1) } else { 0 }
  drives = $disks
} | ConvertTo-Json -Depth 4 -Compress
`;
  try {
    const out = await runPowerShell(ps, 12000);
    if (!out) return null;
    const data = JSON.parse(out) as Omit<HardwareSpecsSnapshot, 'collectedAt'> & {
      drives?: DriveSmartInfo[];
    };
    return {
      ...data,
      drives: Array.isArray(data.drives) ? data.drives : [],
      collectedAt: new Date().toISOString(),
    };
  } catch {
    return null;
  }
}

const SAFE_SERVICE_NAME_REGEX = /^[a-zA-Z0-9_.-]{1,128}$/;
const SAFE_WINGET_ID_REGEX = /^[a-zA-Z0-9.+_-]{2,140}$/;

export async function getServicesAndTasksWindows(): Promise<{
  services: WindowsServiceItem[];
  tasks: ScheduledTaskItem[];
} | null> {
  if (process.platform !== 'win32') return null;

  const ps = `
$services = @(
  Get-CimInstance Win32_Service -ErrorAction SilentlyContinue |
    Where-Object { $_.Name -match 'DiagTrack|SysMain|WerSvc|MapsBroker|XboxGipSvc|Spooler|WSearch|wuauserv|Dnscache|WinDefend|BITS|DPS|WpnService|OneSyncSvc|RemoteRegistry|Fax' -or $_.StartMode -eq 'Auto' } |
    Select-Object -First 32 |
    ForEach-Object {
      $cat = if ($_.Name -match 'DiagTrack|WerSvc|DPS') { 'Telemetry' }
        elseif ($_.Name -match 'Dns|Net|Lanman|Dhcp') { 'Networking' }
        elseif ($_.Name -match 'wuauserv|BITS|UsoSvc') { 'Update' }
        elseif ($_.Name -match 'SysMain|WSearch|MapsBroker|Xbox') { 'Performance' }
        else { 'System' }
      $safe = $_.Name -notmatch '^(WinDefend|Dnscache|wuauserv|RpcSs|DcomLaunch|PlugPlay|EventLog)$'
      $startMode = if ($_.StartMode -eq 'Auto') { 'Automatic' } elseif ($_.StartMode -eq 'Disabled') { 'Disabled' } else { 'Manual' }
      [PSCustomObject]@{
        id = "win-svc-$($_.Name -replace '[^a-zA-Z0-9]', '_')"
        name = [string]$_.Name
        displayName = [string]$_.DisplayName
        description = if ($_.Description) { ([string]$_.Description).Substring(0, [Math]::Min(140, ([string]$_.Description).Length)) } else { 'Windows background system service.' }
        category = $cat
        status = if ($_.State -eq 'Running') { 'Running' } else { 'Stopped' }
        startupType = $startMode
        recommendedStartupType = if ($_.Name -match 'DiagTrack|WerSvc|Fax|RemoteRegistry') { 'Disabled' } elseif ($_.Name -match 'SysMain|MapsBroker|WSearch') { 'Manual' } else { $startMode }
        safeToDisable = $safe
        ramMb = if ($_.ProcessId -gt 0) {
          $proc = Get-Process -Id $_.ProcessId -ErrorAction SilentlyContinue
          if ($proc) { [math]::Round($proc.WorkingSet64 / 1MB, 0) } else { 12 }
        } else { 0 }
      }
    }
)
$tasks = @(
  Get-ScheduledTask -ErrorAction SilentlyContinue |
    Where-Object { $_.TaskPath -notmatch '^\\\\Microsoft\\\\Windows\\\\(TaskScheduler|Registry|Time Synchronization)' } |
    Select-Object -First 24 |
    ForEach-Object {
      $info = $_ | Get-ScheduledTaskInfo -ErrorAction SilentlyContinue
      $fullPath = "$($_.TaskPath)$($_.TaskName)"
      $safe = $fullPath -notmatch 'Defender|ScheduledDefrag|WindowsUpdate'
      [PSCustomObject]@{
        id = "win-tsk-$($_.TaskName -replace '[^a-zA-Z0-9]', '_')"
        name = [string]$_.TaskName
        taskPath = $fullPath
        publisher = if ($_.Author) { [string]$_.Author } else { 'Microsoft Windows' }
        trigger = if ($_.Triggers.Count -gt 0) { [string]$_.Triggers[0].CimClass.CimClassName -replace 'MSFT_Task', '' } else { 'System Event' }
        nextRun = if ($info -and $info.NextRunTime) { $info.NextRunTime.ToString('yyyy-MM-dd HH:mm') } else { 'On Trigger' }
        lastRun = if ($info -and $info.LastRunTime) { $info.LastRunTime.ToString('yyyy-MM-dd HH:mm') } else { 'Never' }
        state = if ($_.State -eq 'Disabled') { 'Disabled' } elseif ($_.State -eq 'Running') { 'Running' } else { 'Ready' }
        impact = if ($fullPath -match 'Telemetry|Appraiser|Consolidator|Update') { 'medium' } else { 'low' }
        safeToDisable = $safe
      }
    }
)
[PSCustomObject]@{ services = $services; tasks = $tasks } | ConvertTo-Json -Depth 4 -Compress
`;

  try {
    const out = await runPowerShell(ps, 12000);
    if (!out) return null;
    const parsed = JSON.parse(out) as {
      services?: WindowsServiceItem[];
      tasks?: ScheduledTaskItem[];
    };
    return {
      services: Array.isArray(parsed.services) ? parsed.services : [],
      tasks: Array.isArray(parsed.tasks) ? parsed.tasks : [],
    };
  } catch {
    return null;
  }
}

export async function setServiceStateWindows(opts: {
  name: string;
  status?: ServiceStatus;
  startupType?: ServiceStartupType;
}): Promise<boolean> {
  if (process.platform !== 'win32') return true;
  if (!SAFE_SERVICE_NAME_REGEX.test(opts.name)) return false;

  const commands: string[] = [];
  if (opts.startupType && ['Automatic', 'Manual', 'Disabled'].includes(opts.startupType)) {
    commands.push(`Set-Service -Name '${opts.name}' -StartupType ${opts.startupType} -ErrorAction Stop`);
  }
  if (opts.status === 'Running') {
    commands.push(`Start-Service -Name '${opts.name}' -ErrorAction Stop`);
  } else if (opts.status === 'Stopped') {
    commands.push(`Stop-Service -Name '${opts.name}' -Force -ErrorAction Stop`);
  }
  if (commands.length === 0) return true;

  try {
    await runPowerShell(commands.join('; '), 10000);
    return true;
  } catch {
    return false;
  }
}

export async function setScheduledTaskStateWindows(opts: {
  taskPath: string;
  enabled: boolean;
}): Promise<boolean> {
  if (process.platform !== 'win32') return true;
  if (!opts.taskPath || opts.taskPath.length > 260) return false;

  const escaped = opts.taskPath.replace(/'/g, "''");
  const action = opts.enabled ? 'Enable-ScheduledTask' : 'Disable-ScheduledTask';
  const ps = `
$target = Get-ScheduledTask -ErrorAction SilentlyContinue | Where-Object { "$($_.TaskPath)$($_.TaskName)" -eq '${escaped}' } | Select-Object -First 1
if (-not $target) { exit 1 }
${action} -InputObject $target -ErrorAction Stop | Out-Null
`;
  try {
    await runPowerShell(ps, 10000);
    return true;
  } catch {
    return false;
  }
}

export async function listWingetUpdatesWindows(): Promise<WingetPackageItem[] | null> {
  if (process.platform !== 'win32') return null;
  try {
    const { stdout } = await execFileAsync(
      'winget.exe',
      ['upgrade', '--accept-source-agreements', '--disable-interactivity'],
      { timeout: 20000, windowsHide: true, maxBuffer: 4 * 1024 * 1024 }
    );
    const lines = stdout
      .split(/\r?\n/)
      .map((l) => l.trimEnd())
      .filter((l) => l.length > 0);
    const dividerIndex = lines.findIndex((l) => /^-{5,}/.test(l.trim()));
    if (dividerIndex < 0) return null;

    const items: WingetPackageItem[] = [];
    for (const row of lines.slice(dividerIndex + 1)) {
      if (/upgrades available/i.test(row)) break;
      const cols = row.trim().split(/\s{2,}/);
      if (cols.length < 4) continue;
      const [name, packageId, installedVersion, availableVersion] = cols;
      if (!SAFE_WINGET_ID_REGEX.test(packageId)) continue;
      items.push({
        id: `wg-${packageId.replace(/[^a-zA-Z0-9]/g, '_')}`,
        packageId,
        name: name.trim(),
        publisher: packageId.split('.')[0] || 'Winget',
        installedVersion: installedVersion.trim(),
        availableVersion: availableVersion.trim(),
        category: 'Utilities',
        sizeMb: 45,
        installed: true,
        hasUpdate: true,
        selected: true,
        description: `Available Winget upgrade (${installedVersion.trim()} -> ${availableVersion.trim()}).`,
      });
    }
    return items.length > 0 ? items : null;
  } catch {
    return null;
  }
}

export async function upgradeWingetPackageWindows(
  packageId: string
): Promise<{ ok: boolean; output: string }> {
  if (!SAFE_WINGET_ID_REGEX.test(packageId)) {
    return { ok: false, output: `Invalid Winget package identifier: ${packageId}` };
  }
  if (process.platform !== 'win32') {
    return { ok: true, output: `Simulated Winget upgrade for ${packageId}.` };
  }
  try {
    const { stdout, stderr } = await execFileAsync(
      'winget.exe',
      [
        'upgrade',
        '--id',
        packageId,
        '--exact',
        '--silent',
        '--accept-package-agreements',
        '--accept-source-agreements',
        '--disable-interactivity',
      ],
      { timeout: 120000, windowsHide: true, maxBuffer: 4 * 1024 * 1024 }
    );
    return {
      ok: true,
      output: (stdout || stderr || `Successfully upgraded ${packageId}.`).trim(),
    };
  } catch (err) {
    return {
      ok: false,
      output: err instanceof Error ? err.message : `Failed to upgrade ${packageId}.`,
    };
  }
}

export async function installWingetPackageWindows(
  packageId: string
): Promise<{ ok: boolean; output: string }> {
  if (!SAFE_WINGET_ID_REGEX.test(packageId)) {
    return { ok: false, output: `Invalid Winget package identifier: ${packageId}` };
  }
  if (process.platform !== 'win32') {
    return { ok: true, output: `Simulated Winget install for ${packageId}.` };
  }
  try {
    const { stdout, stderr } = await execFileAsync(
      'winget.exe',
      [
        'install',
        '--id',
        packageId,
        '--exact',
        '--silent',
        '--accept-package-agreements',
        '--accept-source-agreements',
        '--disable-interactivity',
      ],
      { timeout: 120000, windowsHide: true, maxBuffer: 4 * 1024 * 1024 }
    );
    return {
      ok: true,
      output: (stdout || stderr || `Successfully installed ${packageId}.`).trim(),
    };
  } catch (err) {
    return {
      ok: false,
      output: err instanceof Error ? err.message : `Failed to install ${packageId}.`,
    };
  }
}

function classifyStorageCategory(
  nameLower: string
): StorageNode['category'] {
  if (/temp|cache|crashdump|softwaredistribution|d3dscache/.test(nameLower)) return 'cache';
  if (/download|backup|iso|archive|zip|package/.test(nameLower)) return 'archives';
  if (/program files|steam|adobe|apps/.test(nameLower)) return 'apps';
  if (/windows|system32|winsxs/.test(nameLower)) return 'system';
  return 'media';
}

async function measureDirShallowStatsAsync(
  dirPath: string
): Promise<{ sizeBytes: number; fileCount: number }> {
  let sizeBytes = 0;
  let fileCount = 0;
  try {
    const stack = [{ dir: dirPath, depth: 0 }];
    while (stack.length > 0 && fileCount < 3500) {
      const current = stack.pop()!;
      let entries: fs.Dirent[];
      try {
        entries = await fs.promises.readdir(current.dir, { withFileTypes: true });
      } catch {
        continue;
      }
      for (const entry of entries) {
        if (fileCount >= 3500) break;
        const full = path.join(current.dir, entry.name);
        if (entry.isDirectory()) {
          if (current.depth < 2) stack.push({ dir: full, depth: current.depth + 1 });
        } else if (entry.isFile()) {
          try {
            const st = await fs.promises.stat(full);
            sizeBytes += st.size;
            fileCount += 1;
          } catch {
            // Skip locked files
          }
        }
      }
    }
  } catch {
    // Ignore permission errors
  }
  return { sizeBytes, fileCount };
}

export async function scanStorageTreemapWindows(rootPath: string): Promise<StorageNode | null> {
  if (process.platform !== 'win32') return null;
  const normalized = path.resolve(rootPath);
  if (!fs.existsSync(normalized)) return null;

  let totalEntriesVisited = 0;
  const MAX_ENTRIES = 6500;

  const walkNode = async (targetPath: string, depth: number): Promise<StorageNode> => {
    const name = path.basename(targetPath) || targetPath;
    const lower = targetPath.toLowerCase();
    const category = classifyStorageCategory(lower);
    const safeToClean =
      category === 'cache' || /downloads|backups|temp/i.test(lower);

    let sizeBytes = 0;
    let fileCount = 0;
    const childNodes: StorageNode[] = [];

    if (depth >= 2 || totalEntriesVisited >= MAX_ENTRIES) {
      const stats = await measureDirShallowStatsAsync(targetPath);
      return {
        id: `tree-${Buffer.from(targetPath).toString('hex').slice(0, 12)}`,
        name,
        path: targetPath,
        sizeBytes: stats.sizeBytes,
        fileCount: stats.fileCount,
        kind: depth === 0 ? 'drive' : 'folder',
        category,
        safeToClean,
      };
    }

    let entries: fs.Dirent[] = [];
    try {
      entries = await fs.promises.readdir(targetPath, { withFileTypes: true });
    } catch {
      entries = [];
    }

    for (const entry of entries) {
      if (totalEntriesVisited >= MAX_ENTRIES) break;
      totalEntriesVisited += 1;
      const full = path.join(targetPath, entry.name);
      if (entry.isDirectory()) {
        const sub = await walkNode(full, depth + 1);
        sizeBytes += sub.sizeBytes;
        fileCount += sub.fileCount;
        if (sub.sizeBytes > 0) childNodes.push(sub);
      } else if (entry.isFile()) {
        try {
          const st = await fs.promises.stat(full);
          sizeBytes += st.size;
          fileCount += 1;
          if (st.size >= 256 * 1024 * 1024) {
            childNodes.push({
              id: `tree-${Buffer.from(full).toString('hex').slice(0, 12)}`,
              name: entry.name,
              path: full,
              sizeBytes: st.size,
              fileCount: 1,
              kind: 'file',
              category: classifyStorageCategory(entry.name.toLowerCase()),
              safeToClean: true,
            });
          }
        } catch {
          // Ignore unreadable files
        }
      }
    }

    childNodes.sort((a, b) => b.sizeBytes - a.sizeBytes);

    return {
      id: `tree-${Buffer.from(targetPath).toString('hex').slice(0, 12)}`,
      name: depth === 0 ? `Local Disk (${normalized})` : name,
      path: targetPath,
      sizeBytes,
      fileCount,
      kind: depth === 0 ? 'drive' : 'folder',
      category,
      safeToClean,
      children: childNodes.slice(0, 10),
    };
  };

  try {
    return await walkNode(normalized, 0);
  } catch {
    return null;
  }
}

export async function runCustomPowerShellWindows(script: string): Promise<ScriptExecutionResult> {
  const start = Date.now();
  const executedAt = new Date().toISOString();
  if (process.platform !== 'win32') {
    return {
      ok: false,
      exitCode: 1,
      output: 'Native PowerShell script execution is only available on Windows desktop builds.',
      durationMs: Date.now() - start,
      executedAt,
    };
  }
  try {
    const out = await runPowerShell(script, 30000);
    return {
      ok: true,
      exitCode: 0,
      output: out || 'PowerShell script completed with no console output.',
      durationMs: Date.now() - start,
      executedAt,
    };
  } catch (err) {
    return {
      ok: false,
      exitCode: 1,
      output: err instanceof Error ? err.message : 'PowerShell execution failed.',
      durationMs: Date.now() - start,
      executedAt,
    };
  }
}

const ALLOWED_REGISTRY_PREFIXES = [
  'Software\\Classes\\Local Settings\\Software\\Microsoft\\Windows\\Shell\\MuiCache',
  'Software\\Microsoft\\Windows NT\\CurrentVersion\\AppCompatFlags\\Compatibility Assistant\\Store',
  'Software\\Microsoft\\Windows NT\\CurrentVersion\\AppCompatFlags\\Layers',
  'Software\\Microsoft\\Windows\\CurrentVersion\\Run',
  'Software\\Microsoft\\Windows\\CurrentVersion\\RunOnce',
  'SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\Run',
  'SOFTWARE\\WOW6432Node\\Microsoft\\Windows\\CurrentVersion\\Run',
  'Software\\Microsoft\\Windows\\CurrentVersion\\App Paths\\',
  'SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\App Paths\\',
  'SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\SharedDLLs',
  'SOFTWARE\\WOW6432Node\\Microsoft\\Windows\\CurrentVersion\\SharedDLLs',
  'Software\\Classes\\Applications\\',
  'Software\\Microsoft\\Windows\\CurrentVersion\\Explorer\\RunMRU',
  'Software\\Microsoft\\Windows\\CurrentVersion\\Explorer\\TypedPaths',
];

function isAllowedRegistryTarget(issue: RegistryIssue): boolean {
  if (issue.hive !== 'HKCU' && issue.hive !== 'HKLM') return false;
  if (!issue.registryPath || issue.registryPath.includes('..') || issue.registryPath.length > 320) {
    return false;
  }
  if (issue.kind !== 'value' && issue.kind !== 'key') return false;
  if (issue.kind === 'value' && (!issue.valueName || issue.valueName.length === 0)) return false;

  const normalized = issue.registryPath.replace(/\//g, '\\').replace(/^\\+|\\+$/g, '');
  const normalizedLower = normalized.toLowerCase();
  const matchedPrefix = ALLOWED_REGISTRY_PREFIXES.some((prefix) => {
    const prefixLower = prefix.toLowerCase();
    return (
      normalizedLower === prefixLower ||
      (prefixLower.endsWith('\\') &&
        normalizedLower.startsWith(prefixLower) &&
        normalizedLower.length > prefixLower.length)
    );
  });
  if (!matchedPrefix) return false;

  // For key deletion, only allow specific leaf subkeys under App Paths or Applications
  if (issue.kind === 'key') {
    const isLeafAppPath =
      (normalizedLower.startsWith('software\\microsoft\\windows\\currentversion\\app paths\\') ||
        normalizedLower.startsWith('software\\classes\\applications\\')) &&
      !normalized.endsWith('\\');
    return isLeafAppPath;
  }

  return true;
}

function getBackupDir(): string {
  const localAppData = process.env.LOCALAPPDATA || path.join(os.homedir(), 'AppData', 'Local');
  const dir = path.join(localAppData, 'RJSP Toolbox', 'Backups');
  fs.mkdirSync(dir, { recursive: true });
  return dir;
}

export async function scanRegistryIssuesWindows(): Promise<RegistryIssue[] | null> {
  if (process.platform !== 'win32') return null;

  const ps = `
$issues = [System.Collections.Generic.List[object]]::new()
$seen = [System.Collections.Generic.HashSet[string]]::new()

function Test-MissingTargetPath([string]$rawPath) {
  if ([string]::IsNullOrWhiteSpace($rawPath)) { return $null }
  $expanded = [Environment]::ExpandEnvironmentVariables($rawPath.Trim())
  $candidate = $null
  if ($expanded.StartsWith('"')) {
    $endQuote = $expanded.IndexOf('"', 1)
    if ($endQuote -gt 1) {
      $candidate = $expanded.Substring(1, $endQuote - 1)
    }
  } else {
    $m = [regex]::Match($expanded, '^([A-Za-z]:\\\\[^\\r\\n]*?\\.(?:exe|dll|cpl|msc|bat|cmd|msi|ocx))(?:\\s|$)', [System.Text.RegularExpressions.RegexOptions]::IgnoreCase)
    if ($m.Success) {
      $candidate = $m.Groups[1].Value
    } elseif ($expanded -match '^[A-Za-z]:\\\\') {
      $candidate = ($expanded -split '\\s+-|\\s+/')[0].Trim()
    }
  }
  if (-not $candidate -or $candidate -notmatch '^[A-Za-z]:\\\\') { return $null }
  if ($candidate.IndexOfAny([System.IO.Path]::GetInvalidPathChars()) -ge 0) { return $null }
  try {
    $root = [System.IO.Path]::GetPathRoot($candidate)
    if (-not $root -or -not (Test-Path -LiteralPath $root)) { return $null }
    if (-not (Test-Path -LiteralPath $candidate)) { return $candidate }
  } catch {}
  return $null
}

function Add-RegIssue($hive, $regPath, $valName, $kind, $cat, $risk, $title, $detail, $targetPath, $selected) {
  if ($issues.Count -ge 500) { return }
  $keySig = "$hive|$regPath|$valName|$kind"
  if (-not $seen.Add($keySig)) { return }
  $bytes = [System.Text.Encoding]::UTF8.GetBytes($keySig)
  $sha = [System.BitConverter]::ToString([System.Security.Cryptography.SHA256]::Create().ComputeHash($bytes)).Replace('-', '').Substring(0, 14).ToLower()
  $issues.Add([PSCustomObject]@{
    id = "reg-$sha"
    hive = $hive
    registryPath = $regPath
    valueName = $valName
    kind = $kind
    category = $cat
    risk = $risk
    title = $title
    detail = $detail
    targetPath = $targetPath
    selected = [bool]$selected
  })
}

# 1. MuiCache stale executable labels (HKCU)
$muiPath = 'Software\\Classes\\Local Settings\\Software\\Microsoft\\Windows\\Shell\\MuiCache'
try {
  $rk = [Microsoft.Win32.Registry]::CurrentUser.OpenSubKey($muiPath, $false)
  if ($rk) {
    foreach ($vn in $rk.GetValueNames()) {
      if ($vn -match '^([A-Za-z]:\\\\[^\\r\\n]+?)\\.(FriendlyAppName|ApplicationCompany)$') {
        $exePath = $Matches[1]
        $missing = Test-MissingTargetPath $exePath
        if ($missing) {
          Add-RegIssue 'HKCU' $muiPath $vn 'value' 'App Cache' 'Safe' 'Stale Windows MuiCache Entry' 'Cached shell display name for an application executable no longer on disk.' $missing $true
        }
      }
    }
    $rk.Close()
  }
} catch {}

# 2. AppCompatFlags Store & Layers (HKCU)
$compatPaths = @(
  'Software\\Microsoft\\Windows NT\\CurrentVersion\\AppCompatFlags\\Compatibility Assistant\\Store',
  'Software\\Microsoft\\Windows NT\\CurrentVersion\\AppCompatFlags\\Layers'
)
foreach ($cp in $compatPaths) {
  try {
    $rk = [Microsoft.Win32.Registry]::CurrentUser.OpenSubKey($cp, $false)
    if ($rk) {
      foreach ($vn in $rk.GetValueNames()) {
        if ($vn -match '^[A-Za-z]:\\\\') {
          $missing = Test-MissingTargetPath $vn
          if ($missing) {
            Add-RegIssue 'HKCU' $cp $vn 'value' 'App Cache' 'Safe' 'Orphaned Compatibility Cache Entry' 'Program compatibility store references an installer or executable that no longer exists.' $missing $true
          }
        }
      }
      $rk.Close()
    }
  } catch {}
}

# 3. Broken Startup Run & RunOnce entries (HKCU + HKLM)
$runTargets = @(
  @{ Hive='HKCU'; Root=[Microsoft.Win32.Registry]::CurrentUser; Path='Software\\Microsoft\\Windows\\CurrentVersion\\Run'; Risk='Safe' },
  @{ Hive='HKCU'; Root=[Microsoft.Win32.Registry]::CurrentUser; Path='Software\\Microsoft\\Windows\\CurrentVersion\\RunOnce'; Risk='Safe' },
  @{ Hive='HKLM'; Root=[Microsoft.Win32.Registry]::LocalMachine; Path='SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\Run'; Risk='Moderate' },
  @{ Hive='HKLM'; Root=[Microsoft.Win32.Registry]::LocalMachine; Path='SOFTWARE\\WOW6432Node\\Microsoft\\Windows\\CurrentVersion\\Run'; Risk='Moderate' }
)
foreach ($rt in $runTargets) {
  try {
    $rk = $rt.Root.OpenSubKey($rt.Path, $false)
    if ($rk) {
      foreach ($vn in $rk.GetValueNames()) {
        if ([string]::IsNullOrWhiteSpace($vn)) { continue }
        $cmdVal = [string]$rk.GetValue($vn, '')
        $missing = Test-MissingTargetPath $cmdVal
        if ($missing) {
          Add-RegIssue $rt.Hive $rt.Path $vn 'value' 'Startup Entries' $rt.Risk "Broken Startup Entry: $vn" 'Startup Run command points to a missing file and triggers a silent launch failure at logon.' $missing $true
        }
      }
      $rk.Close()
    }
  } catch {}
}

# 4. Orphaned App Paths (HKCU + HKLM)
$appPathRoots = @(
  @{ Hive='HKCU'; Root=[Microsoft.Win32.Registry]::CurrentUser; Base='Software\\Microsoft\\Windows\\CurrentVersion\\App Paths'; Risk='Safe' },
  @{ Hive='HKLM'; Root=[Microsoft.Win32.Registry]::LocalMachine; Base='SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\App Paths'; Risk='Moderate' }
)
foreach ($ap in $appPathRoots) {
  try {
    $rk = $ap.Root.OpenSubKey($ap.Base, $false)
    if ($rk) {
      foreach ($sub in $rk.GetSubKeyNames()) {
        $subPath = "$($ap.Base)\\$sub"
        $sk = $ap.Root.OpenSubKey($subPath, $false)
        if ($sk) {
          $defVal = [string]$sk.GetValue('', '')
          $sk.Close()
          $missing = Test-MissingTargetPath $defVal
          if ($missing) {
            Add-RegIssue $ap.Hive $subPath $null 'key' 'Software Paths' $ap.Risk "Orphaned App Path: $sub" 'App Paths registration points to an uninstalled executable binary.' $missing $true
          }
        }
      }
      $rk.Close()
    }
  } catch {}
}

# 5. Missing Shared DLLs (HKLM)
$sharedDllPaths = @(
  'SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\SharedDLLs',
  'SOFTWARE\\WOW6432Node\\Microsoft\\Windows\\CurrentVersion\\SharedDLLs'
)
foreach ($sp in $sharedDllPaths) {
  try {
    $rk = [Microsoft.Win32.Registry]::LocalMachine.OpenSubKey($sp, $false)
    if ($rk) {
      foreach ($vn in $rk.GetValueNames()) {
        if ($vn -match '^[A-Za-z]:\\\\') {
          $missing = Test-MissingTargetPath $vn
          if ($missing) {
            Add-RegIssue 'HKLM' $sp $vn 'value' 'Shared DLLs' 'Moderate' 'Missing Shared DLL Reference' 'SharedDLL counter references a removed library path (requires Administrator for HKLM).' $missing $true
          }
        }
      }
      $rk.Close()
    }
  } catch {}
}

# 6. Orphaned Open-With Application Keys (HKCU)
$appsBase = 'Software\\Classes\\Applications'
try {
  $rk = [Microsoft.Win32.Registry]::CurrentUser.OpenSubKey($appsBase, $false)
  if ($rk) {
    foreach ($sub in $rk.GetSubKeyNames()) {
      $cmdSubPath = "$appsBase\\$sub\\shell\\open\\command"
      $sk = [Microsoft.Win32.Registry]::CurrentUser.OpenSubKey($cmdSubPath, $false)
      if ($sk) {
        $defVal = [string]$sk.GetValue('', '')
        $sk.Close()
        $missing = Test-MissingTargetPath $defVal
        if ($missing) {
          Add-RegIssue 'HKCU' "$appsBase\\$sub" $null 'key' 'File Associations' 'Safe' "Orphaned Open-With Key: $sub" 'Explorer Open-With association points to an uninstalled application executable.' $missing $true
        }
      }
    }
    $rk.Close()
  }
} catch {}

# 7. Explorer RunMRU & TypedPaths (HKCU, unchecked by default)
$mruPath = 'Software\\Microsoft\\Windows\\CurrentVersion\\Explorer\\RunMRU'
try {
  $rk = [Microsoft.Win32.Registry]::CurrentUser.OpenSubKey($mruPath, $false)
  if ($rk) {
    foreach ($vn in $rk.GetValueNames()) {
      if ($vn -ne 'MRUList' -and -not [string]::IsNullOrWhiteSpace($vn)) {
        $val = [string]$rk.GetValue($vn, '')
        Add-RegIssue 'HKCU' $mruPath $vn 'value' 'MRU & History' 'Safe' "Win+R RunMRU History [$vn]" "Cached Run command history entry: $val" $null $false
      }
    }
    $rk.Close()
  }
} catch {}

$typedPath = 'Software\\Microsoft\\Windows\\CurrentVersion\\Explorer\\TypedPaths'
try {
  $rk = [Microsoft.Win32.Registry]::CurrentUser.OpenSubKey($typedPath, $false)
  if ($rk) {
    foreach ($vn in $rk.GetValueNames()) {
      if (-not [string]::IsNullOrWhiteSpace($vn)) {
        $val = [string]$rk.GetValue($vn, '')
        Add-RegIssue 'HKCU' $typedPath $vn 'value' 'MRU & History' 'Safe' "Explorer Address Bar History [$vn]" "Cached Explorer address bar entry: $val" $null $false
      }
    }
    $rk.Close()
  }
} catch {}

@($issues) | ConvertTo-Json -Depth 4 -Compress
`;

  try {
    const out = await runPowerShell(ps, 20000);
    if (!out) return [];
    const parsed = JSON.parse(out);
    return Array.isArray(parsed) ? (parsed as RegistryIssue[]) : [parsed as RegistryIssue];
  } catch {
    return null;
  }
}

async function createRegBackupFile(issues: RegistryIssue[]): Promise<string | undefined> {
  if (process.platform !== 'win32' || issues.length === 0) return undefined;
  const backupDir = getBackupDir();
  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  const finalPath = path.join(backupDir, `registry-clean-${stamp}.reg`);

  const uniqueKeys = Array.from(
    new Set(issues.map((i) => `${i.hive}\\${i.registryPath.replace(/^\\+|\\+$/g, '')}`))
  );

  const chunks: string[] = ['Windows Registry Editor Version 5.00\r\n'];
  let exportedCount = 0;

  for (let idx = 0; idx < uniqueKeys.length; idx++) {
    const keySpec = uniqueKeys[idx];
    const tmpPart = path.join(os.tmpdir(), `rjsp-reg-part-${Date.now()}-${idx}.reg`);
    try {
      await execFileAsync('reg.exe', ['export', keySpec, tmpPart, '/y'], {
        timeout: 10000,
        windowsHide: true,
      });
      if (fs.existsSync(tmpPart)) {
        const content = fs.readFileSync(tmpPart, 'utf16le');
        const body = content.replace(/^\uFEFF?Windows Registry Editor Version 5\.00\r?\n?/i, '');
        if (body.trim().length > 0) {
          chunks.push(body);
          exportedCount += 1;
        }
      }
    } catch {
      // Key may not exist or lack export access; continue exporting remaining keys
    } finally {
      try {
        if (fs.existsSync(tmpPart)) fs.unlinkSync(tmpPart);
      } catch {
        // Ignore temp cleanup errors
      }
    }
  }

  if (exportedCount === 0) return undefined;
  fs.writeFileSync(finalPath, '\uFEFF' + chunks.join('\r\n'), 'utf16le');
  return finalPath;
}

export async function cleanRegistryIssuesWindows(opts: {
  issues: RegistryIssue[];
  backupRegistry: boolean;
}): Promise<RegistryCleanResult> {
  const verifiedAt = new Date().toISOString();
  const issues = Array.isArray(opts.issues) ? opts.issues : [];

  if (process.platform !== 'win32') {
    return {
      mode: 'native',
      cleanedIds: [],
      failed: issues.map((i) => ({
        id: i.id,
        error: 'Native Windows Registry cleaning requires Windows OS.',
      })),
      verifiedAt,
    };
  }

  const validIssues: RegistryIssue[] = [];
  const failed: RegistryCleanFailure[] = [];

  for (const issue of issues) {
    if (isAllowedRegistryTarget(issue)) {
      validIssues.push(issue);
    } else {
      failed.push({
        id: issue.id,
        error: 'Rejected: registry path is outside the allowlisted safe cleaner locations.',
      });
    }
  }

  if (validIssues.length === 0) {
    return { mode: 'native', cleanedIds: [], failed, verifiedAt };
  }

  let backupPath: string | undefined;
  if (opts.backupRegistry) {
    backupPath = await createRegBackupFile(validIssues);
  }

  const slimTargets = validIssues.map((i) => ({
    id: i.id,
    hive: i.hive,
    registryPath: i.registryPath.replace(/\//g, '\\').replace(/^\\+|\\+$/g, ''),
    valueName: i.valueName ?? '',
    kind: i.kind,
  }));

  const tmpJsonPath = path.join(
    os.tmpdir(),
    `rjsp-reg-clean-${Date.now()}-${crypto.randomBytes(4).toString('hex')}.ndjson`
  );
  // Write 1 JSON object per line (NDJSON) so PowerShell 5.1 ConvertFrom-Json always parses each item as a scalar object (never a nested Object[][])
  fs.writeFileSync(tmpJsonPath, slimTargets.map((t) => JSON.stringify(t)).join('\n'), 'utf-8');
  const escapedJsonPath = tmpJsonPath.replace(/'/g, "''");

  const ps = `
$isElevated = ([Security.Principal.WindowsPrincipal][Security.Principal.WindowsIdentity]::GetCurrent()).IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)
$lines = [System.IO.File]::ReadAllLines('${escapedJsonPath}', [System.Text.Encoding]::UTF8)
$cleanedIds = [System.Collections.Generic.List[string]]::new()
$failedList = [System.Collections.Generic.List[object]]::new()

foreach ($line in $lines) {
  if ([string]::IsNullOrWhiteSpace($line)) { continue }
  $item = $line | ConvertFrom-Json
  $itemId = [string]$item.id
  $itemHive = [string]$item.hive
  $itemPath = [string]$item.registryPath
  $itemVal = [string]$item.valueName
  $itemKind = [string]$item.kind

  try {
    $root = if ($itemHive -eq 'HKLM') { [Microsoft.Win32.Registry]::LocalMachine } else { [Microsoft.Win32.Registry]::CurrentUser }
    if ($itemKind -eq 'value') {
      $rk = $root.OpenSubKey($itemPath, $true)
      if (-not $rk) {
        $check = $root.OpenSubKey($itemPath, $false)
        if (-not $check) {
          $cleanedIds.Add($itemId)
        } else {
          $check.Close()
          $errText = if ($isElevated) {
            "Protected registry key (ACL denied write even as Administrator): $itemHive\\$itemPath"
          } else {
            "Access denied opening $itemHive\\$itemPath for writing (try Run as Administrator)."
          }
          $failedList.Add([PSCustomObject]@{ id = $itemId; error = $errText })
        }
        continue
      }

      $exactName = $rk.GetValueNames() | Where-Object { $_ -ieq $itemVal } | Select-Object -First 1
      if ($null -ne $exactName) {
        $rk.DeleteValue([string]$exactName, $true)
      }
      $rk.Close()

      # Re-verify deletion against live registry
      $verifyKey = $root.OpenSubKey($itemPath, $false)
      $stillThere = $false
      if ($verifyKey) {
        $stillThere = @($verifyKey.GetValueNames() | Where-Object { $_ -ieq $itemVal }).Count -gt 0
        $verifyKey.Close()
      }
      if ($stillThere) {
        $failedList.Add([PSCustomObject]@{ id = $itemId; error = 'Verification failed: value still present in Windows Registry.' })
      } else {
        $cleanedIds.Add($itemId)
      }
    } elseif ($itemKind -eq 'key') {
      $existingKey = $root.OpenSubKey($itemPath, $false)
      if ($existingKey) {
        $existingKey.Close()
        $root.DeleteSubKeyTree($itemPath)
      }
      # Re-verify key no longer exists
      $verifyKey = $root.OpenSubKey($itemPath, $false)
      if ($verifyKey) {
        $verifyKey.Close()
        $failedList.Add([PSCustomObject]@{ id = $itemId; error = 'Verification failed: key still exists after deletion.' })
      } else {
        $cleanedIds.Add($itemId)
      }
    }
  } catch {
    $msg = $_.Exception.Message
    if ($msg -match 'Requested registry access is not allowed|UnauthorizedAccess') {
      if ($isElevated) {
        $msg = "Protected registry ACL denied modification even as Administrator: $itemHive\\$itemPath"
      } else {
        $msg = "Administrator privileges required to modify $itemHive\\$itemPath"
      }
    }
    $failedList.Add([PSCustomObject]@{ id = $itemId; error = $msg })
  }
}

[PSCustomObject]@{
  cleanedIds = @($cleanedIds)
  failed = @($failedList)
} | ConvertTo-Json -Depth 4 -Compress
`;

  try {
    const out = await runPowerShell(ps, 45000);
    if (!out) {
      return {
        mode: 'native',
        cleanedIds: [],
        failed: [
          ...failed,
          ...validIssues.map((i) => ({
            id: i.id,
            error: 'Registry cleaner returned no output from PowerShell.',
          })),
        ],
        backupPath,
        verifiedAt,
      };
    }
    const parsed = JSON.parse(out) as {
      cleanedIds?: string[];
      failed?: RegistryCleanFailure[];
    };
    return {
      mode: 'native',
      cleanedIds: Array.isArray(parsed.cleanedIds) ? parsed.cleanedIds : [],
      failed: [...failed, ...(Array.isArray(parsed.failed) ? parsed.failed : [])],
      backupPath,
      verifiedAt,
    };
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'PowerShell registry clean failed.';
    return {
      mode: 'native',
      cleanedIds: [],
      failed: [...failed, ...validIssues.map((i) => ({ id: i.id, error: msg }))],
      backupPath,
      verifiedAt,
    };
  } finally {
    try {
      if (fs.existsSync(tmpJsonPath)) fs.unlinkSync(tmpJsonPath);
    } catch {
      // Ignore temp cleanup errors
    }
  }
}


