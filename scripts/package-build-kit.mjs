import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const root = process.cwd();
const pkgPath = path.join(root, 'package.json');
const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf-8'));
const version = pkg.version;
const today = new Date().toISOString().slice(0, 10);

// 1. Sync src/core/version.ts with package.json version
const versionTsPath = path.join(root, 'src', 'core', 'version.ts');
const versionTsContent = `// Auto-synced with package.json version by scripts/package-build-kit.mjs
export const APP_VERSION = '${version}';
export const APP_BUILD_DATE = '${today}';
export const BUILD_KIT_FILENAME = \`RJSP-Toolbox-BuildKit-v\${APP_VERSION}.zip\`;
export const BUILD_KIT_DOWNLOAD_URL = \`./downloads/\${BUILD_KIT_FILENAME}\`;
export const INSTALLER_EXE_FILENAME = \`RJSP-Toolbox-Setup-\${APP_VERSION}.exe\`;
export const PORTABLE_ZIP_FILENAME = \`RJSP-Toolbox-Portable-\${APP_VERSION}-win-x64.zip\`;
`;
fs.writeFileSync(versionTsPath, versionTsContent, 'utf-8');

// 2. Regenerate crisp multi-resolution PNG + .ICO icons
execFileSync('npx', ['tsx', 'scripts/generate-icons.ts'], { stdio: 'inherit', cwd: root });

// 3. Pre-compile Electron main and preload into dist-electron/
const distElectronDir = path.join(root, 'dist-electron');
fs.mkdirSync(distElectronDir, { recursive: true });
for (const entry of ['main.ts', 'preload.ts']) {
  execFileSync(
    'npx',
    [
      'esbuild',
      path.join(root, 'electron', entry),
      '--bundle',
      '--platform=node',
      '--format=cjs',
      '--target=node20',
      '--external:electron',
      `--outfile=${path.join(distElectronDir, entry.replace(/\.ts$/, '.js'))}`,
    ],
    { stdio: 'inherit', cwd: root }
  );
}
fs.writeFileSync(
  path.join(distElectronDir, 'package.json'),
  '{"type":"commonjs"}\n',
  'utf-8'
);

// 4. Clean stale build kits from public/downloads BEFORE running vite build
const downloadsDir = path.join(root, 'public', 'downloads');
fs.mkdirSync(downloadsDir, { recursive: true });
for (const file of fs.readdirSync(downloadsDir)) {
  if (file.endsWith('.zip')) {
    fs.unlinkSync(path.join(downloadsDir, file));
  }
}

// 5. Build shared React UI into dist/
execFileSync('npx', ['vite', 'build'], { stdio: 'inherit', cwd: root });

// 6. Create root-level one-click launcher inside the Build Kit zip
const rootLauncherBat = `@echo off
setlocal
cd /d "%~dp0"
call "%~dp0scripts\\build-windows.bat"
`;
const launcherPath = path.join(root, 'Build-RJSP-Toolbox-Installer.bat');
fs.writeFileSync(launcherPath, rootLauncherBat, 'utf-8');

// 7. Package complete self-contained Build Kit archive via Python stdlib zipfile
const zipName = `RJSP-Toolbox-BuildKit-v${version}.zip`;
const zipOutPath = path.join(downloadsDir, zipName);

const pythonPackScript = `
import os, sys, zipfile

root = sys.argv[1]
out_zip = sys.argv[2]

include_files = [
    "package.json",
    "package-lock.json",
    "index.html",
    "metadata.json",
    "tsconfig.json",
    "tsconfig.electron.json",
    "vite.config.ts",
    "electron-builder.yml",
    "WINDOWS_BUILD.md",
    "Build-RJSP-Toolbox-Installer.bat",
]

include_dirs = [
    "src",
    "electron",
    "build",
    "scripts",
    "dist",
    "dist-electron",
]

with zipfile.ZipFile(out_zip, "w", compression=zipfile.ZIP_DEFLATED, compresslevel=9) as zf:
    for rel in include_files:
        full = os.path.join(root, rel)
        if os.path.isfile(full):
            zf.write(full, rel)

    for d in include_dirs:
        base = os.path.join(root, d)
        if not os.path.isdir(base):
            continue
        for dirpath, dirnames, filenames in os.walk(base):
            dirnames[:] = [dn for dn in dirnames if dn != "downloads" and dn != "node_modules"]
            for fn in filenames:
                if fn.endswith(".test.ts"):
                    continue
                full = os.path.join(dirpath, fn)
                arc = os.path.relpath(full, root)
                zf.write(full, arc)

    for pub_asset in ["public/icon.png", "public/favicon.ico"]:
        full = os.path.join(root, pub_asset)
        if os.path.isfile(full):
            zf.write(full, pub_asset)

print(f"Created {out_zip} ({os.path.getsize(out_zip)} bytes)")
`;

execFileSync('python3', ['-c', pythonPackScript, root, zipOutPath], {
  stdio: 'inherit',
  cwd: root,
});

// Copy zip into dist/downloads as well so dist/ matches public/
const distDownloadsDir = path.join(root, 'dist', 'downloads');
fs.mkdirSync(distDownloadsDir, { recursive: true });
for (const file of fs.readdirSync(distDownloadsDir)) {
  if (file.endsWith('.zip')) {
    fs.unlinkSync(path.join(distDownloadsDir, file));
  }
}
fs.copyFileSync(zipOutPath, path.join(distDownloadsDir, zipName));
