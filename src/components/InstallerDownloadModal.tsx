import React, { useState } from 'react';
import { X, Download, CheckCircle2, PackageCheck, ShieldCheck, Loader2 } from 'lucide-react';
import {
  APP_BUILD_DATE,
  APP_VERSION,
  BUILD_KIT_FILENAME,
  INSTALLER_EXE_FILENAME,
  PORTABLE_ZIP_FILENAME,
} from '../core/version';
import {
  downloadBuildKitArchive,
  getDirectBuildKitUrl,
} from '../services/downloadBuildKit';

interface InstallerDownloadModalProps {
  open: boolean;
  onClose: () => void;
}

export const InstallerDownloadModal: React.FC<InstallerDownloadModalProps> = ({
  open,
  onClose,
}) => {
  const [isDownloading, setIsDownloading] = useState(false);
  const [downloadStatus, setDownloadStatus] = useState<string | null>(null);
  const [downloadError, setDownloadError] = useState<string | null>(null);

  if (!open) return null;

  const directUrl = getDirectBuildKitUrl();

  const handleDownload = async () => {
    if (isDownloading) return;
    setIsDownloading(true);
    setDownloadStatus(null);
    setDownloadError(null);

    const res = await downloadBuildKitArchive();
    setIsDownloading(false);
    if (res.ok) {
      if (res.method === 'direct') {
        setDownloadStatus(
          `Direct download initiated for ${BUILD_KIT_FILENAME}. If your browser blocked it inside the preview frame, use the direct link below.`
        );
      } else {
        const sizeLabel = res.sizeBytes
          ? ` (${(res.sizeBytes / 1024).toFixed(0)} KB)`
          : '';
        setDownloadStatus(`Download started for ${BUILD_KIT_FILENAME}${sizeLabel}.`);
      }
    } else {
      setDownloadError(
        res.error
          ? `Could not download the Build Kit archive: ${res.error}`
          : 'Could not download the Build Kit archive. Use the direct download link below.'
      );
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4"
      role="presentation"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="installer-modal-title"
        className="w-full max-w-xl rounded-xl border border-[#32353D] bg-[#202227] shadow-2xl"
      >
        <div className="flex items-center justify-between border-b border-[#2C2F37] px-5 py-4">
          <div>
            <h2 id="installer-modal-title" className="text-base font-semibold text-[#F3F4F6]">
              Download RJSP Toolbox Windows Installer Kit
            </h2>
            <p className="mt-0.5 text-xs text-[#9BA1AE] tabular-nums">
              Version v{APP_VERSION} · Build {APP_BUILD_DATE} · Windows 10 / 11 (x64)
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close installer download dialog"
            className="btn-press flex h-8 w-8 items-center justify-center rounded-md text-[#9BA1AE] hover:bg-[#2C2F37] hover:text-white focus-visible:outline-2 focus-visible:outline-[var(--accent-primary)]"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div className="space-y-4 px-5 py-5 text-xs">
          <div className="rounded-lg border border-[#2C2F37] bg-[#1A1C20] p-4 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <span className="font-semibold text-[#F3F4F6]">Hassle-Free Self-Contained Package</span>
              <span className="font-mono text-[11px] text-[#34D399]">{BUILD_KIT_FILENAME}</span>
            </div>
            <p className="leading-relaxed text-[#9BA1AE]">
              Includes the pre-compiled UI (`dist/`), pre-bundled Electron host (`dist-electron/`),
              multi-resolution `icon.ico`, NSIS configuration, and automated one-click builder
              scripts with TLS 1.2 &amp; mirror resilience—zero source dependency conflicts on Windows.
            </p>
          </div>

          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            <div className="flex items-start gap-2.5 rounded-lg border border-[#2C2F37] bg-[#1A1C20] p-3">
              <PackageCheck className="mt-0.5 h-4 w-4 shrink-0 text-[var(--accent-text)]" aria-hidden="true" />
              <div>
                <div className="font-medium text-[#E5E7EB]">All Runtimes &amp; DLLs Verified</div>
                <div className="mt-0.5 text-[11px] text-[#888E9B]">
                  Packages ffmpeg.dll, libEGL.dll, libGLESv2.dll, d3dcompiler_47.dll, icudtl.dat,
                  and app.asar.
                </div>
              </div>
            </div>

            <div className="flex items-start gap-2.5 rounded-lg border border-[#2C2F37] bg-[#1A1C20] p-3">
              <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-[#34D399]" aria-hidden="true" />
              <div>
                <div className="font-medium text-[#E5E7EB]">Installer .EXE &amp; Portable .ZIP</div>
                <div className="mt-0.5 text-[11px] text-[#888E9B]">
                  Outputs <span className="font-mono text-[#D1D5DB]">{INSTALLER_EXE_FILENAME}</span>{' '}
                  plus no-install <span className="font-mono text-[#D1D5DB]">{PORTABLE_ZIP_FILENAME}</span>.
                </div>
              </div>
            </div>
          </div>

          <div className="rounded-lg border border-[#2C2F37] bg-[#17181C] p-3.5 text-[11px] text-[#9BA1AE] space-y-1">
            <div className="font-semibold text-[#D1D5DB]">Quick Windows Setup:</div>
            <div>1. Extract {BUILD_KIT_FILENAME} on Windows 10/11 (x64).</div>
            <div>
              2. Double-click <span className="font-mono text-[#E5E7EB]">Build-RJSP-Toolbox-Installer.bat</span>.
            </div>
            <div>
              3. Run <span className="font-mono text-[#34D399]">release\{INSTALLER_EXE_FILENAME}</span> (or extract <span className="font-mono text-[#E5E7EB]">release\{PORTABLE_ZIP_FILENAME}</span> for portable USB use).
            </div>
          </div>

          {downloadStatus && (
            <div
              className="flex items-start gap-2 rounded-lg border border-[#2F3B36] bg-[#1C2622] px-3.5 py-2.5 text-xs text-[#A7F3D0]"
              aria-live="polite"
            >
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#34D399]" aria-hidden="true" />
              <span>{downloadStatus}</span>
            </div>
          )}

          {downloadError && (
            <div
              role="alert"
              className="space-y-1.5 rounded-lg border border-[#542D30] bg-[#2A191B] px-3.5 py-2.5 text-xs text-[#FCA5A5]"
            >
              <div>{downloadError}</div>
              <a
                href={directUrl}
                download={BUILD_KIT_FILENAME}
                className="inline-flex items-center gap-1.5 font-medium text-[#FDE68A] underline hover:text-white"
              >
                <Download className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Try direct download ({BUILD_KIT_FILENAME})</span>
              </a>
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2.5 border-t border-[#2C2F37] px-5 py-3.5">
          <a
            href={directUrl}
            download={BUILD_KIT_FILENAME}
            className="text-[11px] font-medium text-[#9BA1AE] hover:text-[var(--accent-text)] hover:underline"
          >
            Direct ZIP link
          </a>
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={onClose}
              className="btn-press rounded-md border border-[#343842] bg-[#262930] px-3.5 py-1.5 text-xs font-medium text-[#D1D5DB] hover:bg-[#2E323B]"
            >
              Close
            </button>
            <button
              type="button"
              disabled={isDownloading}
              onClick={handleDownload}
              className="btn-press inline-flex items-center gap-2 rounded-md bg-[var(--accent-primary)] px-4 py-1.5 text-xs font-semibold text-white hover:bg-[var(--accent-hover)] disabled:opacity-60"
            >
              {isDownloading ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
              ) : (
                <Download className="h-3.5 w-3.5" aria-hidden="true" />
              )}
              <span>
                {isDownloading ? 'Preparing Archive...' : `Download Build Kit (v${APP_VERSION})`}
              </span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
