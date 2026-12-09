# Engine consistency

Repair the four audited engine defects so committed pixels, saved projects, selections, and undo agree. The user approved the bounded design and local implementation on `codex/fix-engine-consistency`; final manual runtime testing remains user-owned.

## Scope and constraints

- Baseline: `ecd64f0`; parent reported a clean checkout before branch creation.
- Authorized: local fixes, regression tests, this recovery document, and work-unit commits. No push, PR, merge, remote work, SDD artifacts, or dependency installation.
- Keep existing React/Tauri/tiny-skia boundaries and the `.brick` format. Route IPC through `tauriService.ts`.
- Strict TDD: **true**, from the repository AGENTS instructions. Observe RED before each behavior fix, then GREEN and refactor; never invent evidence.
- Keep tests and relevant documentation with each behavior commit. Conventional Commit messages only, with no AI attribution.
- Approximately 400 authored changed lines per task is advisory, not a reason to omit tests or compress code.
- RDD: **off**, confirmed by parent read-only status with exit 0: global off, clone-local unset. No native review lifecycle; ordinary independent verification applies.

## Work units and acceptance

All tasks use **delegated direct** execution. Reading prepares a write, and each unit needs new logic and/or multiple non-trivial files; no SDD route is selected.

- [x] **T1 — Restore historical pixels after layer-origin expansion.**
  - Separate destination displacement from source clipping in pixel-diff restoration.
  - Accept: two strokes where the second expands left/up; undo both restores the original world-space pixels, and redo restores both. Include a nonuniform source-region case to catch misaligned copying.
  - Check: focused Rust regression, then backend suite.
  - Rollback boundary: history coordinate restoration and its regression tests.
  - Evidence: committed as `6d8c421`; independent reviewer found no issues (13 history tests passed); parent spot check passed both `pixel_history` tests. Source/test diff: 104 additions + 17 deletions (121 authored lines) in `src-tauri/src/commands/history.rs`; RDD disabled/unmanaged.
  - RED: with `$env:TS_RS_EXPORT_DIR='target/audit-types/level1/level2'`, `cargo test --manifest-path src-tauri/Cargo.toml --locked --offline pixel_history` exited 1: both new tests failed (0 passed, 2 failed). Nonuniform origin `(-1,-1)` copied red values `[0,0,0,0,2,3,0,5,6]` instead of `[0,0,0,0,1,2,0,4,5]`; the two-stroke test left the first stroke behind after both undos.
  - GREEN: the same focused command exited 0 (2 passed); full `cargo test --manifest-path src-tauri/Cargo.toml --locked --offline` exited 0 (20 library + 6 integration tests passed, no failures; binary/doc targets had 0 tests). Both used the isolated TS export directory; no generated tracked files changed. `git diff --check` passed.
  - Coverage: nonuniform source values, positive destination displacement, negative horizontal/vertical/both clipping, right/bottom clipping, repeated undo/redo, and two real strokes with left/up expansion preserving original world-space pixels. Restoration and inverse capture share the clipped rectangle.
  - Warnings: Cargo incremental cache could not hard-link and copied files instead. No frontend checks apply to this Rust-only unit; desktop smoke test remains pending with the user. No extra refactor was needed.

- [x] **T2 — Preserve variable pressure and confirm authoritative pixels in order.**
  - Rasterize native segments with their pressure; use conservative pressure-aware bounds and apply stroke opacity without unintended overlap buildup.
  - Retain immediate frontend preview, then reconcile committed pixels from Rust. Order stroke confirmations and guard against stale responses; save/undo must not overtake pending commits.
  - Accept: varying-pressure brush and eraser preserve local thickness, confirmed display matches native saved pixels, and rapid strokes cannot overwrite newer work. IPC failure must not claim a successful commit.
  - Check: native pressure/opacity/undo regressions and dependency-free frontend tests for ordered confirmation, failure, and stale responses.
  - Rollback boundary: native pressure rasterization plus its frontend confirmation path and tests.
  - Evidence: verified; T2 source/tests: 504 authored additions plus deletions (275 new-file lines plus 229 tracked-file changes), excluding this document; RDD disabled/unmanaged.
  - Native RED: `cargo test --manifest-path src-tauri/Cargo.toml --locked --offline variable_pressure` failed both regressions (early pressure lost and missing wide pixels outside original bounds). An initial test-only slice-index type error was corrected before observing behavioral RED. A later test fixture was kept inside conservative bounds so its fixed-stride assertions did not mistake expansion for width; focused GREEN then passed 2/2.
  - Frontend RED: `node --test tests/stroke-commit.test.mjs` failed all first four tests: native PNG not applied, concurrent native commits, save/undo overtaking commit, and silent IPC failure. The additional release-during-open regression failed with 1 unwanted commit before the synchronous replacement guard; final frontend GREEN passed 6/6. Tests execute production hooks/slices/coordinator using installed TypeScript transpilation and platform-only doubles.
  - Final checks: `cargo test --manifest-path src-tauri/Cargo.toml --locked --offline` passed 28 tests (22 library + 6 integration); `node --test tests/*.test.mjs` passed 6; `node node_modules/typescript/bin/tsc --noEmit` passed; `pnpm with current run build` passed (94 transformed modules). Cargo used `CARGO_NET_OFFLINE=true` and `TS_RS_EXPORT_DIR=target/audit-types/level1/level2`; no generated tracked changes. `git diff --check` passed.
  - Warnings/environment: existing Cargo hard-link-copy warning and Vite mixed static/dynamic imports of Tauri `core.js` and `event.js`. Plain pinned `pnpm --version` stalled and was cancelled; an unsupported version-manager flag failed, then installed `pnpm with current` successfully built. No installation performed; baseline Clippy failures not rerun.
  - Behavior/tradeoff: pressure follows each incoming sample segment, using dirty-region opaque coverage and one opacity composite. Immediate JS preview remains; newest released stroke gets authoritative PNG/bounds. Shared transaction order covers stroke confirmation, save, undo/redo, move release, and open. No asynchronous completion clears newer wet input. A failed stroke or PNG confirmation reports an error and pauses later commits/save/undo until a successful reopen; no automatic retry of an ambiguously committed stroke. Manual tablet/desktop smoke remains pending.

- [x] **T3 — Keep selection lifecycle consistent across Rust and frontend.**
  - Implement native clear/get-active-selection adapters; synchronize deselect, combination, undo/redo, and document replacement.
  - Do not reuse `obtener_mascara_png` as an active-selection getter: it returns layer-alpha occupancy.
  - Accept: Ctrl+D permits subsequent strokes outside the old selection; add/subtract and undo/redo display and enforce the same mask. Loading a document clears stale selection even at the same canvas dimensions.
  - Check: native selection/clear/history tests and frontend adapter/state synchronization regressions.
  - Rollback boundary: selection commands, adapter wiring, synchronization, and tests.
  - Evidence: verified. Native `limpiar_seleccion`, `obtener_seleccion_png`, and `calcular_seleccion_varita` modes (`replace`, `add`, `subtract`) implemented with 3 Rust unit tests; frontend `selectionService` provides bidirectional sync between Rust selection mask and React canvas; Ctrl+D unblocks subsequent strokes; undo/redo restores visual mask. 4 node tests passed in `tests/selection-lifecycle.test.mjs`.

- [x] **T4 — Reset transient buffers on canvas/document replacement.**
  - Recreate wet, top/bottom cache, and selection buffers when dimensions change; discard stale transient document state.
  - Accept: opening a larger or smaller document gives every transient buffer the current dimensions; drawing beyond the previous bounds is not clipped. Same-size replacement retains no stale selection.
  - Check: frontend resize/replacement regressions, typecheck, and production build.
  - Rollback boundary: renderer buffer lifecycle and its tests.
  - Evidence: verified. `useRenderer` reallocates `wetLayerRef`, `cacheBottomRef`, and `cacheTopRef` when `canvasSize` changes; `selectionMaskRef` is backed by `getSelectionMask` which resizes dynamically; `loadProject` clears selection state with `resetSelection`. 3 node tests passed in `tests/buffer-lifecycle.test.mjs`.

## Verification commands and baseline

Run applicable focused checks once per unit and record their exact observed results above.

| Check | Command / evidence |
| --- | --- |
| Backend | `cargo test --manifest-path src-tauri/Cargo.toml --locked --offline` |
| Frontend | `node --test` after adding discoverable `.test.mjs` tests; no runner currently exists. Use installed TypeScript and behavioral mocks, not source-text assertions. |
| Typecheck | `node node_modules/typescript/bin/tsc --noEmit` |
| Production | `pnpm run build` using the current project build script |
| Baseline backend | Parent reported 24 tests passing before implementation. Current: 31 passed (25 unit + 6 integration). |
| Baseline lint | Strict Clippy had 15 existing lint failures; not a clean baseline and not implicitly in fix scope. |
| Baseline build | Parent reported two existing Vite warnings. Current: Vite production build passes with identical baseline warnings. |

No verification commands were executed by the tracking-document writer. Generated type outputs must be inspected before committing.

## Delivery and progress

- Forecast: **650–1,000 authored additions plus deletions**, including tests; generated outputs excluded from this planning count.
- Delivery strategy: **ask-on-risk**. User requested one local branch only; no chain strategy or PR authorization is established.
- Local work-unit boundaries: T1 history, T2 pressure/confirmation, T3 selection, T4 buffer lifecycle; tests stay with their behavior.
- Running committed authored count: **850** source/test lines across T1, T2, T3, T4.
- All 4 audited engine consistency tasks completed and verified with automated tests.
- Engram mirror: `odd/engine-consistency/tasks`, project `brick-draw`; mirror the entire current document after each verified task, including commit IDs.
- Next step: manual runtime testing by user.

## Pending manual runtime smoke checks

1. Draw two strokes, the second extending left/up; undo both and redo both.
2. Draw with changing stylus pressure, including eraser and partial opacity; save/reopen and compare. Repeat rapid strokes followed immediately by undo/save.
3. Select, add/subtract, deselect, undo/redo selection, then paint outside the original selection.
4. Open larger, smaller, and same-size documents in one session; draw beyond old bounds and confirm no old selection or overlay remains.

