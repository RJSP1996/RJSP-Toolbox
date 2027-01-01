import type {
  DryRunDiffItem,
  HealthHistoryPoint,
  OptimizationChecklistOptions,
  OptimizationPreset,
  PowerShellSnippet,
  ScheduledTaskItem,
  ScriptExecutionResult,
  ServiceStartupType,
  StorageNode,
  ToolboxState,
  WindowsServiceItem,
  WingetPackageItem,
} from './types';

function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB', 'TB'];
  const exp = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), units.length - 1);
  const value = bytes / 1024 ** exp;
  if (exp === 0) return `${Math.round(value)} B`;
  return `${value.toFixed(value >= 100 ? 0 : value >= 10 ? 1 : 2)} ${units[exp]}`;
}

export function createInitialWindowsServices(): WindowsServiceItem[] {
  return [
    {
      id: 'svc-diagtrack',
      name: 'DiagTrack',
      displayName: 'Connected User Experiences and Telemetry',
      description: 'Collects and transmits diagnostic telemetry and usage data to Microsoft.',
      category: 'Telemetry',
      status: 'Running',
      startupType: 'Automatic',
      recommendedStartupType: 'Disabled',
      safeToDisable: true,
      ramMb: 48,
    },
    {
      id: 'svc-sysmain',
      name: 'SysMain',
      displayName: 'SysMain (Superfetch)',
      description: 'Preloads frequently used apps into memory; often redundant on NVMe SSDs.',
      category: 'Performance',
      status: 'Running',
      startupType: 'Automatic',
      recommendedStartupType: 'Manual',
      safeToDisable: true,
      ramMb: 92,
    },
    {
      id: 'svc-wersvc',
      name: 'WerSvc',
      displayName: 'Windows Error Reporting Service',
      description: 'Generates and queues crash reports when programs stop responding.',
      category: 'Telemetry',
      status: 'Stopped',
      startupType: 'Manual',
      recommendedStartupType: 'Disabled',
      safeToDisable: true,
      ramMb: 18,
    },
    {
      id: 'svc-mapsbroker',
      name: 'MapsBroker',
      displayName: 'Downloaded Maps Manager',
      description: 'Handles offline map updates in the background for Windows Maps.',
      category: 'Performance',
      status: 'Running',
      startupType: 'Automatic',
      recommendedStartupType: 'Manual',
      safeToDisable: true,
      ramMb: 24,
    },
    {
      id: 'svc-xboxgip',
      name: 'XboxGipSvc',
      displayName: 'Xbox Accessory Management Service',
      description: 'Manages connected Xbox controllers and accessory firmware updates.',
      category: 'Performance',
      status: 'Stopped',
      startupType: 'Manual',
      recommendedStartupType: 'Manual',
      safeToDisable: true,
      ramMb: 14,
    },
    {
      id: 'svc-spooler',
      name: 'Spooler',
      displayName: 'Print Spooler',
      description: 'Buffers print jobs and interacts with local or network printers.',
      category: 'System',
      status: 'Running',
      startupType: 'Automatic',
      recommendedStartupType: 'Automatic',
      safeToDisable: true,
      ramMb: 22,
    },
    {
      id: 'svc-wsearch',
      name: 'WSearch',
      displayName: 'Windows Search',
      description: 'Maintains content indexing for files, email, and Start Menu search.',
      category: 'Performance',
      status: 'Running',
      startupType: 'Automatic',
      recommendedStartupType: 'Manual',
      safeToDisable: true,
      ramMb: 118,
    },
    {
      id: 'svc-wuauserv',
      name: 'wuauserv',
      displayName: 'Windows Update',
      description: 'Detects, downloads, and installs Windows OS and security updates.',
      category: 'Update',
      status: 'Stopped',
      startupType: 'Manual',
      recommendedStartupType: 'Manual',
      safeToDisable: false,
      ramMb: 36,
    },
    {
      id: 'svc-dnscache',
      name: 'Dnscache',
      displayName: 'DNS Client',
      description: 'Caches DNS lookups and registers local host network names.',
      category: 'Networking',
      status: 'Running',
      startupType: 'Automatic',
      recommendedStartupType: 'Automatic',
      safeToDisable: false,
      ramMb: 19,
    },
    {
      id: 'svc-windefend',
      name: 'WinDefend',
      displayName: 'Microsoft Defender Antivirus Service',
      description: 'Core real-time malware protection and threat monitoring.',
      category: 'System',
      status: 'Running',
      startupType: 'Automatic',
      recommendedStartupType: 'Automatic',
      safeToDisable: false,
      ramMb: 164,
    },
  ];
}

export function createInitialScheduledTasks(): ScheduledTaskItem[] {
  return [
    {
      id: 'tsk-compat',
      name: 'Microsoft Compatibility Appraiser',
      taskPath: '\\Microsoft\\Windows\\Application Experience\\Microsoft Compatibility Appraiser',
      publisher: 'Microsoft Corporation',
      trigger: 'Daily 03:00 · Idle',
      nextRun: 'Tomorrow 03:00',
      lastRun: 'Today 03:04',
      state: 'Ready',
      impact: 'high',
      safeToDisable: true,
    },
    {
      id: 'tsk-ceip',
      name: 'Consolidator (CEIP Telemetry)',
      taskPath: '\\Microsoft\\Windows\\Customer Experience Improvement Program\\Consolidator',
      publisher: 'Microsoft Corporation',
      trigger: 'Every 6 hours',
      nextRun: 'In 2h 15m',
      lastRun: '3h 45m ago',
      state: 'Ready',
      impact: 'medium',
      safeToDisable: true,
    },
    {
      id: 'tsk-adobe-upd',
      name: 'Adobe Acrobat Update Task',
      taskPath: '\\Adobe Acrobat Update Task',
      publisher: 'Adobe Inc.',
      trigger: 'At logon + Daily',
      nextRun: 'Tomorrow 09:00',
      lastRun: 'Today 09:02',
      state: 'Ready',
      impact: 'medium',
      safeToDisable: true,
    },
    {
      id: 'tsk-edge-upd',
      name: 'MicrosoftEdgeUpdateTaskMachineUA',
      taskPath: '\\MicrosoftEdgeUpdateTaskMachineUA',
      publisher: 'Microsoft Corporation',
      trigger: 'Hourly',
      nextRun: 'In 42m',
      lastRun: '18m ago',
      state: 'Ready',
      impact: 'low',
      safeToDisable: true,
    },
    {
      id: 'tsk-defrag',
      name: 'ScheduledDefrag (SSD Trim)',
      taskPath: '\\Microsoft\\Windows\\Defrag\\ScheduledDefrag',
      publisher: 'Microsoft Windows',
      trigger: 'Weekly · Maintenance',
      nextRun: 'Sun 01:00',
      lastRun: '5 days ago',
      state: 'Ready',
      impact: 'low',
      safeToDisable: false,
    },
    {
      id: 'tsk-defender-scan',
      name: 'Windows Defender Scheduled Scan',
      taskPath: '\\Microsoft\\Windows\\Windows Defender\\Windows Defender Scheduled Scan',
      publisher: 'Microsoft Windows',
      trigger: 'Daily · Idle',
      nextRun: 'Tomorrow 02:00',
      lastRun: 'Today 02:11',
      state: 'Ready',
      impact: 'low',
      safeToDisable: false,
    },
  ];
}

export function createInitialWingetPackages(): WingetPackageItem[] {
  return [
    {
      id: 'wg-7zip',
      packageId: '7zip.7zip',
      name: '7-Zip',
      publisher: 'Igor Pavlov',
      installedVersion: '24.07',
      availableVersion: '24.09',
      category: 'Utilities',
      sizeMb: 2,
      installed: true,
      hasUpdate: true,
      selected: true,
      description: 'High-compression open-source file archiver.',
    },
    {
      id: 'wg-powertoys',
      packageId: 'Microsoft.PowerToys',
      name: 'Microsoft PowerToys',
      publisher: 'Microsoft Corporation',
      installedVersion: '0.85.1',
      availableVersion: '0.87.1',
      category: 'Utilities',
      sizeMb: 235,
      installed: true,
      hasUpdate: true,
      selected: true,
      description: 'Windows power-user utilities: FancyZones, PowerRename, Command Palette.',
    },
    {
      id: 'wg-git',
      packageId: 'Git.Git',
      name: 'Git for Windows',
      publisher: 'The Git Development Community',
      installedVersion: '2.46.2',
      availableVersion: '2.47.1',
      category: 'Developer',
      sizeMb: 68,
      installed: true,
      hasUpdate: true,
      selected: true,
      description: 'Distributed version control CLI and Git Bash toolchain.',
    },
    {
      id: 'wg-vcredist',
      packageId: 'Microsoft.VCRedist.2015+.x64',
      name: 'Visual C++ 2015-2022 Redistributable (x64)',
      publisher: 'Microsoft Corporation',
      installedVersion: '14.40.33810',
      availableVersion: '14.42.34433',
      category: 'Runtimes',
      sizeMb: 24,
      installed: true,
      hasUpdate: true,
      selected: true,
      description: 'Shared C++ runtime required by modern Windows apps and games.',
    },
    {
      id: 'wg-vlc',
      packageId: 'VideoLAN.VLC',
      name: 'VLC Media Player',
      publisher: 'VideoLAN',
      installedVersion: '3.0.20',
      availableVersion: '3.0.21',
      category: 'Media',
      sizeMb: 44,
      installed: true,
      hasUpdate: true,
      selected: false,
      description: 'Universal cross-platform media player with hardware decoding.',
    },
    {
      id: 'wg-everything',
      packageId: 'voidtools.Everything',
      name: 'Everything Search',
      publisher: 'voidtools',
      availableVersion: '1.4.1.1026',
      category: 'Utilities',
      sizeMb: 3,
      installed: false,
      hasUpdate: false,
      selected: false,
      description: 'Instant NTFS file & folder search indexer with near-zero RAM footprint.',
    },
    {
      id: 'wg-notepadpp',
      packageId: 'Notepad++.Notepad++',
      name: 'Notepad++',
      publisher: 'Don Ho',
      availableVersion: '8.7.5',
      category: 'Developer',
      sizeMb: 5,
      installed: false,
      hasUpdate: false,
      selected: false,
      description: 'Fast lightweight code & log editor with syntax highlighting.',
    },
    {
      id: 'wg-sysinternals',
      packageId: 'Microsoft.Sysinternals.Suite',
      name: 'Sysinternals Suite',
      publisher: 'Microsoft Corporation',
      availableVersion: '2024.12',
      category: 'Utilities',
      sizeMb: 52,
      installed: false,
      hasUpdate: false,
      selected: false,
      description: 'Process Explorer, Autoruns, TCPView, and RamMap diagnostics.',
    },
    {
      id: 'wg-terminal',
      packageId: 'Microsoft.WindowsTerminal',
      name: 'Windows Terminal',
      publisher: 'Microsoft Corporation',
      availableVersion: '1.21.3231.0',
      category: 'Developer',
      sizeMb: 48,
      installed: false,
      hasUpdate: false,
      selected: false,
      description: 'GPU-accelerated tabbed terminal for PowerShell, CMD, and WSL.',
    },
  ];
}

export function createInitialStorageRoots(): StorageNode[] {
  return [
    {
      id: 'drive-c',
      name: 'Local Disk (C:\\)',
      path: 'C:\\',
      sizeBytes: 248_400_000_000,
      fileCount: 184_220,
      kind: 'drive',
      category: 'system',
      safeToClean: false,
      children: [
        {
          id: 'c-users',
          name: 'Users\\Admin',
          path: 'C:\\Users\\Admin',
          sizeBytes: 112_800_000_000,
          fileCount: 64_110,
          kind: 'folder',
          category: 'media',
          safeToClean: false,
          children: [
            {
              id: 'c-downloads',
              name: 'Downloads',
              path: 'C:\\Users\\Admin\\Downloads',
              sizeBytes: 34_600_000_000,
              fileCount: 842,
              kind: 'folder',
              category: 'archives',
              safeToClean: true,
              children: [
                {
                  id: 'c-dl-isos',
                  name: 'ISO & SDK Installers',
                  path: 'C:\\Users\\Admin\\Downloads\\Installers',
                  sizeBytes: 18_400_000_000,
                  fileCount: 28,
                  kind: 'folder',
                  category: 'archives',
                  safeToClean: true,
                },
                {
                  id: 'c-dl-zips',
                  name: 'Driver & Archive Bundles',
                  path: 'C:\\Users\\Admin\\Downloads\\Archives',
                  sizeBytes: 10_200_000_000,
                  fileCount: 116,
                  kind: 'folder',
                  category: 'archives',
                  safeToClean: true,
                },
                {
                  id: 'c-dl-misc',
                  name: 'Recent Documents & Media',
                  path: 'C:\\Users\\Admin\\Downloads\\Misc',
                  sizeBytes: 6_000_000_000,
                  fileCount: 698,
                  kind: 'folder',
                  category: 'media',
                  safeToClean: false,
                },
              ],
            },
            {
              id: 'c-appdata',
              name: 'AppData\\Local',
              path: 'C:\\Users\\Admin\\AppData\\Local',
              sizeBytes: 28_900_000_000,
              fileCount: 41_900,
              kind: 'folder',
              category: 'cache',
              safeToClean: false,
              children: [
                {
                  id: 'c-appdata-temp',
                  name: 'Temp & CrashDumps',
                  path: 'C:\\Users\\Admin\\AppData\\Local\\Temp',
                  sizeBytes: 8_400_000_000,
                  fileCount: 12_400,
                  kind: 'folder',
                  category: 'cache',
                  safeToClean: true,
                },
                {
                  id: 'c-appdata-browsers',
                  name: 'Browser & Electron Caches',
                  path: 'C:\\Users\\Admin\\AppData\\Local\\Microsoft\\Edge',
                  sizeBytes: 7_200_000_000,
                  fileCount: 18_100,
                  kind: 'folder',
                  category: 'cache',
                  safeToClean: true,
                },
                {
                  id: 'c-appdata-npm',
                  name: 'Package & Shader Caches',
                  path: 'C:\\Users\\Admin\\AppData\\Local\\D3DSCache',
                  sizeBytes: 13_300_000_000,
                  fileCount: 11_400,
                  kind: 'folder',
                  category: 'cache',
                  safeToClean: true,
                },
              ],
            },
            {
              id: 'c-videos',
              name: 'Videos & Captures',
              path: 'C:\\Users\\Admin\\Videos',
              sizeBytes: 31_400_000_000,
              fileCount: 314,
              kind: 'folder',
              category: 'media',
              safeToClean: false,
              children: [
                {
                  id: 'c-vid-raw',
                  name: '4K_Capture_Raw_2026-12.mp4',
                  path: 'C:\\Users\\Admin\\Videos\\4K_Capture_Raw_2026-12.mp4',
                  sizeBytes: 14_800_000_000,
                  fileCount: 1,
                  kind: 'file',
                  category: 'media',
                  safeToClean: true,
                },
                {
                  id: 'c-vid-clips',
                  name: 'OBS Screen Recordings',
                  path: 'C:\\Users\\Admin\\Videos\\Captures',
                  sizeBytes: 16_600_000_000,
                  fileCount: 313,
                  kind: 'folder',
                  category: 'media',
                  safeToClean: false,
                },
              ],
            },
            {
              id: 'c-docs',
              name: 'Documents & Projects',
              path: 'C:\\Users\\Admin\\Documents',
              sizeBytes: 17_900_000_000,
              fileCount: 21_054,
              kind: 'folder',
              category: 'media',
              safeToClean: false,
            },
          ],
        },
        {
          id: 'c-program-files',
          name: 'Program Files & ProgramData',
          path: 'C:\\Program Files',
          sizeBytes: 74_200_000_000,
          fileCount: 58_400,
          kind: 'folder',
          category: 'apps',
          safeToClean: false,
          children: [
            {
              id: 'c-pf-adobe',
              name: 'Adobe Creative Suite',
              path: 'C:\\Program Files\\Adobe',
              sizeBytes: 19_600_000_000,
              fileCount: 14_200,
              kind: 'folder',
              category: 'apps',
              safeToClean: false,
            },
            {
              id: 'c-pf-steam',
              name: 'Steam & Game Runtimes',
              path: 'C:\\Program Files (x86)\\Steam',
              sizeBytes: 32_800_000_000,
              fileCount: 22_900,
              kind: 'folder',
              category: 'apps',
              safeToClean: false,
            },
            {
              id: 'c-pf-cache',
              name: 'Package Installer Cache',
              path: 'C:\\ProgramData\\Package Cache',
              sizeBytes: 9_400_000_000,
              fileCount: 1_840,
              kind: 'folder',
              category: 'cache',
              safeToClean: true,
            },
            {
              id: 'c-pf-other',
              name: 'Common Productivity Apps',
              path: 'C:\\Program Files\\Common Files',
              sizeBytes: 12_400_000_000,
              fileCount: 19_460,
              kind: 'folder',
              category: 'apps',
              safeToClean: false,
            },
          ],
        },
        {
          id: 'c-windows',
          name: 'Windows',
          path: 'C:\\Windows',
          sizeBytes: 61_400_000_000,
          fileCount: 61_710,
          kind: 'folder',
          category: 'system',
          safeToClean: false,
          children: [
            {
              id: 'c-win-winsxs',
              name: 'WinSxS Component Store',
              path: 'C:\\Windows\\WinSxS',
              sizeBytes: 19_200_000_000,
              fileCount: 38_400,
              kind: 'folder',
              category: 'system',
              safeToClean: false,
            },
            {
              id: 'c-win-sys32',
              name: 'System32 & DriverStore',
              path: 'C:\\Windows\\System32',
              sizeBytes: 28_600_000_000,
              fileCount: 21_500,
              kind: 'folder',
              category: 'system',
              safeToClean: false,
            },
            {
              id: 'c-win-softdist',
              name: 'SoftwareDistribution\\Download',
              path: 'C:\\Windows\\SoftwareDistribution\\Download',
              sizeBytes: 6_400_000_000,
              fileCount: 610,
              kind: 'folder',
              category: 'cache',
              safeToClean: true,
            },
            {
              id: 'c-win-temp',
              name: 'Windows\\Temp & Logs',
              path: 'C:\\Windows\\Temp',
              sizeBytes: 7_200_000_000,
              fileCount: 1_200,
              kind: 'folder',
              category: 'cache',
              safeToClean: true,
            },
          ],
        },
      ],
    },
    {
      id: 'drive-d',
      name: 'Media & Projects (D:\\)',
      path: 'D:\\',
      sizeBytes: 412_600_000_000,
      fileCount: 42_180,
      kind: 'drive',
      category: 'media',
      safeToClean: false,
      children: [
        {
          id: 'd-games',
          name: 'Games Library',
          path: 'D:\\Games',
          sizeBytes: 245_000_000_000,
          fileCount: 18_400,
          kind: 'folder',
          category: 'apps',
          safeToClean: false,
        },
        {
          id: 'd-backups',
          name: 'System Backups & ISOs',
          path: 'D:\\Backups',
          sizeBytes: 96_400_000_000,
          fileCount: 142,
          kind: 'folder',
          category: 'archives',
          safeToClean: true,
        },
        {
          id: 'd-work',
          name: 'Workspaces & Builds',
          path: 'D:\\Projects',
          sizeBytes: 71_200_000_000,
          fileCount: 23_638,
          kind: 'folder',
          category: 'media',
          safeToClean: false,
        },
      ],
    },
  ];
}

export function createInitialPowerShellSnippets(): PowerShellSnippet[] {
  return [
    {
      id: 'ps-ssd-trim',
      name: 'Optimize & ReTrim All NVMe/SSD Volumes',
      category: 'Performance',
      description: 'Runs NTFS ReTrim across fixed SSD volumes to keep write speeds consistent.',
      risk: 'Safe',
      script: `Get-Volume | Where-Object { $_.DriveLetter -and $_.DriveType -eq 'Fixed' } | ForEach-Object {
  Write-Output "Trimming volume $($_.DriveLetter): ..."
  Optimize-Volume -DriveLetter $_.DriveLetter -ReTrim -Verbose
}`,
      dryRunTargets: [
        {
          kind: 'command',
          target: 'Optimize-Volume -DriveLetter C -ReTrim',
          before: 'Pending TRIM slabs queued',
          after: 'SSD free blocks reclaimed',
        },
      ],
    },
    {
      id: 'ps-tcp-autotune',
      name: 'Enable Low-Latency TCP Receive Window Auto-Tuning',
      category: 'Network',
      description: 'Ensures TCP Chimney / RSS & normal autotuninglevel are active for gigabit throughput.',
      risk: 'Admin',
      script: `netsh int tcp set global autotuninglevel=normal
netsh int tcp set global rss=enabled
netsh int tcp show global`,
      dryRunTargets: [
        {
          kind: 'command',
          target: 'netsh int tcp set global autotuninglevel=normal',
          before: 'Current adapter TCP stack',
          after: 'autotuninglevel=normal, rss=enabled',
        },
      ],
    },
    {
      id: 'ps-hiber-off',
      name: 'Disable Hibernation & Reclaim hiberfil.sys',
      category: 'Maintenance',
      description: 'Turns off Fast Startup/Hibernate on desktops to immediately reclaim several GB on C:\\.',
      risk: 'Admin',
      script: `powercfg /hibernate off
Write-Output "Hibernation disabled and hiberfil.sys released."`,
      dryRunTargets: [
        {
          kind: 'file',
          target: 'C:\\hiberfil.sys',
          before: 'Reserved (~6.4 GB)',
          after: 'Removed (hibernation disabled)',
        },
      ],
    },
    {
      id: 'ps-copilot-recall',
      name: 'Suppress Windows Copilot & Taskbar Widgets',
      category: 'Privacy',
      description: 'Hides taskbar widgets and disables Copilot policy key for the current user.',
      risk: 'Moderate',
      script: `New-Item -Path 'HKCU:\\Software\\Policies\\Microsoft\\Windows\\WindowsCopilot' -Force | Out-Null
Set-ItemProperty -Path 'HKCU:\\Software\\Policies\\Microsoft\\Windows\\WindowsCopilot' -Name 'TurnOffWindowsCopilot' -Value 1 -Type DWord
Set-ItemProperty -Path 'HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\Explorer\\Advanced' -Name 'TaskbarDa' -Value 0 -Type DWord
Write-Output "Applied Copilot & Widgets taskbar suppression."`,
      dryRunTargets: [
        {
          kind: 'registry',
          target: 'HKCU\\Software\\Policies\\Microsoft\\Windows\\WindowsCopilot\\TurnOffWindowsCopilot',
          before: 'Not Set (0)',
          after: 'DWORD = 1 (Disabled)',
        },
        {
          kind: 'registry',
          target: 'HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Explorer\\Advanced\\TaskbarDa',
          before: '1 (Visible)',
          after: '0 (Hidden)',
        },
      ],
    },
    {
      id: 'ps-top-handles',
      name: 'Inspect Top Memory & Handle Consumers (Read-Only)',
      category: 'Performance',
      description: 'Lists the top 10 processes sorted by WorkingSet64 and open OS handles.',
      risk: 'Safe',
      script: `Get-Process | Sort-Object WorkingSet64 -Descending | Select-Object -First 10 Name, Id, @{N='RAM_MB';E={[math]::Round($_.WorkingSet64/1MB,1)}}, Handles | Format-Table -AutoSize`,
      dryRunTargets: [
        {
          kind: 'command',
          target: 'Get-Process | Sort-Object WorkingSet64 -Descending',
          before: 'Read-only diagnostic query',
          after: 'No system changes',
        },
      ],
    },
  ];
}

export function createInitialHealthHistory(): HealthHistoryPoint[] {
  const now = Date.now();
  const h = (hoursAgo: number) => new Date(now - hoursAgo * 3600 * 1000).toISOString();
  return [
    {
      id: 'hh-1',
      timestamp: h(72),
      label: '3d ago',
      score: 52,
      bootSeconds: 24.8,
      memoryUsedGb: 11.4,
      junkGb: 4.9,
    },
    {
      id: 'hh-2',
      timestamp: h(48),
      label: '2d ago',
      score: 61,
      bootSeconds: 22.9,
      memoryUsedGb: 10.6,
      junkGb: 4.1,
    },
    {
      id: 'hh-3',
      timestamp: h(24),
      label: 'Yesterday',
      score: 58,
      bootSeconds: 22.1,
      memoryUsedGb: 10.1,
      junkGb: 3.8,
    },
    {
      id: 'hh-4',
      timestamp: h(1),
      label: 'Session Start',
      score: 54,
      bootSeconds: 21.4,
      memoryUsedGb: 9.6,
      junkGb: 3.7,
    },
  ];
}

// --- Pure State Mutations for New Power Tools ---

export function toggleWindowsServiceStatus(
  services: WindowsServiceItem[],
  serviceId: string
): WindowsServiceItem[] {
  return services.map((svc) => {
    if (svc.id !== serviceId) return svc;
    return {
      ...svc,
      status: svc.status === 'Running' ? 'Stopped' : 'Running',
    };
  });
}

export function setWindowsServiceStartupType(
  services: WindowsServiceItem[],
  serviceId: string,
  startupType: ServiceStartupType
): WindowsServiceItem[] {
  return services.map((svc) => {
    if (svc.id !== serviceId) return svc;
    return {
      ...svc,
      startupType,
      status: startupType === 'Disabled' ? 'Stopped' : svc.status,
    };
  });
}

export function optimizeRecommendedServices(services: WindowsServiceItem[]): {
  services: WindowsServiceItem[];
  changedIds: string[];
  ramSavedMb: number;
} {
  const changedIds: string[] = [];
  let ramSavedMb = 0;
  const next = services.map((svc) => {
    if (
      svc.safeToDisable &&
      svc.recommendedStartupType &&
      svc.startupType !== svc.recommendedStartupType
    ) {
      changedIds.push(svc.id);
      if (svc.status === 'Running' && svc.recommendedStartupType !== 'Automatic') {
        ramSavedMb += svc.ramMb;
      }
      return {
        ...svc,
        startupType: svc.recommendedStartupType,
        status: svc.recommendedStartupType === 'Disabled' ? ('Stopped' as const) : svc.status,
      };
    }
    return svc;
  });
  return { services: next, changedIds, ramSavedMb };
}

export function toggleScheduledTaskState(
  tasks: ScheduledTaskItem[],
  taskId: string
): ScheduledTaskItem[] {
  return tasks.map((task) => {
    if (task.id !== taskId) return task;
    return {
      ...task,
      state: task.state === 'Disabled' ? 'Ready' : 'Disabled',
    };
  });
}

export function toggleWingetSelection(
  packages: WingetPackageItem[],
  id: string
): WingetPackageItem[] {
  return packages.map((pkg) => (pkg.id === id ? { ...pkg, selected: !pkg.selected } : pkg));
}

export function applyWingetUpgrades(
  packages: WingetPackageItem[],
  targetIds?: string[]
): { packages: WingetPackageItem[]; upgradedCount: number; upgradedNames: string[] } {
  const idSet = targetIds ? new Set(targetIds) : null;
  const upgradedNames: string[] = [];
  const next = packages.map((pkg) => {
    const match = pkg.installed && pkg.hasUpdate && (idSet ? idSet.has(pkg.id) : pkg.selected);
    if (!match) return pkg;
    upgradedNames.push(pkg.name);
    return {
      ...pkg,
      installedVersion: pkg.availableVersion,
      hasUpdate: false,
      selected: false,
    };
  });
  return { packages: next, upgradedCount: upgradedNames.length, upgradedNames };
}

export function mergeWingetPackages(
  current: WingetPackageItem[],
  liveUpdates: WingetPackageItem[]
): WingetPackageItem[] {
  const liveByPkgId = new Map<string, WingetPackageItem>();
  for (const item of liveUpdates) {
    liveByPkgId.set(item.packageId.toLowerCase(), item);
  }
  const seenKeys = new Set<string>();
  const updatedExisting = current.map((pkg) => {
    const key = pkg.packageId.toLowerCase();
    seenKeys.add(key);
    const live = liveByPkgId.get(key);
    if (live) {
      return {
        ...pkg,
        installed: true,
        hasUpdate: true,
        installedVersion: live.installedVersion,
        availableVersion: live.availableVersion,
        description: live.description,
      };
    }
    if (pkg.hasUpdate) {
      return {
        ...pkg,
        installedVersion: pkg.availableVersion,
        hasUpdate: false,
        selected: false,
      };
    }
    return pkg;
  });
  const newlyFound = liveUpdates.filter(
    (item) => !seenKeys.has(item.packageId.toLowerCase())
  );
  return [...newlyFound, ...updatedExisting];
}

export function installWingetCatalogPackage(
  packages: WingetPackageItem[],
  idOrPackageId: string
): { packages: WingetPackageItem[]; installedPkg: WingetPackageItem | null } {
  const existing = packages.find((p) => p.id === idOrPackageId || p.packageId === idOrPackageId);
  if (existing) {
    const updated: WingetPackageItem = {
      ...existing,
      installed: true,
      hasUpdate: false,
      installedVersion: existing.availableVersion,
      selected: false,
    };
    return {
      packages: packages.map((p) => (p.id === existing.id ? updated : p)),
      installedPkg: updated,
    };
  }

  const customPkg: WingetPackageItem = {
    id: `wg-custom-${Date.now()}`,
    packageId: idOrPackageId,
    name: idOrPackageId.split('.').pop() || idOrPackageId,
    publisher: idOrPackageId.split('.')[0] || 'Winget Community',
    installedVersion: 'Latest',
    availableVersion: 'Latest',
    category: 'Utilities',
    sizeMb: 28,
    installed: true,
    hasUpdate: false,
    selected: false,
    description: `Installed directly via winget install --id ${idOrPackageId}`,
  };
  return {
    packages: [customPkg, ...packages],
    installedPkg: customPkg,
  };
}

export function findStorageNodeByPath(roots: StorageNode[], targetPath: string): StorageNode | null {
  for (const node of roots) {
    if (node.path === targetPath) return node;
    if (node.children) {
      const found = findStorageNodeByPath(node.children, targetPath);
      if (found) return found;
    }
  }
  return null;
}

export function removeStorageNodeByPath(
  roots: StorageNode[],
  targetPath: string
): { roots: StorageNode[]; removedNode: StorageNode | null } {
  const walk = (
    nodes: StorageNode[]
  ): { nodes: StorageNode[]; removedNode: StorageNode | null } => {
    let removedHere: StorageNode | null = null;
    const out: StorageNode[] = [];

    for (const node of nodes) {
      if (node.path === targetPath) {
        removedHere = node;
        continue;
      }
      if (node.children) {
        const sub = walk(node.children);
        if (sub.removedNode) {
          removedHere = sub.removedNode;
          out.push({
            ...node,
            sizeBytes: Math.max(0, node.sizeBytes - sub.removedNode.sizeBytes),
            fileCount: Math.max(0, node.fileCount - sub.removedNode.fileCount),
            children: sub.nodes,
          });
          continue;
        }
      }
      out.push(node);
    }

    return { nodes: out, removedNode: removedHere };
  };

  const result = walk(roots);
  return { roots: result.nodes, removedNode: result.removedNode };
}

export function extractDryRunTargetsFromScript(
  script: string
): PowerShellSnippet['dryRunTargets'] {
  const lines = script
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0 && !l.startsWith('#'));

  const targets: PowerShellSnippet['dryRunTargets'] = [];
  for (const line of lines.slice(0, 6)) {
    if (/Set-ItemProperty|New-ItemProperty|Remove-ItemProperty|reg\s+(add|delete)/i.test(line)) {
      targets.push({
        kind: 'registry',
        target: line.slice(0, 100),
        before: 'Existing registry value',
        after: 'Updated via PowerShell',
      });
    } else if (/Stop-Service|Set-Service|Start-Service/i.test(line)) {
      targets.push({
        kind: 'service',
        target: line.slice(0, 100),
        before: 'Current service state',
        after: 'Modified service state',
      });
    } else if (/Remove-Item|Clear-Content|Optimize-Volume/i.test(line)) {
      targets.push({
        kind: 'file',
        target: line.slice(0, 100),
        before: 'Target path / volume',
        after: 'Cleaned / optimized',
      });
    } else {
      targets.push({
        kind: 'command',
        target: line.slice(0, 100),
        before: 'Pending execution',
        after: 'Executed in PowerShell',
      });
    }
  }
  return targets.length > 0
    ? targets
    : [
        {
          kind: 'command',
          target: 'Empty script',
          before: 'No-op',
          after: 'No-op',
        },
      ];
}

export function simulatePowerShellExecution(snippet: PowerShellSnippet): ScriptExecutionResult {
  const now = new Date().toISOString();
  const lines = [
    `PS C:\\Windows\\System32> # Executing: ${snippet.name}`,
    ...snippet.dryRunTargets.map((t) => `[OK] ${t.kind.toUpperCase()}: ${t.target} -> ${t.after}`),
    `Completed cleanly in 0.4s (Exit Code: 0).`,
  ];
  return {
    ok: true,
    exitCode: 0,
    output: lines.join('\n'),
    durationMs: 420,
    executedAt: now,
  };
}

// --- Dry-Run Diff Generators ---

export function buildChecklistDryRunDiffs(
  state: ToolboxState,
  options: OptimizationChecklistOptions
): DryRunDiffItem[] {
  const diffs: DryRunDiffItem[] = [];
  const ignoredJunk = new Set(state.settings.ignoredJunkCategoryIds);
  const ignoredStartup = new Set(state.settings.ignoredStartupIds);

  if (options.cleanJunk) {
    for (const cat of state.junkCategories) {
      if (cat.safeAutoClean && cat.sizeBytes > 0 && !ignoredJunk.has(cat.id)) {
        diffs.push({
          id: `diff-junk-${cat.id}`,
          kind: 'file',
          target: cat.paths.join(', '),
          action: state.settings.quarantineToRecycleBin ? 'Quarantine to Recycle Bin' : 'Delete Files',
          before: `${formatBytes(cat.sizeBytes)} (${cat.fileCount.toLocaleString()} files)`,
          after: '0 B (reclaimed)',
          impact: cat.name,
          reversible: state.settings.quarantineToRecycleBin,
        });
      }
    }
  }

  if (options.optimizeStartup) {
    for (const item of state.startupItems) {
      if (
        item.enabled &&
        !item.essential &&
        !ignoredStartup.has(item.id) &&
        (item.impact === 'high' || item.impact === 'medium')
      ) {
        diffs.push({
          id: `diff-st-${item.id}`,
          kind: 'startup',
          target: item.location,
          action: 'Disable Run Key (Backed Up)',
          before: `Enabled (+${(item.bootDelayMs / 1000).toFixed(1)}s boot)`,
          after: 'Disabled (restorable)',
          impact: item.name,
          reversible: true,
        });
      }
    }
  }

  if (options.trimMemory) {
    const estMb = Math.max(
      420,
      Math.round((state.metrics.memoryUsedGb - Math.max(4.8, state.metrics.memoryUsedGb - 1.3)) * 1024)
    );
    diffs.push({
      id: 'diff-mem-trim',
      kind: 'command',
      target: 'psapi.dll::EmptyWorkingSet',
      action: 'Trim Standby Memory Pages',
      before: `${state.metrics.memoryUsedGb.toFixed(1)} GB allocated`,
      after: `~${Math.max(4.8, state.metrics.memoryUsedGb - estMb / 1024).toFixed(1)} GB (-${estMb} MB)`,
      impact: 'Working-set rebalance',
      reversible: true,
    });
  }

  if (options.hardenPrivacy) {
    for (const tw of state.privacyTweaks) {
      if (tw.recommended && !tw.enabled) {
        diffs.push({
          id: `diff-tw-${tw.id}`,
          kind: tw.category === 'Services' || tw.registryOrService.startsWith('Service:') ? 'service' : 'registry',
          target: tw.registryOrService,
          action: 'Apply Privacy Hardening',
          before: 'Default / Enabled',
          after: 'Disabled / Hardened',
          impact: tw.name,
          reversible: true,
        });
      }
    }
  }

  if (options.flushDns) {
    diffs.push({
      id: 'diff-dns-flush',
      kind: 'command',
      target: 'ipconfig /flushdns',
      action: 'Flush DNS Resolver Cache',
      before: 'Cached resolver records',
      after: 'Cleared fresh DNS cache',
      impact: 'Network Routing',
      reversible: true,
    });
  }

  return diffs;
}

export function buildPresetDryRunDiffs(
  state: ToolboxState,
  preset: OptimizationPreset
): DryRunDiffItem[] {
  const diffs: DryRunDiffItem[] = [];
  const activePlan = state.powerPlans.find((p) => p.active);
  const nextPlan = state.powerPlans.find((p) => p.id === preset.powerPlanId);

  if (nextPlan && activePlan?.id !== nextPlan.id) {
    diffs.push({
      id: `diff-pwr-${preset.id}`,
      kind: 'command',
      target: `powercfg /setactive ${nextPlan.guid}`,
      action: 'Switch Windows Power Scheme',
      before: activePlan?.name ?? 'Balanced',
      after: nextPlan.name,
      impact: preset.name,
      reversible: true,
    });
  }

  const ignoredStartup = new Set(state.settings.ignoredStartupIds);
  const disableSet = new Set(preset.disableStartupIds);
  for (const item of state.startupItems) {
    if (disableSet.has(item.id) && item.enabled && !item.essential && !ignoredStartup.has(item.id)) {
      diffs.push({
        id: `diff-pst-st-${item.id}`,
        kind: 'startup',
        target: item.location,
        action: 'Pause Startup Launch',
        before: 'Enabled',
        after: 'Disabled (backed up)',
        impact: item.name,
        reversible: true,
      });
    }
  }

  const enableSet = new Set(preset.enableTweakIds);
  for (const tw of state.privacyTweaks) {
    if (enableSet.has(tw.id) && !tw.enabled) {
      diffs.push({
        id: `diff-pst-tw-${tw.id}`,
        kind: 'registry',
        target: tw.registryOrService,
        action: 'Apply Preset Tweak',
        before: 'Default',
        after: 'Hardened',
        impact: tw.name,
        reversible: true,
      });
    }
  }

  if (preset.trimMemory) {
    diffs.push({
      id: `diff-pst-ram-${preset.id}`,
      kind: 'command',
      target: 'EmptyWorkingSet',
      action: 'Trim Standby RAM',
      before: `${state.metrics.memoryUsedGb.toFixed(1)} GB`,
      after: 'Balanced working set',
      impact: 'Memory Pressure',
      reversible: true,
    });
  }

  if (preset.flushDns) {
    diffs.push({
      id: `diff-pst-dns-${preset.id}`,
      kind: 'command',
      target: 'ipconfig /flushdns',
      action: 'Flush DNS Cache',
      before: 'Active DNS cache',
      after: 'Flushed',
      impact: 'Network Latency',
      reversible: true,
    });
  }

  return diffs;
}

export function buildServicesDryRunDiffs(services: WindowsServiceItem[]): DryRunDiffItem[] {
  return services
    .filter(
      (svc) =>
        svc.safeToDisable &&
        svc.recommendedStartupType &&
        svc.startupType !== svc.recommendedStartupType
    )
    .map((svc) => ({
      id: `diff-svc-${svc.id}`,
      kind: 'service',
      target: `HKLM\\SYSTEM\\CurrentControlSet\\Services\\${svc.name}`,
      action: `Set StartupType=${svc.recommendedStartupType}`,
      before: `${svc.startupType} (${svc.status})`,
      after: `${svc.recommendedStartupType}${svc.recommendedStartupType === 'Disabled' ? ' (Stopped)' : ''}`,
      impact: `${svc.displayName} (~${svc.ramMb} MB)`,
      reversible: true,
    }));
}

export function buildSnippetDryRunDiffs(snippet: PowerShellSnippet): DryRunDiffItem[] {
  return snippet.dryRunTargets.map((t, idx) => ({
    id: `diff-ps-${snippet.id}-${idx}`,
    kind: t.kind,
    target: t.target,
    action: `${snippet.risk} Script Step`,
    before: t.before,
    after: t.after,
    impact: snippet.name,
    reversible: snippet.risk !== 'Admin',
  }));
}
