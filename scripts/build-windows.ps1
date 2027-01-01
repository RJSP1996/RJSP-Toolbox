# RJSP Toolbox - Hassle-Free Self-Contained Windows Installer Builder
param(
    [switch]$RebuildFromSource
)

$ErrorActionPreference = "Stop"

# CRITICAL for PowerShell 5.1: enable TLS 1.2/1.3 before any HTTPS downloads
try {
    [Net.ServicePointManager]::SecurityProtocol = `
        [Net.SecurityProtocolType]::Tls12 -bor `
        [Net.SecurityProtocolType]::Tls11 -bor `
        [Net.SecurityProtocolType]::Tls
} catch {
    [Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12
}

$RootDir = Split-Path -Parent $PSScriptRoot
Set-Location $RootDir

$ReleaseDir = Join-Path $RootDir "release"
New-Item -ItemType Directory -Force -Path $ReleaseDir | Out-Null
$LogPath = Join-Path $ReleaseDir "build-kit.log"

try { Start-Transcript -Path $LogPath -Force | Out-Null } catch {}

function Invoke-Checked {
    param(
        [string]$Label,
        [scriptblock]$Command
    )
    $global:LASTEXITCODE = 0
    & $Command
    if ($LASTEXITCODE -ne 0) {
        throw "$Label failed with exit code $LASTEXITCODE."
    }
}

function Find-ExistingNodeDir {
    $cmd = Get-Command node -ErrorAction SilentlyContinue
    if ($cmd) {
        return Split-Path -Parent $cmd.Source
    }
    $candidates = @(
        (Join-Path $RootDir ".build-tools\node-v22.14.0-win-x64"),
        (Join-Path $env:ProgramFiles "nodejs"),
        (Join-Path ${env:ProgramFiles(x86)} "nodejs"),
        (Join-Path $env:LOCALAPPDATA "Programs\nodejs"),
        (Join-Path $env:APPDATA "nvm\current")
    )
    foreach ($dir in $candidates) {
        if ($dir -and (Test-Path (Join-Path $dir "node.exe"))) {
            return $dir
        }
    }
    return $null
}

function Download-FileResilient {
    param(
        [string[]]$Urls,
        [string]$Destination
    )
    $CurlExe = Get-Command curl.exe -ErrorAction SilentlyContinue

    foreach ($Url in $Urls) {
        if ($CurlExe) {
            Write-Host "      Trying curl.exe -> $Url" -ForegroundColor Gray
            $global:LASTEXITCODE = 0
            & $CurlExe.Source -fSL --retry 3 --retry-delay 2 --connect-timeout 20 -o $Destination $Url
            if ($LASTEXITCODE -eq 0 -and (Test-Path $Destination) -and (Get-Item $Destination).Length -gt 1000000) {
                return $true
            }

            Write-Host "      Retrying curl.exe with IPv4 (-4) -> $Url" -ForegroundColor Gray
            $global:LASTEXITCODE = 0
            & $CurlExe.Source -4 -fSL --retry 2 --connect-timeout 20 -o $Destination $Url
            if ($LASTEXITCODE -eq 0 -and (Test-Path $Destination) -and (Get-Item $Destination).Length -gt 1000000) {
                return $true
            }
        }

        try {
            Write-Host "      Trying PowerShell HTTPS -> $Url" -ForegroundColor Gray
            Invoke-WebRequest -UseBasicParsing -Uri $Url -OutFile $Destination -TimeoutSec 45
            if ((Test-Path $Destination) -and (Get-Item $Destination).Length -gt 1000000) {
                return $true
            }
        } catch {
            Write-Host "      Transfer attempt failed: $($_.Exception.Message)" -ForegroundColor DarkYellow
        }
    }
    return $false
}

try {
    $PkgJson = Get-Content -Raw -Path (Join-Path $RootDir "package.json") | ConvertFrom-Json
    $AppVersion = $PkgJson.version

    Write-Host "=== RJSP Toolbox v$AppVersion Windows Build Kit ===" -ForegroundColor Cyan

    # Disable automatic Windows code signing certificate search during offline NSIS build
    $env:CSC_IDENTITY_AUTO_DISCOVERY = "false"

    # [0/6] Pre-flight system & network check
    Write-Host "[0/6] Running pre-flight system and network check..." -ForegroundColor Yellow
    $DriveRoot = (Get-Item $RootDir).PSDrive.Name
    $DriveInfo = Get-PSDrive -Name $DriveRoot -ErrorAction SilentlyContinue
    if ($DriveInfo -and $DriveInfo.Free -lt 1.5GB) {
        $FreeGb = [math]::Round($DriveInfo.Free / 1GB, 2)
        throw "Insufficient disk space on ${DriveRoot}: (${FreeGb} GB free). At least 1.5 GB is required."
    }

    $LongPaths = (Get-ItemProperty "HKLM:\SYSTEM\CurrentControlSet\Control\FileSystem" -Name LongPathsEnabled -ErrorAction SilentlyContinue).LongPathsEnabled
    $LongPathNote = if ($LongPaths -eq 1) { "Enabled" } else { "Default (safe with isolated packager)" }

    $CurlCmd = Get-Command curl.exe -ErrorAction SilentlyContinue
    $NpmReachable = $false
    if ($CurlCmd) {
        $global:LASTEXITCODE = 0
        & $CurlCmd.Source -fsI --connect-timeout 8 "https://registry.npmjs.org/electron" *> $null
        if ($LASTEXITCODE -eq 0) { $NpmReachable = $true }
    } else {
        try {
            $resp = Invoke-WebRequest -UseBasicParsing -Method Head -Uri "https://registry.npmjs.org/electron" -TimeoutSec 10
            if ($resp.StatusCode -ge 200 -and $resp.StatusCode -lt 400) { $NpmReachable = $true }
        } catch {}
    }

    Write-Host "      PowerShell: $($PSVersionTable.PSVersion) | TLS 1.2: Active | LongPaths: $LongPathNote" -ForegroundColor Gray
    Write-Host "      npm registry reachability: $(if ($NpmReachable) { 'Connected' } else { 'Offline or firewall-restricted' })" -ForegroundColor Gray

    # [1/6] Locate or acquire Node.js cleanly
    $ToolsDir = Join-Path $RootDir ".build-tools"
    $ExistingNodeDir = Find-ExistingNodeDir
    if ($ExistingNodeDir) {
        $env:PATH = "$ExistingNodeDir;$env:PATH"
        Write-Host "[1/6] Using Node.js $(node -v) from $ExistingNodeDir" -ForegroundColor Gray
    } else {
        Write-Host "[1/6] Node.js not found. Acquiring portable Node.js v22.14.0 (x64)..." -ForegroundColor Yellow
        New-Item -ItemType Directory -Force -Path $ToolsDir | Out-Null
        $PortableNodeDir = Join-Path $ToolsDir "node-v22.14.0-win-x64"
        $NodeZip = Join-Path $ToolsDir "node-v22.14.0-win-x64.zip"
        $NodeUrls = @(
            "https://nodejs.org/dist/v22.14.0/node-v22.14.0-win-x64.zip",
            "https://cdn.npmmirror.com/binaries/node/v22.14.0/node-v22.14.0-win-x64.zip"
        )
        $Downloaded = Download-FileResilient -Urls $NodeUrls -Destination $NodeZip
        if ($Downloaded) {
            Expand-Archive -Path $NodeZip -DestinationPath $ToolsDir -Force
            Remove-Item $NodeZip -Force -ErrorAction SilentlyContinue
            $env:PATH = "$PortableNodeDir;$env:PATH"
            Write-Host "      Portable Node.js $(node -v) ready." -ForegroundColor Gray
        } else {
            $Winget = Get-Command winget.exe -ErrorAction SilentlyContinue
            if ($Winget) {
                Write-Host "      Direct download blocked; attempting winget install OpenJS.NodeJS.LTS..." -ForegroundColor Yellow
                & $Winget.Source install OpenJS.NodeJS.LTS --silent --accept-package-agreements --accept-source-agreements | Out-Null
                $InstalledDir = Find-ExistingNodeDir
                if ($InstalledDir) { $env:PATH = "$InstalledDir;$env:PATH" }
            }
            if (-not (Get-Command node -ErrorAction SilentlyContinue)) {
                throw "Unable to reach nodejs.org or npmmirror.com. Check your internet/proxy/firewall, or install Node.js 22 LTS manually (or place node-v22.14.0-win-x64.zip inside .build-tools\) and re-run."
            }
        }
    }

    # [2/6] Verify pre-compiled dist/, dist-electron/, and icons (rebuilding only if requested or absent)
    $HasPrecompiled = (Test-Path (Join-Path $RootDir "dist\index.html")) -and `
                      (Test-Path (Join-Path $RootDir "dist-electron\main.js")) -and `
                      (Test-Path (Join-Path $RootDir "dist-electron\preload.js")) -and `
                      (Test-Path (Join-Path $RootDir "build\icon.ico"))

    if ($RebuildFromSource -or -not $HasPrecompiled) {
        Write-Host "[2/6] Rebuilding UI & Electron bundles from source..." -ForegroundColor Yellow
        Invoke-Checked "npm install" { npm install --no-audit --no-fund --legacy-peer-deps }
        $EsbuildBin = Join-Path $RootDir "node_modules\.bin\esbuild.cmd"
        $EsbuildInstallJs = Join-Path $RootDir "node_modules\esbuild\install.js"
        if (Test-Path $EsbuildInstallJs) {
            $global:LASTEXITCODE = 0
            & $EsbuildBin --version *> $null
            if ($LASTEXITCODE -ne 0) {
                Write-Host "      Restoring esbuild binary (install script was skipped)..." -ForegroundColor Gray
                Invoke-Checked "esbuild install.js" { & node $EsbuildInstallJs }
            }
        }
        $TsxBin = Join-Path $RootDir "node_modules\.bin\tsx.cmd"
        Invoke-Checked "Generate icons" { & $TsxBin scripts/generate-icons.ts }
        Invoke-Checked "Vite frontend build" { npm run build }
        $DistElectronDir = Join-Path $RootDir "dist-electron"
        New-Item -ItemType Directory -Force -Path $DistElectronDir | Out-Null
        Invoke-Checked "Bundle Electron main" { & $EsbuildBin electron/main.ts --bundle --platform=node --format=cjs --target=node20 --external:electron --outfile=dist-electron/main.js }
        Invoke-Checked "Bundle Electron preload" { & $EsbuildBin electron/preload.ts --bundle --platform=node --format=cjs --target=node20 --external:electron --outfile=dist-electron/preload.js }
        Set-Content -Path (Join-Path $DistElectronDir "package.json") -Value '{"type":"commonjs"}' -Encoding ASCII
    } else {
        Write-Host "[2/6] Verified pre-compiled UI, Electron runtime, and multi-resolution icon.ico." -ForegroundColor Gray
    }

    # [3/6] Install isolated Electron & NSIS packager inside .build-tools\packager (zero root ERESOLVE conflicts)
    Write-Host "[3/6] Installing isolated Electron & NSIS packager toolchain..." -ForegroundColor Yellow
    $PackagerDir = Join-Path $ToolsDir "packager"
    New-Item -ItemType Directory -Force -Path $PackagerDir | Out-Null
    $PackagerPkg = Join-Path $PackagerDir "package.json"
    if (-not (Test-Path $PackagerPkg)) {
        Set-Content -Path $PackagerPkg -Value '{"name":"rjsp-packager","private":true}' -Encoding ASCII
    }

    $BuilderBin = Join-Path $PackagerDir "node_modules\.bin\electron-builder.cmd"
    $ElectronPkgPath = Join-Path $PackagerDir "node_modules\electron\package.json"
    if (-not ((Test-Path $BuilderBin) -and (Test-Path $ElectronPkgPath))) {
        Push-Location $PackagerDir
        try {
            $global:LASTEXITCODE = 0
            & npm install --no-save --no-audit --no-fund --prefer-offline --fetch-retries=4 --fetch-retry-mintimeout=2000 --fetch-retry-maxtimeout=15000 'electron@^35.0.0' 'electron-builder@^25.1.8'
            if ($LASTEXITCODE -ne 0) {
                Write-Host "      Primary npm/GitHub CDN failed; retrying via npmmirror..." -ForegroundColor DarkYellow
                $env:ELECTRON_MIRROR = "https://npmmirror.com/mirrors/electron/"
                $env:ELECTRON_BUILDER_BINARIES_MIRROR = "https://npmmirror.com/mirrors/electron-builder-binaries/"
                Invoke-Checked "Install isolated Electron & electron-builder (mirror)" {
                    npm install --no-save --no-audit --no-fund --registry=https://registry.npmmirror.com 'electron@^35.0.0' 'electron-builder@^25.1.8'
                }
            }
        }
        finally {
            Pop-Location
        }
    }

    if (-not (Test-Path $ElectronPkgPath)) {
        throw "Electron package failed to install into .build-tools\packager\node_modules\electron."
    }
    $ElectronVersion = (Get-Content -Raw -Path $ElectronPkgPath | ConvertFrom-Json).version
    $ElectronDistDir = Join-Path $PackagerDir "node_modules\electron\dist"
    $ElectronExePath = Join-Path $ElectronDistDir "electron.exe"
    $ElectronPathTxt = Join-Path $PackagerDir "node_modules\electron\path.txt"

    # npm v11+/v12+ (Node 24/26) may block electron's postinstall script via allowScripts, leaving dist\ empty.
    if (-not (Test-Path $ElectronExePath)) {
        Write-Host "      Electron binary missing (postinstall skipped or incomplete); acquiring Electron v$ElectronVersion..." -ForegroundColor Yellow
        if (Test-Path $ElectronDistDir) {
            Remove-Item -Path $ElectronDistDir -Recurse -Force -ErrorAction SilentlyContinue
        }
        if (Test-Path $ElectronPathTxt) {
            Remove-Item -Path $ElectronPathTxt -Force -ErrorAction SilentlyContinue
        }

        $ElectronInstallScript = Join-Path $PackagerDir "node_modules\electron\install.js"
        if (Test-Path $ElectronInstallScript) {
            Push-Location (Join-Path $PackagerDir "node_modules\electron")
            try {
                $global:LASTEXITCODE = 0
                & node install.js
                if ($LASTEXITCODE -ne 0 -or -not (Test-Path $ElectronExePath)) {
                    Write-Host "      Retrying Electron binary download via npmmirror..." -ForegroundColor DarkYellow
                    if (Test-Path $ElectronDistDir) {
                        Remove-Item -Path $ElectronDistDir -Recurse -Force -ErrorAction SilentlyContinue
                    }
                    if (Test-Path $ElectronPathTxt) {
                        Remove-Item -Path $ElectronPathTxt -Force -ErrorAction SilentlyContinue
                    }
                    $env:ELECTRON_MIRROR = "https://npmmirror.com/mirrors/electron/"
                    $global:LASTEXITCODE = 0
                    & node install.js
                }
            }
            finally {
                Pop-Location
            }
        }

        if (-not (Test-Path $ElectronExePath)) {
            Write-Host "      Downloading Electron v$ElectronVersion runtime ZIP via curl/PowerShell fallback..." -ForegroundColor DarkYellow
            $ElectronZip = Join-Path $ToolsDir "electron-v$ElectronVersion-win32-x64.zip"
            $ElectronUrls = @(
                "https://github.com/electron/electron/releases/download/v$ElectronVersion/electron-v$ElectronVersion-win32-x64.zip",
                "https://npmmirror.com/mirrors/electron/v$ElectronVersion/electron-v$ElectronVersion-win32-x64.zip"
            )
            $ZipOk = Download-FileResilient -Urls $ElectronUrls -Destination $ElectronZip
            if ($ZipOk) {
                New-Item -ItemType Directory -Force -Path $ElectronDistDir | Out-Null
                $SevenZa = Join-Path $PackagerDir "node_modules\7zip-bin\win\x64\7za.exe"
                if (Test-Path $SevenZa) {
                    Invoke-Checked "Extract Electron runtime archive" { & $SevenZa x -y -bd $ElectronZip "-o$ElectronDistDir" }
                } else {
                    Expand-Archive -Path $ElectronZip -DestinationPath $ElectronDistDir -Force
                }
                Set-Content -Path $ElectronPathTxt -Value "electron.exe" -Encoding ASCII -NoNewline
                Remove-Item -Path $ElectronZip -Force -ErrorAction SilentlyContinue
            }
        }
    }

    if (-not (Test-Path $ElectronExePath)) {
        throw "Electron binary (electron.exe) is missing at $ElectronExePath. Check internet/proxy access to github.com or npmmirror.com."
    }
    Write-Host "      Resolved Electron v$ElectronVersion" -ForegroundColor Gray

    # [4/6] Prepare CommonJS Electron entry & pre-extract winCodeSign without macOS symlinks (no admin/Developer Mode required)
    Write-Host "[4/6] Preparing CommonJS Electron entry, icon resources & winCodeSign cache..." -ForegroundColor Yellow
    Set-Content -Path (Join-Path $RootDir "dist-electron\package.json") -Value '{"type":"commonjs"}' -Encoding ASCII

    $EbCacheRoot = if ($env:ELECTRON_BUILDER_CACHE) {
        $env:ELECTRON_BUILDER_CACHE
    } else {
        Join-Path $env:LOCALAPPDATA "electron-builder\Cache"
    }
    $WinCodeSignParent = Join-Path $EbCacheRoot "winCodeSign"
    $WinCodeSignDir = Join-Path $WinCodeSignParent "winCodeSign-2.6.0"
    $WinCodeSignReady = (Test-Path (Join-Path $WinCodeSignDir "windows-10\x64\signtool.exe")) -or `
                        (Test-Path (Join-Path $WinCodeSignDir "rcedit-x64.exe"))

    if (-not $WinCodeSignReady) {
        $SevenZa = Join-Path $PackagerDir "node_modules\7zip-bin\win\x64\7za.exe"
        if (-not (Test-Path $SevenZa)) {
            throw "7za.exe not found inside .build-tools\packager\node_modules\7zip-bin."
        }
        New-Item -ItemType Directory -Force -Path $WinCodeSignParent | Out-Null

        # Reuse any already-downloaded valid winCodeSign .7z from prior runs before downloading
        $ExistingArchive = Get-ChildItem -Path $WinCodeSignParent -Filter "*.7z" -ErrorAction SilentlyContinue |
            Where-Object { $_.Length -gt 5000000 } |
            Select-Object -First 1

        $ArchivePath = Join-Path $ToolsDir "winCodeSign-2.6.0.7z"
        if ($ExistingArchive) {
            Copy-Item -Path $ExistingArchive.FullName -Destination $ArchivePath -Force
            Write-Host "      Reusing cached winCodeSign archive from $($ExistingArchive.Name)" -ForegroundColor Gray
        } elseif (-not ((Test-Path $ArchivePath) -and (Get-Item $ArchivePath).Length -gt 5000000)) {
            Write-Host "      Downloading winCodeSign-2.6.0 (skipping unused macOS darwin symlinks)..." -ForegroundColor Gray
            $WcsUrls = @(
                "https://npmmirror.com/mirrors/electron-builder-binaries/winCodeSign-2.6.0/winCodeSign-2.6.0.7z",
                "https://github.com/electron-userland/electron-builder-binaries/releases/download/winCodeSign-2.6.0/winCodeSign-2.6.0.7z"
            )
            $WcsOk = Download-FileResilient -Urls $WcsUrls -Destination $ArchivePath
            if (-not $WcsOk) {
                throw "Failed to download winCodeSign-2.6.0.7z from npmmirror and GitHub."
            }
        }

        if (Test-Path $WinCodeSignDir) {
            Remove-Item -Path $WinCodeSignDir -Recurse -Force -ErrorAction SilentlyContinue
        }
        New-Item -ItemType Directory -Force -Path $WinCodeSignDir | Out-Null

        # Exclude darwin/ folder containing macOS .dylib symbolic links that fail on non-admin Windows
        Invoke-Checked "Extract winCodeSign-2.6.0 (excluding darwin symlinks)" {
            & $SevenZa x -y -bd $ArchivePath "-o$WinCodeSignDir" "-xr!darwin"
        }

        $WinCodeSignReady = (Test-Path (Join-Path $WinCodeSignDir "windows-10\x64\signtool.exe")) -or `
                            (Test-Path (Join-Path $WinCodeSignDir "rcedit-x64.exe"))
        if (-not $WinCodeSignReady) {
            throw "winCodeSign-2.6.0 extraction succeeded but Windows signing/resource tools are missing in $WinCodeSignDir."
        }
        Remove-Item -Path $ArchivePath -Force -ErrorAction SilentlyContinue
        Write-Host "      winCodeSign-2.6.0 cached cleanly (no symbolic links required)." -ForegroundColor Gray
    } else {
        Write-Host "      Using existing winCodeSign-2.6.0 cache." -ForegroundColor Gray
    }

    # [5/6] Package standalone Windows executable and NSIS Installer (.exe)
    Write-Host "[5/6] Packaging standalone Windows executable and NSIS Installer (.exe)..." -ForegroundColor Yellow
    $UnpackedDir = Join-Path $RootDir "release\win-unpacked"
    if (Test-Path $UnpackedDir) {
        Remove-Item -Path $UnpackedDir -Recurse -Force -ErrorAction SilentlyContinue
    }
    if (-not $NpmReachable -and -not $env:ELECTRON_BUILDER_BINARIES_MIRROR) {
        $env:ELECTRON_BUILDER_BINARIES_MIRROR = "https://npmmirror.com/mirrors/electron-builder-binaries/"
    }
    $global:LASTEXITCODE = 0
    & $BuilderBin --win nsis --x64 --config electron-builder.yml --config.electronVersion $ElectronVersion --config.electronDist $ElectronDistDir
    if ($LASTEXITCODE -ne 0) {
        Write-Host "      Retrying NSIS binary acquisition via npmmirror binaries mirror..." -ForegroundColor DarkYellow
        $env:ELECTRON_BUILDER_BINARIES_MIRROR = "https://npmmirror.com/mirrors/electron-builder-binaries/"
        Invoke-Checked "electron-builder NSIS packaging (mirror)" {
            & $BuilderBin --win nsis --x64 --config electron-builder.yml --config.electronVersion $ElectronVersion --config.electronDist $ElectronDistDir
        }
    }

    # [6/6] Verify all required DLLs, runtime binaries, and icons are bundled inside release\win-unpacked
    Write-Host "[6/6] Verifying bundled DLLs, icon.ico, and installer output..." -ForegroundColor Cyan
    $UnpackedDir = Join-Path $RootDir "release\win-unpacked"
    $RequiredFiles = @(
        "RJSP Toolbox.exe",
        "ffmpeg.dll",
        "libEGL.dll",
        "libGLESv2.dll",
        "d3dcompiler_47.dll",
        "icudtl.dat",
        "resources\app.asar",
        "resources\icon.ico"
    )

    foreach ($File in $RequiredFiles) {
        $FullPath = Join-Path $UnpackedDir $File
        if (-not (Test-Path $FullPath)) {
            throw "Missing required runtime dependency: $File"
        }
    }

    $InstallerPath = Join-Path $RootDir "release\RJSP-Toolbox-Setup-$AppVersion.exe"
    if (-not (Test-Path $InstallerPath)) {
        throw "Expected installer executable was not created at $InstallerPath"
    }

    # Package portable no-install ZIP alongside NSIS installer
    $PortableZipPath = Join-Path $RootDir "release\RJSP-Toolbox-Portable-$AppVersion-win-x64.zip"
    if (Test-Path $PortableZipPath) {
        Remove-Item -Path $PortableZipPath -Force -ErrorAction SilentlyContinue
    }
    $SevenZaPortable = Join-Path $PackagerDir "node_modules\7zip-bin\win\x64\7za.exe"
    if (Test-Path $SevenZaPortable) {
        Write-Host "      Packaging Portable no-install ZIP via 7za.exe..." -ForegroundColor Gray
        Push-Location $UnpackedDir
        try {
            Invoke-Checked "Create Portable ZIP" { & $SevenZaPortable a -tzip -mx=7 -y $PortableZipPath "*" *> $null }
        }
        finally {
            Pop-Location
        }
    } else {
        Write-Host "      Packaging Portable no-install ZIP via Compress-Archive..." -ForegroundColor Gray
        Compress-Archive -Path (Join-Path $UnpackedDir "*") -DestinationPath $PortableZipPath -CompressionLevel Optimal -Force
    }
    if (-not (Test-Path $PortableZipPath)) {
        throw "Expected portable ZIP archive was not created at $PortableZipPath"
    }

    Write-Host "SUCCESS: Installer (.exe) & Portable (.zip) ready inside release\:" -ForegroundColor Green
    Get-Item @($InstallerPath, $PortableZipPath) | Format-Table Name, Length, LastWriteTime
}
catch {
    Write-Host ""
    Write-Host "BUILD ERROR: $($_.Exception.Message)" -ForegroundColor Red
    if ($_.Exception.Message -match "symbolic link|winCodeSign|privilege") {
        Write-Host "TIP: Enable Windows 'Developer Mode' (Settings -> System -> For developers) OR right-click Build-RJSP-Toolbox-Installer.bat -> 'Run as administrator'." -ForegroundColor Yellow
    }
    Write-Host "Full build log saved to: $LogPath" -ForegroundColor Gray
    try { Stop-Transcript | Out-Null } catch {}
    exit 1
}

try { Stop-Transcript | Out-Null } catch {}
exit 0
