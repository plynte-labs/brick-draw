import { obtenerCapaPng, procesarTrazo } from "../../services/tauriService";
import { commitDocumentOperation, documentRevision } from "../../services/documentQueue";
import { useAppStore } from "../../store/useStore";
import type { PuntoTrazo } from "../../types/PuntoTrazo";
import type { BrushSettings } from "../../store/types";

const latestStroke = new Map<string, number>();

export function confirmStroke(
  layerId: string,
  points: PuntoTrazo[],
  settings: BrushSettings,
  render: () => void,
): Promise<void> {
  const revision = documentRevision();
  const sequence = (latestStroke.get(layerId) ?? 0) + 1;
  latestStroke.set(layerId, sequence);
  return commitDocumentOperation(async () => {
    const result = await procesarTrazo(layerId, points, settings.tool,
      settings.color, settings.size, settings.opacity);
    if (!result.success) throw new Error(result.error);
    if (!result.data) throw new Error("Stroke was not committed to a layer");
    const png = await obtenerCapaPng(layerId);
    if (!png.success) throw new Error(png.error);
    const bitmap = await createImageBitmap(new Blob([new Uint8Array(png.data)], { type: "image/png" }));
    try {
      // A newer released stroke owns the optimistic buffer; a new document owns all layers.
      if (revision !== documentRevision() || sequence !== latestStroke.get(layerId)) return;
      const state = useAppStore.getState();
      if (!state.layers.some(layer => layer.id === layerId)) return;
      const buffer = new OffscreenCanvas(bitmap.width, bitmap.height);
      const context = buffer.getContext("2d");
      if (!context) throw new Error("Unable to create committed layer buffer");
      context.drawImage(bitmap, 0, 0);
      useAppStore.setState({ layers: state.layers.map(layer => layer.id === layerId
        ? { ...layer, buffer, x: result.data!.x, y: result.data!.y } : layer) });
      render();
    } finally {
      bitmap.close();
    }
  });
}
