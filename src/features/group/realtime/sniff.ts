/** Magic-byte check so a participant can't push arbitrary files into the host's memory. */
export async function sniffImageBlob(b: Blob): Promise<"image/jpeg" | "image/png" | "image/webp" | null> {
  const h = new Uint8Array(await b.slice(0, 12).arrayBuffer());
  if (h.length < 12) return null;
  if (h[0] === 0xff && h[1] === 0xd8 && h[2] === 0xff) return "image/jpeg";
  if (h[0] === 0x89 && h[1] === 0x50 && h[2] === 0x4e && h[3] === 0x47) return "image/png";
  const s = String.fromCharCode(...h);
  if (s.startsWith("RIFF") && s.slice(8, 12) === "WEBP") return "image/webp";
  return null;
}
