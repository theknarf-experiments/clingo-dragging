# Clingo × Dragology

A pnpm monorepo exploring constraint-driven dragging with [Clingo](https://potassco.org/clingo/) and [Dragology](https://github.com/declarative-dragging/dragology).

Clingo finds complete valid worlds in a browser Web Worker, either by enumerating a small puzzle or querying each possible gesture target. An adapter supplies those worlds as outcomes of a gesture. Dragology speculatively renders those outcomes, tracks stable SVG identities, and handles floating, snapping, and transitions.

## Run locally

Install [mise](https://mise.jdx.dev/), then:

```sh
mise trust mise.toml
mise trust packages/clingo-wasm/mise.toml
mise install
pnpm install --frozen-lockfile
pnpm dev
```

If mise is not activated in your shell, prefix the pnpm commands with `mise exec --`.

The first `pnpm dev` fetches pinned Clingo and clingo-lpx sources and compiles WebAssembly using Emscripten, CMake, and Ninja. Later runs reuse the generated artifacts. Open Vite's printed local URL. No backend or external solver service is needed.

The toolchain is pinned in `mise.toml`: Node 26.6.0, pnpm 10.33.0, Emscripten 6.0.6, CMake 4.1.0, Ninja 1.12.1. Upstream Clingo v5.8.2 and clingo-lpx v1.3.0 are pinned in `packages/clingo-wasm/mise.toml`; application dependencies and the pnpm lockfile are checked in.

## Experiments

| Experiment              | Enumerated space                                                         | Drag behavior                                                                                                        |
| ----------------------- | ------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------- |
| 4 × 4 Sudoku            | 18 complete solutions for the initial clues                              | Place or move number tokens only where a complete solution remains; return them to the tray to undo.                 |
| 9 × 9 Sudoku            | One complete solution for the supplied classic puzzle                    | The same interaction, with a full-size board and fixed clues.                                                        |
| Five queens             | 10 nonattacking arrangements                                             | Move a queen along its column; the others rearrange into a valid world.                                              |
| Studio schedule         | Monday–Friday, 09:00–17:00, in half-hour steps                           | Drag empty space to create tasks; move bodies, resize bottom edges, trash tasks, and add or rewire dependency links. |
| Voice-leading workbench | 114 complete ii–V–I voicings by default; up to 4,916 with wider settings | Drag chord tones, pin voicings, compare smooth connections against block chords, solo voices, and export MIDI.       |

Each demo also supports selecting an item and clicking a destination. SVG controls are focusable and support Enter; token selection also supports Space. Sudoku includes candidate hints, a completion state, and reset.

Sudoku keeps a **partial interaction state**, separate from Clingo's complete solution worlds. The compatible worlds must agree with every placed token. A proposed placement must be supported by at least one of those worlds. Moving a placed token releases its old constraint before calculating destinations.

The queens, schedule, and harmony demos move between complete worlds. For each distinct position of the dragged item, the adapter selects the valid world with the smallest total movement of the other items. This avoids ambiguous outcomes with the same drop position.

The voice-leading workbench uses `packages/solver/src/programs/harmony.lp` to enumerate complete Dm7–G7–Cmaj7 arrangements with four ordered voices. All four chord tones must occur exactly once, without crossing, in C3–E5. Adjustable span and leap limits define the arrangement space; a draggable circle of fifths transposes the arrangement into all 12 major keys, preserving the voicing shape where the range allows it and finding the nearest valid arrangement otherwise. Key changes clear chord pins. Every note, including the first bass note, can move. Pinning a chord constrains its whole voicing. Drag targets minimize collateral movement; “Find smoothest connection” minimizes total voice-leading distance, keeping the closest register on ties. Colored lines, semitone changes, chord roles, slash chords, inversions, and held-tone counts explain the result. Play your arrangement or compare root-position block chords, and solo any voice to hear its line. Web Audio is created only on a playback click; MIDI export writes the actual voiced pitches as three 4/4 bars at 90 bpm. The source viewer includes the ASP, renderer, key dragging, adapter/MIDI writer, and playback hook. The smoothness criterion is an exploration tool, not a universal judgement of musical quality.

The studio schedule stores tasks as **start + duration**, with dependency links as editable data. The default Research → Sketch → Build chain crosses workdays; Review is independent. Move a task by dragging its body, and resize it at the bottom edge; the resize cue appears only on hover or focus and travels with its parent card. Movement continuously previews the nearest valid half-hour start, with dependent tasks updated in the same world. Resize and creation gestures likewise choose the nearest valid duration, including between half-hour targets and beyond the day bounds. There is no two-hour cap. A task can last from 30 minutes to a full eight-hour workday, provided it fits without overlaps. Moving tasks and editing links preserve every duration; resizing changes only the selected task.

Drag through empty space in a weekday column to create a task. Edit its name directly in the card. The real React input is hosted in a stable SVG foreignObject, following [Dragology’s component-elements example](https://github.com/declarative-dragging/dragology/blob/main/src/demos/component-elements.tsx). Input pointer events stop propagation; Enter/blur saves and Escape cancels. Name edits do not restart the solver, and candidate worlds retain the latest task metadata. Drop a task on the main trash target to delete it and all incident links. Dependencies are drawn directly between the cards in the main week view. Card + ports add links, arrow endpoints rewire them, and the same main trash bin deletes links. A compact link list and live data inspector sit below the calendar. Clingo rejects cycles and invalid schedules. A small lock toggle in each card pins both its start and duration through a `locked(Task)` ASP constraint, including when another task or dependency gesture would otherwise reschedule it. Click again to unlock. Locks do not prevent explicit deletion. The live data inspector reflects these edits. The week scrolls horizontally on small screens. Keyboard controls include task/edge selection followed by a time, Shift+Enter on an empty slot to create, and Delete on a focused task.

The schedule uses persistent `Session` queries instead of enumerating every possible week. For each task it checks all weekday start positions and all same-day duration endpoints; `optN` proves a nearest valid schedule for each supported target. Start and body movement share the same results. Link candidates are likewise solver-validated. New-task intervals are exhaustively enumerated with all existing tasks pinned, giving at most 680 candidate intervals across the week. A worker prepares these results after each committed edit; controls pause while updated outcomes load, and stale workers are terminated. UI counts report valid targets for the selected gesture, rather than claiming to count all schedules.

Sudoku and queens deliberately use small, fully enumerable spaces. Their enumeration bridge rejects results that hit its 10,000-model cap or ten-second solve limit. A blank 9 × 9 Sudoku cannot be exhaustively enumerated this way; the schedule demonstrates a query-based alternative using the copied persistent `Session` API.

## Packages

```text
packages/
  clingo-wasm/   native build, generated runtime, typed run/solve/Session APIs
  solver/        ASP rules, editable task/link data, enumeration and session queries
  docs/          React + Vite app, solver worker, source viewer, Playwright tests
```

The WASM package, including persistent sessions and clingo-lpx support, was copied from `../clingo-design`. It builds independently: there are no imports or symlinks to that checkout. Native vendors, intermediate builds, and generated WASM files are gitignored.

The docs follow the source-import pattern from `../modular-svg`: the rendered `.tsx`, `.lp`, adapter, and worker files are imported using Vite's `?raw` imports. The displayed code stays tied to the implementation. Shiki highlights the TypeScript and uses its Prolog grammar for ASP.

Inside a Dragology render function, use **`id` or `dragologyKey`, never React `key`**. Give conditionally inserted SVG elements stable identities too. Accessible labels must stay stable during interpolation; dynamic state descriptions live in the surrounding React UI. `DragCanvas` scales the entire SVG viewport with a measured CSS transform so the graphics and pointer coordinates scale together. Keep the renderer's SVG outermost: nested SVGs report content bounds that break its pointer math.

## Checks

```sh
pnpm typecheck
pnpm test                  # real WASM API and domain invariants
pnpm build                 # emits packages/docs/dist
pnpm --filter @clingo-dragging/docs exec playwright install chromium
pnpm test:browser           # builds and tests the production app
pnpm check                 # all checks (browser must be installed)
```

The Playwright suite starts its own production preview on port 4173. It checks solver-backed rendering, real mouse drags, illegal drop rejection, returning numbers to the tray, keyboard interaction, puzzle switching, coordinated movement, source tabs, weekly creation/movement/resizing/deletion, dependency editing, cycle rejection, locked appointments, continuous move/resize snapping, chord identity, voice-leading optimization, pinning, transposition, spacing/leap settings, polyphonic/solo audio and MIDI export, mobile layout, and solver asset failures. Uncaught exceptions and React/Dragology error logs fail the tests. Traces and screenshots are retained on failure in the ignored `packages/docs/test-results/` directory.

For a static deployment, serve `packages/docs/dist`. Set `DOCS_BASE=/your-subpath/` when building for a subdirectory. The emitted worker and WASM asset are included in that output.

## CI and GitHub Pages

`.github/workflows/ci.yml` runs the full check on pull requests and pushes to `main`, using the mise-pinned toolchain and a frozen pnpm install. It installs Chromium for the browser tests and compiles the WASM solver from the pinned upstream sources.

`.github/workflows/deploy-docs.yml` builds and publishes the docs on pushes to `main` or manual dispatch, following the build/artifact/deploy pattern in `modular-svg`. Configure the repository's Pages publishing source as **GitHub Actions**. The workflow supplies `DOCS_BASE=/<repository-name>/` and `VITE_REPO_URL` from `github.server_url` and `github.repository`. Before uploading the Pages artifact, it tests that the deployed subpath loads the WASM solver, both solver workers, the source viewer, and the repository link.

The sidebar GitHub button reads `import.meta.env.VITE_REPO_URL`; the repository URL is not hardcoded in the app. Local builds infer the URL from the `origin` remote when the environment variable is absent. Without either source, the button is omitted. To verify a Pages build locally with an explicit link:

```sh
DOCS_BASE=/clingo-dragging/ VITE_REPO_URL=https://github.com/theknarf-experiments/clingo-dragging pnpm build
DOCS_BASE=/clingo-dragging/ VITE_REPO_URL=https://github.com/theknarf-experiments/clingo-dragging pnpm --filter @clingo-dragging/docs exec playwright test --config playwright.pages.config.ts
```

## Add an experiment

1. Add a bounded ASP model to `packages/solver/src/programs/` with explicit `#show` declarations.
2. Add a parser and a pure function that produces valid gesture outcomes. Test its invariants against the actual WASM solver.
3. Create a React example using `useWorlds` for small enumerations or `Session` queries in a worker. Use `DragCanvas` and `d.closest`/`d.dropTarget` to declare gestures.
4. Register it in the docs, import its sources with `?raw`, and add Playwright coverage for a real gesture and its resulting constraints.
