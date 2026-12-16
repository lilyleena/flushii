import { getWebApp } from "@/features/telegram/session";
import { useSaveStore } from "./save-store";

/** Telegram's iOS/Android webviews can't download blob: URLs. */
function isTelegramMobile(): boolean {
  return ["ios", "android", "android_x"].includes(getWebApp()?.platform ?? "");
}

export type DeliveryResult = "downloaded" | "shared" | "telegram-download" | "unsupported" | "cancelled";

export function canShareFiles(file: File): boolean {
  try {
    return typeof navigator !== "undefined" && typeof navigator.canShare === "function" && navigator.canShare({ files: [file] });
  } catch {
    return false;
  }
}

/**
 * Saves a Blob to the device. Returns "downloaded" when a browser download was started, or "preview" when
 * the in-app save screen was opened instead (Telegram mobile), so callers don't claim it was saved.
 */
export function downloadBlob(blob: Blob, filename: string): "downloaded" | "preview" {
  if (isTelegramMobile()) {
    useSaveStore.getState().open(blob, filename);
    return "preview";
  }
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.rel = "noopener";
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30_000);
  return "downloaded";
}

/** Tries Telegram's native file download (Bot API 8.0+) when a public https URL exists. */
export function telegramDownload(url: string, filename: string): boolean {
  const wa = getWebApp();
  if (!wa?.downloadFile || !wa.isVersionAtLeast("8.0")) return false;
  if (!/^https:\/\//.test(url)) return false;
  wa.downloadFile({ url, file_name: filename });
  return true;
}

export async function shareFile(blob: Blob, filename: string, text: string): Promise<DeliveryResult> {
  const file = new File([blob], filename, { type: blob.type });
  if (!canShareFiles(file)) return "unsupported";
  try {
    await navigator.share({ files: [file], text, title: "Flushii" });
    return "shared";
  } catch (e) {
    return (e as DOMException).name === "AbortError" ? "cancelled" : "unsupported";
  }
}

export const canCopyImage = () => typeof ClipboardItem !== "undefined" && !!navigator.clipboard?.write;

export async function copyImage(png: Blob): Promise<boolean> {
  if (!canCopyImage()) return false;
  try {
    await navigator.clipboard.write([new ClipboardItem({ "image/png": png })]);
    return true;
  } catch {
    return false;
  }
}
