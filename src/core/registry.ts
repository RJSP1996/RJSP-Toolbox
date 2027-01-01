import type {
  DryRunDiffItem,
  RegistryCleanFailure,
  RegistryIssue,
  RegistryIssueCategory,
} from './types';

export function createInitialRegistryIssues(): RegistryIssue[] {
  return [
    {
      id: 'reg-mui-sample-1',
      hive: 'HKCU',
      registryPath:
        'Software\\Classes\\Local Settings\\Software\\Microsoft\\Windows\\Shell\\MuiCache',
      valueName: 'C:\\Program Files\\OldApp\\Updater.exe.FriendlyAppName',
      kind: 'value',
      category: 'App Cache',
      risk: 'Safe',
      title: 'Missing Executable in Windows MuiCache',
      detail: 'Cached shell display label references a binary no longer present on disk.',
      targetPath: 'C:\\Program Files\\OldApp\\Updater.exe',
      selected: true,
    },
    {
      id: 'reg-appcompat-sample-1',
      hive: 'HKCU',
      registryPath:
        'Software\\Microsoft\\Windows NT\\CurrentVersion\\AppCompatFlags\\Compatibility Assistant\\Store',
      valueName: 'C:\\Users\\Admin\\Downloads\\Setup_v1.4_Temp.exe',
      kind: 'value',
      category: 'App Cache',
      risk: 'Safe',
      title: 'Stale Compatibility Assistant Store Entry',
      detail: 'Recorded compatibility shim metadata for a deleted installer executable.',
      targetPath: 'C:\\Users\\Admin\\Downloads\\Setup_v1.4_Temp.exe',
      selected: true,
    },
    {
      id: 'reg-run-sample-1',
      hive: 'HKCU',
      registryPath: 'Software\\Microsoft\\Windows\\CurrentVersion\\Run',
      valueName: 'LegacySyncHelper',
      kind: 'value',
      category: 'Startup Entries',
      risk: 'Safe',
      title: 'Orphaned Startup Run Value',
      detail: 'Startup entry points to a missing executable that fails silently on logon.',
      targetPath: 'C:\\Users\\Admin\\AppData\\Local\\LegacySync\\SyncHelper.exe',
      selected: true,
    },
    {
      id: 'reg-apppath-sample-1',
      hive: 'HKCU',
      registryPath:
        'Software\\Microsoft\\Windows\\CurrentVersion\\App Paths\\oldviewer.exe',
      kind: 'key',
      category: 'Software Paths',
      risk: 'Safe',
      title: 'Broken App Paths Registration',
      detail: 'Registered App Path executable target no longer exists in Program Files.',
      targetPath: 'C:\\Program Files\\OldViewer\\oldviewer.exe',
      selected: true,
    },
    {
      id: 'reg-dll-sample-1',
      hive: 'HKLM',
      registryPath: 'SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\SharedDLLs',
      valueName: 'C:\\Program Files (x86)\\Common Files\\LegacyCodec\\codec32.dll',
      kind: 'value',
      category: 'Shared DLLs',
      risk: 'Moderate',
      title: 'Missing Shared DLL Reference',
      detail: 'SharedDLL reference counter points to a removed library file (requires Admin for HKLM).',
      targetPath: 'C:\\Program Files (x86)\\Common Files\\LegacyCodec\\codec32.dll',
      selected: true,
    },
    {
      id: 'reg-assoc-sample-1',
      hive: 'HKCU',
      registryPath: 'Software\\Classes\\Applications\\legacyedit.exe',
      kind: 'key',
      category: 'File Associations',
      risk: 'Safe',
      title: 'Orphaned Open-With Application Key',
      detail: 'Context menu shell open command references an uninstalled editor executable.',
      targetPath: 'C:\\Program Files\\LegacyEdit\\legacyedit.exe',
      selected: true,
    },
    {
      id: 'reg-com-sample-1',
      hive: 'HKCU',
      registryPath: 'Software\\Classes\\CLSID\\{8B2F1D10-4A12-4A9E-9A11-001122334455}',
      kind: 'key',
      category: 'COM & Extensions',
      risk: 'Safe',
      title: 'Orphaned Per-User COM InprocServer32 Key',
      detail: 'CLSID server registration points to a missing DLL from an uninstalled shell extension.',
      targetPath: 'C:\\Users\\Admin\\AppData\\Local\\OldShellExt\\ShellMenu64.dll',
      selected: true,
    },
    {
      id: 'reg-mru-sample-1',
      hive: 'HKCU',
      registryPath: 'Software\\Microsoft\\Windows\\CurrentVersion\\Explorer\\RunMRU',
      valueName: 'a',
      kind: 'value',
      category: 'MRU & History',
      risk: 'Safe',
      title: 'Win+R Run Dialog MRU Entry',
      detail: 'Stale command history entry stored in Explorer RunMRU.',
      selected: false,
    },
  ];
}

export function getRegistryIgnoreSignature(issue: Pick<RegistryIssue, 'hive' | 'registryPath' | 'valueName'>): string {
  const normPath = issue.registryPath.replace(/\//g, '\\').replace(/^\\+|\\+$/g, '');
  return issue.valueName ? `${issue.hive}\\${normPath}\\${issue.valueName}` : `${issue.hive}\\${normPath}`;
}

export function filterIgnoredRegistryIssues(
  issues: RegistryIssue[],
  ignoredRegistryKeys: string[]
): RegistryIssue[] {
  if (!ignoredRegistryKeys || ignoredRegistryKeys.length === 0) return issues;
  const ignoredSet = new Set(ignoredRegistryKeys.map((k) => k.toLowerCase()));
  return issues.filter((issue) => !ignoredSet.has(getRegistryIgnoreSignature(issue).toLowerCase()));
}

export function toggleRegistryIssueSelection(
  issues: RegistryIssue[],
  id: string
): RegistryIssue[] {
  return issues.map((item) =>
    item.id === id ? { ...item, selected: !item.selected } : item
  );
}

export function selectSafeRegistryIssues(issues: RegistryIssue[]): RegistryIssue[] {
  return issues.map((item) => ({
    ...item,
    selected: item.risk === 'Safe' && item.category !== 'MRU & History',
  }));
}

export function selectAllRegistryIssues(
  issues: RegistryIssue[],
  selected: boolean
): RegistryIssue[] {
  return issues.map((item) => ({ ...item, selected }));
}

export function calculateRegistrySummary(issues: RegistryIssue[]) {
  const total = issues.length;
  const selectedCount = issues.filter((i) => i.selected).length;
  const safeCount = issues.filter((i) => i.risk === 'Safe').length;
  const failedCount = issues.filter((i) => Boolean(i.lastError)).length;
  return { total, selectedCount, safeCount, failedCount };
}

export function filterRegistryIssues(
  issues: RegistryIssue[],
  query: string,
  category: 'all' | RegistryIssueCategory
): RegistryIssue[] {
  const q = query.trim().toLowerCase();
  return issues.filter((item) => {
    if (category !== 'all' && item.category !== category) return false;
    if (!q) return true;
    return (
      item.title.toLowerCase().includes(q) ||
      item.registryPath.toLowerCase().includes(q) ||
      (item.valueName ?? '').toLowerCase().includes(q) ||
      (item.targetPath ?? '').toLowerCase().includes(q) ||
      item.category.toLowerCase().includes(q)
    );
  });
}

export function applyRegistryCleanResult(
  issues: RegistryIssue[],
  cleanedIds: string[],
  failed: RegistryCleanFailure[]
): RegistryIssue[] {
  const cleanedSet = new Set(cleanedIds);
  const errorMap = new Map(failed.map((f) => [f.id, f.error]));

  return issues
    .filter((item) => !cleanedSet.has(item.id))
    .map((item) => {
      const err = errorMap.get(item.id);
      if (err) {
        return { ...item, lastError: err };
      }
      return item;
    });
}

export function buildRegistryDryRunDiffs(issues: RegistryIssue[]): DryRunDiffItem[] {
  return issues
    .filter((item) => item.selected)
    .map((item) => ({
      id: `dry-${item.id}`,
      kind: 'registry',
      target: item.valueName
        ? `${item.hive}\\${item.registryPath} [${item.valueName}]`
        : `${item.hive}\\${item.registryPath}`,
      action: item.kind === 'key' ? 'Delete orphaned key' : 'Delete stale registry value',
      before: item.targetPath ? `Missing target: ${item.targetPath}` : 'Present in registry',
      after: 'Removed (with .reg rollback backup)',
      impact: `${item.category} · ${item.risk}`,
      reversible: true,
    }));
}
