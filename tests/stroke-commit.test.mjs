import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { typescriptLoader } from './load-typescript.mjs';

const deferred = () => {
  let resolve;
  const promise = new Promise(r => { resolve = r; });
  return { promise, resolve };
};
const tick = () => new Promise(r => setImmediate(r));

function harness(overrides = {}) {
  const handlers = new Map();
  const errors = [];
  class Canvas {
    constructor(width, height) { this.width = width; this.height = height; this.image = 'preview'; }
    getContext() { return {
      save() {}, restore() {}, translate() {}, clearRect: () => { this.image = null; },
      drawImage: image => { this.image = image.image; },
    }; }
  }
  const state = {
    layers: [{ id: 'a', x: 0, y: 0, buffer: new Canvas(32, 32) }], activeLayerId: 'a',
    canvasSize: { width: 32, height: 32 },
    settings: { tool: 'brush', color: '#ff0000', size: 2, opacity: 1 },
    forceRender() {}, setLoading() {},
    setLayerPosition(id, x, y) { Object.assign(state.layers.find(l => l.id === id), { x, y }); },
  };
  const store = Object.assign(() => state, {
    getState: () => state,
    setState: patch => Object.assign(state, typeof patch === 'function' ? patch(state) : patch),
  });
  const calls = [];
  const services = {
    isTauri: () => true,
    procesarTrazo: async () => ({ success: true, data: { x: -4, y: -4 } }),
    obtenerCapaPng: async () => ({ success: true, data: [1] }),
    guardarProyectoBrick: async () => { calls.push('save'); return { success: true, data: '' }; },
    deshacer: async () => { calls.push('undo'); return { success: true, data: null }; },
    ...overrides,
  };
  const load = typescriptLoader({
    react: { useEffect: effect => effect() },
    [path.resolve('src/store/useStore.ts')]: { useAppStore: store },
    [path.resolve('src/services/tauriService.ts')]: services,
  }, {
    OffscreenCanvas: Canvas, alert: message => errors.push(message),
    window: { addEventListener: (name, handler) => handlers.set(name, handler), removeEventListener() {} },
    createImageBitmap: async () => ({ width: 40, height: 40, image: 'native', close() {} }),
    HTMLInputElement: class {}, HTMLTextAreaElement: class {},
  });
  const refs = {
    wetLayerRef: { current: new Canvas(32, 32) }, isDrawingRef: { current: true },
    strokePointsRef: { current: [{ x: 12, y: 12, p: 1 }, { x: 20, y: 20, p: 1 }] },
    lastRawPoint: { current: null }, hasSelectionRef: { current: false },
    setIsDrawing() {}, componerLienzo() {},
  };
  load('src/hooks/engine/useStrokeDryer.ts').useStrokeDryer(refs);
  return { state, refs, handlers, load, store, errors, calls, up: () => handlers.get('pointerup')() };
}

test('released stroke replaces preview with authoritative native pixels and bounds', async () => {
  const h = harness();
  await h.up();
  assert.equal(h.state.layers[0].buffer.image, 'native');
  assert.equal(h.state.layers[0].buffer.width, 40);
  assert.equal(h.state.layers[0].x, -4);
});

test('rapid strokes serialize commit and confirmation without clearing newer wet input', async () => {
  const first = deferred();
  let commits = 0;
  const h = harness({ procesarTrazo: async () => {
    commits++;
    if (commits === 1) await first.promise;
    return { success: true, data: { x: 0, y: 0 } };
  } });
  const one = h.up();
  await tick();
  h.refs.isDrawingRef.current = true;
  h.refs.strokePointsRef.current = [{ x: 1, y: 1, p: 1 }, { x: 2, y: 2, p: 1 }];
  const two = h.up();
  await tick();
  assert.equal(commits, 1, 'second native commit must wait');
  h.refs.isDrawingRef.current = true;
  h.refs.wetLayerRef.current.image = 'third-stroke';
  const thirdPoints = [{ x: 3, y: 3, p: 1 }];
  h.refs.strokePointsRef.current = thirdPoints;
  first.resolve();
  await Promise.all([one, two]);
  assert.equal(commits, 2);
  assert.equal(h.state.layers[0].buffer.image, 'native');
  assert.equal(h.refs.wetLayerRef.current.image, 'third-stroke');
  assert.equal(h.refs.strokePointsRef.current, thirdPoints);
});

test('save and undo wait for stroke confirmation', async () => {
  const first = deferred();
  const h = harness({ procesarTrazo: async () => {
    await first.promise;
    return { success: true, data: { x: 0, y: 0 } };
  } });
  const stroke = h.up();
  const slice = h.load('src/store/slices/layerSlice.ts').createLayerSlice(h.store.setState, () => h.state);
  h.load('src/hooks/useHotkeys.ts').useHotkeys();
  const save = slice.saveProject('project.brick');
  const undo = h.handlers.get('keydown')({ key: 'z', ctrlKey: true, preventDefault() {} });
  await tick();
  assert.deepEqual(h.calls, []);
  first.resolve();
  await Promise.all([stroke, save, undo]);
  assert.deepEqual(h.calls, ['save', 'undo']);
});

test('failed stroke surfaces error and prevents saving unconfirmed pixels', async () => {
  const h = harness({ procesarTrazo: async () => ({ success: false, error: 'commit refused' }) });
  await h.up();
  assert.ok(h.errors.some(message => message.includes('commit refused')));
  const slice = h.load('src/store/slices/layerSlice.ts').createLayerSlice(h.store.setState, () => h.state);
  assert.equal(await slice.saveProject('project.brick'), false);
  assert.deepEqual(h.calls, []);
});

test('opening a document waits for commits and discards old visual confirmations', async () => {
  const first = deferred();
  const h = harness({ procesarTrazo: async () => {
    await first.promise;
    return { success: true, data: { x: -4, y: -4 } };
  } });
  const stroke = h.up();
  await tick();
  const oldBuffer = h.state.layers[0].buffer;
  const queue = h.load('src/services/documentQueue.ts');
  let replaced = false;
  const replacement = queue.replaceDocument(async () => {
    assert.equal(h.state.layers[0].buffer, oldBuffer, 'stale confirmation did not replace old preview');
    h.state.layers = [{ id: 'a', x: 100, y: 100, buffer: { image: 'new-document' } }];
    replaced = true;
  });
  await tick();
  assert.equal(replaced, false);
  first.resolve();
  await Promise.all([stroke, replacement]);
  assert.equal(h.state.layers[0].buffer.image, 'new-document');
  assert.equal(h.state.layers[0].x, 100);
});

test('a stroke released while a document is being replaced never mutates that document', async () => {
  const opening = deferred();
  let commits = 0;
  const h = harness({ procesarTrazo: async () => {
    commits++;
    return { success: true, data: { x: 0, y: 0 } };
  } });
  const queue = h.load('src/services/documentQueue.ts');
  const replacement = queue.replaceDocument(() => opening.promise);
  const stroke = h.up();
  opening.resolve();
  await Promise.all([replacement, stroke]);
  assert.equal(commits, 0);
});
