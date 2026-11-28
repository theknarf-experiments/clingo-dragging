import { useEffect, useState } from "react";
import { Sudoku } from "./examples/Sudoku";
import { Queens } from "./examples/Queens";
import { Schedule } from "./examples/Schedule";
import { Harmony } from "./examples/Harmony";
import { CodeBlock } from "./CodeBlock";
import { RepoLink } from "./RepoLink";
import sudokuSource from "./examples/Sudoku.tsx?raw";
import queensSource from "./examples/Queens.tsx?raw";
import scheduleSource from "./examples/Schedule.tsx?raw";
import harmonySource from "./examples/Harmony.tsx?raw";
import harmonyRules from "@clingo-dragging/solver/programs/harmony.lp?raw";
import harmonyAdapter from "../../solver/src/harmony.ts?raw";
import keySource from "./examples/KeyWheel.tsx?raw";
import playbackSource from "./useChordPlayer.ts?raw";
import sudokuRules from "@clingo-dragging/solver/programs/sudoku.lp?raw";
import queensRules from "@clingo-dragging/solver/programs/queens.lp?raw";
import scheduleRules from "@clingo-dragging/solver/programs/schedule.lp?raw";
import sudokuAdapter from "../../solver/src/sudoku.ts?raw";
import worldAdapter from "../../solver/src/worlds.ts?raw";
import scheduleAdapter from "../../solver/src/schedule.ts?raw";
import scheduleSolver from "../../solver/src/schedule-solver.ts?raw";
import scheduleData from "../../solver/src/schedule-data.ts?raw";
import dependenciesSource from "./examples/Dependencies.tsx?raw";
import nameEditorSource from "./examples/TaskNameEditor.tsx?raw";
import scheduleWorkerSource from "./schedule.worker.ts?raw";
import workerSource from "./solver.worker.ts?raw";

const experiments = [
  {
    id: "sudoku",
    number: "01",
    icon: "▦",
    name: "Sudoku",
    category: "Incremental placement",
    description:
      "Build a solution one valid move at a time. The solver keeps the possibilities open.",
    component: Sudoku,
    rules: sudokuRules,
    source: sudokuSource,
    sourceFile: "Sudoku.tsx",
    adapter: sudokuAdapter,
    adapterFile: "sudoku.ts",
    tag: "PARTIAL → COMPLETE",
  },
  {
    id: "queens",
    number: "02",
    icon: "♛",
    name: "Five queens",
    category: "Coordinated movement",
    description:
      "Change one piece of a world. Let the rest find their place around it.",
    component: Queens,
    rules: queensRules,
    source: queensSource,
    sourceFile: "Queens.tsx",
    adapter: worldAdapter,
    adapterFile: "worlds.ts",
    tag: "WORLD → WORLD",
  },
  {
    id: "schedule",
    number: "03",
    icon: "≡",
    name: "Studio schedule",
    category: "Dependent rearrangement",
    description:
      "Draw tasks into a workweek, resize their edges, and drag dependency links to change what’s possible.",
    component: Schedule,
    rules: scheduleRules,
    source: scheduleSource,
    sourceFile: "Schedule.tsx",
    adapter: scheduleAdapter,
    adapterFile: "schedule.ts",
    tag: "WORLD → WORLD",
  },
  {
    id: "harmony",
    number: "04",
    icon: "♪",
    name: "Voice-leading workbench",
    category: "Chord voicings + inversions",
    description:
      "Connect a ii–V–I progression. Shape the voicings, follow each voice, and hear what changes.",
    component: Harmony,
    rules: harmonyRules,
    source: harmonySource,
    sourceFile: "Harmony.tsx",
    adapter: harmonyAdapter,
    adapterFile: "harmony.ts",
    tag: "VOICE + COMPARE",
  },
] as const;
type Id = (typeof experiments)[number]["id"];
function currentId(): Id {
  const rawHash = window.location.hash.slice(1);
  const hash = rawHash === "music" ? "harmony" : rawHash;
  return experiments.find((e) => e.id === hash)?.id ?? "sudoku";
}

export function App() {
  const [id, setId] = useState<Id>(currentId);
  const [count, setCount] = useState<number | null>(null);
  const [sourceTab, setSourceTab] = useState("rules");
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    const sync = () => setId(currentId());
    window.addEventListener("hashchange", sync);
    return () => window.removeEventListener("hashchange", sync);
  }, []);
  useEffect(() => {
    setCount(null);
    setSourceTab("rules");
  }, [id]);
  useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(() => setCopied(false), 1800);
    return () => clearTimeout(timer);
  }, [copied]);
  const example = experiments.find((e) => e.id === id)!;
  const Demo = example.component;
  const sources = [
    {
      id: "rules",
      label: "Clingo program",
      file: `solver/src/programs/${id}.lp`,
      code: example.rules,
      language: "prolog" as const,
    },
    {
      id: "renderer",
      label: "React + Dragology",
      file: `docs/src/examples/${example.sourceFile}`,
      code: example.source,
      language: "tsx" as const,
    },
    {
      id: "outcomes",
      label: "Worlds → outcomes",
      file: `solver/src/${example.adapterFile}`,
      code: example.adapter,
      language: "tsx" as const,
    },
    {
      id: "worker",
      label: "Solver worker",
      file:
        id === "schedule"
          ? "docs/src/schedule.worker.ts"
          : "docs/src/solver.worker.ts",
      code: id === "schedule" ? scheduleWorkerSource : workerSource,
      language: "tsx" as const,
    },
    ...(id === "harmony"
      ? [
          {
            id: "key",
            label: "Key dragging",
            file: "docs/src/examples/KeyWheel.tsx",
            code: keySource,
            language: "tsx" as const,
          },
          {
            id: "playback",
            label: "Playback",
            file: "docs/src/useChordPlayer.ts",
            code: playbackSource,
            language: "tsx" as const,
          },
        ]
      : []),
    ...(id === "schedule"
      ? [
          {
            id: "data",
            label: "Task + link data",
            file: "solver/src/schedule-data.ts",
            code: scheduleData,
            language: "tsx" as const,
          },
          {
            id: "connections",
            label: "Dependency dragging",
            file: "docs/src/examples/Dependencies.tsx",
            code: dependenciesSource,
            language: "tsx" as const,
          },
          {
            id: "names",
            label: "Inline names",
            file: "docs/src/examples/TaskNameEditor.tsx",
            code: nameEditorSource,
            language: "tsx" as const,
          },
          {
            id: "queries",
            label: "Gesture queries",
            file: "solver/src/schedule-solver.ts",
            code: scheduleSolver,
            language: "tsx" as const,
          },
        ]
      : []),
  ];
  const source = sources.find((s) => s.id === sourceTab) ?? sources[0]!;

  return (
    <div className="app-shell">
      <a
        className="skip-link"
        href="#main-content"
        onClick={(e) => {
          e.preventDefault();
          document.getElementById("main-content")?.focus();
        }}
      >
        Skip to content
      </a>
      <aside className="sidebar">
        <a
          href="#sudoku"
          className="brand"
          aria-label="Clingo and Dragology home"
        >
          <span className="brand-mark">↗</span>
          <span>
            clingo<span className="brand-cross"> × </span>
            <br />
            dragology<span className="brand-period">.</span>
          </span>
        </a>
        <div className="sidebar-intro">
          A small lab for
          <br />
          declarative interactions.
        </div>
        <RepoLink />
        <div className="nav-caption">
          EXPERIMENTS <span>{String(experiments.length).padStart(2, "0")}</span>
        </div>
        <nav aria-label="Experiments">
          {experiments.map((e) => (
            <a
              key={e.id}
              href={`#${e.id}`}
              aria-current={id === e.id ? "page" : undefined}
              className={`nav-item ${id === e.id ? "active" : ""}`}
            >
              <span className="nav-icon">{e.icon}</span>
              <span>
                {e.name}
                <small>{e.category}</small>
              </span>
              <span className="nav-number">{e.number}</span>
            </a>
          ))}
        </nav>
        <a
          className="source-nav"
          href="#source"
          onClick={(e) => {
            e.preventDefault();
            document
              .getElementById("source")
              ?.scrollIntoView({ behavior: "smooth" });
          }}
        >
          〈 〉 Read the source <span>↗</span>
        </a>
        <div className="sidebar-bottom">
          <span className="tiny-grid">▦</span>
          <p>
            Describe what is possible.
            <br />
            Make it something you can touch.
          </p>
          <div className="sidebar-meta">
            <span className="dot ready" /> Browser-native · no server
          </div>
        </div>
      </aside>
      <main id="main-content" tabIndex={-1}>
        <header className="topbar">
          <span>
            THEKNARF <span className="slash">/</span> EXPERIMENTS
          </span>
          <a
            href="https://github.com/declarative-dragging/dragology"
            target="_blank"
            rel="noreferrer"
          >
            About Dragology ↗
          </a>
        </header>
        <section className="intro">
          <div className="eyebrow">
            <span className="little-line" /> CONSTRAINTS, MEET DIRECT
            MANIPULATION
          </div>
          <h1>
            Possible worlds.
            <br />
            <span>Tangible rules.</span>
          </h1>
          <p>
            Clingo describes the worlds that can exist.
            <br className="desktop-break" /> Dragology turns those possibilities
            into things you can drag.
          </p>
          <div
            className="pipeline"
            aria-label="ASP rules to valid worlds to draggable interface"
          >
            <span>
              <b className="pipeline-symbol">{`{ }`}</b> ASP rules
            </span>
            <i>→</i>
            <span>
              <b className="pipeline-symbol">▦</b> Valid worlds
            </span>
            <i>→</i>
            <span>
              <b className="pipeline-symbol">↖</b> Draggable UI
            </span>
            <a
              href="#source"
              onClick={(e) => {
                e.preventDefault();
                document
                  .getElementById("source")
                  ?.scrollIntoView({ behavior: "smooth" });
              }}
            >
              How it connects ↓
            </a>
          </div>
        </section>
        <section className="experiment" aria-labelledby="experiment-title">
          <div className="experiment-heading">
            <div className="experiment-title">
              <span className="experiment-number">{example.number}</span>
              <div>
                <h2 id="experiment-title">{example.name}</h2>
                <p>{example.description}</p>
              </div>
            </div>
            <span className="outline-tag">{example.tag}</span>
          </div>
          <div className="playground">
            <div className="playground-header">
              <span>
                <span className="dot ready" /> LIVE EXPERIMENT
              </span>
              <span>
                {count === null
                  ? "loading worlds"
                  : `${count} possible ${count === 1 ? "world" : "worlds"}`}
                <span className="header-divider">/</span>try dragging ↗
              </span>
            </div>
            <Demo key={id} onStats={setCount} />
          </div>
        </section>
        <section
          id="source"
          className="source-section"
          aria-labelledby="source-title"
        >
          <div className="source-heading">
            <div>
              <div className="eyebrow">UNDER THE HOOD</div>
              <h2 id="source-title">Two declarations. One interaction.</h2>
            </div>
            <span className="source-hint">
              Actual source, imported directly.
            </span>
          </div>
          <p className="source-description">
            {id === "schedule"
              ? "Tasks and links are data. Clingo checks each gesture target and proves a nearest valid schedule; Dragology renders those possible worlds and handles the movement."
              : "Clingo enumerates complete valid worlds. A small adapter selects the outcomes of a gesture; Dragology renders them and handles the movement."}
            {id === "sudoku" &&
              " Puzzle size and clues are added by sudokuProgram in the adapter."}
          </p>
          <div className="source-frame">
            <div
              className="source-tabs"
              role="tablist"
              aria-label="Source files"
            >
              {sources.map((s) => (
                <button
                  key={s.id}
                  role="tab"
                  aria-selected={sourceTab === s.id}
                  aria-controls="source-panel"
                  id={`tab-${s.id}`}
                  onClick={() => {
                    setSourceTab(s.id);
                    setCopied(false);
                  }}
                >
                  {s.label}
                </button>
              ))}
            </div>
            <div className="file-bar">
              <span>
                <span className="file-dot" /> packages/{source.file}
              </span>
              <button
                onClick={async () => {
                  try {
                    await navigator.clipboard.writeText(source.code);
                    setCopied(true);
                  } catch {
                    setCopied(false);
                  }
                }}
                aria-label="Copy source code"
              >
                {copied ? "✓ Copied" : "Copy ↗"}
              </button>
            </div>
            <div
              id="source-panel"
              role="tabpanel"
              aria-labelledby={`tab-${sourceTab}`}
              tabIndex={0}
            >
              <CodeBlock code={source.code} language={source.language} />
            </div>
          </div>
        </section>
        <section className="principles">
          <div>
            <span>01 / DESCRIBE</span>
            <h3>Rules over coordinates.</h3>
            <p>
              Rows, diagonals, dependencies. Express what makes a world valid in
              answer set programming.
            </p>
          </div>
          <div>
            <span>02 / ENUMERATE</span>
            <h3>Keep the possibilities.</h3>
            <p>
              Run Clingo as WebAssembly in a worker. Enumerate small world
              spaces, or query valid outcomes for each gesture.
            </p>
          </div>
          <div>
            <span>03 / MANIPULATE</span>
            <h3>Let the worlds do the work.</h3>
            <p>
              Pass valid outcomes to Dragology. Stable element IDs connect the
              states into a tactile interaction.
            </p>
          </div>
        </section>
        <footer>
          <span>An experiment in making constraints feel natural.</span>
          <div>
            <a
              href="https://potassco.org/clingo/"
              target="_blank"
              rel="noreferrer"
            >
              Clingo 5.8.2 ↗
            </a>
            <span>+</span>
            <a
              href="https://github.com/declarative-dragging/dragology"
              target="_blank"
              rel="noreferrer"
            >
              Dragology 0.2.0 ↗
            </a>
          </div>
        </footer>
      </main>
    </div>
  );
}
