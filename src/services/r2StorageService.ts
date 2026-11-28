import { compressImageDataUrl, type SubmissionFileAttachment } from "./assignmentService";

const R2_WORKER_URL = (import.meta.env.VITE_R2_WORKER_URL || "https://elimupulse-r2-proxy.dwnwmnd.workers.dev").replace(/\/$/, "");
const R2_UPLOAD_SECRET = import.meta.env.VITE_R2_UPLOAD_SECRET || "";

function dataUrlToBlob(dataUrl: string): Blob {
  const commaIdx = dataUrl.indexOf(",");
  if (commaIdx === -1) return new Blob([]);
  const meta = dataUrl.slice(0, commaIdx);
  const body = dataUrl.slice(commaIdx + 1);
  const mimeMatch = meta.match(/data:([^;]+)/);
  const mimeType = mimeMatch ? mimeMatch[1] : "application/octet-stream";
  if (meta.includes(";base64")) {
    const bin = atob(body);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return new Blob([bytes], { type: mimeType });
  }
  return new Blob([decodeURIComponent(body)], { type: mimeType });
}

export async function uploadAttachmentToR2(
  file: File,
  folder: "assignments" | "submissions",
  idPrefix: string
): Promise<SubmissionFileAttachment> {
  const isImage =
    file.type.startsWith("image/") ||
    /\.(jpg|jpeg|png|gif|webp|bmp|heic|heif|svg)$/i.test(file.name);

  let uploadBlob: Blob = file;
  let finalMime = file.type || (isImage ? "image/jpeg" : "application/octet-stream");
  let finalSize = file.size;

  if (isImage && !file.type.includes("svg")) {
    const rawDataUrl: string = await new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result || ""));
      reader.onerror = () => reject(new Error("Failed to read image"));
      reader.readAsDataURL(file);
    });
    const compressedUrl = await compressImageDataUrl(rawDataUrl, 1280, 0.78);
    if (compressedUrl.startsWith("data:image/")) {
      uploadBlob = dataUrlToBlob(compressedUrl);
      finalMime = uploadBlob.type || "image/jpeg";
      finalSize = uploadBlob.size;
    }
  }

  const safeName = file.name.replace(/[^a-zA-Z0-9._-]+/g, "_");
  const objectKey = `${folder}/${Date.now()}-${Math.random().toString(36).slice(2, 7)}-${safeName}`;

  if (R2_WORKER_URL && R2_UPLOAD_SECRET) {
    try {
      const res = await fetch(`${R2_WORKER_URL}/${encodeURIComponent(objectKey).replace(/%2F/g, "/")}`, {
        method: "PUT",
        headers: {
          "Content-Type": finalMime,
          "X-Upload-Secret": R2_UPLOAD_SECRET,
        },
        body: uploadBlob,
      });
      if (res.ok) {
        const payload = await res.json();
        if (payload && payload.url) {
          return {
            id: `${idPrefix}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            name: file.name,
            mimeType: finalMime,
            sizeBytes: finalSize,
            dataUrl: payload.url,
          };
        }
      }
    } catch (err) {
      console.warn("R2 upload failed, falling back to inline dataUrl:", err);
    }
  }

  // Fallback to inline dataUrl if offline or secret missing
  const fallbackDataUrl: string = await new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ""));
    reader.onerror = () => reject(new Error("Failed to read file"));
    reader.readAsDataURL(uploadBlob);
  });

  return {
    id: `${idPrefix}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    name: file.name,
    mimeType: finalMime,
    sizeBytes: finalSize,
    dataUrl: fallbackDataUrl,
  };
}

export async function fetchAttachmentBytes(dataUrlOrHttpUrl: string): Promise<Uint8Array> {
  if (!dataUrlOrHttpUrl) return new Uint8Array(0);
  if (dataUrlOrHttpUrl.startsWith("http://") || dataUrlOrHttpUrl.startsWith("https://")) {
    const res = await fetch(dataUrlOrHttpUrl);
    if (!res.ok) throw new Error(`HTTP ${res.status} fetching attachment`);
    const buf = await res.arrayBuffer();
    return new Uint8Array(buf);
  }
  const commaIdx = dataUrlOrHttpUrl.indexOf(",");
  if (commaIdx === -1) return new Uint8Array(0);
  const meta = dataUrlOrHttpUrl.slice(0, commaIdx);
  const body = dataUrlOrHttpUrl.slice(commaIdx + 1);
  if (meta.includes(";base64")) {
    const bin = atob(body);
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  }
  return new TextEncoder().encode(decodeURIComponent(body));
}

export async function resolveImageForCanvas(dataUrlOrHttpUrl: string): Promise<string> {
  if (!dataUrlOrHttpUrl.startsWith("http://") && !dataUrlOrHttpUrl.startsWith("https://")) {
    return dataUrlOrHttpUrl;
  }
  const res = await fetch(dataUrlOrHttpUrl);
  const blob = await res.blob();
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ""));
    reader.onerror = () => reject(new Error("Failed to convert image blob"));
    reader.readAsDataURL(blob);
  });
}
