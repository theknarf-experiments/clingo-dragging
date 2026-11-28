# @clingo-dragging/clingo-wasm

[Clingo](https://potassco.org/clingo/) compiled to WebAssembly, with typed Promise APIs for one-shot solving and persistent sessions. Copied from `clingo-design`; this package has its own native sources and build configuration.

## Build

From the repository root, install the pinned mise toolchain and dependencies, then run:

```sh
pnpm wasm
```

The package's mise tasks fetch Clingo v5.8.2 (including clasp) and clingo-lpx v1.3.0 (including imath) into `vendor/`. Emscripten configures `native/CMakeLists.txt`, compiles the `clingo_design` target, and copies `clingo.mjs`, `clingo.wasm`, and `clingo.d.mts` into `wasm/`. Python and Lua bindings and solver threads are disabled; C++ exception support is enabled. The original native target name is retained from `clingo-design`.

`vendor/`, `.build/`, `wasm/`, and TypeScript `dist/` are generated and gitignored. Mise uses source/output timestamps to skip unchanged builds. To rebuild completely, run these from this package directory:

```sh
mise run wasm:distclean
mise run wasm:build
```

## One-shot solving

```ts
import { solve, answerSets } from "@clingo-dragging/clingo-wasm";

const result = await solve("1 { p(1..3) } 1. #show p/1.", { models: 0 });
answerSets(result); // [['p(1)'], ['p(2)'], ['p(3)']] (order is unspecified)
```

`solve()` adds `--outf=2` and parses Clingo's JSON. `models: 0` requests all answer sets; inspect `Models.More` before treating the result as exhaustive. `run()` exposes raw exit codes, stdout, and stderr. Errors carry `ClingoError` diagnostics.

## Persistent sessions

```ts
import { Session } from "@clingo-dragging/clingo-wasm";

const session = await Session.open("1 { p(1..3) } 1. #show p/1.");
try {
  const result = await session.solve({ assumptions: [{ atom: "p(2)" }] });
  console.log(result.models, result.exhausted);
} finally {
  await session.close();
}
```

Sessions ground once, then support assumptions, unsatisfiable cores, enumeration modes, cost bounds, and external assignments. clingo-lpx is registered for sessions and exposes rational theory values as shown `__lpx` atoms. The Sudoku and queens examples use one-shot enumeration. The weekly schedule uses persistent sessions to query possible gesture outcomes and prove nearest schedules.

The runtime caches one instance and serializes solver calls. `init()` warms it up, and `reset()` discards it (invalidating open sessions). The generated module supports browsers, workers, and Node. Its guarded Node import is externalized by Vite and does not execute in the browser. Browser apps should run synchronous WASM solving in a Web Worker, as the docs app does.

Workspace exports resolve TypeScript sources directly. `pnpm build` also checks and emits declarations and JavaScript into `dist/`; this is a private workspace package rather than a configured npm publication.
