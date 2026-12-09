import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { typescriptLoader } from './load-typescript.mjs';

function harness(overrides = {}) {
  const calls = [];
  const errors = [];
  let selectionPng = [1, 2, 3];

  class Canvas {
    constructor(width, height) {
      this.width = width;
      this.height = height;
      this.image = null;
    }
    getContext() {
      return {
        save() {},
        restore() {},
        translate() {},
        clearRect: () => { this.image = null; },
        drawImage: (img) => { this.image = img.image || 'bitmap'; },
      };
    }
  }

  const services = {
    isTauri: () => true,
    limpiarSeleccion: async () => {
      calls.push('limpiar_seleccion');
      selectionPng = null;
      return { success: true, data: undefined };
    },
    obtenerSeleccionPng: async () => {
      calls.push('obtener_seleccion_png');
      return { success: true, data: selectionPng };
    },
    calcularSeleccionVarita: async (id, sx, sy, tol, modo) => {
      calls.push({ call: 'calcular_seleccion_varita', id, sx, sy, tol, modo });
      if (modo === 'subtract-all') {
        selectionPng = null;
        return { success: true, data: [] };
      }
      selectionPng = [10, 20, 30];
      return { success: true, data: selectionPng };
    },
    ...overrides,
  };

  const load = typescriptLoader({
    [path.resolve('src/services/tauriService.ts')]: services,
  }, {
    OffscreenCanvas: Canvas,
    createImageBitmap: async () => ({ width: 32, height: 32, image: 'mask-bitmap', close() {} }),
    alert: (msg) => errors.push(msg),
  });

  const selectionService = load('src/services/selectionService.ts');
  return { services, selectionService, calls, errors, Canvas, load };
}

test('clearSelection clears visual mask, marks selection inactive, and invokes native limpiar_seleccion', async () => {
  const h = harness();
  const mask = h.selectionService.getSelectionMask(32, 32);
  mask.image = 'existing-selection';
  await h.selectionService.applySelectionPng([1, 2, 3], 32, 32);
  assert.equal(h.selectionService.hasActiveSelection(), true);

  await h.selectionService.clearSelection(32, 32);
  assert.equal(h.selectionService.hasActiveSelection(), false);
  assert.equal(mask.image, null);
  assert.ok(h.calls.includes('limpiar_seleccion'), 'native limpiar_seleccion was invoked');
});

test('syncSelectionFromRust pulls active mask and updates visual selection state', async () => {
  const h = harness();
  const mask = h.selectionService.getSelectionMask(32, 32);

  // When Rust returns PNG bytes:
  await h.selectionService.syncSelectionFromRust(32, 32);
  assert.equal(h.selectionService.hasActiveSelection(), true);
  assert.equal(mask.image, 'mask-bitmap');

  // When Rust returns null (no active selection):
  await h.selectionService.clearSelection(32, 32);
  await h.selectionService.syncSelectionFromRust(32, 32);
  assert.equal(h.selectionService.hasActiveSelection(), false);
  assert.equal(mask.image, null);
});

test('applySelectionPng with empty bytes sets selection inactive', async () => {
  const h = harness();
  const mask = h.selectionService.getSelectionMask(32, 32);

  await h.selectionService.applySelectionPng([1, 2, 3], 32, 32);
  assert.equal(h.selectionService.hasActiveSelection(), true);

  await h.selectionService.applySelectionPng([], 32, 32);
  assert.equal(h.selectionService.hasActiveSelection(), false);
  assert.equal(mask.image, null);
});

test('resetSelection clears visual selection without calling native IPC', () => {
  const h = harness();
  const mask = h.selectionService.getSelectionMask(32, 32);
  mask.image = 'stale-mask';

  h.selectionService.resetSelection(32, 32);
  assert.equal(h.selectionService.hasActiveSelection(), false);
  assert.equal(mask.image, null);
  assert.equal(h.calls.length, 0);
});
