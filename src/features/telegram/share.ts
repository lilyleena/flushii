import { getWebApp } from "./session";

export function shareToTelegram(url: string, text: string) {
  const link = `https://t.me/share/url?url=${encodeURIComponent(url)}&text=${encodeURIComponent(text)}`;
  const wa = getWebApp();
  if (wa) wa.openTelegramLink(link);
  else window.open(link, "_blank", "noopener,noreferrer");
}

export function openExternal(url: string) {
  const wa = getWebApp();
  if (wa) wa.openLink(url);
  else window.open(url, "_blank", "noopener,noreferrer");
}

export const canNativeShare = () => typeof navigator !== "undefined" && typeof navigator.share === "function";

export async function nativeShareLink(url: string, title: string, text: string): Promise<boolean> {
  if (!canNativeShare()) return false;
  try {
    await navigator.share({ url, title, text });
    return true;
  } catch (e) {
    if ((e as DOMException).name === "AbortError") return true;
    return false;
  }
}

export async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    try {
      const ta = document.createElement("textarea");
      ta.value = text;
      ta.style.position = "fixed";
      ta.style.opacity = "0";
      document.body.appendChild(ta);
      ta.select();
      const ok = document.execCommand("copy");
      ta.remove();
      return ok;
    } catch {
      return false;
    }
  }
}
