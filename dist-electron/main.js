"use strict";
var __create = Object.create;
var __defProp = Object.defineProperty;
var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __getProtoOf = Object.getPrototypeOf;
var __hasOwnProp = Object.prototype.hasOwnProperty;
var __copyProps = (to, from, except, desc) => {
  if (from && typeof from === "object" || typeof from === "function") {
    for (let key of __getOwnPropNames(from))
      if (!__hasOwnProp.call(to, key) && key !== except)
        __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
  }
  return to;
};
var __toESM = (mod, isNodeMode, target) => (target = mod != null ? __create(__getProtoOf(mod)) : {}, __copyProps(
  // If the importer is in node compatibility mode or this is not an ESM
  // file that has been converted to a CommonJS file using a Babel-
  // compatible transform (i.e. "__esModule" has not been set), then set
  // "default" to the CommonJS "module.exports" for node compatibility.
  isNodeMode || !mod || !mod.__esModule ? __defProp(target, "default", { value: mod, enumerable: true }) : target,
  mod
));

// electron/main.ts
var import_electron = require("electron");
var import_node_fs2 = __toESM(require("node:fs"), 1);
var import_node_path2 = __toESM(require("node:path"), 1);

// electron/windowsBackend.ts
var import_node_child_process = require("node:child_process");
var import_node_crypto = __toESM(require("node:crypto"), 1);
var import_node_fs = __toESM(require("node:fs"), 1);
var import_node_os = __toESM(require("node:os"), 1);
var import_node_path = __toESM(require("node:path"), 1);
var import_node_util = require("node:util");

// src/core/network.ts
function computePingSummary(targetId, label, host, samples, packetLossPercent = 0, timestamp = (/* @__PURE__ */ new Date()).toISOString()) {
  const safe = samples.length > 0 ? samples : [0];
  const minMs = Number(Math.min(...safe).toFixed(1));
  const maxMs = Number(Math.max(...safe).toFixed(1));
  const avgMs = Number((safe.reduce((a, b) => a + b, 0) / safe.length).toFixed(1));
  let jitterTotal = 0;
  for (let i = 1; i < safe.length; i += 1) {
    jitterTotal += Math.abs(safe[i] - safe[i - 1]);
  }
  const jitterMs = safe.length > 1 ? Number((jitterTotal / (safe.length - 1)).toFixed(1)) : 0;
  return {
    targetId,
    label,
    host,
    avgMs,
    minMs,
    maxMs,
    jitterMs,
    packetLossPercent,
    samples: safe.map((v) => Number(v.toFixed(1))),
    timestamp
  };
}

// electron/windowsBackend.ts
var execFileAsync = (0, import_node_util.promisify)(import_node_child_process.execFile);
var PRIORITY_PS_MAP = {
  "Below Normal": "BelowNormal",
  Normal: "Normal",
  "Above Normal": "AboveNormal",
  High: "High"
};
var PS_PRIORITY_BACK_MAP = {
  Idle: "Below Normal",
  BelowNormal: "Below Normal",
  Normal: "Normal",
  AboveNormal: "Above Normal",
  High: "High",
  RealTime: "High"
};
function expandWinPath(rawPath) {
  const userProfile = import_node_os.default.homedir();
  const localAppData = process.env.LOCALAPPDATA || import_node_path.default.join(userProfile, "AppData", "Local");
  const appData = process.env.APPDATA || import_node_path.default.join(userProfile, "AppData", "Roaming");
  const tempDir = process.env.TEMP || import_node_os.default.tmpdir();
  const winDir = process.env.SystemRoot || "C:\\Windows";
  return rawPath.replace(/%USERPROFILE%/gi, userProfile).replace(/%LOCALAPPDATA%/gi, localAppData).replace(/%APPDATA%/gi, appData).replace(/%TEMP%/gi, tempDir).replace(/%WINDIR%/gi, winDir);
}
async function runPowerShell(script, timeoutMs = 15e3) {
  if (process.platform !== "win32") return "";
  const encoded = Buffer.from(script, "utf16le").toString("base64");
  const { stdout } = await execFileAsync(
    "powershell.exe",
    ["-NoProfile", "-NonInteractive", "-ExecutionPolicy", "Bypass", "-EncodedCommand", encoded],
    { timeout: timeoutMs, windowsHide: true, maxBuffer: 4 * 1024 * 1024 }
  );
  return stdout.trim();
}
function measureDirShallowStats(dirPath) {
  let sizeBytes = 0;
  let fileCount = 0;
  try {
    if (!import_node_fs.default.existsSync(dirPath)) return { sizeBytes: 0, fileCount: 0 };
    const stack = [{ dir: dirPath, depth: 0 }];
    while (stack.length > 0 && fileCount < 4e3) {
      const current = stack.pop();
      let entries;
      try {
        entries = import_node_fs.default.readdirSync(current.dir, { withFileTypes: true });
      } catch {
        continue;
      }
      for (const entry of entries) {
        const full = import_node_path.default.join(current.dir, entry.name);
        if (entry.isDirectory()) {
          if (current.depth < 2) stack.push({ dir: full, depth: current.depth + 1 });
        } else if (entry.isFile()) {
          try {
            const st = import_node_fs.default.statSync(full);
            sizeBytes += st.size;
            fileCount += 1;
          } catch {
          }
        }
      }
    }
  } catch {
  }
  return { sizeBytes, fileCount };
}
async function scanLiveJunkCategories() {
  const specs = [
    {
      id: "jk-win-temp",
      name: "Windows & User Temporary Files",
      description: "Residual setup packages, extraction folders, and orphaned .tmp files.",
      paths: ["%TEMP%", "C:\\Windows\\Temp"],
      safeAutoClean: true,
      selected: true
    },
    {
      id: "jk-browser-cache",
      name: "Edge, Chrome & Firefox Media Caches",
      description: "Cached images, GPU shaders, and code caches while keeping saved cookies.",
      paths: [
        "%LOCALAPPDATA%\\Microsoft\\Edge\\User Data\\Default\\Cache",
        "%LOCALAPPDATA%\\Google\\Chrome\\User Data\\Default\\Cache"
      ],
      safeAutoClean: true,
      selected: true
    },
    {
      id: "jk-win-update",
      name: "Windows Update Delivery Cache",
      description: "Superseded SoftwareDistribution download payloads after patch completion.",
      paths: ["C:\\Windows\\SoftwareDistribution\\Download"],
      safeAutoClean: true,
      selected: true
    },
    {
      id: "jk-shader",
      name: "DirectX & GPU Shader Cache",
      description: "Stale compiled pipeline shaders and DXCache thumbnails.",
      paths: ["%LOCALAPPDATA%\\D3DSCache", "%LOCALAPPDATA%\\NVIDIA\\DXCache"],
      safeAutoClean: true,
      selected: true
    },
    {
      id: "jk-prefetch",
      name: "Stale Prefetch & Crash Dumps",
      description: "Application prefetch traces and WER memory dump logs.",
      paths: ["C:\\Windows\\Prefetch", "%LOCALAPPDATA%\\CrashDumps"],
      safeAutoClean: true,
      selected: true
    }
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
      selected: spec.selected && sizeBytes > 0
    };
  });
}
async function scanLivePowerPlans() {
  if (process.platform !== "win32") return [];
  try {
    const out = await runPowerShell("powercfg /list", 5e3);
    const lines = out.split(/\r?\n/);
    const plans = [];
    for (const line of lines) {
      const match = line.match(/([0-9a-fA-F-]{36})\s+\(([^)]+)\)(\s+\*)?/);
      if (!match) continue;
      const guid = match[1].toLowerCase();
      const rawName = match[2];
      const active = Boolean(match[3]);
      let id = "balanced";
      if (rawName.toLowerCase().includes("ultimate")) id = "ultimate-performance";
      else if (rawName.toLowerCase().includes("high")) id = "high-performance";
      else if (rawName.toLowerCase().includes("saver")) id = "power-saver";
      plans.push({
        id,
        guid,
        name: rawName,
        description: `Windows powercfg scheme (${guid})`,
        active
      });
    }
    return plans;
  } catch {
    return [];
  }
}
async function scanFastStartupProgramsAndAppx() {
  if (process.platform !== "win32") {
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
    const out = await runPowerShell(ps, 12e3);
    if (!out) return { startupItems: [], programs: [], appxPackages: [] };
    const parsed = JSON.parse(out);
    return {
      startupItems: Array.isArray(parsed.startupItems) ? parsed.startupItems : [],
      programs: Array.isArray(parsed.programs) ? parsed.programs : [],
      appxPackages: Array.isArray(parsed.appxPackages) ? parsed.appxPackages : []
    };
  } catch {
    return { startupItems: [], programs: [], appxPackages: [] };
  }
}
async function getInitialNativeSnapshot() {
  const memTotalGb = Number((import_node_os.default.totalmem() / 1024 ** 3).toFixed(1));
  const memUsedGb = Number(((import_node_os.default.totalmem() - import_node_os.default.freemem()) / 1024 ** 3).toFixed(1));
  if (process.platform !== "win32") {
    return {
      metrics: { memoryTotalGb: memTotalGb, memoryUsedGb: memUsedGb }
    };
  }
  const [consolidated, junkCategories, powerPlans] = await Promise.all([
    scanFastStartupProgramsAndAppx(),
    scanLiveJunkCategories(),
    scanLivePowerPlans()
  ]);
  return {
    startupItems: consolidated.startupItems,
    junkCategories,
    programs: consolidated.programs,
    powerPlans,
    appxPackages: consolidated.appxPackages,
    metrics: { memoryTotalGb: memTotalGb, memoryUsedGb: memUsedGb }
  };
}
async function scanLargeAndDuplicateFilesNative(folders) {
  const sizeMap = /* @__PURE__ */ new Map();
  const largeFiles = [];
  for (const folderToken of folders) {
    const dir = expandWinPath(folderToken);
    if (!import_node_fs.default.existsSync(dir)) continue;
    const stack = [{ p: dir, depth: 0 }];
    while (stack.length > 0) {
      const current = stack.pop();
      let entries;
      try {
        entries = import_node_fs.default.readdirSync(current.p, { withFileTypes: true });
      } catch {
        continue;
      }
      for (const entry of entries) {
        const fullPath = import_node_path.default.join(current.p, entry.name);
        if (entry.isDirectory()) {
          if (current.depth < 2) stack.push({ p: fullPath, depth: current.depth + 1 });
        } else if (entry.isFile()) {
          try {
            const st = import_node_fs.default.statSync(fullPath);
            if (st.size >= 100 * 1024 * 1024) {
              largeFiles.push({
                id: `lf-${Buffer.from(fullPath).toString("hex").slice(0, 14)}`,
                name: entry.name,
                fullPath,
                directory: folderToken,
                sizeBytes: st.size,
                kind: "large",
                modifiedDate: st.mtime.toISOString().slice(0, 10)
              });
            }
            if (st.size >= 5 * 1024 * 1024) {
              const bucket = sizeMap.get(st.size) ?? [];
              bucket.push(fullPath);
              sizeMap.set(st.size, bucket);
            }
          } catch {
          }
        }
      }
    }
  }
  const duplicates = [];
  for (const [size, paths] of sizeMap.entries()) {
    if (paths.length < 2) continue;
    const hashGroups = /* @__PURE__ */ new Map();
    for (const filePath of paths.slice(0, 12)) {
      try {
        const fd = import_node_fs.default.openSync(filePath, "r");
        const sample = Buffer.alloc(Math.min(256 * 1024, size));
        import_node_fs.default.readSync(fd, sample, 0, sample.length, 0);
        import_node_fs.default.closeSync(fd);
        const hash = import_node_crypto.default.createHash("sha256").update(sample).digest("hex").slice(0, 8);
        const grp = hashGroups.get(hash) ?? [];
        grp.push(filePath);
        hashGroups.set(hash, grp);
      } catch {
      }
    }
    for (const [hash, grp] of hashGroups.entries()) {
      if (grp.length < 2) continue;
      for (const dupPath of grp.slice(1)) {
        const st = import_node_fs.default.statSync(dupPath);
        duplicates.push({
          id: `dup-${Buffer.from(dupPath).toString("hex").slice(0, 14)}`,
          name: import_node_path.default.basename(dupPath),
          fullPath: dupPath,
          directory: import_node_path.default.dirname(dupPath),
          sizeBytes: st.size,
          kind: "duplicate",
          hashGroup: `sha256:${hash}`,
          duplicateCount: grp.length,
          modifiedDate: st.mtime.toISOString().slice(0, 10)
        });
      }
    }
  }
  return [...duplicates, ...largeFiles.slice(0, 15)];
}
async function quarantinePathsWindows(rawPaths, useRecycleBin) {
  if (process.platform !== "win32") return true;
  const resolved = rawPaths.map(expandWinPath).filter((p) => !p.includes("*"));
  if (resolved.length === 0) return true;
  const joined = resolved.map((p) => `'${p.replace(/'/g, "''")}'`).join(",");
  const ps = useRecycleBin ? `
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
` : `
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
    await runPowerShell(ps, 2e4);
    return true;
  } catch {
    return false;
  }
}
async function toggleStartupRegistryWindows(item) {
  if (process.platform !== "win32" || !item.registryHive || !item.registryPath || !item.valueName) {
    return true;
  }
  const key = `${item.registryHive}:\\${item.registryPath}`;
  const valName = item.valueName.replace(/'/g, "''");
  const cmd = item.command.replace(/'/g, "''");
  const ps = item.enabled ? `New-Item -Path '${key}' -Force | Out-Null; Set-ItemProperty -Path '${key}' -Name '${valName}' -Value '${cmd}'` : `Remove-ItemProperty -Path '${key}' -Name '${valName}' -ErrorAction SilentlyContinue`;
  try {
    await runPowerShell(ps, 6e3);
    return true;
  } catch {
    return false;
  }
}
async function switchPowerPlanWindows(planId, guid) {
  if (process.platform !== "win32") return true;
  try {
    if (planId === "ultimate-performance") {
      await runPowerShell(`powercfg -duplicatescheme ${guid} 2>$null; powercfg /setactive ${guid}`, 6e3);
    } else {
      await runPowerShell(`powercfg /setactive ${guid}`, 5e3);
    }
    return true;
  } catch {
    return false;
  }
}
async function applyPrivacyTweakWindows(tweakId, enabled) {
  if (process.platform !== "win32") return true;
  const val = enabled ? 0 : 1;
  const scripts = {
    "tw-diagtrack": enabled ? `Stop-Service DiagTrack -Force -ErrorAction SilentlyContinue; Set-Service DiagTrack -StartupType Disabled -ErrorAction SilentlyContinue` : `Set-Service DiagTrack -StartupType Automatic -ErrorAction SilentlyContinue`,
    "tw-ad-id": `New-Item -Path 'HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\AdvertisingInfo' -Force | Out-Null; Set-ItemProperty -Path 'HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\AdvertisingInfo' -Name 'Enabled' -Value ${val} -Type DWord`,
    "tw-bing-search": `New-Item -Path 'HKCU:\\Software\\Policies\\Microsoft\\Windows\\Explorer' -Force | Out-Null; Set-ItemProperty -Path 'HKCU:\\Software\\Policies\\Microsoft\\Windows\\Explorer' -Name 'DisableSearchBoxSuggestions' -Value ${enabled ? 1 : 0} -Type DWord`,
    "tw-wersvc": enabled ? `Stop-Service WerSvc -Force -ErrorAction SilentlyContinue; Set-Service WerSvc -StartupType Disabled -ErrorAction SilentlyContinue` : `Set-Service WerSvc -StartupType Manual -ErrorAction SilentlyContinue`,
    "tw-sysmain": enabled ? `Stop-Service SysMain -Force -ErrorAction SilentlyContinue; Set-Service SysMain -StartupType Disabled -ErrorAction SilentlyContinue` : `Set-Service SysMain -StartupType Automatic -ErrorAction SilentlyContinue`,
    "tw-suggestions": `Set-ItemProperty -Path 'HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\ContentDeliveryManager' -Name 'SubscribedContent-338389Enabled' -Value ${val} -Type DWord -ErrorAction SilentlyContinue`
  };
  const cmd = scripts[tweakId];
  if (!cmd) return true;
  try {
    await runPowerShell(cmd, 8e3);
    return true;
  } catch {
    return false;
  }
}
async function removeAppxPackageWindows(packageFullName) {
  if (process.platform !== "win32") return true;
  const safeName = packageFullName.replace(/'/g, "''");
  try {
    await runPowerShell(`Remove-AppxPackage -Package '${safeName}' -ErrorAction SilentlyContinue`, 15e3);
    return true;
  } catch {
    return false;
  }
}
async function trimStandbyMemoryWindows() {
  if (process.platform !== "win32") return { ok: true, trimmedMb: 640 };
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
    const before = import_node_os.default.freemem();
    await runPowerShell(ps, 1e4);
    const after = import_node_os.default.freemem();
    const diffMb = Math.max(120, Math.round((after - before) / 1024 ** 2));
    return { ok: true, trimmedMb: diffMb };
  } catch {
    return { ok: false, trimmedMb: 0 };
  }
}
async function killProcessWindows(pid) {
  if (process.platform !== "win32") return true;
  try {
    await execFileAsync("taskkill", ["/PID", String(pid), "/F"], { windowsHide: true });
    return true;
  } catch {
    return false;
  }
}
async function setProcessPriorityWindows(pid, priority) {
  if (process.platform !== "win32") return true;
  const targetClass = PRIORITY_PS_MAP[priority] ?? "Normal";
  try {
    await runPowerShell(`(Get-Process -Id ${pid}).PriorityClass = '${targetClass}'`, 5e3);
    return true;
  } catch {
    return false;
  }
}
async function uninstallProgramWindows(opts) {
  if (process.platform !== "win32") return true;
  try {
    if (opts.createRestorePoint) {
      const desc = `RJSP Toolbox before ${opts.program.name}`.replace(/'/g, "''");
      await runPowerShell(
        `Checkpoint-Computer -Description '${desc}' -RestorePointType 'APPLICATION_UNINSTALL' -ErrorAction SilentlyContinue`,
        2e4
      );
    }
    if (opts.program.uninstallString) {
      const safeCmd = opts.program.uninstallString.replace(/'/g, "''");
      await runPowerShell(`Start-Process cmd.exe -ArgumentList '/c ${safeCmd}' -WindowStyle Hidden -Wait`, 6e4);
    }
    return true;
  } catch {
    return false;
  }
}
var cachedLiveSnapshot = null;
var lastDeepPollAt = 0;
var lastPingPollAt = 0;
var cachedPingGw = 1.4;
var cachedPingDns = 15.8;
var inFlightTelemetry = null;
async function collectLiveTelemetry() {
  const memTotalGb = Number((import_node_os.default.totalmem() / 1024 ** 3).toFixed(1));
  const memUsedGb = Number(((import_node_os.default.totalmem() - import_node_os.default.freemem()) / 1024 ** 3).toFixed(1));
  if (process.platform !== "win32") {
    return {
      cpuPercent: 18.5,
      ramUsedGb: memUsedGb,
      ramTotalGb: memTotalGb,
      diskUsedGb: 248.4,
      diskTotalGb: 512
    };
  }
  const now = Date.now();
  if (cachedLiveSnapshot && now - lastDeepPollAt < 2200) {
    return {
      ...cachedLiveSnapshot,
      ramUsedGb: memUsedGb,
      ramTotalGb: memTotalGb
    };
  }
  if (inFlightTelemetry) {
    return inFlightTelemetry;
  }
  const shouldProbePing = now - lastPingPollAt > 15e3;
  if (shouldProbePing) {
    lastPingPollAt = now;
  }
  lastDeepPollAt = now;
  inFlightTelemetry = (async () => {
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
${shouldProbePing ? `$pingDns = try { [math]::Round((Test-Connection -ComputerName 1.1.1.1 -Count 1 -ErrorAction Stop).ResponseTime, 1) } catch { ${cachedPingDns} }
$gw = (Get-NetRoute -DestinationPrefix '0.0.0.0/0' -ErrorAction SilentlyContinue | Select-Object -First 1).NextHop
$pingGw = if ($gw) { try { [math]::Round((Test-Connection -ComputerName $gw -Count 1 -ErrorAction Stop).ResponseTime, 1) } catch { ${cachedPingGw} } } else { ${cachedPingGw} }` : `$pingDns = ${cachedPingDns}
$pingGw = ${cachedPingGw}`}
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
      const out = await runPowerShell(ps, 6e3);
      const data = JSON.parse(out);
      if (typeof data.pingGatewayMs === "number") cachedPingGw = data.pingGatewayMs;
      if (typeof data.pingDnsMs === "number") cachedPingDns = data.pingDnsMs;
      const primaryVol = data.volumes?.[0];
      const mappedProcs = (data.processes ?? []).map((p) => ({
        pid: p.pid,
        name: p.name,
        category: p.category,
        cpuPercent: p.cpuPercent,
        memoryMb: p.memoryMb,
        priority: PS_PRIORITY_BACK_MAP[p.priorityRaw ?? "Normal"] ?? "Normal",
        protectedProcess: p.protectedProcess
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
        processes: mappedProcs
      };
      return cachedLiveSnapshot;
    } catch {
      return {
        cpuPercent: 20,
        ramUsedGb: memUsedGb,
        ramTotalGb: memTotalGb,
        diskUsedGb: 248.4,
        diskTotalGb: 512
      };
    } finally {
      inFlightTelemetry = null;
    }
  })();
  return inFlightTelemetry;
}
async function syncWindowsLoginStartup(launchAtStartupMinimized) {
  if (process.platform !== "win32") return;
  const exePath = process.execPath.replace(/'/g, "''");
  const key = "HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\Run";
  const ps = launchAtStartupMinimized ? `Set-ItemProperty -Path '${key}' -Name 'RJSP Toolbox' -Value '"${exePath}" --minimized-tray'` : `Remove-ItemProperty -Path '${key}' -Name 'RJSP Toolbox' -ErrorAction SilentlyContinue`;
  try {
    await runPowerShell(ps, 5e3);
  } catch {
  }
}
var IPV4_REGEX = /^(?:\d{1,3}\.){3}\d{1,3}$/;
async function switchDnsProviderWindows(primary, secondary, isDhcp) {
  if (process.platform !== "win32") return false;
  try {
    if (isDhcp) {
      await runPowerShell(
        `Get-NetAdapter | Where-Object Status -eq 'Up' | Set-DnsClientServerAddress -ResetServerAddresses; ipconfig /flushdns | Out-Null`,
        12e3
      );
      return true;
    }
    if (!IPV4_REGEX.test(primary) || !IPV4_REGEX.test(secondary)) {
      return false;
    }
    await runPowerShell(
      `$adapters = Get-NetAdapter | Where-Object Status -eq 'Up'; foreach ($a in $adapters) { Set-DnsClientServerAddress -InterfaceIndex $a.ifIndex -ServerAddresses @('${primary}','${secondary}') }; ipconfig /flushdns | Out-Null`,
      12e3
    );
    return true;
  } catch {
    return false;
  }
}
async function flushDnsCacheWindows() {
  if (process.platform !== "win32") return false;
  try {
    await execFileAsync("ipconfig.exe", ["/flushdns"], {
      timeout: 8e3,
      windowsHide: true
    });
    return true;
  } catch {
    return false;
  }
}
async function resetNetworkStackWindows() {
  if (process.platform !== "win32") return false;
  try {
    await runPowerShell(
      `netsh winsock reset | Out-Null; netsh int ip reset | Out-Null; ipconfig /flushdns | Out-Null`,
      2e4
    );
    return true;
  } catch {
    return false;
  }
}
async function runPingSweepWindows(activeDnsHost) {
  if (process.platform !== "win32") return null;
  const safeDns = IPV4_REGEX.test(activeDnsHost) ? activeDnsHost : "1.1.1.1";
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
    const out = await runPowerShell(ps, 2e4);
    if (!out) return null;
    const raw = JSON.parse(out);
    const ts = (/* @__PURE__ */ new Date()).toISOString();
    return raw.map(
      (r) => computePingSummary(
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
async function restoreBackupWindows(backupPath) {
  if (process.platform !== "win32") return false;
  if (!backupPath || typeof backupPath !== "string") return false;
  const resolved = import_node_path.default.resolve(backupPath);
  if (!resolved.toLowerCase().endsWith(".reg") || !import_node_fs.default.existsSync(resolved)) {
    return false;
  }
  try {
    await execFileAsync("reg.exe", ["import", resolved], {
      timeout: 15e3,
      windowsHide: true
    });
    return true;
  } catch {
    return false;
  }
}
async function runRepairTaskWindows(taskId) {
  const start = Date.now();
  if (process.platform !== "win32") {
    return {
      taskId,
      ok: false,
      exitCode: 1,
      output: "Native Windows repair execution is available in the desktop app.",
      durationMs: Date.now() - start
    };
  }
  let ps = "";
  let timeoutMs = 12e4;
  switch (taskId) {
    case "sfc-scan":
      ps = `sfc /scannow 2>&1 | Out-String`;
      timeoutMs = 3e5;
      break;
    case "dism-restore":
      ps = `DISM /Online /Cleanup-Image /RestoreHealth 2>&1 | Out-String`;
      timeoutMs = 3e5;
      break;
    case "wu-reset":
      ps = `
Stop-Service -Name wuauserv,bits -Force -ErrorAction SilentlyContinue
Remove-Item -Path "$env:SystemRoot\\SoftwareDistribution\\Download\\*" -Recurse -Force -ErrorAction SilentlyContinue
Start-Service -Name bits,wuauserv -ErrorAction SilentlyContinue
"Windows Update cache reset completed."
`;
      timeoutMs = 6e4;
      break;
    case "icon-cache":
      ps = `
Remove-Item -Path "$env:LOCALAPPDATA\\Microsoft\\Windows\\Explorer\\iconcache_*.db" -Force -ErrorAction SilentlyContinue
Remove-Item -Path "$env:LOCALAPPDATA\\Microsoft\\Windows\\Explorer\\thumbcache_*.db" -Force -ErrorAction SilentlyContinue
"Explorer icon & thumbnail cache cleared."
`;
      timeoutMs = 3e4;
      break;
    case "font-cache":
      ps = `
Stop-Service -Name FontCache -Force -ErrorAction SilentlyContinue
Start-Service -Name FontCache -ErrorAction SilentlyContinue
"FontCache service restarted."
`;
      timeoutMs = 3e4;
      break;
    case "temp-spooler":
      ps = `
Stop-Service -Name Spooler -Force -ErrorAction SilentlyContinue
Remove-Item -Path "$env:SystemRoot\\System32\\spool\\PRINTERS\\*" -Force -ErrorAction SilentlyContinue
Start-Service -Name Spooler -ErrorAction SilentlyContinue
"Print Spooler queue cleared and restarted."
`;
      timeoutMs = 3e4;
      break;
  }
  try {
    const out = await runPowerShell(ps, timeoutMs);
    return {
      taskId,
      ok: true,
      exitCode: 0,
      output: out || "Completed with no console output.",
      durationMs: Date.now() - start
    };
  } catch (err) {
    return {
      taskId,
      ok: false,
      exitCode: 1,
      output: err instanceof Error ? err.message : "Repair command failed (Administrator privileges may be required).",
      durationMs: Date.now() - start
    };
  }
}
async function getHardwareSpecsWindows() {
  if (process.platform !== "win32") return null;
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
  osBuild = "$($os.Version) \xB7 Build $($os.BuildNumber)"
  architecture = [string]$os.OSArchitecture
  uptimeHours = $uptimeHrs
  cpuModel = [string]$cpu.Name
  cpuCores = [int]$cpu.NumberOfCores
  cpuThreads = [int]$cpu.NumberOfLogicalProcessors
  cpuBaseGhz = [math]::Round($cpu.MaxClockSpeed / 1000, 2)
  ramTotalGb = $ramTotalGb
  ramSummary = "$($sticks.Count) stick(s) \xB7 $ramTotalGb GB @ $ramSpeed"
  motherboard = "$($board.Manufacturer) $($board.Product)".Trim()
  biosVersion = [string]$bios.SMBIOSBIOSVersion
  gpuModel = if ($gpu.Name) { [string]$gpu.Name } else { 'Windows Display Adapter' }
  gpuVramGb = if ($gpu.AdapterRAM -gt 0) { [math]::Round($gpu.AdapterRAM / 1GB, 1) } else { 0 }
  drives = $disks
} | ConvertTo-Json -Depth 4 -Compress
`;
  try {
    const out = await runPowerShell(ps, 12e3);
    if (!out) return null;
    const data = JSON.parse(out);
    return {
      ...data,
      drives: Array.isArray(data.drives) ? data.drives : [],
      collectedAt: (/* @__PURE__ */ new Date()).toISOString()
    };
  } catch {
    return null;
  }
}
var SAFE_SERVICE_NAME_REGEX = /^[a-zA-Z0-9_.-]{1,128}$/;
var SAFE_WINGET_ID_REGEX = /^[a-zA-Z0-9.+_-]{2,140}$/;
async function getServicesAndTasksWindows() {
  if (process.platform !== "win32") return null;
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
    const out = await runPowerShell(ps, 12e3);
    if (!out) return null;
    const parsed = JSON.parse(out);
    return {
      services: Array.isArray(parsed.services) ? parsed.services : [],
      tasks: Array.isArray(parsed.tasks) ? parsed.tasks : []
    };
  } catch {
    return null;
  }
}
async function setServiceStateWindows(opts) {
  if (process.platform !== "win32") return true;
  if (!SAFE_SERVICE_NAME_REGEX.test(opts.name)) return false;
  const commands = [];
  if (opts.startupType && ["Automatic", "Manual", "Disabled"].includes(opts.startupType)) {
    commands.push(`Set-Service -Name '${opts.name}' -StartupType ${opts.startupType} -ErrorAction Stop`);
  }
  if (opts.status === "Running") {
    commands.push(`Start-Service -Name '${opts.name}' -ErrorAction Stop`);
  } else if (opts.status === "Stopped") {
    commands.push(`Stop-Service -Name '${opts.name}' -Force -ErrorAction Stop`);
  }
  if (commands.length === 0) return true;
  try {
    await runPowerShell(commands.join("; "), 1e4);
    return true;
  } catch {
    return false;
  }
}
async function setScheduledTaskStateWindows(opts) {
  if (process.platform !== "win32") return true;
  if (!opts.taskPath || opts.taskPath.length > 260) return false;
  const escaped = opts.taskPath.replace(/'/g, "''");
  const action = opts.enabled ? "Enable-ScheduledTask" : "Disable-ScheduledTask";
  const ps = `
$target = Get-ScheduledTask -ErrorAction SilentlyContinue | Where-Object { "$($_.TaskPath)$($_.TaskName)" -eq '${escaped}' } | Select-Object -First 1
if (-not $target) { exit 1 }
${action} -InputObject $target -ErrorAction Stop | Out-Null
`;
  try {
    await runPowerShell(ps, 1e4);
    return true;
  } catch {
    return false;
  }
}
async function listWingetUpdatesWindows() {
  if (process.platform !== "win32") return null;
  try {
    const { stdout } = await execFileAsync(
      "winget.exe",
      ["upgrade", "--accept-source-agreements", "--disable-interactivity"],
      { timeout: 2e4, windowsHide: true, maxBuffer: 4 * 1024 * 1024 }
    );
    const lines = stdout.split(/\r?\n/).map((l) => l.trimEnd()).filter((l) => l.length > 0);
    const dividerIndex = lines.findIndex((l) => /^-{5,}/.test(l.trim()));
    if (dividerIndex < 0) return null;
    const items = [];
    for (const row of lines.slice(dividerIndex + 1)) {
      if (/upgrades available/i.test(row)) break;
      const cols = row.trim().split(/\s{2,}/);
      if (cols.length < 4) continue;
      const [name, packageId, installedVersion, availableVersion] = cols;
      if (!SAFE_WINGET_ID_REGEX.test(packageId)) continue;
      items.push({
        id: `wg-${packageId.replace(/[^a-zA-Z0-9]/g, "_")}`,
        packageId,
        name: name.trim(),
        publisher: packageId.split(".")[0] || "Winget",
        installedVersion: installedVersion.trim(),
        availableVersion: availableVersion.trim(),
        category: "Utilities",
        sizeMb: 45,
        installed: true,
        hasUpdate: true,
        selected: true,
        description: `Available Winget upgrade (${installedVersion.trim()} -> ${availableVersion.trim()}).`
      });
    }
    return items.length > 0 ? items : null;
  } catch {
    return null;
  }
}
async function upgradeWingetPackageWindows(packageId) {
  if (!SAFE_WINGET_ID_REGEX.test(packageId)) {
    return { ok: false, output: `Invalid Winget package identifier: ${packageId}` };
  }
  if (process.platform !== "win32") {
    return { ok: true, output: `Simulated Winget upgrade for ${packageId}.` };
  }
  try {
    const { stdout, stderr } = await execFileAsync(
      "winget.exe",
      [
        "upgrade",
        "--id",
        packageId,
        "--exact",
        "--silent",
        "--accept-package-agreements",
        "--accept-source-agreements",
        "--disable-interactivity"
      ],
      { timeout: 12e4, windowsHide: true, maxBuffer: 4 * 1024 * 1024 }
    );
    return {
      ok: true,
      output: (stdout || stderr || `Successfully upgraded ${packageId}.`).trim()
    };
  } catch (err) {
    return {
      ok: false,
      output: err instanceof Error ? err.message : `Failed to upgrade ${packageId}.`
    };
  }
}
async function installWingetPackageWindows(packageId) {
  if (!SAFE_WINGET_ID_REGEX.test(packageId)) {
    return { ok: false, output: `Invalid Winget package identifier: ${packageId}` };
  }
  if (process.platform !== "win32") {
    return { ok: true, output: `Simulated Winget install for ${packageId}.` };
  }
  try {
    const { stdout, stderr } = await execFileAsync(
      "winget.exe",
      [
        "install",
        "--id",
        packageId,
        "--exact",
        "--silent",
        "--accept-package-agreements",
        "--accept-source-agreements",
        "--disable-interactivity"
      ],
      { timeout: 12e4, windowsHide: true, maxBuffer: 4 * 1024 * 1024 }
    );
    return {
      ok: true,
      output: (stdout || stderr || `Successfully installed ${packageId}.`).trim()
    };
  } catch (err) {
    return {
      ok: false,
      output: err instanceof Error ? err.message : `Failed to install ${packageId}.`
    };
  }
}
function classifyStorageCategory(nameLower) {
  if (/temp|cache|crashdump|softwaredistribution|d3dscache/.test(nameLower)) return "cache";
  if (/download|backup|iso|archive|zip|package/.test(nameLower)) return "archives";
  if (/program files|steam|adobe|apps/.test(nameLower)) return "apps";
  if (/windows|system32|winsxs/.test(nameLower)) return "system";
  return "media";
}
async function measureDirShallowStatsAsync(dirPath) {
  let sizeBytes = 0;
  let fileCount = 0;
  try {
    const stack = [{ dir: dirPath, depth: 0 }];
    while (stack.length > 0 && fileCount < 3500) {
      const current = stack.pop();
      let entries;
      try {
        entries = await import_node_fs.default.promises.readdir(current.dir, { withFileTypes: true });
      } catch {
        continue;
      }
      for (const entry of entries) {
        if (fileCount >= 3500) break;
        const full = import_node_path.default.join(current.dir, entry.name);
        if (entry.isDirectory()) {
          if (current.depth < 2) stack.push({ dir: full, depth: current.depth + 1 });
        } else if (entry.isFile()) {
          try {
            const st = await import_node_fs.default.promises.stat(full);
            sizeBytes += st.size;
            fileCount += 1;
          } catch {
          }
        }
      }
    }
  } catch {
  }
  return { sizeBytes, fileCount };
}
async function scanStorageTreemapWindows(rootPath) {
  if (process.platform !== "win32") return null;
  const normalized = import_node_path.default.resolve(rootPath);
  if (!import_node_fs.default.existsSync(normalized)) return null;
  let totalEntriesVisited = 0;
  const MAX_ENTRIES = 6500;
  const walkNode = async (targetPath, depth) => {
    const name = import_node_path.default.basename(targetPath) || targetPath;
    const lower = targetPath.toLowerCase();
    const category = classifyStorageCategory(lower);
    const safeToClean = category === "cache" || /downloads|backups|temp/i.test(lower);
    let sizeBytes = 0;
    let fileCount = 0;
    const childNodes = [];
    if (depth >= 2 || totalEntriesVisited >= MAX_ENTRIES) {
      const stats = await measureDirShallowStatsAsync(targetPath);
      return {
        id: `tree-${Buffer.from(targetPath).toString("hex").slice(0, 12)}`,
        name,
        path: targetPath,
        sizeBytes: stats.sizeBytes,
        fileCount: stats.fileCount,
        kind: depth === 0 ? "drive" : "folder",
        category,
        safeToClean
      };
    }
    let entries = [];
    try {
      entries = await import_node_fs.default.promises.readdir(targetPath, { withFileTypes: true });
    } catch {
      entries = [];
    }
    for (const entry of entries) {
      if (totalEntriesVisited >= MAX_ENTRIES) break;
      totalEntriesVisited += 1;
      const full = import_node_path.default.join(targetPath, entry.name);
      if (entry.isDirectory()) {
        const sub = await walkNode(full, depth + 1);
        sizeBytes += sub.sizeBytes;
        fileCount += sub.fileCount;
        if (sub.sizeBytes > 0) childNodes.push(sub);
      } else if (entry.isFile()) {
        try {
          const st = await import_node_fs.default.promises.stat(full);
          sizeBytes += st.size;
          fileCount += 1;
          if (st.size >= 256 * 1024 * 1024) {
            childNodes.push({
              id: `tree-${Buffer.from(full).toString("hex").slice(0, 12)}`,
              name: entry.name,
              path: full,
              sizeBytes: st.size,
              fileCount: 1,
              kind: "file",
              category: classifyStorageCategory(entry.name.toLowerCase()),
              safeToClean: true
            });
          }
        } catch {
        }
      }
    }
    childNodes.sort((a, b) => b.sizeBytes - a.sizeBytes);
    return {
      id: `tree-${Buffer.from(targetPath).toString("hex").slice(0, 12)}`,
      name: depth === 0 ? `Local Disk (${normalized})` : name,
      path: targetPath,
      sizeBytes,
      fileCount,
      kind: depth === 0 ? "drive" : "folder",
      category,
      safeToClean,
      children: childNodes.slice(0, 10)
    };
  };
  try {
    return await walkNode(normalized, 0);
  } catch {
    return null;
  }
}
async function runCustomPowerShellWindows(script) {
  const start = Date.now();
  const executedAt = (/* @__PURE__ */ new Date()).toISOString();
  if (process.platform !== "win32") {
    return {
      ok: false,
      exitCode: 1,
      output: "Native PowerShell script execution is only available on Windows desktop builds.",
      durationMs: Date.now() - start,
      executedAt
    };
  }
  try {
    const out = await runPowerShell(script, 3e4);
    return {
      ok: true,
      exitCode: 0,
      output: out || "PowerShell script completed with no console output.",
      durationMs: Date.now() - start,
      executedAt
    };
  } catch (err) {
    return {
      ok: false,
      exitCode: 1,
      output: err instanceof Error ? err.message : "PowerShell execution failed.",
      durationMs: Date.now() - start,
      executedAt
    };
  }
}
var ALLOWED_REGISTRY_PREFIXES = [
  "Software\\Classes\\Local Settings\\Software\\Microsoft\\Windows\\Shell\\MuiCache",
  "Software\\Microsoft\\Windows NT\\CurrentVersion\\AppCompatFlags\\Compatibility Assistant\\Store",
  "Software\\Microsoft\\Windows NT\\CurrentVersion\\AppCompatFlags\\Layers",
  "Software\\Microsoft\\Windows\\CurrentVersion\\Run",
  "Software\\Microsoft\\Windows\\CurrentVersion\\RunOnce",
  "SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\Run",
  "SOFTWARE\\WOW6432Node\\Microsoft\\Windows\\CurrentVersion\\Run",
  "Software\\Microsoft\\Windows\\CurrentVersion\\App Paths\\",
  "SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\App Paths\\",
  "SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\SharedDLLs",
  "SOFTWARE\\WOW6432Node\\Microsoft\\Windows\\CurrentVersion\\SharedDLLs",
  "Software\\Classes\\Applications\\",
  "Software\\Microsoft\\Windows\\CurrentVersion\\Explorer\\RunMRU",
  "Software\\Microsoft\\Windows\\CurrentVersion\\Explorer\\TypedPaths"
];
function isAllowedRegistryTarget(issue) {
  if (issue.hive !== "HKCU" && issue.hive !== "HKLM") return false;
  if (!issue.registryPath || issue.registryPath.includes("..") || issue.registryPath.length > 320) {
    return false;
  }
  if (issue.kind !== "value" && issue.kind !== "key") return false;
  if (issue.kind === "value" && (!issue.valueName || issue.valueName.length === 0)) return false;
  const normalized = issue.registryPath.replace(/\//g, "\\").replace(/^\\+|\\+$/g, "");
  const normalizedLower = normalized.toLowerCase();
  const matchedPrefix = ALLOWED_REGISTRY_PREFIXES.some((prefix) => {
    const prefixLower = prefix.toLowerCase();
    return normalizedLower === prefixLower || prefixLower.endsWith("\\") && normalizedLower.startsWith(prefixLower) && normalizedLower.length > prefixLower.length;
  });
  if (!matchedPrefix) return false;
  if (issue.kind === "key") {
    const isLeafAppPath = (normalizedLower.startsWith("software\\microsoft\\windows\\currentversion\\app paths\\") || normalizedLower.startsWith("software\\classes\\applications\\")) && !normalized.endsWith("\\");
    return isLeafAppPath;
  }
  return true;
}
function getBackupDir() {
  const localAppData = process.env.LOCALAPPDATA || import_node_path.default.join(import_node_os.default.homedir(), "AppData", "Local");
  const dir = import_node_path.default.join(localAppData, "RJSP Toolbox", "Backups");
  import_node_fs.default.mkdirSync(dir, { recursive: true });
  return dir;
}
async function scanRegistryIssuesWindows() {
  if (process.platform !== "win32") return null;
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
    const out = await runPowerShell(ps, 2e4);
    if (!out) return [];
    const parsed = JSON.parse(out);
    return Array.isArray(parsed) ? parsed : [parsed];
  } catch {
    return null;
  }
}
async function createRegBackupFile(issues) {
  if (process.platform !== "win32" || issues.length === 0) return void 0;
  const backupDir = getBackupDir();
  const stamp = (/* @__PURE__ */ new Date()).toISOString().replace(/[:.]/g, "-");
  const finalPath = import_node_path.default.join(backupDir, `registry-clean-${stamp}.reg`);
  const uniqueKeys = Array.from(
    new Set(issues.map((i) => `${i.hive}\\${i.registryPath.replace(/^\\+|\\+$/g, "")}`))
  );
  const chunks = ["Windows Registry Editor Version 5.00\r\n"];
  let exportedCount = 0;
  for (let idx = 0; idx < uniqueKeys.length; idx++) {
    const keySpec = uniqueKeys[idx];
    const tmpPart = import_node_path.default.join(import_node_os.default.tmpdir(), `rjsp-reg-part-${Date.now()}-${idx}.reg`);
    try {
      await execFileAsync("reg.exe", ["export", keySpec, tmpPart, "/y"], {
        timeout: 1e4,
        windowsHide: true
      });
      if (import_node_fs.default.existsSync(tmpPart)) {
        const content = import_node_fs.default.readFileSync(tmpPart, "utf16le");
        const body = content.replace(/^\uFEFF?Windows Registry Editor Version 5\.00\r?\n?/i, "");
        if (body.trim().length > 0) {
          chunks.push(body);
          exportedCount += 1;
        }
      }
    } catch {
    } finally {
      try {
        if (import_node_fs.default.existsSync(tmpPart)) import_node_fs.default.unlinkSync(tmpPart);
      } catch {
      }
    }
  }
  if (exportedCount === 0) return void 0;
  import_node_fs.default.writeFileSync(finalPath, "\uFEFF" + chunks.join("\r\n"), "utf16le");
  return finalPath;
}
async function cleanRegistryIssuesWindows(opts) {
  const verifiedAt = (/* @__PURE__ */ new Date()).toISOString();
  const issues = Array.isArray(opts.issues) ? opts.issues : [];
  if (process.platform !== "win32") {
    return {
      mode: "native",
      cleanedIds: [],
      failed: issues.map((i) => ({
        id: i.id,
        error: "Native Windows Registry cleaning requires Windows OS."
      })),
      verifiedAt
    };
  }
  const validIssues = [];
  const failed = [];
  for (const issue of issues) {
    if (isAllowedRegistryTarget(issue)) {
      validIssues.push(issue);
    } else {
      failed.push({
        id: issue.id,
        error: "Rejected: registry path is outside the allowlisted safe cleaner locations."
      });
    }
  }
  if (validIssues.length === 0) {
    return { mode: "native", cleanedIds: [], failed, verifiedAt };
  }
  let backupPath;
  if (opts.backupRegistry) {
    backupPath = await createRegBackupFile(validIssues);
  }
  const slimTargets = validIssues.map((i) => ({
    id: i.id,
    hive: i.hive,
    registryPath: i.registryPath.replace(/\//g, "\\").replace(/^\\+|\\+$/g, ""),
    valueName: i.valueName ?? "",
    kind: i.kind
  }));
  const tmpJsonPath = import_node_path.default.join(
    import_node_os.default.tmpdir(),
    `rjsp-reg-clean-${Date.now()}-${import_node_crypto.default.randomBytes(4).toString("hex")}.ndjson`
  );
  import_node_fs.default.writeFileSync(tmpJsonPath, slimTargets.map((t) => JSON.stringify(t)).join("\n"), "utf-8");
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
    const out = await runPowerShell(ps, 45e3);
    if (!out) {
      return {
        mode: "native",
        cleanedIds: [],
        failed: [
          ...failed,
          ...validIssues.map((i) => ({
            id: i.id,
            error: "Registry cleaner returned no output from PowerShell."
          }))
        ],
        backupPath,
        verifiedAt
      };
    }
    const parsed = JSON.parse(out);
    return {
      mode: "native",
      cleanedIds: Array.isArray(parsed.cleanedIds) ? parsed.cleanedIds : [],
      failed: [...failed, ...Array.isArray(parsed.failed) ? parsed.failed : []],
      backupPath,
      verifiedAt
    };
  } catch (err) {
    const msg = err instanceof Error ? err.message : "PowerShell registry clean failed.";
    return {
      mode: "native",
      cleanedIds: [],
      failed: [...failed, ...validIssues.map((i) => ({ id: i.id, error: msg }))],
      backupPath,
      verifiedAt
    };
  } finally {
    try {
      if (import_node_fs.default.existsSync(tmpJsonPath)) import_node_fs.default.unlinkSync(tmpJsonPath);
    } catch {
    }
  }
}

// electron/main.ts
var mainWindow = null;
var tray = null;
var isQuitting = false;
var minimizeToTrayEnabled = true;
var scheduledTimer = null;
function resolveIconPath(ext) {
  const candidates = [
    import_node_path2.default.join(process.resourcesPath || "", `icon.${ext}`),
    import_node_path2.default.join(__dirname, "..", "build", `icon.${ext}`),
    import_node_path2.default.join(import_electron.app.getAppPath(), "build", `icon.${ext}`)
  ];
  for (const candidate of candidates) {
    if (candidate && import_node_fs2.default.existsSync(candidate)) {
      return candidate;
    }
  }
  return candidates[1];
}
function getBoundsFile() {
  return import_node_path2.default.join(import_electron.app.getPath("userData"), "window-bounds.json");
}
function computeSafeMinSize(area) {
  const minWidth = Math.min(860, Math.max(560, Math.floor(area.width * 0.7)));
  const minHeight = Math.min(600, Math.max(460, Math.floor(area.height * 0.74)));
  return { minWidth, minHeight };
}
function clampBoundsToArea(bounds, area) {
  const { minWidth, minHeight } = computeSafeMinSize(area);
  const width = Math.min(area.width, Math.max(minWidth, bounds.width));
  const height = Math.min(area.height, Math.max(minHeight, bounds.height));
  const defaultX = area.x + Math.round((area.width - width) / 2);
  const defaultY = area.y + Math.round((area.height - height) / 2);
  const x = typeof bounds.x === "number" ? Math.max(area.x, Math.min(bounds.x, area.x + area.width - width)) : defaultX;
  const y = typeof bounds.y === "number" ? Math.max(area.y, Math.min(bounds.y, area.y + area.height - height)) : defaultY;
  return { x, y, width, height };
}
function loadSafeWindowBounds() {
  const primaryDisplay = import_electron.screen.getPrimaryDisplay();
  const work = primaryDisplay.workArea;
  const fallbackWidth = Math.min(1480, Math.round(work.width * 0.86));
  const fallbackHeight = Math.min(940, Math.round(work.height * 0.88));
  const clampedFallback = clampBoundsToArea(
    { width: fallbackWidth, height: fallbackHeight },
    work
  );
  const fallback = {
    ...clampedFallback,
    maximized: false
  };
  try {
    const file = getBoundsFile();
    if (!import_node_fs2.default.existsSync(file)) return fallback;
    const saved = JSON.parse(import_node_fs2.default.readFileSync(file, "utf-8"));
    if (typeof saved.width !== "number" || typeof saved.height !== "number") {
      return fallback;
    }
    const targetDisplay = typeof saved.x === "number" && typeof saved.y === "number" ? import_electron.screen.getDisplayMatching({
      x: saved.x,
      y: saved.y,
      width: Math.max(400, saved.width),
      height: Math.max(300, saved.height)
    }) : primaryDisplay;
    const clamped = clampBoundsToArea(saved, targetDisplay.workArea);
    return { ...clamped, maximized: Boolean(saved.maximized) };
  } catch {
    return fallback;
  }
}
function adaptWindowToCurrentDisplay(win) {
  if (win.isDestroyed()) return;
  const bounds = win.isMaximized() ? win.getNormalBounds() : win.getBounds();
  const display = import_electron.screen.getDisplayMatching(bounds);
  const area = display.workArea;
  const { minWidth, minHeight } = computeSafeMinSize(area);
  win.setMinimumSize(minWidth, minHeight);
  if (win.isMaximized() || win.isMinimized()) return;
  const clamped = clampBoundsToArea(bounds, area);
  if (clamped.x !== bounds.x || clamped.y !== bounds.y || clamped.width !== bounds.width || clamped.height !== bounds.height) {
    win.setBounds(clamped);
  }
}
var boundsSaveTimer = null;
function saveWindowBounds(win, immediate = false) {
  const flush = () => {
    try {
      if (win.isDestroyed()) return;
      const maximized = win.isMaximized();
      const bounds = maximized ? win.getNormalBounds() : win.getBounds();
      import_node_fs2.default.writeFileSync(
        getBoundsFile(),
        JSON.stringify({ ...bounds, maximized }, null, 2),
        "utf-8"
      );
    } catch {
    }
  };
  if (boundsSaveTimer) {
    clearTimeout(boundsSaveTimer);
    boundsSaveTimer = null;
  }
  if (immediate) {
    flush();
  } else {
    boundsSaveTimer = setTimeout(flush, 250);
  }
}
function setupTray() {
  if (tray) return;
  const pngPath = resolveIconPath("png");
  const icon = import_electron.nativeImage.createFromPath(pngPath).resize({ width: 16, height: 16 });
  tray = new import_electron.Tray(icon);
  tray.setToolTip("RJSP Toolbox \xB7 Automated System Optimizer");
  const menu = import_electron.Menu.buildFromTemplate([
    {
      label: "Open RJSP Toolbox",
      click: () => {
        mainWindow?.show();
        mainWindow?.focus();
      }
    },
    {
      label: "Quick Trim Memory",
      click: () => {
        void trimStandbyMemoryWindows();
      }
    },
    { type: "separator" },
    {
      label: "Quit RJSP Toolbox",
      click: () => {
        isQuitting = true;
        import_electron.app.quit();
      }
    }
  ]);
  tray.setContextMenu(menu);
  tray.on("double-click", () => {
    mainWindow?.show();
    mainWindow?.focus();
  });
}
function createWindow() {
  const startMinimized = process.argv.includes("--minimized-tray");
  const bounds = loadSafeWindowBounds();
  const activeDisplay = import_electron.screen.getDisplayMatching({
    x: bounds.x ?? 0,
    y: bounds.y ?? 0,
    width: bounds.width,
    height: bounds.height
  });
  const { minWidth, minHeight } = computeSafeMinSize(activeDisplay.workArea);
  const iconPath = resolveIconPath(process.platform === "win32" ? "ico" : "png");
  mainWindow = new import_electron.BrowserWindow({
    x: bounds.x,
    y: bounds.y,
    width: bounds.width,
    height: bounds.height,
    minWidth,
    minHeight,
    frame: false,
    show: false,
    backgroundColor: "#16171A",
    icon: iconPath,
    title: "RJSP Toolbox",
    webPreferences: {
      preload: import_node_path2.default.join(__dirname, "preload.js"),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true
    }
  });
  if (bounds.maximized) {
    mainWindow.maximize();
  }
  const indexHtml = import_node_path2.default.join(__dirname, "..", "dist", "index.html");
  void mainWindow.loadFile(indexHtml);
  mainWindow.once("ready-to-show", () => {
    if (mainWindow) {
      adaptWindowToCurrentDisplay(mainWindow);
    }
    if (!startMinimized) {
      mainWindow?.show();
    }
  });
  mainWindow.on("maximize", () => {
    mainWindow?.webContents.send("window:maximize-changed", true);
  });
  mainWindow.on("unmaximize", () => {
    if (mainWindow) adaptWindowToCurrentDisplay(mainWindow);
    mainWindow?.webContents.send("window:maximize-changed", false);
  });
  mainWindow.on("resize", () => {
    if (mainWindow && !mainWindow.isMinimized()) saveWindowBounds(mainWindow, false);
  });
  mainWindow.on("move", () => {
    if (mainWindow && !mainWindow.isMinimized()) saveWindowBounds(mainWindow, false);
  });
  mainWindow.on("moved", () => {
    if (mainWindow) adaptWindowToCurrentDisplay(mainWindow);
  });
  mainWindow.on("close", (e) => {
    if (mainWindow) saveWindowBounds(mainWindow, true);
    if (!isQuitting && minimizeToTrayEnabled) {
      e.preventDefault();
      mainWindow?.hide();
    }
  });
}
var gotSingleLock = import_electron.app.requestSingleInstanceLock();
if (!gotSingleLock) {
  import_electron.app.quit();
} else {
  import_electron.app.setAppUserModelId("com.rjsp.toolbox");
  import_electron.app.on("second-instance", () => {
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.show();
      mainWindow.focus();
    }
  });
  void import_electron.app.whenReady().then(() => {
    setupTray();
    createWindow();
    const handleDisplayChange = () => {
      if (mainWindow) adaptWindowToCurrentDisplay(mainWindow);
    };
    import_electron.screen.on("display-metrics-changed", handleDisplayChange);
    import_electron.screen.on("display-added", handleDisplayChange);
    import_electron.screen.on("display-removed", handleDisplayChange);
    import_electron.ipcMain.handle("window:minimize", () => {
      mainWindow?.minimize();
    });
    import_electron.ipcMain.handle("window:toggle-maximize", () => {
      if (!mainWindow) return false;
      if (mainWindow.isMaximized()) mainWindow.unmaximize();
      else mainWindow.maximize();
      return mainWindow.isMaximized();
    });
    import_electron.ipcMain.handle("window:close", () => {
      if (minimizeToTrayEnabled && !isQuitting) {
        mainWindow?.hide();
      } else {
        isQuitting = true;
        mainWindow?.close();
      }
    });
    import_electron.ipcMain.handle("window:is-maximized", () => mainWindow?.isMaximized() ?? false);
    import_electron.ipcMain.handle("sys:initial-state", async () => getInitialNativeSnapshot());
    import_electron.ipcMain.handle("sys:live-telemetry", async () => collectLiveTelemetry());
    import_electron.ipcMain.handle(
      "sys:sync-tray-schedule",
      async (_ev, opts) => {
        minimizeToTrayEnabled = opts.minimizeToTray;
        await syncWindowsLoginStartup(opts.launchAtStartupMinimized);
        if (scheduledTimer) {
          clearInterval(scheduledTimer);
          scheduledTimer = null;
        }
        const cadenceMs = opts.scheduledCleanup === "6h" ? 6 * 3600 * 1e3 : opts.scheduledCleanup === "daily" ? 24 * 3600 * 1e3 : 0;
        if (cadenceMs > 0) {
          scheduledTimer = setInterval(async () => {
            await quarantinePathsWindows(["%TEMP%"], true);
            await trimStandbyMemoryWindows();
            mainWindow?.webContents.send("sys:scheduled-cleanup-done", (/* @__PURE__ */ new Date()).toISOString());
          }, cadenceMs);
        }
      }
    );
    import_electron.ipcMain.handle("sys:run-full-optimize", async (_ev, opts) => {
      await quarantinePathsWindows(["%TEMP%"], opts.useRecycleBin);
      await trimStandbyMemoryWindows();
    });
    import_electron.ipcMain.handle("sys:trim-memory", async () => trimStandbyMemoryWindows());
    import_electron.ipcMain.handle("sys:kill-process", async (_ev, pid) => killProcessWindows(pid));
    import_electron.ipcMain.handle(
      "sys:set-process-priority",
      async (_ev, opts) => setProcessPriorityWindows(opts.pid, opts.priority)
    );
    import_electron.ipcMain.handle(
      "sys:toggle-startup",
      async (_ev, item) => toggleStartupRegistryWindows(item)
    );
    import_electron.ipcMain.handle(
      "sys:clean-junk",
      async (_ev, opts) => quarantinePathsWindows(opts.paths, opts.useRecycleBin)
    );
    import_electron.ipcMain.handle("sys:rescan-junk", async () => scanLiveJunkCategories());
    import_electron.ipcMain.handle("sys:scan-registry", async () => scanRegistryIssuesWindows());
    import_electron.ipcMain.handle(
      "sys:clean-registry",
      async (_ev, opts) => cleanRegistryIssuesWindows(opts)
    );
    import_electron.ipcMain.handle(
      "sys:scan-large-duplicates",
      async (_ev, folders) => scanLargeAndDuplicateFilesNative(folders)
    );
    import_electron.ipcMain.handle(
      "sys:quarantine-paths",
      async (_ev, opts) => quarantinePathsWindows(opts.paths, opts.useRecycleBin)
    );
    import_electron.ipcMain.handle(
      "sys:switch-power-plan",
      async (_ev, opts) => switchPowerPlanWindows(opts.planId, opts.guid)
    );
    import_electron.ipcMain.handle(
      "sys:apply-privacy-tweak",
      async (_ev, opts) => applyPrivacyTweakWindows(opts.tweakId, opts.enabled)
    );
    import_electron.ipcMain.handle(
      "sys:remove-appx",
      async (_ev, packageFullName) => removeAppxPackageWindows(packageFullName)
    );
    import_electron.ipcMain.handle("sys:uninstall-program", async (_ev, opts) => uninstallProgramWindows(opts));
    import_electron.ipcMain.handle(
      "sys:restore-backup",
      async (_ev, backupPath) => restoreBackupWindows(backupPath)
    );
    import_electron.ipcMain.handle(
      "sys:switch-dns",
      async (_ev, opts) => switchDnsProviderWindows(opts.primary, opts.secondary, opts.isDhcp)
    );
    import_electron.ipcMain.handle("sys:flush-dns", async () => flushDnsCacheWindows());
    import_electron.ipcMain.handle("sys:reset-network-stack", async () => resetNetworkStackWindows());
    import_electron.ipcMain.handle(
      "sys:ping-sweep",
      async (_ev, activeDnsHost) => runPingSweepWindows(activeDnsHost)
    );
    import_electron.ipcMain.handle(
      "sys:run-repair-task",
      async (_ev, taskId) => runRepairTaskWindows(taskId)
    );
    import_electron.ipcMain.handle("sys:hardware-specs", async () => getHardwareSpecsWindows());
    import_electron.ipcMain.handle("sys:services-tasks", async () => getServicesAndTasksWindows());
    import_electron.ipcMain.handle(
      "sys:set-service-state",
      async (_ev, opts) => setServiceStateWindows(opts)
    );
    import_electron.ipcMain.handle(
      "sys:set-scheduled-task",
      async (_ev, opts) => setScheduledTaskStateWindows(opts)
    );
    import_electron.ipcMain.handle("sys:winget-list", async () => listWingetUpdatesWindows());
    import_electron.ipcMain.handle(
      "sys:winget-upgrade",
      async (_ev, packageId) => upgradeWingetPackageWindows(packageId)
    );
    import_electron.ipcMain.handle(
      "sys:winget-install",
      async (_ev, packageId) => installWingetPackageWindows(packageId)
    );
    import_electron.ipcMain.handle(
      "sys:scan-storage-treemap",
      async (_ev, rootPath) => scanStorageTreemapWindows(rootPath)
    );
    import_electron.ipcMain.handle(
      "sys:run-powershell",
      async (_ev, script) => runCustomPowerShellWindows(script)
    );
    import_electron.ipcMain.handle(
      "sys:update-tray-status",
      async (_ev, opts) => {
        if (tray && opts?.tooltip) {
          tray.setToolTip(opts.tooltip);
        }
      }
    );
    import_electron.ipcMain.handle("sys:toast", async (_ev, opts) => {
      if (import_electron.Notification.isSupported()) {
        new import_electron.Notification({
          title: opts.title,
          body: opts.body,
          icon: resolveIconPath("png")
        }).show();
      }
    });
  });
  import_electron.app.on("before-quit", () => {
    isQuitting = true;
    if (scheduledTimer) clearInterval(scheduledTimer);
  });
  import_electron.app.on("window-all-closed", () => {
    if (process.platform !== "darwin" && !minimizeToTrayEnabled) {
      import_electron.app.quit();
    }
  });
}
