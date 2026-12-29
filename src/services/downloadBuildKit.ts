import { BUILD_KIT_DOWNLOAD_URL, BUILD_KIT_FILENAME } from '../core/version';

export interface BuildKitDownloadResult {
  ok: boolean;
  method?: 'blob' | 'direct';
  url?: string;
  sizeBytes?: number;
  error?: string;
}

function getCandidateDownloadUrls(): string[] {
  const candidates: string[] = [];
  const pushUnique = (u: string) => {
    if (u && !candidates.includes(u)) candidates.push(u);
  };

  pushUnique(`/downloads/${BUILD_KIT_FILENAME}`);
  pushUnique(BUILD_KIT_DOWNLOAD_URL);
  if (typeof document !== 'undefined' && document.baseURI) {
    try {
      pushUnique(new URL(`downloads/${BUILD_KIT_FILENAME}`, document.baseURI).href);
    } catch {
      // Ignore malformed baseURI
    }
  }
  return candidates;
}

function isZipMagicBytes(buffer: ArrayBuffer): boolean {
  if (buffer.byteLength < 4) return false;
  const view = new Uint8Array(buffer, 0, 4);
  return view[0] === 0x50 && view[1] === 0x4b && (view[2] === 0x03 || view[2] === 0x05 || view[2] === 0x07);
}

function triggerAnchorDownload(href: string, filename: string): void {
  const link = document.createElement('a');
  link.href = href;
  link.download = filename;
  link.rel = 'noopener';
  link.style.display = 'none';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}

export function getDirectBuildKitUrl(): string {
  return `/downloads/${BUILD_KIT_FILENAME}`;
}

export async function downloadBuildKitArchive(): Promise<BuildKitDownloadResult> {
  const urls = getCandidateDownloadUrls();
  let lastError = 'Archive could not be fetched from the server.';

  for (const url of urls) {
    try {
      const response = await fetch(url, { credentials: 'same-origin' });
      if (!response.ok) {
        lastError = `Server returned HTTP ${response.status} for ${url}.`;
        continue;
      }

      const contentType = (response.headers.get('content-type') ?? '').toLowerCase();
      if (contentType.includes('text/html')) {
        lastError = `Received an HTML page instead of the ZIP archive at ${url}.`;
        continue;
      }

      const buffer = await response.arrayBuffer();
      if (!isZipMagicBytes(buffer)) {
        lastError = `Downloaded file from ${url} is not a valid ZIP archive.`;
        continue;
      }

      const blob = new Blob([buffer], { type: 'application/zip' });
      const objectUrl = URL.createObjectURL(blob);
      triggerAnchorDownload(objectUrl, BUILD_KIT_FILENAME);
      window.setTimeout(() => URL.revokeObjectURL(objectUrl), 15_000);

      return {
        ok: true,
        method: 'blob',
        url,
        sizeBytes: buffer.byteLength,
      };
    } catch (err) {
      lastError =
        err instanceof Error && err.message
          ? err.message
          : `Network request failed for ${url}.`;
    }
  }

  // Fallback: trigger direct anchor download without fetch()
  try {
    const fallbackUrl = getDirectBuildKitUrl();
    triggerAnchorDownload(fallbackUrl, BUILD_KIT_FILENAME);
    return {
      ok: true,
      method: 'direct',
      url: fallbackUrl,
      error: lastError,
    };
  } catch {
    return {
      ok: false,
      url: getDirectBuildKitUrl(),
      error: lastError,
    };
  }
}
