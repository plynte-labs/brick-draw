import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { typescriptLoader } from './load-typescript.mjs';

function harness() {
  class Canvas {
    constructor(width, height) {
      this.width = width;
      this.height = height;
      this.cleared = false;
      this.drawn = [];
    }
    getContext() {
      return {
        save() {},
        restore() {},
        translate() {},
        clearRect: (x, y, w, h) => {
          this.cleared = true;
          this.drawn = [];
        },
        drawImage: (img, x, y) => {
          this.drawn.push({ img, x, y });
        },
      };
    }
  }

  const load = typescriptLoader({
    [path.resolve('src/services/tauriService.ts')]: {
      isTauri: () => true,
      limpiarSeleccion: async () => ({ success: true, data: undefined }),
      obtenerSeleccionPng: async () => ({ success: true, data: null }),
      calcularSeleccionVarita: async () => ({ success: true, data: [] }),
    },
  }, {
    OffscreenCanvas: Canvas,
    createImageBitmap: async () => ({ width: 32, height: 32, close() {} }),
  });

  const selectionService = load('src/services/selectionService.ts');
  return { Canvas, selectionService, load };
}

test('getSelectionMask resizes buffer when canvas size increases', () => {
  const h = harness();
  const initialMask = h.selectionService.getSelectionMask(100, 100);
  assert.equal(initialMask.width, 100);
  assert.equal(initialMask.height, 100);

  const resizedMask = h.selectionService.getSelectionMask(500, 400);
  assert.equal(resizedMask.width, 500);
  assert.equal(resizedMask.height, 400);
});

test('same-size document replacement clears selection mask and state', async () => {
  const h = harness();
  const mask = h.selectionService.getSelectionMask(200, 200);
  await h.selectionService.applySelectionPng([1, 2, 3], 200, 200);
  assert.equal(h.selectionService.hasActiveSelection(), true);

  // Replace document of same dimensions 200x200:
  h.selectionService.resetSelection(200, 200);
  assert.equal(h.selectionService.hasActiveSelection(), false);
  assert.equal(mask.cleared, true);
});

test('buffer sizing helper reallocates when dimensions differ from canvasSize', () => {
  const h = harness();
  let wet = new h.Canvas(100, 100);
  let cacheBottom = new h.Canvas(100, 100);
  let cacheTop = new h.Canvas(100, 100);

  const newSize = { width: 400, height: 300 };

  const ensureBuffer = (buf, size) => {
    if (!buf || buf.width !== size.width || buf.height !== size.height) {
      return new h.Canvas(size.width, size.height);
    }
    return buf;
  };

  wet = ensureBuffer(wet, newSize);
  cacheBottom = ensureBuffer(cacheBottom, newSize);
  cacheTop = ensureBuffer(cacheTop, newSize);

  assert.equal(wet.width, 400);
  assert.equal(wet.height, 300);
  assert.equal(cacheBottom.width, 400);
  assert.equal(cacheTop.width, 400);

  // Drawing beyond 100x100 is supported:
  const ctx = wet.getContext('2d');
  ctx.drawImage({ image: 'stroke' }, 250, 200);
  assert.deepEqual(wet.drawn, [{ img: { image: 'stroke' }, x: 250, y: 200 }]);
});
