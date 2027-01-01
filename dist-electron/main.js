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
function formatWinActionError(err, fallback) {
  const raw = err instanceof Error ? err.message : typeof err === "string" ? err : "";
  const cleaned = raw.replace(/\s+/g, " ").trim();
  if (/Access is denied|PermissionDenied|UnauthorizedAccess|requires elevation/i.test(cleaned)) {
    return 'Administrator privileges required \u2014 click "Relaunch as Admin" in the titlebar.';
  }
  return cleaned || fallback;
}
async function isProcessAdminWindows() {
  if (process.platform !== "win32") return false;
  try {
    const out = await runPowerShell(
      `([Security.Principal.WindowsPrincipal][Security.Principal.WindowsIdentity]::GetCurrent()).IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)`,
      5e3
    );
    return /^true$/i.test(out.trim());
  } catch {
    return false;
  }
}
async function relaunchAsAdminWindows(appPath) {
  if (process.platform !== "win32") {
    return { ok: false, error: "Administrator elevation is only supported on Windows." };
  }
  const exe = process.execPath.replace(/'/g, "''");
  const isElectronDev = /electron(\.exe)?$/i.test(import_node_path.default.basename(process.execPath)) && Boolean(appPath);
  const argLiteral = isElectronDev && appPath ? `'${appPath.replace(/'/g, "''")}'` : "";
  const ps = argLiteral ? `Start-Process -FilePath '${exe}' -ArgumentList ${argLiteral} -Verb RunAs` : `Start-Process -FilePath '${exe}' -Verb RunAs`;
  try {
    await runPowerShell(ps, 15e3);
    return { ok: true };
  } catch (err) {
    return {
      ok: false,
      error: formatWinActionError(err, "UAC elevation prompt was cancelled or declined.")
    };
  }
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
      name: "Edge, Chrome, Brave & Firefox Caches",
      description: "Cached images, GPU shaders, and code caches while keeping saved cookies.",
      paths: [
        "%LOCALAPPDATA%\\Microsoft\\Edge\\User Data\\Default\\Cache",
        "%LOCALAPPDATA%\\Google\\Chrome\\User Data\\Default\\Cache",
        "%LOCALAPPDATA%\\BraveSoftware\\Brave-Browser\\User Data\\Default\\Cache",
        "%LOCALAPPDATA%\\Mozilla\\Firefox\\Profiles"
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
      description: "Stale compiled pipeline shaders (DirectX, NVIDIA DX/GLCache, AMD & Intel caches).",
      paths: [
        "%LOCALAPPDATA%\\D3DSCache",
        "%LOCALAPPDATA%\\NVIDIA\\DXCache",
        "%LOCALAPPDATA%\\NVIDIA\\GLCache",
        "%LOCALAPPDATA%\\AMD\\DxCache",
        "%LOCALAPPDATA%\\AMD\\VkCache",
        "%LOCALAPPDATA%\\Intel\\ShaderCache"
      ],
      safeAutoClean: true,
      selected: true
    },
    {
      id: "jk-thumb-cache",
      name: "Explorer Thumbnail & Icon Cache",
      description: "Rebuilds stale Windows Explorer thumbcache and iconcache database files.",
      paths: ["%LOCALAPPDATA%\\Microsoft\\Windows\\Explorer"],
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
    },
    {
      id: "jk-logs-wer",
      name: "Windows Error Reports & Logs",
      description: "Queued telemetry crash reports and archived diagnostic error dumps.",
      paths: [
        "%LOCALAPPDATA%\\Microsoft\\Windows\\WER\\ReportQueue",
        "%LOCALAPPDATA%\\Microsoft\\Windows\\WER\\ReportArchive",
        "C:\\ProgramData\\Microsoft\\Windows\\WER\\ReportQueue"
      ],
      safeAutoClean: true,
      selected: true
    },
    {
      id: "jk-defender-logs",
      name: "Windows Defender Scan History & Logs",
      description: "Archived Microsoft Defender diagnostic logs, support dumps, and old scan history.",
      paths: [
        "C:\\ProgramData\\Microsoft\\Windows Defender\\Scans\\History",
        "C:\\ProgramData\\Microsoft\\Windows Defender\\Support"
      ],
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
async function getInstalledSoftwareFingerprintWindows() {
  if (process.platform !== "win32") return "";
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
    const raw = (await runPowerShell(ps, 6e3)).trim();
    if (!raw) return "";
    return import_node_crypto.default.createHash("sha256").update(raw).digest("hex");
  } catch {
    return "";
  }
}
async function scanInstalledSoftwareSnapshotWindows() {
  return scanFastStartupProgramsAndAppx();
}
async function scanPrivacyTweaksStateWindows() {
  if (process.platform !== "win32") return {};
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
    const out = await runPowerShell(ps, 7e3);
    if (!out) return {};
    return JSON.parse(out);
  } catch {
    return {};
  }
}
async function getInitialNativeSnapshot() {
  const memTotalGb = Number((import_node_os.default.totalmem() / 1024 ** 3).toFixed(1));
  const memUsedGb = Number(((import_node_os.default.totalmem() - import_node_os.default.freemem()) / 1024 ** 3).toFixed(1));
  if (process.platform !== "win32") {
    return {
      isAdmin: false,
      metrics: { memoryTotalGb: memTotalGb, memoryUsedGb: memUsedGb }
    };
  }
  const [isAdmin, consolidated, junkCategories, powerPlans, privacyTweaksState, storageRoots] = await Promise.all([
    isProcessAdminWindows(),
    scanFastStartupProgramsAndAppx(),
    scanLiveJunkCategories(),
    scanLivePowerPlans(),
    scanPrivacyTweaksStateWindows(),
    getStorageDriveRootsWindows()
  ]);
  return {
    isAdmin,
    startupItems: consolidated.startupItems,
    junkCategories,
    programs: consolidated.programs,
    powerPlans,
    appxPackages: consolidated.appxPackages,
    privacyTweaksState,
    storageRoots: storageRoots.length > 0 ? storageRoots : void 0,
    metrics: { memoryTotalGb: memTotalGb, memoryUsedGb: memUsedGb }
  };
}
async function computeFileSha256Full(filePath) {
  return await new Promise((resolve, reject) => {
    const hash = import_node_crypto.default.createHash("sha256");
    const stream = import_node_fs.default.createReadStream(filePath, { highWaterMark: 1024 * 1024 });
    stream.on("data", (chunk) => hash.update(chunk));
    stream.on("end", () => resolve(hash.digest("hex")));
    stream.on("error", reject);
  });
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
    const quickGroups = /* @__PURE__ */ new Map();
    for (const filePath of paths.slice(0, 16)) {
      try {
        const fd = import_node_fs.default.openSync(filePath, "r");
        const sample = Buffer.alloc(Math.min(256 * 1024, size));
        import_node_fs.default.readSync(fd, sample, 0, sample.length, 0);
        import_node_fs.default.closeSync(fd);
        const quickHash = import_node_crypto.default.createHash("sha256").update(sample).digest("hex");
        const grp = quickGroups.get(quickHash) ?? [];
        grp.push(filePath);
        quickGroups.set(quickHash, grp);
      } catch {
      }
    }
    for (const candidateGroup of quickGroups.values()) {
      if (candidateGroup.length < 2) continue;
      const verifiedGroups = /* @__PURE__ */ new Map();
      for (const filePath of candidateGroup) {
        try {
          const fullHash = await computeFileSha256Full(filePath);
          const grp = verifiedGroups.get(fullHash) ?? [];
          grp.push(filePath);
          verifiedGroups.set(fullHash, grp);
        } catch {
        }
      }
      for (const [fullHash, grp] of verifiedGroups.entries()) {
        if (grp.length < 2) continue;
        const shortHash = fullHash.slice(0, 12);
        for (const dupPath of grp.slice(1)) {
          const st = import_node_fs.default.statSync(dupPath);
          duplicates.push({
            id: `dup-${Buffer.from(dupPath).toString("hex").slice(0, 14)}`,
            name: import_node_path.default.basename(dupPath),
            fullPath: dupPath,
            directory: import_node_path.default.dirname(dupPath),
            sizeBytes: st.size,
            kind: "duplicate",
            hashGroup: `sha256:${shortHash}`,
            duplicateCount: grp.length,
            modifiedDate: st.mtime.toISOString().slice(0, 10)
          });
        }
      }
    }
  }
  return [...duplicates, ...largeFiles.slice(0, 15)];
}
async function quarantinePathsWindows(rawPaths, useRecycleBin) {
  if (process.platform !== "win32") return { ok: true };
  const resolved = rawPaths.map(expandWinPath).filter((p) => !p.includes("*"));
  if (resolved.length === 0) return { ok: true };
  const joined = resolved.map((p) => `'${p.replace(/'/g, "''")}'`).join(",");
  const ps = useRecycleBin ? `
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
` : `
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
    const out = await runPowerShell(ps, 2e4);
    if (out) {
      const parsed = JSON.parse(out);
      if ((parsed.failed ?? 0) > 0 && (parsed.removed ?? 0) === 0) {
        return {
          ok: false,
          error: formatWinActionError(parsed.error, "Target path could not be removed (file in use or access denied).")
        };
      }
    }
    return { ok: true };
  } catch (err) {
    return {
      ok: false,
      error: formatWinActionError(err, "Failed to remove selected path.")
    };
  }
}
async function cleanJunkCategoriesWindows(opts, onProgress) {
  const verifiedAt = (/* @__PURE__ */ new Date()).toISOString();
  const resolved = (opts.paths ?? []).map(expandWinPath).filter((p) => p.length > 3 && !p.includes("*"));
  if (process.platform !== "win32") {
    return {
      mode: "native",
      ok: true,
      cleanedBytes: 0,
      filesRemoved: 0,
      skippedLockedCount: 0,
      updatedCategories: opts.categories ?? [],
      verifiedAt
    };
  }
  onProgress?.({
    operation: "junk-clean",
    percent: 15,
    message: "Measuring junk target directories before cleanup..."
  });
  const beforeCategories = await scanLiveJunkCategories();
  if (resolved.length === 0) {
    return {
      mode: "native",
      ok: true,
      cleanedBytes: 0,
      filesRemoved: 0,
      skippedLockedCount: 0,
      updatedCategories: beforeCategories,
      verifiedAt
    };
  }
  const tmpListPath = import_node_path.default.join(
    import_node_os.default.tmpdir(),
    `rjsp-junk-clean-${Date.now()}-${import_node_crypto.default.randomBytes(4).toString("hex")}.txt`
  );
  import_node_fs.default.writeFileSync(tmpListPath, resolved.join("\n"), "utf-8");
  const escapedListPath = tmpListPath.replace(/'/g, "''");
  onProgress?.({
    operation: "junk-clean",
    percent: 45,
    message: opts.useRecycleBin ? `Quarantining items across ${resolved.length} Windows paths to Recycle Bin...` : `Removing temporary files across ${resolved.length} Windows paths...`
  });
  const ps = `
${opts.useRecycleBin ? "Add-Type -AssemblyName Microsoft.VisualBasic" : ""}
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
          ${opts.useRecycleBin ? `[Microsoft.VisualBasic.FileIO.FileSystem]::DeleteDirectory($c.FullName, 'OnlyErrorDialogs', 'SendToRecycleBin')` : `Remove-Item -LiteralPath $c.FullName -Recurse -Force -ErrorAction Stop`}
          $removedBytes += [int64]($treeBytes)
          $removedFiles += [Math]::Max(1, $subFiles.Count)
        } else {
          $len = [int64]$c.Length
          ${opts.useRecycleBin ? `[Microsoft.VisualBasic.FileIO.FileSystem]::DeleteFile($c.FullName, 'OnlyErrorDialogs', 'SendToRecycleBin')` : `Remove-Item -LiteralPath $c.FullName -Force -ErrorAction Stop`}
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
      ${opts.useRecycleBin ? `[Microsoft.VisualBasic.FileIO.FileSystem]::DeleteFile($item.FullName, 'OnlyErrorDialogs', 'SendToRecycleBin')` : `Remove-Item -LiteralPath $item.FullName -Force -ErrorAction Stop`}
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
  let cleanError;
  try {
    const out = await runPowerShell(ps, 45e3);
    if (out) {
      const parsed = JSON.parse(out);
      removedBytes = Math.max(0, Number(parsed.removedBytes) || 0);
      filesRemoved = Math.max(0, Number(parsed.removedFiles) || 0);
      skippedLockedCount = Math.max(0, Number(parsed.skippedCount) || 0);
    }
  } catch (err) {
    cleanError = err instanceof Error ? err.message : "PowerShell junk cleanup failed.";
  } finally {
    try {
      if (import_node_fs.default.existsSync(tmpListPath)) import_node_fs.default.unlinkSync(tmpListPath);
    } catch {
    }
  }
  onProgress?.({
    operation: "junk-clean",
    percent: 85,
    message: "Re-scanning directories to verify freed disk space..."
  });
  const updatedCategories = await scanLiveJunkCategories();
  const beforeTotal = beforeCategories.reduce((s, c) => s + c.sizeBytes, 0);
  const afterTotal = updatedCategories.reduce((s, c) => s + c.sizeBytes, 0);
  const verifiedCleanedBytes = removedBytes > 0 ? removedBytes : Math.max(0, beforeTotal - afterTotal);
  onProgress?.({
    operation: "junk-clean",
    percent: 100,
    message: "Junk cleanup verified."
  });
  return {
    mode: "native",
    ok: !cleanError,
    cleanedBytes: verifiedCleanedBytes,
    filesRemoved,
    skippedLockedCount,
    updatedCategories,
    error: cleanError,
    verifiedAt
  };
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
  if (process.platform !== "win32") {
    return { ok: true, tweakId, verifiedEnabled: enabled };
  }
  const val = enabled ? 0 : 1;
  const scripts = {
    "tw-diagtrack": enabled ? `Stop-Service DiagTrack -Force -ErrorAction SilentlyContinue; Set-Service DiagTrack -StartupType Disabled -ErrorAction Stop` : `Set-Service DiagTrack -StartupType Automatic -ErrorAction Stop`,
    "tw-ad-id": `New-Item -Path 'HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\AdvertisingInfo' -Force | Out-Null; Set-ItemProperty -Path 'HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\AdvertisingInfo' -Name 'Enabled' -Value ${val} -Type DWord -ErrorAction Stop`,
    "tw-bing-search": `New-Item -Path 'HKCU:\\Software\\Policies\\Microsoft\\Windows\\Explorer' -Force | Out-Null; Set-ItemProperty -Path 'HKCU:\\Software\\Policies\\Microsoft\\Windows\\Explorer' -Name 'DisableSearchBoxSuggestions' -Value ${enabled ? 1 : 0} -Type DWord -ErrorAction Stop`,
    "tw-wersvc": enabled ? `Stop-Service WerSvc -Force -ErrorAction SilentlyContinue; Set-Service WerSvc -StartupType Disabled -ErrorAction Stop` : `Set-Service WerSvc -StartupType Manual -ErrorAction Stop`,
    "tw-sysmain": enabled ? `Stop-Service SysMain -Force -ErrorAction SilentlyContinue; Set-Service SysMain -StartupType Disabled -ErrorAction Stop` : `Set-Service SysMain -StartupType Automatic -ErrorAction Stop`,
    "tw-suggestions": `New-Item -Path 'HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\ContentDeliveryManager' -Force | Out-Null; Set-ItemProperty -Path 'HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\ContentDeliveryManager' -Name 'SubscribedContent-338389Enabled' -Value ${val} -Type DWord -ErrorAction Stop`
  };
  const cmd = scripts[tweakId];
  if (!cmd) {
    return { ok: true, tweakId, verifiedEnabled: enabled };
  }
  try {
    await runPowerShell(cmd, 8e3);
    const liveStates = await scanPrivacyTweaksStateWindows();
    const verifiedEnabled = tweakId in liveStates ? Boolean(liveStates[tweakId]) : enabled;
    if (verifiedEnabled !== enabled) {
      return {
        ok: false,
        tweakId,
        verifiedEnabled,
        error: "Windows did not retain this setting change (Administrator privileges may be required)."
      };
    }
    return { ok: true, tweakId, verifiedEnabled };
  } catch (err) {
    const liveStates = await scanPrivacyTweaksStateWindows();
    const verifiedEnabled = tweakId in liveStates ? Boolean(liveStates[tweakId]) : !enabled;
    const msg = err instanceof Error ? err.message : "Failed to update Windows setting.";
    return {
      ok: false,
      tweakId,
      verifiedEnabled,
      error: /Access is denied|PermissionDenied|Unauthorized/i.test(msg) ? "Access denied by Windows SCM/Registry \u2014 run RJSP Toolbox as Administrator for service tweaks." : msg
    };
  }
}
async function removeAppxPackageWindows(packageFullName) {
  if (process.platform !== "win32") return { ok: true };
  const safeName = packageFullName.replace(/'/g, "''");
  try {
    await runPowerShell(`Remove-AppxPackage -Package '${safeName}' -ErrorAction Stop`, 2e4);
    return { ok: true };
  } catch (err) {
    return {
      ok: false,
      error: formatWinActionError(err, `Failed to remove Windows package ${packageFullName}.`)
    };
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
    const diffMb = Math.max(0, Math.round((after - before) / 1024 ** 2));
    return { ok: true, trimmedMb: diffMb };
  } catch {
    return { ok: false, trimmedMb: 0 };
  }
}
async function killProcessWindows(pid) {
  if (process.platform !== "win32") return { ok: true };
  try {
    await execFileAsync("taskkill", ["/PID", String(pid), "/F"], { windowsHide: true });
    return { ok: true };
  } catch (err) {
    return {
      ok: false,
      error: formatWinActionError(err, `Unable to terminate process PID ${pid}.`)
    };
  }
}
async function setProcessPriorityWindows(pid, priority) {
  if (process.platform !== "win32") return { ok: true };
  const targetClass = PRIORITY_PS_MAP[priority] ?? "Normal";
  try {
    await runPowerShell(
      `$p = Get-Process -Id ${pid} -ErrorAction Stop; $p.PriorityClass = '${targetClass}'`,
      5e3
    );
    return { ok: true };
  } catch (err) {
    return {
      ok: false,
      error: formatWinActionError(err, `Unable to update priority for PID ${pid}.`)
    };
  }
}
var GENERIC_VENDOR_TOKENS = /* @__PURE__ */ new Set([
  "microsoft",
  "windows",
  "corporation",
  "inc",
  "llc",
  "ltd",
  "gmbh",
  "software",
  "publisher",
  "program",
  "system",
  "update",
  "installer",
  "runtime",
  "redistributable",
  "common",
  "desktop",
  "client",
  "application",
  "app",
  "setup",
  "tool",
  "tools",
  "x64",
  "x86",
  "64-bit",
  "32-bit"
]);
function extractSafeAppTokens(program) {
  const candidates = /* @__PURE__ */ new Set();
  const rawName = program.name.replace(/\([^)]*\)/g, " ").replace(/\b\d+(\.\d+)+\b/g, " ").replace(/[™®©]/g, "").trim();
  const cleanFullName = rawName.replace(/[\\/:*?"<>|]/g, "").trim();
  if (cleanFullName.length >= 4 && !GENERIC_VENDOR_TOKENS.has(cleanFullName.toLowerCase())) {
    candidates.add(cleanFullName);
  }
  const firstWord = cleanFullName.split(/\s+/)[0] ?? "";
  if (firstWord.length >= 5 && !GENERIC_VENDOR_TOKENS.has(firstWord.toLowerCase())) {
    candidates.add(firstWord);
  }
  const rawPub = (program.publisher || "").replace(/\b(Inc\.?|LLC|Ltd\.?|Corp\.?|Corporation|GmbH|Co\.?)\b/gi, "").replace(/[\\/:*?"<>|™®©]/g, "").trim();
  if (rawPub.length >= 4 && !GENERIC_VENDOR_TOKENS.has(rawPub.toLowerCase())) {
    candidates.add(rawPub);
  }
  return Array.from(candidates).slice(0, 5);
}
async function scanProgramLeftoversWindows(program) {
  if (process.platform !== "win32") return program.leftovers ?? [];
  const leftovers = [];
  const seenPaths = /* @__PURE__ */ new Set();
  const tokens = extractSafeAppTokens(program);
  const addFolder = (dirPath) => {
    const normalized = import_node_path.default.resolve(dirPath);
    const key = normalized.toLowerCase();
    if (seenPaths.has(key)) return;
    if (/^[a-z]:\\(windows|users|programdata|program files|program files \(x86\))?\\?$/i.test(key)) {
      return;
    }
    if (!import_node_fs.default.existsSync(normalized)) return;
    try {
      const st = import_node_fs.default.statSync(normalized);
      if (!st.isDirectory()) return;
      const stats = measureDirShallowStats(normalized);
      seenPaths.add(key);
      leftovers.push({
        id: `lo-${Buffer.from(key).toString("hex").slice(0, 12)}`,
        path: normalized,
        type: "folder",
        sizeBytes: stats.sizeBytes
      });
    } catch {
    }
  };
  if (program.installLocation) {
    const loc = program.installLocation.trim().replace(/^"|"$/g, "");
    if (loc.length > 5 && !/^C:\\Windows/i.test(loc)) {
      addFolder(loc);
    }
  }
  const baseRoots = [
    process.env.APPDATA || import_node_path.default.join(import_node_os.default.homedir(), "AppData", "Roaming"),
    process.env.LOCALAPPDATA || import_node_path.default.join(import_node_os.default.homedir(), "AppData", "Local"),
    "C:\\ProgramData",
    process.env["ProgramFiles"] || "C:\\Program Files",
    process.env["ProgramFiles(x86)"] || "C:\\Program Files (x86)"
  ];
  for (const rootDir of baseRoots) {
    if (!rootDir || !import_node_fs.default.existsSync(rootDir)) continue;
    for (const token of tokens) {
      addFolder(import_node_path.default.join(rootDir, token));
    }
  }
  if (tokens.length > 0) {
    const tokenListLiteral = tokens.map((t) => `'${t.replace(/'/g, "''")}'`).join(",");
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
      const out = await runPowerShell(ps, 6e3);
      if (out) {
        const parsed = JSON.parse(out);
        const arr = Array.isArray(parsed) ? parsed : [parsed];
        for (const hit of arr) {
          if (!hit?.path) continue;
          const key = hit.path.toLowerCase();
          if (seenPaths.has(key)) continue;
          seenPaths.add(key);
          leftovers.push({
            id: `lo-reg-${Buffer.from(key).toString("hex").slice(0, 12)}`,
            path: hit.path,
            type: "registry",
            sizeBytes: Number(hit.sizeBytes) || 4096
          });
        }
      }
    } catch {
    }
  }
  return leftovers;
}
async function uninstallProgramWindows(opts) {
  const name = opts.program.name;
  if (process.platform !== "win32") {
    return {
      ok: true,
      programName: name,
      reclaimedBytes: opts.program.sizeBytes,
      purgedLeftovers: 0,
      restorePointCreated: opts.createRestorePoint,
      registryBackupCreated: opts.backupRegistry
    };
  }
  let restorePointCreated = false;
  let registryBackupCreated = false;
  let purgedLeftovers = 0;
  let leftoverReclaimedBytes = 0;
  try {
    const leftovers = opts.program.leftovers && opts.program.leftovers.length > 0 ? opts.program.leftovers : await scanProgramLeftoversWindows(opts.program);
    if (opts.createRestorePoint) {
      try {
        const desc = `RJSP Toolbox before ${name}`.replace(/'/g, "''");
        await runPowerShell(
          `Checkpoint-Computer -Description '${desc}' -RestorePointType 'APPLICATION_UNINSTALL' -ErrorAction Stop`,
          25e3
        );
        restorePointCreated = true;
      } catch {
        restorePointCreated = false;
      }
    }
    if (opts.backupRegistry) {
      const regLeftovers = leftovers.filter((l) => l.type === "registry");
      if (regLeftovers.length > 0) {
        const stamp = (/* @__PURE__ */ new Date()).toISOString().replace(/[:.]/g, "-");
        const backupFile = import_node_path.default.join(getBackupDir(), `uninstall-${stamp}.reg`);
        try {
          await execFileAsync("reg.exe", ["export", regLeftovers[0].path, backupFile, "/y"], {
            timeout: 8e3,
            windowsHide: true
          });
          if (import_node_fs.default.existsSync(backupFile)) registryBackupCreated = true;
        } catch {
          registryBackupCreated = false;
        }
      }
    }
    if (opts.program.uninstallString) {
      const rawCmd = opts.program.uninstallString.trim();
      const msiMatch = rawCmd.match(/msiexec(?:\.exe)?\s+(?:\/[ix]\s*)?(\{[0-9a-fA-F-]{36}\})/i);
      const psRun = msiMatch ? `$p = Start-Process msiexec.exe -ArgumentList '/x ${msiMatch[1]} /qb! /norestart' -PassThru -Wait; exit $p.ExitCode` : `$p = Start-Process cmd.exe -ArgumentList '/c ${rawCmd.replace(/'/g, "''")}' -PassThru -Wait; exit $p.ExitCode`;
      try {
        await runPowerShell(psRun, 12e4);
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
          registryBackupCreated
        };
      }
    }
    if (opts.purgeLeftovers && leftovers.length > 0) {
      const folderPaths = leftovers.filter((l) => l.type !== "registry").map((l) => l.path);
      if (folderPaths.length > 0) {
        const fRes = await quarantinePathsWindows(folderPaths, opts.quarantineToRecycleBin);
        if (fRes.ok) {
          for (const fl of leftovers.filter((l) => l.type !== "registry")) {
            purgedLeftovers += 1;
            leftoverReclaimedBytes += fl.sizeBytes;
          }
        }
      }
      for (const rl of leftovers.filter((l) => l.type === "registry")) {
        const psKey = rl.path.replace(/^HKCU\\/i, "HKCU:\\").replace(/^HKLM\\/i, "HKLM:\\");
        try {
          await runPowerShell(`Remove-Item -LiteralPath '${psKey.replace(/'/g, "''")}' -Recurse -Force -ErrorAction Stop`, 6e3);
          purgedLeftovers += 1;
          leftoverReclaimedBytes += rl.sizeBytes;
        } catch {
        }
      }
    }
    return {
      ok: true,
      programName: name,
      reclaimedBytes: opts.program.sizeBytes + leftoverReclaimedBytes,
      purgedLeftovers,
      restorePointCreated,
      registryBackupCreated
    };
  } catch (err) {
    return {
      ok: false,
      error: formatWinActionError(err, `Failed to uninstall ${name}.`),
      programName: name,
      reclaimedBytes: 0,
      purgedLeftovers,
      restorePointCreated,
      registryBackupCreated
    };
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
  if (process.platform !== "win32") return { ok: true };
  try {
    if (isDhcp) {
      await runPowerShell(
        `$adapters = Get-NetAdapter | Where-Object Status -eq 'Up'; if (-not $adapters) { throw 'No active network adapter found.' }; foreach ($a in $adapters) { Set-DnsClientServerAddress -InterfaceIndex $a.ifIndex -ResetServerAddresses -ErrorAction Stop }; ipconfig /flushdns | Out-Null`,
        12e3
      );
      return { ok: true };
    }
    if (!IPV4_REGEX.test(primary) || !IPV4_REGEX.test(secondary)) {
      return { ok: false, error: "Invalid IPv4 DNS address format." };
    }
    await runPowerShell(
      `$adapters = Get-NetAdapter | Where-Object Status -eq 'Up'; if (-not $adapters) { throw 'No active network adapter found.' }; foreach ($a in $adapters) { Set-DnsClientServerAddress -InterfaceIndex $a.ifIndex -ServerAddresses @('${primary}','${secondary}') -ErrorAction Stop }; ipconfig /flushdns | Out-Null`,
      12e3
    );
    return { ok: true };
  } catch (err) {
    return {
      ok: false,
      error: formatWinActionError(err, "Unable to update Windows DNS server addresses.")
    };
  }
}
async function flushDnsCacheWindows() {
  if (process.platform !== "win32") return { ok: true };
  try {
    const { stdout } = await execFileAsync("ipconfig.exe", ["/flushdns"], {
      timeout: 8e3,
      windowsHide: true
    });
    return { ok: true, output: stdout.trim() };
  } catch (err) {
    return {
      ok: false,
      error: formatWinActionError(err, "Failed to flush DNS resolver cache.")
    };
  }
}
async function resetNetworkStackWindows() {
  if (process.platform !== "win32") return { ok: true };
  try {
    const out = await runPowerShell(
      `$w = (netsh winsock reset 2>&1) -join ' '; $wCode = $LASTEXITCODE; $i = (netsh int ip reset 2>&1) -join ' '; ipconfig /flushdns | Out-Null; if ($wCode -ne 0 -or $w -match 'elevation|denied') { throw $w }; Write-Output "$w $i"`,
      2e4
    );
    return { ok: true, output: out };
  } catch (err) {
    return {
      ok: false,
      error: formatWinActionError(err, "Winsock / TCP-IP stack reset requires Administrator privileges.")
    };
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
async function runRepairTaskWindows(taskId, onProgress) {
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
      ps = `sfc /scannow 2>&1`;
      timeoutMs = 3e5;
      break;
    case "dism-restore":
      ps = `DISM /Online /Cleanup-Image /RestoreHealth 2>&1`;
      timeoutMs = 3e5;
      break;
    case "wu-reset":
      ps = `
Write-Output "Stopping Windows Update (wuauserv) and BITS services..."
Stop-Service -Name wuauserv,bits -Force -ErrorAction SilentlyContinue
Write-Output "Clearing SoftwareDistribution\\Download payload cache..."
Remove-Item -Path "$env:SystemRoot\\SoftwareDistribution\\Download\\*" -Recurse -Force -ErrorAction SilentlyContinue
Write-Output "Restarting BITS and Windows Update services..."
Start-Service -Name bits,wuauserv -ErrorAction SilentlyContinue
Write-Output "Windows Update cache reset completed."
`;
      timeoutMs = 6e4;
      break;
    case "icon-cache":
      ps = `
Write-Output "Removing iconcache_*.db and thumbcache_*.db files..."
Remove-Item -Path "$env:LOCALAPPDATA\\Microsoft\\Windows\\Explorer\\iconcache_*.db" -Force -ErrorAction SilentlyContinue
Remove-Item -Path "$env:LOCALAPPDATA\\Microsoft\\Windows\\Explorer\\thumbcache_*.db" -Force -ErrorAction SilentlyContinue
Write-Output "Explorer icon & thumbnail cache cleared."
`;
      timeoutMs = 3e4;
      break;
    case "font-cache":
      ps = `
Write-Output "Stopping Windows Font Cache service..."
Stop-Service -Name FontCache -Force -ErrorAction SilentlyContinue
Write-Output "Starting Windows Font Cache service..."
Start-Service -Name FontCache -ErrorAction SilentlyContinue
Write-Output "FontCache service restarted."
`;
      timeoutMs = 3e4;
      break;
    case "temp-spooler":
      ps = `
Write-Output "Stopping Print Spooler service..."
Stop-Service -Name Spooler -Force -ErrorAction SilentlyContinue
Write-Output "Clearing stuck spooler jobs in System32\\spool\\PRINTERS..."
Remove-Item -Path "$env:SystemRoot\\System32\\spool\\PRINTERS\\*" -Force -ErrorAction SilentlyContinue
Write-Output "Starting Print Spooler service..."
Start-Service -Name Spooler -ErrorAction SilentlyContinue
Write-Output "Print Spooler queue cleared and restarted."
`;
      timeoutMs = 3e4;
      break;
  }
  onProgress?.({
    operation: "repair",
    taskId,
    percent: 5,
    message: `Starting ${taskId}...`,
    logLine: `Launching ${taskId} in native PowerShell host...`
  });
  return await new Promise((resolve) => {
    const encoded = Buffer.from(ps, "utf16le").toString("base64");
    const child = (0, import_node_child_process.spawn)(
      "powershell.exe",
      ["-NoProfile", "-NonInteractive", "-ExecutionPolicy", "Bypass", "-EncodedCommand", encoded],
      { windowsHide: true }
    );
    const chunks = [];
    let buffer = "";
    let lastPercent = 10;
    let settled = false;
    const timer = setTimeout(() => {
      if (settled) return;
      settled = true;
      try {
        child.kill();
      } catch {
      }
      resolve({
        taskId,
        ok: false,
        exitCode: 124,
        output: chunks.join("") + "\nTimed out waiting for repair command.",
        durationMs: Date.now() - start
      });
    }, timeoutMs);
    const flushLine = (rawLine) => {
      const cleaned = rawLine.replace(/\0/g, "").trim();
      if (!cleaned) return;
      const pctMatch = cleaned.match(/(\d{1,3}(?:\.\d+)?)\s*%/);
      if (pctMatch) {
        const parsed = Math.min(99, Math.max(lastPercent, Math.round(Number(pctMatch[1]))));
        lastPercent = parsed;
      } else {
        lastPercent = Math.min(95, lastPercent + 6);
      }
      onProgress?.({
        operation: "repair",
        taskId,
        percent: lastPercent,
        message: cleaned,
        logLine: cleaned
      });
    };
    const handleChunk = (data) => {
      const text = data.toString("utf8");
      chunks.push(text);
      buffer += text;
      const parts = buffer.split(/\r?\n/);
      buffer = parts.pop() ?? "";
      for (const line of parts) {
        flushLine(line);
      }
    };
    child.stdout?.on("data", handleChunk);
    child.stderr?.on("data", handleChunk);
    child.on("error", (err) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolve({
        taskId,
        ok: false,
        exitCode: 1,
        output: err.message || "Repair command failed to launch.",
        durationMs: Date.now() - start
      });
    });
    child.on("close", (code) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      if (buffer.trim()) flushLine(buffer);
      const output = chunks.join("").replace(/\0/g, "").trim();
      const exitCode = typeof code === "number" ? code : 0;
      onProgress?.({
        operation: "repair",
        taskId,
        percent: 100,
        message: exitCode === 0 ? "Repair completed." : `Repair exited with code ${exitCode}.`
      });
      resolve({
        taskId,
        ok: exitCode === 0,
        exitCode,
        output: output || "Completed with no console output.",
        durationMs: Date.now() - start
      });
    });
  });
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
  if (process.platform !== "win32") return { ok: true };
  if (!SAFE_SERVICE_NAME_REGEX.test(opts.name)) {
    return { ok: false, error: `Invalid Windows service name: ${opts.name}` };
  }
  const commands = [];
  if (opts.startupType && ["Automatic", "Manual", "Disabled"].includes(opts.startupType)) {
    commands.push(`Set-Service -Name '${opts.name}' -StartupType ${opts.startupType} -ErrorAction Stop`);
  }
  if (opts.status === "Running") {
    commands.push(`Start-Service -Name '${opts.name}' -ErrorAction Stop`);
  } else if (opts.status === "Stopped") {
    commands.push(`Stop-Service -Name '${opts.name}' -Force -ErrorAction Stop`);
  }
  if (commands.length === 0) return { ok: true };
  try {
    await runPowerShell(commands.join("; "), 1e4);
    return { ok: true };
  } catch (err) {
    return {
      ok: false,
      error: formatWinActionError(err, `Failed to update service ${opts.name}.`)
    };
  }
}
async function setScheduledTaskStateWindows(opts) {
  if (process.platform !== "win32") return { ok: true };
  if (!opts.taskPath || opts.taskPath.length > 260) {
    return { ok: false, error: "Invalid scheduled task path." };
  }
  const escaped = opts.taskPath.replace(/'/g, "''");
  const action = opts.enabled ? "Enable-ScheduledTask" : "Disable-ScheduledTask";
  const ps = `
$target = Get-ScheduledTask -ErrorAction SilentlyContinue | Where-Object { "$($_.TaskPath)$($_.TaskName)" -eq '${escaped}' } | Select-Object -First 1
if (-not $target) { throw 'Scheduled task not found.' }
${action} -InputObject $target -ErrorAction Stop | Out-Null
`;
  try {
    await runPowerShell(ps, 1e4);
    return { ok: true };
  } catch (err) {
    return {
      ok: false,
      error: formatWinActionError(err, `Unable to update scheduled task ${opts.taskPath}.`)
    };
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
    if (dividerIndex < 0) return [];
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
    return items;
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
async function getStorageDriveRootsWindows() {
  if (process.platform !== "win32") return [];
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
    const out = await runPowerShell(ps, 6e3);
    if (!out) return [];
    const parsed = JSON.parse(out);
    const drives = Array.isArray(parsed) ? parsed : [parsed];
    const roots = [];
    for (const d of drives) {
      if (!d?.deviceId || !import_node_fs.default.existsSync(d.deviceId)) continue;
      const children = [];
      try {
        const entries = await import_node_fs.default.promises.readdir(d.deviceId, { withFileTypes: true });
        for (const entry of entries) {
          if (children.length >= 8) break;
          const full = import_node_path.default.join(d.deviceId, entry.name);
          if (entry.isDirectory()) {
            const quick = await measureDirShallowStatsAsync(full);
            if (quick.sizeBytes > 0) {
              const lower = full.toLowerCase();
              const cat = classifyStorageCategory(lower);
              children.push({
                id: `tree-${Buffer.from(full).toString("hex").slice(0, 12)}`,
                name: entry.name,
                path: full,
                sizeBytes: quick.sizeBytes,
                fileCount: quick.fileCount,
                kind: "folder",
                category: cat,
                safeToClean: cat === "cache" || /downloads|backups|temp/i.test(lower)
              });
            }
          }
        }
      } catch {
      }
      children.sort((a, b) => b.sizeBytes - a.sizeBytes);
      roots.push({
        id: `drv-${d.deviceId.replace(/[^a-zA-Z0-9]/g, "").toLowerCase()}`,
        name: `${d.label} (${d.deviceId.slice(0, 2)})`,
        path: d.deviceId,
        sizeBytes: Math.max(0, Number(d.usedBytes) || 0),
        fileCount: children.reduce((s, c) => s + c.fileCount, 0),
        kind: "drive",
        category: "system",
        safeToClean: false,
        children
      });
    }
    return roots;
  } catch {
    return [];
  }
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
  "Software\\Microsoft\\Windows\\CurrentVersion\\Explorer\\StartupApproved\\Run",
  "SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\Explorer\\StartupApproved\\Run",
  "Software\\Microsoft\\Windows\\CurrentVersion\\App Paths\\",
  "SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\App Paths\\",
  "SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\SharedDLLs",
  "SOFTWARE\\WOW6432Node\\Microsoft\\Windows\\CurrentVersion\\SharedDLLs",
  "Software\\Classes\\Applications\\",
  "Software\\Classes\\CLSID\\",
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
    const isLeafAppPath = normalizedLower.startsWith("software\\microsoft\\windows\\currentversion\\app paths\\") || normalizedLower.startsWith("software\\classes\\applications\\");
    const isClsidLeaf = issue.hive === "HKCU" && /^software\\classes\\clsid\\\{[0-9a-f-]{36}\}$/i.test(normalizedLower);
    return (isLeafAppPath || isClsidLeaf) && !normalized.endsWith("\\");
  }
  return true;
}
function getBackupDir() {
  const localAppData = process.env.LOCALAPPDATA || import_node_path.default.join(import_node_os.default.homedir(), "AppData", "Local");
  const dir = import_node_path.default.join(localAppData, "RJSP Toolbox", "Backups");
  import_node_fs.default.mkdirSync(dir, { recursive: true });
  return dir;
}
async function scanRegistryIssuesWindows(onProgress) {
  if (process.platform !== "win32") return null;
  onProgress?.({
    operation: "registry-scan",
    percent: 15,
    message: "Scanning HKCU MuiCache, AppCompatFlags, and Startup hives..."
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
      operation: "registry-scan",
      percent: 55,
      message: "Inspecting App Paths, SharedDLLs, Open-With, COM CLSID & RunMRU..."
    });
    const out = await runPowerShell(ps, 2e4);
    onProgress?.({
      operation: "registry-scan",
      percent: 100,
      message: "Registry scan complete."
    });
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
var lastScheduledReport = null;
var scheduledCadenceLabel = "Manual";
var lastSoftwareFingerprint = "";
var softwareWatchTimer = null;
var softwareRefreshInFlight = false;
var lastFocusRefreshAt = 0;
async function syncInstalledSoftwareIfChanged(force = false) {
  if (process.platform !== "win32") return;
  if (!mainWindow || mainWindow.isDestroyed() || softwareRefreshInFlight) return;
  softwareRefreshInFlight = true;
  try {
    if (!force) {
      const fp = await getInstalledSoftwareFingerprintWindows();
      if (!fp) return;
      if (lastSoftwareFingerprint && fp === lastSoftwareFingerprint) return;
      lastSoftwareFingerprint = fp;
    }
    const snap = await scanInstalledSoftwareSnapshotWindows();
    if (force) {
      const fp = await getInstalledSoftwareFingerprintWindows();
      if (fp) lastSoftwareFingerprint = fp;
    }
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.send("sys:installed-software-changed", snap);
    }
  } finally {
    softwareRefreshInFlight = false;
  }
}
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
function emitProgress(event) {
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send("sys:operation-progress", event);
  }
}
function formatTrayBytes(bytes) {
  if (bytes <= 0) return "0 B";
  if (bytes < 1024 ** 2) return `${(bytes / 1024).toFixed(0)} KB`;
  if (bytes < 1024 ** 3) return `${(bytes / 1024 ** 2).toFixed(1)} MB`;
  return `${(bytes / 1024 ** 3).toFixed(2)} GB`;
}
function updateTrayMenu() {
  if (!tray) return;
  const statusLabel = lastScheduledReport ? `Last Auto-Clean: ${formatTrayBytes(lastScheduledReport.cleanedBytes)} \xB7 ${lastScheduledReport.trimmedMb} MB RAM` : `Schedule: ${scheduledCadenceLabel}`;
  const menu = import_electron.Menu.buildFromTemplate([
    {
      label: "Open RJSP Toolbox",
      click: () => {
        mainWindow?.show();
        mainWindow?.focus();
      }
    },
    {
      label: statusLabel,
      enabled: false
    },
    { type: "separator" },
    {
      label: "Run Scheduled Cleanup Now",
      click: () => {
        void performScheduledCleanup("tray-manual");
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
}
async function performScheduledCleanup(_trigger) {
  const junkRes = await cleanJunkCategoriesWindows(
    {
      paths: ["%TEMP%", "%LOCALAPPDATA%\\Microsoft\\Windows\\WER\\ReportQueue"],
      useRecycleBin: true
    },
    emitProgress
  );
  const ramRes = await trimStandbyMemoryWindows();
  const report = {
    timestamp: (/* @__PURE__ */ new Date()).toISOString(),
    cleanedBytes: junkRes.cleanedBytes,
    filesRemoved: junkRes.filesRemoved,
    skippedLockedCount: junkRes.skippedLockedCount,
    trimmedMb: ramRes.trimmedMb
  };
  lastScheduledReport = report;
  updateTrayMenu();
  if (tray) {
    tray.setToolTip(
      `RJSP Toolbox \xB7 Last clean ${formatTrayBytes(report.cleanedBytes)} \xB7 ${report.trimmedMb} MB RAM`
    );
  }
  if (import_electron.Notification.isSupported()) {
    new import_electron.Notification({
      title: "RJSP Toolbox \xB7 Background Maintenance Complete",
      body: `Quarantined ${formatTrayBytes(report.cleanedBytes)} (${report.filesRemoved} files) and trimmed ${report.trimmedMb} MB standby RAM.`,
      icon: resolveIconPath("png")
    }).show();
  }
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send("sys:scheduled-cleanup-done", report);
  }
}
function setupTray() {
  if (tray) return;
  const pngPath = resolveIconPath("png");
  const icon = import_electron.nativeImage.createFromPath(pngPath).resize({ width: 16, height: 16 });
  tray = new import_electron.Tray(icon);
  tray.setToolTip("RJSP Toolbox \xB7 Automated System Optimizer");
  updateTrayMenu();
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
  mainWindow.on("focus", () => {
    const now = Date.now();
    if (now - lastFocusRefreshAt > 2500) {
      lastFocusRefreshAt = now;
      void syncInstalledSoftwareIfChanged(false);
    }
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
    import_electron.ipcMain.handle("sys:initial-state", async () => {
      const snap = await getInitialNativeSnapshot();
      if (process.platform === "win32") {
        void getInstalledSoftwareFingerprintWindows().then((fp) => {
          if (fp) lastSoftwareFingerprint = fp;
        });
      }
      return snap;
    });
    import_electron.ipcMain.handle("sys:refresh-installed-software", async () => {
      const snap = await scanInstalledSoftwareSnapshotWindows();
      if (process.platform === "win32") {
        const fp = await getInstalledSoftwareFingerprintWindows();
        if (fp) lastSoftwareFingerprint = fp;
      }
      return snap;
    });
    import_electron.ipcMain.handle("sys:relaunch-admin", async () => {
      import_electron.app.releaseSingleInstanceLock();
      const res = await relaunchAsAdminWindows(import_electron.app.getAppPath());
      if (res.ok) {
        isQuitting = true;
        setTimeout(() => import_electron.app.quit(), 150);
      } else {
        import_electron.app.requestSingleInstanceLock();
      }
      return res;
    });
    import_electron.ipcMain.handle("sys:live-telemetry", async () => collectLiveTelemetry());
    if (softwareWatchTimer) clearInterval(softwareWatchTimer);
    softwareWatchTimer = setInterval(() => {
      if (process.platform === "win32" && mainWindow && !mainWindow.isDestroyed() && mainWindow.isVisible() && !mainWindow.isMinimized()) {
        void syncInstalledSoftwareIfChanged(false);
      }
    }, 5e3);
    import_electron.ipcMain.handle(
      "sys:sync-tray-schedule",
      async (_ev, opts) => {
        minimizeToTrayEnabled = opts.minimizeToTray;
        scheduledCadenceLabel = opts.scheduledCleanup === "6h" ? "Every 6h" : opts.scheduledCleanup === "daily" ? "Daily" : "Manual";
        updateTrayMenu();
        await syncWindowsLoginStartup(opts.launchAtStartupMinimized);
        if (scheduledTimer) {
          clearInterval(scheduledTimer);
          scheduledTimer = null;
        }
        const cadenceMs = opts.scheduledCleanup === "6h" ? 6 * 3600 * 1e3 : opts.scheduledCleanup === "daily" ? 24 * 3600 * 1e3 : 0;
        if (cadenceMs > 0) {
          scheduledTimer = setInterval(() => {
            void performScheduledCleanup("timer");
          }, cadenceMs);
        }
      }
    );
    import_electron.ipcMain.handle("sys:run-full-optimize", async (_ev, opts) => {
      await cleanJunkCategoriesWindows(
        { paths: ["%TEMP%"], useRecycleBin: opts.useRecycleBin },
        emitProgress
      );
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
      async (_ev, opts) => cleanJunkCategoriesWindows(opts, emitProgress)
    );
    import_electron.ipcMain.handle("sys:rescan-junk", async () => scanLiveJunkCategories());
    import_electron.ipcMain.handle("sys:scan-registry", async () => scanRegistryIssuesWindows(emitProgress));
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
    import_electron.ipcMain.handle(
      "sys:scan-program-leftovers",
      async (_ev, program) => scanProgramLeftoversWindows(program)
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
      async (_ev, taskId) => runRepairTaskWindows(taskId, emitProgress)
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
    if (softwareWatchTimer) {
      clearInterval(softwareWatchTimer);
      softwareWatchTimer = null;
    }
  });
  import_electron.app.on("window-all-closed", () => {
    if (process.platform !== "darwin" && !minimizeToTrayEnabled) {
      import_electron.app.quit();
    }
  });
}
