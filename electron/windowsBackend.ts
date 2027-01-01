import { execFile, spawn } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { promisify } from 'node:util';
import type {
  ActionResult,
  AppxPackageItem,
  DriveSmartInfo,
  HardwareSpecsSnapshot,
  InstalledProgram,
  JunkCategory,
  JunkCleanResult,
  OperationProgressEvent,
  PowerPlanId,
  PowerPlanOption,
  PrivacyTweakApplyResult,
  ProgramLeftover,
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
  UninstallResult,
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
  InstalledSoftwareSnapshot,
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

function formatWinActionError(err: unknown, fallback: string): string {
  const raw = err instanceof Error ? err.message : typeof err === 'string' ? err : '';
  const cleaned = raw.replace(/\s+/g, ' ').trim();
  if (/Access is denied|PermissionDenied|UnauthorizedAccess|requires elevation/i.test(cleaned)) {
    return 'Administrator privileges required — click "Relaunch as Admin" in the titlebar.';
  }
  return cleaned || fallback;
}

export async function isProcessAdminWindows(): Promise<boolean> {
  if (process.platform !== 'win32') return false;
  try {
    const out = await runPowerShell(
      `([Security.Principal.WindowsPrincipal][Security.Principal.WindowsIdentity]::GetCurrent()).IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)`,
      5000
    );
    return /^true$/i.test(out.trim());
  } catch {
    return false;
  }
}

export async function relaunchAsAdminWindows(appPath?: string): Promise<ActionResult> {
  if (process.platform !== 'win32') {
    return { ok: false, error: 'Administrator elevation is only supported on Windows.' };
  }
  const exe = process.execPath.replace(/'/g, "''");
  const isElectronDev = /electron(\.exe)?$/i.test(path.basename(process.execPath)) && Boolean(appPath);
  const argLiteral = isElectronDev && appPath ? `'${appPath.replace(/'/g, "''")}'` : '';
  const ps = argLiteral
    ? `Start-Process -FilePath '${exe}' -ArgumentList ${argLiteral} -Verb RunAs`
    : `Start-Process -FilePath '${exe}' -Verb RunAs`;
  try {
    await runPowerShell(ps, 15000);
    return { ok: true };
  } catch (err) {
    return {
      ok: false,
      error: formatWinActionError(err, 'UAC elevation prompt was cancelled or declined.'),
    };
  }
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
      name: 'Edge, Chrome, Brave & Firefox Caches',
      description: 'Cached images, GPU shaders, and code caches while keeping saved cookies.',
      paths: [
        '%LOCALAPPDATA%\\Microsoft\\Edge\\User Data\\Default\\Cache',
        '%LOCALAPPDATA%\\Google\\Chrome\\User Data\\Default\\Cache',
        '%LOCALAPPDATA%\\BraveSoftware\\Brave-Browser\\User Data\\Default\\Cache',
        '%LOCALAPPDATA%\\Mozilla\\Firefox\\Profiles',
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
      description: 'Stale compiled pipeline shaders (DirectX, NVIDIA DX/GLCache, AMD & Intel caches).',
      paths: [
        '%LOCALAPPDATA%\\D3DSCache',
        '%LOCALAPPDATA%\\NVIDIA\\DXCache',
        '%LOCALAPPDATA%\\NVIDIA\\GLCache',
        '%LOCALAPPDATA%\\AMD\\DxCache',
        '%LOCALAPPDATA%\\AMD\\VkCache',
        '%LOCALAPPDATA%\\Intel\\ShaderCache',
      ],
      safeAutoClean: true,
      selected: true,
    },
    {
      id: 'jk-thumb-cache',
      name: 'Explorer Thumbnail & Icon Cache',
      description: 'Rebuilds stale Windows Explorer thumbcache and iconcache database files.',
      paths: ['%LOCALAPPDATA%\\Microsoft\\Windows\\Explorer'],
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
    {
      id: 'jk-logs-wer',
      name: 'Windows Error Reports & Logs',
      description: 'Queued telemetry crash reports and archived diagnostic error dumps.',
      paths: [
        '%LOCALAPPDATA%\\Microsoft\\Windows\\WER\\ReportQueue',
        '%LOCALAPPDATA%\\Microsoft\\Windows\\WER\\ReportArchive',
        'C:\\ProgramData\\Microsoft\\Windows\\WER\\ReportQueue',
      ],
      safeAutoClean: true,
      selected: true,
    },
    {
      id: 'jk-defender-logs',
      name: 'Windows Defender Scan History & Logs',
      description: 'Archived Microsoft Defender diagnostic logs, support dumps, and old scan history.',
      paths: [
        'C:\\ProgramData\\Microsoft\\Windows Defender\\Scans\\History',
        'C:\\ProgramData\\Microsoft\\Windows Defender\\Support',
      ],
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
$seen = @{}
$apps = @(Get-ItemProperty $roots -ErrorAction SilentlyContinue |
  Where-Object { $_.DisplayName -and -not $_.SystemComponent -and $_.UninstallString } |
  Sort-Object DisplayName |
  Select-Object -First 300 DisplayName, Publisher, DisplayVersion, EstimatedSize, InstallDate, UninstallString, InstallLocation, PSChildName |
  ForEach-Object {
    $appId = "reg-$($_.PSChildName -replace '[^a-zA-Z0-9]', '_')"
    if ($seen.ContainsKey($appId)) { return }
    $seen[$appId] = $true
    $kb = if ($_.EstimatedSize) { [int64]$_.EstimatedSize } else { 65536 }
    [PSCustomObject]@{
      id = $appId
      name = $_.DisplayName
      publisher = if ($_.Publisher) { $_.Publisher } else { 'Publisher' }
      version = if ($_.DisplayVersion) { $_.DisplayVersion } else { '1.0' }
      sizeBytes = $kb * 1024
      installDate = if ($_.InstallDate -match '^\\d{8}$') { "$($_.InstallDate.Substring(0,4))-$($_.InstallDate.Substring(4,2))-$($_.InstallDate.Substring(6,2))" } else { 'Installed' }
      uninstallString = $_.UninstallString
      installLocation = if ($_.InstallLocation) { [string]$_.InstallLocation } else { $null }
      leftovers = @()
    }
  })
$apps | ConvertTo-Json -Compress
`;
  try {
    const out = await runPowerShell(ps, 12000);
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
$seenApp = @{}
$apps = @(Get-ItemProperty $roots -ErrorAction SilentlyContinue |
  Where-Object { $_.DisplayName -and -not $_.SystemComponent -and $_.UninstallString } |
  Sort-Object DisplayName |
  Select-Object -First 300 DisplayName, Publisher, DisplayVersion, EstimatedSize, InstallDate, UninstallString, InstallLocation, PSChildName |
  ForEach-Object {
    $appId = "reg-$($_.PSChildName -replace '[^a-zA-Z0-9]', '_')"
    if ($seenApp.ContainsKey($appId)) { return }
    $seenApp[$appId] = $true
    $kb = if ($_.EstimatedSize) { [int64]$_.EstimatedSize } else { 65536 }
    [PSCustomObject]@{
      id = $appId
      name = $_.DisplayName
      publisher = if ($_.Publisher) { $_.Publisher } else { 'Publisher' }
      version = if ($_.DisplayVersion) { $_.DisplayVersion } else { '1.0' }
      sizeBytes = $kb * 1024
      installDate = if ($_.InstallDate -match '^\\d{8}$') { "$($_.InstallDate.Substring(0,4))-$($_.InstallDate.Substring(4,2))-$($_.InstallDate.Substring(6,2))" } else { 'Installed' }
      uninstallString = $_.UninstallString
      installLocation = if ($_.InstallLocation) { [string]$_.InstallLocation } else { $null }
      leftovers = @()
    }
  })

$appx = @(Get-AppxPackage -ErrorAction SilentlyContinue | Where-Object { -not $_.IsFramework -and -not $_.NonRemovable -and $_.Name -match 'Clipchamp|Teams|BingNews|BingWeather|Solitaire|XboxGamingOverlay|Zune|People|FeedbackHub|GetHelp' } |
  Sort-Object Name |
  Select-Object -First 50 Name, Publisher, PackageFullName, Version |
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

export async function getInstalledSoftwareFingerprintWindows(): Promise<string> {
  if (process.platform !== 'win32') return '';
  const ps = `
$u = @(
  'HKLM:\\Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall',
  'HKLM:\\Software\\WOW6432Node\\Microsoft\\Windows\\CurrentVersion\\Uninstall',
  'HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall',
  'HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\Run',
  'HKLM:\\Software\\Microsoft\\Windows\\CurrentVersion\\Run'
)
$parts = foreach ($r in $u) {
  if (Test-Path $r) {
    if ($r -match '\\\\Uninstall$') {
      $subs = (Get-ChildItem $r -ErrorAction SilentlyContinue | Select-Object -ExpandProperty PSChildName | Sort-Object) -join ','
      "$r:$subs"
    } else {
      $props = Get-ItemProperty $r -ErrorAction SilentlyContinue
      $names = ($props.PSObject.Properties | Where-Object { $_.Name -notmatch '^PS' } | Select-Object -ExpandProperty Name | Sort-Object) -join ','
      "$r:$names"
    }
  }
}
$appx = (Get-AppxPackage -ErrorAction SilentlyContinue | Where-Object { -not $_.IsFramework -and -not $_.NonRemovable -and $_.Name -match 'Clipchamp|Teams|BingNews|BingWeather|Solitaire|XboxGamingOverlay|Zune|People|FeedbackHub|GetHelp' } | Select-Object -ExpandProperty PackageFullName | Sort-Object) -join ','
($parts -join '|') + '||' + $appx
`;
  try {
    const raw = (await runPowerShell(ps, 6000)).trim();
    if (!raw) return '';
    return crypto.createHash('sha256').update(raw).digest('hex');
  } catch {
    return '';
  }
}

export async function scanInstalledSoftwareSnapshotWindows(): Promise<InstalledSoftwareSnapshot> {
  return scanFastStartupProgramsAndAppx();
}

export async function scanPrivacyTweaksStateWindows(): Promise<Record<string, boolean>> {
  if (process.platform !== 'win32') return {};
  const ps = `
$state = @{}
try {
  $svc = Get-Service DiagTrack -ErrorAction SilentlyContinue
  $state['tw-diagtrack'] = ($null -ne $svc -and $svc.StartType -eq 'Disabled')
} catch { $state['tw-diagtrack'] = $false }
try {
  $v = (Get-ItemProperty 'HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\AdvertisingInfo' -Name 'Enabled' -ErrorAction SilentlyContinue).Enabled
  $state['tw-ad-id'] = ($v -eq 0)
} catch { $state['tw-ad-id'] = $false }
try {
  $v = (Get-ItemProperty 'HKCU:\\Software\\Policies\\Microsoft\\Windows\\Explorer' -Name 'DisableSearchBoxSuggestions' -ErrorAction SilentlyContinue).DisableSearchBoxSuggestions
  $state['tw-bing-search'] = ($v -eq 1)
} catch { $state['tw-bing-search'] = $false }
try {
  $svc = Get-Service WerSvc -ErrorAction SilentlyContinue
  $state['tw-wersvc'] = ($null -ne $svc -and $svc.StartType -eq 'Disabled')
} catch { $state['tw-wersvc'] = $false }
try {
  $svc = Get-Service SysMain -ErrorAction SilentlyContinue
  $state['tw-sysmain'] = ($null -ne $svc -and $svc.StartType -eq 'Disabled')
} catch { $state['tw-sysmain'] = $false }
try {
  $v = (Get-ItemProperty 'HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\ContentDeliveryManager' -Name 'SubscribedContent-338389Enabled' -ErrorAction SilentlyContinue).'SubscribedContent-338389Enabled'
  $state['tw-suggestions'] = ($v -eq 0)
} catch { $state['tw-suggestions'] = $false }
$state | ConvertTo-Json -Compress
`;
  try {
    const out = await runPowerShell(ps, 7000);
    if (!out) return {};
    return JSON.parse(out) as Record<string, boolean>;
  } catch {
    return {};
  }
}

export async function getInitialNativeSnapshot(): Promise<NativeInitialSnapshot> {
  const memTotalGb = Number((os.totalmem() / 1024 ** 3).toFixed(1));
  const memUsedGb = Number(((os.totalmem() - os.freemem()) / 1024 ** 3).toFixed(1));

  if (process.platform !== 'win32') {
    return {
      isAdmin: false,
      metrics: { memoryTotalGb: memTotalGb, memoryUsedGb: memUsedGb },
    };
  }

  const [isAdmin, consolidated, junkCategories, powerPlans, privacyTweaksState, storageRoots] =
    await Promise.all([
      isProcessAdminWindows(),
      scanFastStartupProgramsAndAppx(),
      scanLiveJunkCategories(),
      scanLivePowerPlans(),
      scanPrivacyTweaksStateWindows(),
      getStorageDriveRootsWindows(),
    ]);

  return {
    isAdmin,
    startupItems: consolidated.startupItems,
    junkCategories,
    programs: consolidated.programs,
    powerPlans,
    appxPackages: consolidated.appxPackages,
    privacyTweaksState,
    storageRoots: storageRoots.length > 0 ? storageRoots : undefined,
    metrics: { memoryTotalGb: memTotalGb, memoryUsedGb: memUsedGb },
  };
}

async function computeFileSha256Full(filePath: string): Promise<string> {
  return await new Promise<string>((resolve, reject) => {
    const hash = crypto.createHash('sha256');
    const stream = fs.createReadStream(filePath, { highWaterMark: 1024 * 1024 });
    stream.on('data', (chunk) => hash.update(chunk));
    stream.on('end', () => resolve(hash.digest('hex')));
    stream.on('error', reject);
  });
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

    // Stage 1: Fast 256 KB header hash pre-filter
    const quickGroups = new Map<string, string[]>();
    for (const filePath of paths.slice(0, 16)) {
      try {
        const fd = fs.openSync(filePath, 'r');
        const sample = Buffer.alloc(Math.min(256 * 1024, size));
        fs.readSync(fd, sample, 0, sample.length, 0);
        fs.closeSync(fd);
        const quickHash = crypto.createHash('sha256').update(sample).digest('hex');
        const grp = quickGroups.get(quickHash) ?? [];
        grp.push(filePath);
        quickGroups.set(quickHash, grp);
      } catch {
        // Ignore read error
      }
    }

    // Stage 2: Full streaming SHA-256 verification across all bytes for zero false positives
    for (const candidateGroup of quickGroups.values()) {
      if (candidateGroup.length < 2) continue;
      const verifiedGroups = new Map<string, string[]>();
      for (const filePath of candidateGroup) {
        try {
          const fullHash = await computeFileSha256Full(filePath);
          const grp = verifiedGroups.get(fullHash) ?? [];
          grp.push(filePath);
          verifiedGroups.set(fullHash, grp);
        } catch {
          // Skip unreadable candidate
        }
      }
      for (const [fullHash, grp] of verifiedGroups.entries()) {
        if (grp.length < 2) continue;
        const shortHash = fullHash.slice(0, 12);
        for (const dupPath of grp.slice(1)) {
          const st = fs.statSync(dupPath);
          duplicates.push({
            id: `dup-${Buffer.from(dupPath).toString('hex').slice(0, 14)}`,
            name: path.basename(dupPath),
            fullPath: dupPath,
            directory: path.dirname(dupPath),
            sizeBytes: st.size,
            kind: 'duplicate',
            hashGroup: `sha256:${shortHash}`,
            duplicateCount: grp.length,
            modifiedDate: st.mtime.toISOString().slice(0, 10),
          });
        }
      }
    }
  }

  return [...duplicates, ...largeFiles.slice(0, 15)];
}

export async function quarantinePathsWindows(
  rawPaths: string[],
  useRecycleBin: boolean
): Promise<ActionResult> {
  if (process.platform !== 'win32') return { ok: true };
  const resolved = rawPaths.map(expandWinPath).filter((p) => !p.includes('*'));
  if (resolved.length === 0) return { ok: true };
  const joined = resolved.map((p) => `'${p.replace(/'/g, "''")}'`).join(',');

  const ps = useRecycleBin
    ? `
Add-Type -AssemblyName Microsoft.VisualBasic
$removed = 0
$failed = 0
$lastErr = ''
foreach ($target in @(${joined})) {
  if (Test-Path -LiteralPath $target) {
    $item = Get-Item -LiteralPath $target -ErrorAction SilentlyContinue
    if ($item -is [System.IO.DirectoryInfo]) {
      Get-ChildItem -LiteralPath $target -Force -ErrorAction SilentlyContinue | ForEach-Object {
        try {
          if ($_.PSIsContainer) {
            [Microsoft.VisualBasic.FileIO.FileSystem]::DeleteDirectory($_.FullName, 'OnlyErrorDialogs', 'SendToRecycleBin')
          } else {
            [Microsoft.VisualBasic.FileIO.FileSystem]::DeleteFile($_.FullName, 'OnlyErrorDialogs', 'SendToRecycleBin')
          }
          $removed++
        } catch {
          $failed++
          $lastErr = $_.Exception.Message
        }
      }
    } elseif ($item) {
      try {
        [Microsoft.VisualBasic.FileIO.FileSystem]::DeleteFile($item.FullName, 'OnlyErrorDialogs', 'SendToRecycleBin')
        $removed++
      } catch {
        $failed++
        $lastErr = $_.Exception.Message
      }
    }
  }
}
[PSCustomObject]@{ removed = $removed; failed = $failed; error = $lastErr } | ConvertTo-Json -Compress
`
    : `
$removed = 0
$failed = 0
$lastErr = ''
foreach ($target in @(${joined})) {
  if (Test-Path -LiteralPath $target) {
    $item = Get-Item -LiteralPath $target -ErrorAction SilentlyContinue
    try {
      if ($item -is [System.IO.DirectoryInfo]) {
        Get-ChildItem -LiteralPath $target -Force -ErrorAction SilentlyContinue | Remove-Item -Recurse -Force -ErrorAction Stop
      } elseif ($item) {
        Remove-Item -LiteralPath $target -Force -ErrorAction Stop
      }
      $removed++
    } catch {
      $failed++
      $lastErr = $_.Exception.Message
    }
  }
}
[PSCustomObject]@{ removed = $removed; failed = $failed; error = $lastErr } | ConvertTo-Json -Compress
`;
  try {
    const out = await runPowerShell(ps, 20000);
    if (out) {
      const parsed = JSON.parse(out) as { removed?: number; failed?: number; error?: string };
      if ((parsed.failed ?? 0) > 0 && (parsed.removed ?? 0) === 0) {
        return {
          ok: false,
          error: formatWinActionError(parsed.error, 'Target path could not be removed (file in use or access denied).'),
        };
      }
    }
    return { ok: true };
  } catch (err) {
    return {
      ok: false,
      error: formatWinActionError(err, 'Failed to remove selected path.'),
    };
  }
}

export async function cleanJunkCategoriesWindows(
  opts: { paths: string[]; useRecycleBin: boolean; categories?: JunkCategory[] },
  onProgress?: (ev: OperationProgressEvent) => void
): Promise<JunkCleanResult> {
  const verifiedAt = new Date().toISOString();
  const resolved = (opts.paths ?? []).map(expandWinPath).filter((p) => p.length > 3 && !p.includes('*'));

  if (process.platform !== 'win32') {
    return {
      mode: 'native',
      ok: true,
      cleanedBytes: 0,
      filesRemoved: 0,
      skippedLockedCount: 0,
      updatedCategories: opts.categories ?? [],
      verifiedAt,
    };
  }

  onProgress?.({
    operation: 'junk-clean',
    percent: 15,
    message: 'Measuring junk target directories before cleanup...',
  });

  const beforeCategories = await scanLiveJunkCategories();
  if (resolved.length === 0) {
    return {
      mode: 'native',
      ok: true,
      cleanedBytes: 0,
      filesRemoved: 0,
      skippedLockedCount: 0,
      updatedCategories: beforeCategories,
      verifiedAt,
    };
  }

  const tmpListPath = path.join(
    os.tmpdir(),
    `rjsp-junk-clean-${Date.now()}-${crypto.randomBytes(4).toString('hex')}.txt`
  );
  fs.writeFileSync(tmpListPath, resolved.join('\n'), 'utf-8');
  const escapedListPath = tmpListPath.replace(/'/g, "''");

  onProgress?.({
    operation: 'junk-clean',
    percent: 45,
    message: opts.useRecycleBin
      ? `Quarantining items across ${resolved.length} Windows paths to Recycle Bin...`
      : `Removing temporary files across ${resolved.length} Windows paths...`,
  });

  const ps = `
${opts.useRecycleBin ? 'Add-Type -AssemblyName Microsoft.VisualBasic' : ''}
$targets = [System.IO.File]::ReadAllLines('${escapedListPath}', [System.Text.Encoding]::UTF8)
[int64]$removedBytes = 0
[int]$removedFiles = 0
[int]$skippedCount = 0

foreach ($raw in $targets) {
  $target = $raw.Trim()
  if ([string]::IsNullOrWhiteSpace($target) -or -not (Test-Path -LiteralPath $target)) { continue }
  $item = Get-Item -LiteralPath $target -ErrorAction SilentlyContinue
  if ($item -is [System.IO.DirectoryInfo]) {
    $isExplorerCache = ($target -match '\\\\Microsoft\\\\Windows\\\\Explorer$')
    $children = Get-ChildItem -LiteralPath $target -Force -ErrorAction SilentlyContinue
    foreach ($c in $children) {
      if ($isExplorerCache -and ($c.PSIsContainer -or $c.Name -notmatch '^(thumbcache|iconcache).*\\.db$')) {
        continue
      }
      try {
        if ($c.PSIsContainer) {
          $subFiles = @(Get-ChildItem -LiteralPath $c.FullName -Recurse -File -Force -ErrorAction SilentlyContinue)
          $treeBytes = ($subFiles | Measure-Object -Property Length -Sum).Sum
          ${
            opts.useRecycleBin
              ? `[Microsoft.VisualBasic.FileIO.FileSystem]::DeleteDirectory($c.FullName, 'OnlyErrorDialogs', 'SendToRecycleBin')`
              : `Remove-Item -LiteralPath $c.FullName -Recurse -Force -ErrorAction Stop`
          }
          $removedBytes += [int64]($treeBytes)
          $removedFiles += [Math]::Max(1, $subFiles.Count)
        } else {
          $len = [int64]$c.Length
          ${
            opts.useRecycleBin
              ? `[Microsoft.VisualBasic.FileIO.FileSystem]::DeleteFile($c.FullName, 'OnlyErrorDialogs', 'SendToRecycleBin')`
              : `Remove-Item -LiteralPath $c.FullName -Force -ErrorAction Stop`
          }
          $removedBytes += $len
          $removedFiles += 1
        }
      } catch {
        $skippedCount += 1
      }
    }
  } elseif ($item) {
    try {
      $len = [int64]$item.Length
      ${
        opts.useRecycleBin
          ? `[Microsoft.VisualBasic.FileIO.FileSystem]::DeleteFile($item.FullName, 'OnlyErrorDialogs', 'SendToRecycleBin')`
          : `Remove-Item -LiteralPath $item.FullName -Force -ErrorAction Stop`
      }
      $removedBytes += $len
      $removedFiles += 1
    } catch {
      $skippedCount += 1
    }
  }
}

[PSCustomObject]@{
  removedBytes = $removedBytes
  removedFiles = $removedFiles
  skippedCount = $skippedCount
} | ConvertTo-Json -Compress
`;

  let removedBytes = 0;
  let filesRemoved = 0;
  let skippedLockedCount = 0;
  let cleanError: string | undefined;

  try {
    const out = await runPowerShell(ps, 45000);
    if (out) {
      const parsed = JSON.parse(out) as {
        removedBytes?: number;
        removedFiles?: number;
        skippedCount?: number;
      };
      removedBytes = Math.max(0, Number(parsed.removedBytes) || 0);
      filesRemoved = Math.max(0, Number(parsed.removedFiles) || 0);
      skippedLockedCount = Math.max(0, Number(parsed.skippedCount) || 0);
    }
  } catch (err) {
    cleanError = err instanceof Error ? err.message : 'PowerShell junk cleanup failed.';
  } finally {
    try {
      if (fs.existsSync(tmpListPath)) fs.unlinkSync(tmpListPath);
    } catch {
      // Ignore cleanup error
    }
  }

  onProgress?.({
    operation: 'junk-clean',
    percent: 85,
    message: 'Re-scanning directories to verify freed disk space...',
  });

  const updatedCategories = await scanLiveJunkCategories();
  const beforeTotal = beforeCategories.reduce((s, c) => s + c.sizeBytes, 0);
  const afterTotal = updatedCategories.reduce((s, c) => s + c.sizeBytes, 0);
  const verifiedCleanedBytes =
    removedBytes > 0 ? removedBytes : Math.max(0, beforeTotal - afterTotal);

  onProgress?.({
    operation: 'junk-clean',
    percent: 100,
    message: 'Junk cleanup verified.',
  });

  return {
    mode: 'native',
    ok: !cleanError,
    cleanedBytes: verifiedCleanedBytes,
    filesRemoved,
    skippedLockedCount,
    updatedCategories,
    error: cleanError,
    verifiedAt,
  };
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

export async function applyPrivacyTweakWindows(
  tweakId: string,
  enabled: boolean
): Promise<PrivacyTweakApplyResult> {
  if (process.platform !== 'win32') {
    return { ok: true, tweakId, verifiedEnabled: enabled };
  }
  const val = enabled ? 0 : 1;
  const scripts: Record<string, string> = {
    'tw-diagtrack': enabled
      ? `Stop-Service DiagTrack -Force -ErrorAction SilentlyContinue; Set-Service DiagTrack -StartupType Disabled -ErrorAction Stop`
      : `Set-Service DiagTrack -StartupType Automatic -ErrorAction Stop`,
    'tw-ad-id': `New-Item -Path 'HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\AdvertisingInfo' -Force | Out-Null; Set-ItemProperty -Path 'HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\AdvertisingInfo' -Name 'Enabled' -Value ${val} -Type DWord -ErrorAction Stop`,
    'tw-bing-search': `New-Item -Path 'HKCU:\\Software\\Policies\\Microsoft\\Windows\\Explorer' -Force | Out-Null; Set-ItemProperty -Path 'HKCU:\\Software\\Policies\\Microsoft\\Windows\\Explorer' -Name 'DisableSearchBoxSuggestions' -Value ${enabled ? 1 : 0} -Type DWord -ErrorAction Stop`,
    'tw-wersvc': enabled
      ? `Stop-Service WerSvc -Force -ErrorAction SilentlyContinue; Set-Service WerSvc -StartupType Disabled -ErrorAction Stop`
      : `Set-Service WerSvc -StartupType Manual -ErrorAction Stop`,
    'tw-sysmain': enabled
      ? `Stop-Service SysMain -Force -ErrorAction SilentlyContinue; Set-Service SysMain -StartupType Disabled -ErrorAction Stop`
      : `Set-Service SysMain -StartupType Automatic -ErrorAction Stop`,
    'tw-suggestions': `New-Item -Path 'HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\ContentDeliveryManager' -Force | Out-Null; Set-ItemProperty -Path 'HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\ContentDeliveryManager' -Name 'SubscribedContent-338389Enabled' -Value ${val} -Type DWord -ErrorAction Stop`,
  };
  const cmd = scripts[tweakId];
  if (!cmd) {
    return { ok: true, tweakId, verifiedEnabled: enabled };
  }
  try {
    await runPowerShell(cmd, 8000);
    const liveStates = await scanPrivacyTweaksStateWindows();
    const verifiedEnabled =
      tweakId in liveStates ? Boolean(liveStates[tweakId]) : enabled;
    if (verifiedEnabled !== enabled) {
      return {
        ok: false,
        tweakId,
        verifiedEnabled,
        error: 'Windows did not retain this setting change (Administrator privileges may be required).',
      };
    }
    return { ok: true, tweakId, verifiedEnabled };
  } catch (err) {
    const liveStates = await scanPrivacyTweaksStateWindows();
    const verifiedEnabled =
      tweakId in liveStates ? Boolean(liveStates[tweakId]) : !enabled;
    const msg = err instanceof Error ? err.message : 'Failed to update Windows setting.';
    return {
      ok: false,
      tweakId,
      verifiedEnabled,
      error: /Access is denied|PermissionDenied|Unauthorized/i.test(msg)
        ? 'Access denied by Windows SCM/Registry — run RJSP Toolbox as Administrator for service tweaks.'
        : msg,
    };
  }
}

export async function removeAppxPackageWindows(packageFullName: string): Promise<ActionResult> {
  if (process.platform !== 'win32') return { ok: true };
  const safeName = packageFullName.replace(/'/g, "''");
  try {
    await runPowerShell(`Remove-AppxPackage -Package '${safeName}' -ErrorAction Stop`, 20000);
    return { ok: true };
  } catch (err) {
    return {
      ok: false,
      error: formatWinActionError(err, `Failed to remove Windows package ${packageFullName}.`),
    };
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
    const diffMb = Math.max(0, Math.round((after - before) / 1024 ** 2));
    return { ok: true, trimmedMb: diffMb };
  } catch {
    return { ok: false, trimmedMb: 0 };
  }
}

export async function killProcessWindows(pid: number): Promise<ActionResult> {
  if (process.platform !== 'win32') return { ok: true };
  try {
    await execFileAsync('taskkill', ['/PID', String(pid), '/F'], { windowsHide: true });
    return { ok: true };
  } catch (err) {
    return {
      ok: false,
      error: formatWinActionError(err, `Unable to terminate process PID ${pid}.`),
    };
  }
}

export async function setProcessPriorityWindows(
  pid: number,
  priority: ProcessPriorityClass
): Promise<ActionResult> {
  if (process.platform !== 'win32') return { ok: true };
  const targetClass = PRIORITY_PS_MAP[priority] ?? 'Normal';
  try {
    await runPowerShell(
      `$p = Get-Process -Id ${pid} -ErrorAction Stop; $p.PriorityClass = '${targetClass}'`,
      5000
    );
    return { ok: true };
  } catch (err) {
    return {
      ok: false,
      error: formatWinActionError(err, `Unable to update priority for PID ${pid}.`),
    };
  }
}

const GENERIC_VENDOR_TOKENS = new Set([
  'microsoft',
  'windows',
  'corporation',
  'inc',
  'llc',
  'ltd',
  'gmbh',
  'software',
  'publisher',
  'program',
  'system',
  'update',
  'installer',
  'runtime',
  'redistributable',
  'common',
  'desktop',
  'client',
  'application',
  'app',
  'setup',
  'tool',
  'tools',
  'x64',
  'x86',
  '64-bit',
  '32-bit',
]);

function extractSafeAppTokens(program: InstalledProgram): string[] {
  const candidates = new Set<string>();
  const rawName = program.name
    .replace(/\([^)]*\)/g, ' ')
    .replace(/\b\d+(\.\d+)+\b/g, ' ')
    .replace(/[™®©]/g, '')
    .trim();
  const cleanFullName = rawName.replace(/[\\/:*?"<>|]/g, '').trim();
  if (cleanFullName.length >= 4 && !GENERIC_VENDOR_TOKENS.has(cleanFullName.toLowerCase())) {
    candidates.add(cleanFullName);
  }
  const firstWord = cleanFullName.split(/\s+/)[0] ?? '';
  if (firstWord.length >= 5 && !GENERIC_VENDOR_TOKENS.has(firstWord.toLowerCase())) {
    candidates.add(firstWord);
  }
  const rawPub = (program.publisher || '')
    .replace(/\b(Inc\.?|LLC|Ltd\.?|Corp\.?|Corporation|GmbH|Co\.?)\b/gi, '')
    .replace(/[\\/:*?"<>|™®©]/g, '')
    .trim();
  if (rawPub.length >= 4 && !GENERIC_VENDOR_TOKENS.has(rawPub.toLowerCase())) {
    candidates.add(rawPub);
  }
  return Array.from(candidates).slice(0, 5);
}

export async function scanProgramLeftoversWindows(
  program: InstalledProgram
): Promise<ProgramLeftover[]> {
  if (process.platform !== 'win32') return program.leftovers ?? [];
  const leftovers: ProgramLeftover[] = [];
  const seenPaths = new Set<string>();
  const tokens = extractSafeAppTokens(program);

  const addFolder = (dirPath: string) => {
    const normalized = path.resolve(dirPath);
    const key = normalized.toLowerCase();
    if (seenPaths.has(key)) return;
    if (/^[a-z]:\\(windows|users|programdata|program files|program files \(x86\))?\\?$/i.test(key)) {
      return;
    }
    if (!fs.existsSync(normalized)) return;
    try {
      const st = fs.statSync(normalized);
      if (!st.isDirectory()) return;
      const stats = measureDirShallowStats(normalized);
      seenPaths.add(key);
      leftovers.push({
        id: `lo-${Buffer.from(key).toString('hex').slice(0, 12)}`,
        path: normalized,
        type: 'folder',
        sizeBytes: stats.sizeBytes,
      });
    } catch {
      // Ignore unreadable folder
    }
  };

  if (program.installLocation) {
    const loc = program.installLocation.trim().replace(/^"|"$/g, '');
    if (loc.length > 5 && !/^C:\\Windows/i.test(loc)) {
      addFolder(loc);
    }
  }

  const baseRoots = [
    process.env.APPDATA || path.join(os.homedir(), 'AppData', 'Roaming'),
    process.env.LOCALAPPDATA || path.join(os.homedir(), 'AppData', 'Local'),
    'C:\\ProgramData',
    process.env['ProgramFiles'] || 'C:\\Program Files',
    process.env['ProgramFiles(x86)'] || 'C:\\Program Files (x86)',
  ];

  for (const rootDir of baseRoots) {
    if (!rootDir || !fs.existsSync(rootDir)) continue;
    for (const token of tokens) {
      addFolder(path.join(rootDir, token));
    }
  }

  if (tokens.length > 0) {
    const tokenListLiteral = tokens.map((t) => `'${t.replace(/'/g, "''")}'`).join(',');
    const ps = `
$tokens = @(${tokenListLiteral})
$regHits = @()
$bases = @(
  @{ Hive='HKCU'; Prefix='HKCU:\\Software'; Display='HKCU\\Software' },
  @{ Hive='HKLM'; Prefix='HKLM:\\SOFTWARE'; Display='HKLM\\SOFTWARE' },
  @{ Hive='HKLM'; Prefix='HKLM:\\SOFTWARE\\WOW6432Node'; Display='HKLM\\SOFTWARE\\WOW6432Node' }
)
foreach ($b in $bases) {
  foreach ($tok in $tokens) {
    $cand = Join-Path $b.Prefix $tok
    if (Test-Path -LiteralPath $cand) {
      $valCount = 0
      try {
        $k = Get-Item -LiteralPath $cand -ErrorAction SilentlyContinue
        if ($k) { $valCount = ($k.ValueCount + $k.SubKeyCount) }
      } catch {}
      $regHits += [PSCustomObject]@{
        path = "$($b.Display)\\$tok"
        sizeBytes = [math]::Max(4096, $valCount * 4096)
      }
    }
  }
}
$regHits | ConvertTo-Json -Compress
`;
    try {
      const out = await runPowerShell(ps, 6000);
      if (out) {
        const parsed = JSON.parse(out) as
          | Array<{ path: string; sizeBytes: number }>
          | { path: string; sizeBytes: number };
        const arr = Array.isArray(parsed) ? parsed : [parsed];
        for (const hit of arr) {
          if (!hit?.path) continue;
          const key = hit.path.toLowerCase();
          if (seenPaths.has(key)) continue;
          seenPaths.add(key);
          leftovers.push({
            id: `lo-reg-${Buffer.from(key).toString('hex').slice(0, 12)}`,
            path: hit.path,
            type: 'registry',
            sizeBytes: Number(hit.sizeBytes) || 4096,
          });
        }
      }
    } catch {
      // Ignore registry leftover probe failures
    }
  }

  return leftovers;
}

export async function uninstallProgramWindows(opts: {
  program: InstalledProgram;
  createRestorePoint: boolean;
  backupRegistry: boolean;
  purgeLeftovers: boolean;
  quarantineToRecycleBin: boolean;
}): Promise<UninstallResult> {
  const name = opts.program.name;
  if (process.platform !== 'win32') {
    return {
      ok: true,
      programName: name,
      reclaimedBytes: opts.program.sizeBytes,
      purgedLeftovers: 0,
      restorePointCreated: opts.createRestorePoint,
      registryBackupCreated: opts.backupRegistry,
    };
  }

  let restorePointCreated = false;
  let registryBackupCreated = false;
  let purgedLeftovers = 0;
  let leftoverReclaimedBytes = 0;

  try {
    const leftovers =
      opts.program.leftovers && opts.program.leftovers.length > 0
        ? opts.program.leftovers
        : await scanProgramLeftoversWindows(opts.program);

    if (opts.createRestorePoint) {
      try {
        const desc = `RJSP Toolbox before ${name}`.replace(/'/g, "''");
        await runPowerShell(
          `Checkpoint-Computer -Description '${desc}' -RestorePointType 'APPLICATION_UNINSTALL' -ErrorAction Stop`,
          25000
        );
        restorePointCreated = true;
      } catch {
        restorePointCreated = false;
      }
    }

    if (opts.backupRegistry) {
      const regLeftovers = leftovers.filter((l) => l.type === 'registry');
      if (regLeftovers.length > 0) {
        const stamp = new Date().toISOString().replace(/[:.]/g, '-');
        const backupFile = path.join(getBackupDir(), `uninstall-${stamp}.reg`);
        try {
          await execFileAsync('reg.exe', ['export', regLeftovers[0].path, backupFile, '/y'], {
            timeout: 8000,
            windowsHide: true,
          });
          if (fs.existsSync(backupFile)) registryBackupCreated = true;
        } catch {
          registryBackupCreated = false;
        }
      }
    }

    if (opts.program.uninstallString) {
      const rawCmd = opts.program.uninstallString.trim();
      const msiMatch = rawCmd.match(/msiexec(?:\.exe)?\s+(?:\/[ix]\s*)?(\{[0-9a-fA-F-]{36}\})/i);
      const psRun = msiMatch
        ? `$p = Start-Process msiexec.exe -ArgumentList '/x ${msiMatch[1]} /qb! /norestart' -PassThru -Wait; exit $p.ExitCode`
        : `$p = Start-Process cmd.exe -ArgumentList '/c ${rawCmd.replace(/'/g, "''")}' -PassThru -Wait; exit $p.ExitCode`;

      try {
        await runPowerShell(psRun, 120000);
      } catch (uninstErr) {
        return {
          ok: false,
          error: formatWinActionError(
            uninstErr,
            `Uninstaller for ${name} exited with an error or requires Administrator privileges.`
          ),
          programName: name,
          reclaimedBytes: 0,
          purgedLeftovers: 0,
          restorePointCreated,
          registryBackupCreated,
        };
      }
    }

    if (opts.purgeLeftovers && leftovers.length > 0) {
      const folderPaths = leftovers.filter((l) => l.type !== 'registry').map((l) => l.path);
      if (folderPaths.length > 0) {
        const fRes = await quarantinePathsWindows(folderPaths, opts.quarantineToRecycleBin);
        if (fRes.ok) {
          for (const fl of leftovers.filter((l) => l.type !== 'registry')) {
            purgedLeftovers += 1;
            leftoverReclaimedBytes += fl.sizeBytes;
          }
        }
      }
      for (const rl of leftovers.filter((l) => l.type === 'registry')) {
        const psKey = rl.path.replace(/^HKCU\\/i, 'HKCU:\\').replace(/^HKLM\\/i, 'HKLM:\\');
        try {
          await runPowerShell(`Remove-Item -LiteralPath '${psKey.replace(/'/g, "''")}' -Recurse -Force -ErrorAction Stop`, 6000);
          purgedLeftovers += 1;
          leftoverReclaimedBytes += rl.sizeBytes;
        } catch {
          // Skip protected registry keys
        }
      }
    }

    return {
      ok: true,
      programName: name,
      reclaimedBytes: opts.program.sizeBytes + leftoverReclaimedBytes,
      purgedLeftovers,
      restorePointCreated,
      registryBackupCreated,
    };
  } catch (err) {
    return {
      ok: false,
      error: formatWinActionError(err, `Failed to uninstall ${name}.`),
      programName: name,
      reclaimedBytes: 0,
      purgedLeftovers,
      restorePointCreated,
      registryBackupCreated,
    };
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
): Promise<ActionResult> {
  if (process.platform !== 'win32') return { ok: true };
  try {
    if (isDhcp) {
      await runPowerShell(
        `$adapters = Get-NetAdapter | Where-Object Status -eq 'Up'; if (-not $adapters) { throw 'No active network adapter found.' }; foreach ($a in $adapters) { Set-DnsClientServerAddress -InterfaceIndex $a.ifIndex -ResetServerAddresses -ErrorAction Stop }; ipconfig /flushdns | Out-Null`,
        12000
      );
      return { ok: true };
    }
    if (!IPV4_REGEX.test(primary) || !IPV4_REGEX.test(secondary)) {
      return { ok: false, error: 'Invalid IPv4 DNS address format.' };
    }
    await runPowerShell(
      `$adapters = Get-NetAdapter | Where-Object Status -eq 'Up'; if (-not $adapters) { throw 'No active network adapter found.' }; foreach ($a in $adapters) { Set-DnsClientServerAddress -InterfaceIndex $a.ifIndex -ServerAddresses @('${primary}','${secondary}') -ErrorAction Stop }; ipconfig /flushdns | Out-Null`,
      12000
    );
    return { ok: true };
  } catch (err) {
    return {
      ok: false,
      error: formatWinActionError(err, 'Unable to update Windows DNS server addresses.'),
    };
  }
}

export async function flushDnsCacheWindows(): Promise<ActionResult> {
  if (process.platform !== 'win32') return { ok: true };
  try {
    const { stdout } = await execFileAsync('ipconfig.exe', ['/flushdns'], {
      timeout: 8000,
      windowsHide: true,
    });
    return { ok: true, output: stdout.trim() };
  } catch (err) {
    return {
      ok: false,
      error: formatWinActionError(err, 'Failed to flush DNS resolver cache.'),
    };
  }
}

export async function resetNetworkStackWindows(): Promise<ActionResult> {
  if (process.platform !== 'win32') return { ok: true };
  try {
    const out = await runPowerShell(
      `$w = (netsh winsock reset 2>&1) -join ' '; $wCode = $LASTEXITCODE; $i = (netsh int ip reset 2>&1) -join ' '; ipconfig /flushdns | Out-Null; if ($wCode -ne 0 -or $w -match 'elevation|denied') { throw $w }; Write-Output "$w $i"`,
      20000
    );
    return { ok: true, output: out };
  } catch (err) {
    return {
      ok: false,
      error: formatWinActionError(err, 'Winsock / TCP-IP stack reset requires Administrator privileges.'),
    };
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

export async function runRepairTaskWindows(
  taskId: RepairTaskId,
  onProgress?: (ev: OperationProgressEvent) => void
): Promise<RepairRunResult> {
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
      ps = `sfc /scannow 2>&1`;
      timeoutMs = 300000;
      break;
    case 'dism-restore':
      ps = `DISM /Online /Cleanup-Image /RestoreHealth 2>&1`;
      timeoutMs = 300000;
      break;
    case 'wu-reset':
      ps = `
Write-Output "Stopping Windows Update (wuauserv) and BITS services..."
Stop-Service -Name wuauserv,bits -Force -ErrorAction SilentlyContinue
Write-Output "Clearing SoftwareDistribution\\Download payload cache..."
Remove-Item -Path "$env:SystemRoot\\SoftwareDistribution\\Download\\*" -Recurse -Force -ErrorAction SilentlyContinue
Write-Output "Restarting BITS and Windows Update services..."
Start-Service -Name bits,wuauserv -ErrorAction SilentlyContinue
Write-Output "Windows Update cache reset completed."
`;
      timeoutMs = 60000;
      break;
    case 'icon-cache':
      ps = `
Write-Output "Removing iconcache_*.db and thumbcache_*.db files..."
Remove-Item -Path "$env:LOCALAPPDATA\\Microsoft\\Windows\\Explorer\\iconcache_*.db" -Force -ErrorAction SilentlyContinue
Remove-Item -Path "$env:LOCALAPPDATA\\Microsoft\\Windows\\Explorer\\thumbcache_*.db" -Force -ErrorAction SilentlyContinue
Write-Output "Explorer icon & thumbnail cache cleared."
`;
      timeoutMs = 30000;
      break;
    case 'font-cache':
      ps = `
Write-Output "Stopping Windows Font Cache service..."
Stop-Service -Name FontCache -Force -ErrorAction SilentlyContinue
Write-Output "Starting Windows Font Cache service..."
Start-Service -Name FontCache -ErrorAction SilentlyContinue
Write-Output "FontCache service restarted."
`;
      timeoutMs = 30000;
      break;
    case 'temp-spooler':
      ps = `
Write-Output "Stopping Print Spooler service..."
Stop-Service -Name Spooler -Force -ErrorAction SilentlyContinue
Write-Output "Clearing stuck spooler jobs in System32\\spool\\PRINTERS..."
Remove-Item -Path "$env:SystemRoot\\System32\\spool\\PRINTERS\\*" -Force -ErrorAction SilentlyContinue
Write-Output "Starting Print Spooler service..."
Start-Service -Name Spooler -ErrorAction SilentlyContinue
Write-Output "Print Spooler queue cleared and restarted."
`;
      timeoutMs = 30000;
      break;
  }

  onProgress?.({
    operation: 'repair',
    taskId,
    percent: 5,
    message: `Starting ${taskId}...`,
    logLine: `Launching ${taskId} in native PowerShell host...`,
  });

  return await new Promise<RepairRunResult>((resolve) => {
    const encoded = Buffer.from(ps, 'utf16le').toString('base64');
    const child = spawn(
      'powershell.exe',
      ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-EncodedCommand', encoded],
      { windowsHide: true }
    );

    const chunks: string[] = [];
    let buffer = '';
    let lastPercent = 10;
    let settled = false;

    const timer = setTimeout(() => {
      if (settled) return;
      settled = true;
      try {
        child.kill();
      } catch {
        // Ignore kill failure
      }
      resolve({
        taskId,
        ok: false,
        exitCode: 124,
        output: chunks.join('') + '\nTimed out waiting for repair command.',
        durationMs: Date.now() - start,
      });
    }, timeoutMs);

    const flushLine = (rawLine: string) => {
      const cleaned = rawLine.replace(/\0/g, '').trim();
      if (!cleaned) return;
      const pctMatch = cleaned.match(/(\d{1,3}(?:\.\d+)?)\s*%/);
      if (pctMatch) {
        const parsed = Math.min(99, Math.max(lastPercent, Math.round(Number(pctMatch[1]))));
        lastPercent = parsed;
      } else {
        lastPercent = Math.min(95, lastPercent + 6);
      }
      onProgress?.({
        operation: 'repair',
        taskId,
        percent: lastPercent,
        message: cleaned,
        logLine: cleaned,
      });
    };

    const handleChunk = (data: Buffer) => {
      const text = data.toString('utf8');
      chunks.push(text);
      buffer += text;
      const parts = buffer.split(/\r?\n/);
      buffer = parts.pop() ?? '';
      for (const line of parts) {
        flushLine(line);
      }
    };

    child.stdout?.on('data', handleChunk);
    child.stderr?.on('data', handleChunk);

    child.on('error', (err) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolve({
        taskId,
        ok: false,
        exitCode: 1,
        output: err.message || 'Repair command failed to launch.',
        durationMs: Date.now() - start,
      });
    });

    child.on('close', (code) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      if (buffer.trim()) flushLine(buffer);
      const output = chunks.join('').replace(/\0/g, '').trim();
      const exitCode = typeof code === 'number' ? code : 0;
      onProgress?.({
        operation: 'repair',
        taskId,
        percent: 100,
        message: exitCode === 0 ? 'Repair completed.' : `Repair exited with code ${exitCode}.`,
      });
      resolve({
        taskId,
        ok: exitCode === 0,
        exitCode,
        output: output || 'Completed with no console output.',
        durationMs: Date.now() - start,
      });
    });
  });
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
}): Promise<ActionResult> {
  if (process.platform !== 'win32') return { ok: true };
  if (!SAFE_SERVICE_NAME_REGEX.test(opts.name)) {
    return { ok: false, error: `Invalid Windows service name: ${opts.name}` };
  }

  const commands: string[] = [];
  if (opts.startupType && ['Automatic', 'Manual', 'Disabled'].includes(opts.startupType)) {
    commands.push(`Set-Service -Name '${opts.name}' -StartupType ${opts.startupType} -ErrorAction Stop`);
  }
  if (opts.status === 'Running') {
    commands.push(`Start-Service -Name '${opts.name}' -ErrorAction Stop`);
  } else if (opts.status === 'Stopped') {
    commands.push(`Stop-Service -Name '${opts.name}' -Force -ErrorAction Stop`);
  }
  if (commands.length === 0) return { ok: true };

  try {
    await runPowerShell(commands.join('; '), 10000);
    return { ok: true };
  } catch (err) {
    return {
      ok: false,
      error: formatWinActionError(err, `Failed to update service ${opts.name}.`),
    };
  }
}

export async function setScheduledTaskStateWindows(opts: {
  taskPath: string;
  enabled: boolean;
}): Promise<ActionResult> {
  if (process.platform !== 'win32') return { ok: true };
  if (!opts.taskPath || opts.taskPath.length > 260) {
    return { ok: false, error: 'Invalid scheduled task path.' };
  }

  const escaped = opts.taskPath.replace(/'/g, "''");
  const action = opts.enabled ? 'Enable-ScheduledTask' : 'Disable-ScheduledTask';
  const ps = `
$target = Get-ScheduledTask -ErrorAction SilentlyContinue | Where-Object { "$($_.TaskPath)$($_.TaskName)" -eq '${escaped}' } | Select-Object -First 1
if (-not $target) { throw 'Scheduled task not found.' }
${action} -InputObject $target -ErrorAction Stop | Out-Null
`;
  try {
    await runPowerShell(ps, 10000);
    return { ok: true };
  } catch (err) {
    return {
      ok: false,
      error: formatWinActionError(err, `Unable to update scheduled task ${opts.taskPath}.`),
    };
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
    if (dividerIndex < 0) return [];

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
    return items;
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

export async function getStorageDriveRootsWindows(): Promise<StorageNode[]> {
  if (process.platform !== 'win32') return [];
  const ps = `
Get-CimInstance Win32_LogicalDisk -Filter "DriveType=3" | ForEach-Object {
  $used = [int64]($_.Size - $_.FreeSpace)
  [PSCustomObject]@{
    deviceId = "$($_.DeviceID)\\"
    label = if ($_.VolumeName) { [string]$_.VolumeName } else { 'Local Disk' }
    usedBytes = $used
  }
} | ConvertTo-Json -Compress
`;
  try {
    const out = await runPowerShell(ps, 6000);
    if (!out) return [];
    const parsed = JSON.parse(out) as
      | Array<{ deviceId: string; label: string; usedBytes: number }>
      | { deviceId: string; label: string; usedBytes: number };
    const drives = Array.isArray(parsed) ? parsed : [parsed];
    const roots: StorageNode[] = [];
    for (const d of drives) {
      if (!d?.deviceId || !fs.existsSync(d.deviceId)) continue;
      const children: StorageNode[] = [];
      try {
        const entries = await fs.promises.readdir(d.deviceId, { withFileTypes: true });
        for (const entry of entries) {
          if (children.length >= 8) break;
          const full = path.join(d.deviceId, entry.name);
          if (entry.isDirectory()) {
            const quick = await measureDirShallowStatsAsync(full);
            if (quick.sizeBytes > 0) {
              const lower = full.toLowerCase();
              const cat = classifyStorageCategory(lower);
              children.push({
                id: `tree-${Buffer.from(full).toString('hex').slice(0, 12)}`,
                name: entry.name,
                path: full,
                sizeBytes: quick.sizeBytes,
                fileCount: quick.fileCount,
                kind: 'folder',
                category: cat,
                safeToClean: cat === 'cache' || /downloads|backups|temp/i.test(lower),
              });
            }
          }
        }
      } catch {
        // Ignore locked drive root
      }
      children.sort((a, b) => b.sizeBytes - a.sizeBytes);
      roots.push({
        id: `drv-${d.deviceId.replace(/[^a-zA-Z0-9]/g, '').toLowerCase()}`,
        name: `${d.label} (${d.deviceId.slice(0, 2)})`,
        path: d.deviceId,
        sizeBytes: Math.max(0, Number(d.usedBytes) || 0),
        fileCount: children.reduce((s, c) => s + c.fileCount, 0),
        kind: 'drive',
        category: 'system',
        safeToClean: false,
        children,
      });
    }
    return roots;
  } catch {
    return [];
  }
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
  'Software\\Microsoft\\Windows\\CurrentVersion\\Explorer\\StartupApproved\\Run',
  'SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\Explorer\\StartupApproved\\Run',
  'Software\\Microsoft\\Windows\\CurrentVersion\\App Paths\\',
  'SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\App Paths\\',
  'SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\SharedDLLs',
  'SOFTWARE\\WOW6432Node\\Microsoft\\Windows\\CurrentVersion\\SharedDLLs',
  'Software\\Classes\\Applications\\',
  'Software\\Classes\\CLSID\\',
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

  // For key deletion, only allow specific leaf subkeys under App Paths, Applications, or HKCU CLSID\{GUID}
  if (issue.kind === 'key') {
    const isLeafAppPath =
      normalizedLower.startsWith('software\\microsoft\\windows\\currentversion\\app paths\\') ||
      normalizedLower.startsWith('software\\classes\\applications\\');
    const isClsidLeaf =
      issue.hive === 'HKCU' &&
      /^software\\classes\\clsid\\\{[0-9a-f-]{36}\}$/i.test(normalizedLower);
    return (isLeafAppPath || isClsidLeaf) && !normalized.endsWith('\\');
  }

  return true;
}

function getBackupDir(): string {
  const localAppData = process.env.LOCALAPPDATA || path.join(os.homedir(), 'AppData', 'Local');
  const dir = path.join(localAppData, 'RJSP Toolbox', 'Backups');
  fs.mkdirSync(dir, { recursive: true });
  return dir;
}

export async function scanRegistryIssuesWindows(
  onProgress?: (ev: OperationProgressEvent) => void
): Promise<RegistryIssue[] | null> {
  if (process.platform !== 'win32') return null;

  onProgress?.({
    operation: 'registry-scan',
    percent: 15,
    message: 'Scanning HKCU MuiCache, AppCompatFlags, and Startup hives...',
  });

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

# 3. Broken Startup Run & RunOnce entries (HKCU + HKLM) + orphaned StartupApproved
$runTargets = @(
  @{ Hive='HKCU'; Root=[Microsoft.Win32.Registry]::CurrentUser; Path='Software\\Microsoft\\Windows\\CurrentVersion\\Run'; Risk='Safe' },
  @{ Hive='HKCU'; Root=[Microsoft.Win32.Registry]::CurrentUser; Path='Software\\Microsoft\\Windows\\CurrentVersion\\RunOnce'; Risk='Safe' },
  @{ Hive='HKLM'; Root=[Microsoft.Win32.Registry]::LocalMachine; Path='SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\Run'; Risk='Moderate' },
  @{ Hive='HKLM'; Root=[Microsoft.Win32.Registry]::LocalMachine; Path='SOFTWARE\\WOW6432Node\\Microsoft\\Windows\\CurrentVersion\\Run'; Risk='Moderate' }
)
$activeRunNames = [System.Collections.Generic.HashSet[string]]::new([System.StringComparer]::OrdinalIgnoreCase)
foreach ($rt in $runTargets) {
  try {
    $rk = $rt.Root.OpenSubKey($rt.Path, $false)
    if ($rk) {
      foreach ($vn in $rk.GetValueNames()) {
        if ([string]::IsNullOrWhiteSpace($vn)) { continue }
        [void]$activeRunNames.Add($vn)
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

$approvedRoots = @(
  @{ Hive='HKCU'; Root=[Microsoft.Win32.Registry]::CurrentUser; Path='Software\\Microsoft\\Windows\\CurrentVersion\\Explorer\\StartupApproved\\Run'; Risk='Safe' },
  @{ Hive='HKLM'; Root=[Microsoft.Win32.Registry]::LocalMachine; Path='SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\Explorer\\StartupApproved\\Run'; Risk='Moderate' }
)
foreach ($ar in $approvedRoots) {
  try {
    $rk = $ar.Root.OpenSubKey($ar.Path, $false)
    if ($rk) {
      foreach ($vn in $rk.GetValueNames()) {
        if ([string]::IsNullOrWhiteSpace($vn)) { continue }
        if (-not $activeRunNames.Contains($vn)) {
          Add-RegIssue $ar.Hive $ar.Path $vn 'value' 'Startup Entries' $ar.Risk "Orphaned StartupApproved Flag: $vn" 'Windows Task Manager startup toggle entry remains even though its Run launcher was removed.' $null $true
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

# 7. Orphaned per-user COM CLSID InprocServer32 / LocalServer32 registrations (HKCU)
$clsidBase = 'Software\\Classes\\CLSID'
try {
  $rk = [Microsoft.Win32.Registry]::CurrentUser.OpenSubKey($clsidBase, $false)
  if ($rk) {
    $clsidCount = 0
    foreach ($sub in $rk.GetSubKeyNames()) {
      if ($clsidCount -ge 450) { break }
      $clsidCount += 1
      if ($sub -notmatch '^\\{[0-9a-fA-F-]{36}\\}$') { continue }
      foreach ($srvType in @('InprocServer32', 'LocalServer32')) {
        $srvKey = [Microsoft.Win32.Registry]::CurrentUser.OpenSubKey("$clsidBase\\$sub\\$srvType", $false)
        if ($srvKey) {
          $srvVal = [string]$srvKey.GetValue('', '')
          $srvKey.Close()
          $missing = Test-MissingTargetPath $srvVal
          if ($missing) {
            Add-RegIssue 'HKCU' "$clsidBase\\$sub" $null 'key' 'COM & Extensions' 'Safe' "Orphaned COM Server ($srvType)" "Per-user CLSID $sub points to a missing COM DLL or server executable." $missing $true
            break
          }
        }
      }
    }
    $rk.Close()
  }
} catch {}

# 8. Explorer RunMRU & TypedPaths (HKCU, unchecked by default)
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
    onProgress?.({
      operation: 'registry-scan',
      percent: 55,
      message: 'Inspecting App Paths, SharedDLLs, Open-With, COM CLSID & RunMRU...',
    });
    const out = await runPowerShell(ps, 20000);
    onProgress?.({
      operation: 'registry-scan',
      percent: 100,
      message: 'Registry scan complete.',
    });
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


