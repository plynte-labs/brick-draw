import { isTauri, limpiarSeleccion, obtenerSeleccionPng } from "./tauriService";
import { runDocumentOperation } from "./documentQueue";

let maskCanvas: OffscreenCanvas | null = null;
let hasActive = false;
const listeners = new Set<() => void>();

export function getSelectionMask(width: number, height: number): OffscreenCanvas {
  if (!maskCanvas || maskCanvas.width !== width || maskCanvas.height !== height) {
    const old = maskCanvas;
    maskCanvas = new OffscreenCanvas(width, height);
    if (old && hasActive) {
      const ctx = maskCanvas.getContext("2d");
      ctx?.drawImage(old, 0, 0);
    }
  }
  return maskCanvas;
}

export function hasActiveSelection(): boolean {
  return hasActive;
}

export function subscribeSelection(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function notify() {
  for (const listener of listeners) {
    listener();
  }
}

export async function clearSelection(canvasWidth: number, canvasHeight: number): Promise<void> {
  if (maskCanvas) {
    const ctx = maskCanvas.getContext("2d");
    ctx?.clearRect(0, 0, canvasWidth, canvasHeight);
  }
  hasActive = false;
  notify();

  if (isTauri()) {
    await runDocumentOperation(async () => {
      const res = await limpiarSeleccion();
      if (!res.success) throw new Error(res.error);
    });
  }
}

export function resetSelection(canvasWidth?: number, canvasHeight?: number): void {
  if (maskCanvas && canvasWidth && canvasHeight) {
    const ctx = maskCanvas.getContext("2d");
    ctx?.clearRect(0, 0, canvasWidth, canvasHeight);
  }
  hasActive = false;
  notify();
}

export async function syncSelectionFromRust(canvasWidth: number, canvasHeight: number): Promise<void> {
  if (!isTauri()) return;
  const res = await obtenerSeleccionPng();
  if (!res.success) throw new Error(res.error);
  const mask = getSelectionMask(canvasWidth, canvasHeight);
  const ctx = mask.getContext("2d");
  if (!ctx) return;
  ctx.clearRect(0, 0, canvasWidth, canvasHeight);

  if (res.data && res.data.length > 0) {
    const blob = new Blob([new Uint8Array(res.data)], { type: "image/png" });
    const bitmap = await createImageBitmap(blob);
    try {
      ctx.drawImage(bitmap, 0, 0);
      hasActive = true;
    } finally {
      bitmap.close();
    }
  } else {
    hasActive = false;
  }
  notify();
}

export async function applySelectionPng(
  pngBytes: number[],
  canvasWidth: number,
  canvasHeight: number
): Promise<void> {
  const mask = getSelectionMask(canvasWidth, canvasHeight);
  const ctx = mask.getContext("2d");
  if (!ctx) return;
  ctx.clearRect(0, 0, canvasWidth, canvasHeight);

  if (pngBytes.length === 0) {
    hasActive = false;
    notify();
    return;
  }

  const blob = new Blob([new Uint8Array(pngBytes)], { type: "image/png" });
  const bitmap = await createImageBitmap(blob);
  try {
    ctx.drawImage(bitmap, 0, 0);
    hasActive = true;
    notify();
  } finally {
    bitmap.close();
  }
}
