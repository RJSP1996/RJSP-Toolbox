import { BUILD_KIT_DOWNLOAD_URL, BUILD_KIT_FILENAME } from '../core/version';

export async function downloadBuildKitArchive(): Promise<boolean> {
  try {
    const response = await fetch(BUILD_KIT_DOWNLOAD_URL, { cache: 'no-store' });
    if (!response.ok) return false;
    const blob = await response.blob();
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = BUILD_KIT_FILENAME;
    link.style.display = 'none';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    window.setTimeout(() => URL.revokeObjectURL(url), 15_000);
    return true;
  } catch {
    return false;
  }
}
