import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { createRequire } from 'node:module';
import ts from 'typescript';

// Execute real production modules; replace only platform boundaries supplied by each test.
export function typescriptLoader(mocks = {}, globals = {}) {
  const cache = new Map();
  const nativeRequire = createRequire(import.meta.url);
  function load(filename) {
    filename = path.resolve(filename);
    if (mocks[filename]) return mocks[filename];
    if (cache.has(filename)) return cache.get(filename).exports;
    const module = { exports: {} };
    cache.set(filename, module);
    const code = ts.transpileModule(fs.readFileSync(filename, 'utf8'), {
      compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
    }).outputText;
    const require = (name) => mocks[name] ?? (name.startsWith('.')
      ? load(path.resolve(path.dirname(filename), `${name}.ts`)) : nativeRequire(name));
    vm.runInNewContext(code, {
      module, exports: module.exports, require, console, Blob,
      setTimeout, clearTimeout, setInterval, clearInterval, ...globals,
    }, { filename });
    return module.exports;
  }
  return load;
}
