import { useMemo, useState } from "react";
import { translate, type Draggable } from "dragology";
import {
  compatibleWorlds,
  digitOf,
  parseSudoku,
  puzzles,
  sudokuOutcomes,
  sudokuProgram,
  visibleTokens,
  type Puzzle,
  type SudokuState,
} from "@clingo-dragging/solver";
import rules from "@clingo-dragging/solver/programs/sudoku.lp?raw";
import { useWorlds } from "../useWorlds";
import { DragCanvas, SolverStatus, Stats, type DemoProps } from "../shared";

export function Sudoku({ onStats }: DemoProps) {
  const [puzzleId, setPuzzleId] = useState("mini");
  const puzzle = puzzles.find((p) => p.id === puzzleId)!;
  return (
    <>
      <div className="demo-toolbar">
        <span className="toolbar-label">Choose a puzzle</span>
        <div className="segmented" aria-label="Puzzle size">
          {puzzles.map((p) => (
            <button
              key={p.id}
              aria-pressed={p.id === puzzleId}
              onClick={() => setPuzzleId(p.id)}
            >
              {p.name}
            </button>
          ))}
        </div>
      </div>
      <SudokuPuzzle key={puzzleId} puzzle={puzzle} onStats={onStats} />
    </>
  );
}

function SudokuPuzzle({ puzzle, onStats }: DemoProps & { puzzle: Puzzle }) {
  const result = useWorlds(sudokuProgram(rules, puzzle));
  const [state, setState] = useState<SudokuState>({ placed: {} });
  const [selected, setSelected] = useState<string | null>(null);
  const [candidates, setCandidates] = useState(true);
  const worlds = useMemo(
    () =>
      result.status === "ready"
        ? result.models.map((atoms) => parseSudoku(atoms, puzzle.size))
        : [],
    [result, puzzle.size],
  );
  const compatible = compatibleWorlds(worlds, state);
  const filled =
    Object.keys(state.placed).length + Object.keys(puzzle.givens).length;
  const complete = filled === puzzle.size ** 2;

  const draggable = useMemo<Draggable<SudokuState>>(
    () =>
      ({ state, d, draggedId, setState }) => {
        const size = 432 / puzzle.size;
        const active = draggedId ?? selected;
        const outcomes = active
          ? sudokuOutcomes(worlds, puzzle, state, active)
          : [];
        const targets = new Set(
          outcomes.flatMap((s) =>
            active && s.placed[active] !== undefined ? [s.placed[active]] : [],
          ),
        );
        const supported = compatibleWorlds(worlds, state);
        const entries = Object.fromEntries(
          Object.entries(state.placed).map(([id, cell]) => [cell, digitOf(id)]),
        );
        const place = (cell: number) => {
          if (!active) return;
          const next = outcomes.find((s) => s.placed[active] === cell);
          if (next) {
            setState(next);
            setSelected(null);
          }
        };
        return (
          <g>
            {Array.from({ length: puzzle.size ** 2 }, (_, cell) => {
              const x = 54 + (cell % puzzle.size) * size;
              const y = 28 + Math.floor(cell / puzzle.size) * size;
              const given = puzzle.givens[cell];
              const possible = [
                ...new Set(supported.map((w) => w[cell])),
              ].sort();
              const label = `Row ${Math.floor(cell / puzzle.size) + 1}, column ${(cell % puzzle.size) + 1}`;
              return (
                <g
                  id={`cell-${cell}`}
                  transform={translate(x, y)}
                  role="button"
                  tabIndex={0}
                  aria-label={`${label}${given ? `, given ${given}` : ""}`}
                  onClick={() => place(cell)}
                  onKeyDown={(event) => {
                    if (event.key === "Enter" || event.key === " ") {
                      event.preventDefault();
                      place(cell);
                    }
                  }}
                  style={{ cursor: "pointer" }}
                >
                  <rect
                    dragologyKey="background"
                    width={size}
                    height={size}
                    fill={
                      given
                        ? "#efeee8"
                        : targets.has(cell)
                          ? "#e4edcf"
                          : "#fffefa"
                    }
                    stroke="#dfdfd5"
                  />
                  {targets.has(cell) && (
                    <circle
                      dragologyKey="target"
                      transform={translate(size / 2, size / 2)}
                      r={size * 0.34}
                      fill="none"
                      stroke="#9caf76"
                      strokeDasharray="3 4"
                    />
                  )}
                  {given ? (
                    <text
                      dragologyKey="given"
                      transform={translate(size / 2, size / 2 + 1)}
                      textAnchor="middle"
                      dominantBaseline="central"
                      fontSize={puzzle.size === 4 ? 35 : 24}
                      fontWeight="600"
                      fill="#444b40"
                    >
                      {given}
                    </text>
                  ) : (
                    !entries[cell] &&
                    candidates && (
                      <text
                        dragologyKey="candidates"
                        transform={translate(size / 2, size / 2 + 1)}
                        textAnchor="middle"
                        dominantBaseline="central"
                        fontSize={puzzle.size === 4 ? 14 : 10}
                        fill="#9a9e90"
                        letterSpacing={puzzle.size === 4 ? 7 : 1}
                      >
                        {possible.join(" ")}
                      </text>
                    )
                  )}
                </g>
              );
            })}
            <g
              id="sudoku-grid"
              pointerEvents="none"
              fill="none"
              stroke="#56604e"
              strokeWidth={2}
            >
              <rect
                transform={translate(54, 28)}
                width={432}
                height={432}
                rx={2}
              />
              {Array.from(
                { length: puzzle.box - 1 },
                (_, i) => (i + 1) * puzzle.box * size,
              ).map((offset) => (
                <g dragologyKey={String(offset)}>
                  <path d={`M ${54 + offset} 28 V 460`} />
                  <path d={`M 54 ${28 + offset} H 486`} />
                </g>
              ))}
            </g>
            <text
              id="tray-label"
              transform={translate(54, 487)}
              fontSize={10}
              letterSpacing={1.8}
              fill="#8a8f80"
            >
              NUMBER TRAY
            </text>
            {visibleTokens(puzzle, state).map((id) => {
              const cell = state.placed[id];
              const digit = digitOf(id);
              const x =
                cell === undefined
                  ? 54 + (digit - 0.5) * size
                  : 54 + ((cell % puzzle.size) + 0.5) * size;
              const y =
                cell === undefined
                  ? 524
                  : 28 + (Math.floor(cell / puzzle.size) + 0.5) * size;
              const radius = puzzle.size === 4 ? 25 : 19;
              return (
                <g
                  id={id}
                  transform={translate(x, y)}
                  dragologyZIndex={draggedId === id ? "/1" : false}
                  dragologyOnDrag={() =>
                    d
                      .closest(sudokuOutcomes(worlds, puzzle, state, id))
                      .whenFar(state, { gap: size * 0.36 })
                      .withFloating()
                      .withDropTransition(160)
                  }
                  onClick={() => setSelected(id === selected ? null : id)}
                  role="button"
                  tabIndex={0}
                  aria-label={`Select ${digit}`}
                  onKeyDown={(event) => {
                    if (event.key === "Enter" || event.key === " ") {
                      event.preventDefault();
                      setSelected(id);
                    }
                  }}
                  style={{ cursor: "grab" }}
                >
                  <circle
                    r={radius}
                    fill={active === id ? "#3f593a" : "#fafcf5"}
                    stroke={active === id ? "#3f593a" : "#b8c5a3"}
                    strokeWidth={1.5}
                  />
                  <text
                    textAnchor="middle"
                    dominantBaseline="central"
                    fontSize={puzzle.size === 4 ? 27 : 23}
                    fill={active === id ? "#fff" : "#455a37"}
                    fontWeight="500"
                    pointerEvents="none"
                  >
                    {digit}
                  </text>
                </g>
              );
            })}
          </g>
        );
      },
    [worlds, puzzle, selected, candidates],
  );

  return (
    <>
      <div className="experiment-body">
        <div className="stage sudoku-stage" data-testid="sudoku-stage">
          {result.status === "ready" && worlds.length > 0 ? (
            <DragCanvas
              draggable={draggable}
              state={state}
              onDropState={(next) => {
                setState(next);
                setSelected(null);
              }}
            />
          ) : (
            <SolverStatus result={result} />
          )}
        </div>
        <aside className="experiment-notes">
          <div className="eyebrow">THE INTERACTION</div>
          <h3>
            {complete ? "A world, completed." : "Every move has a future."}
          </h3>
          <p>
            Drag a number from the tray into a highlighted cell. A drop is legal
            only if the board can still be completed.
          </p>
          <p className="muted">
            Or select a number, then click a cell. Tab and Enter work too. Drag
            a placed number back to the tray to remove it.
          </p>
          <div className="rule-list">
            <span>One of each number per row</span>
            <span>One per column</span>
            <span>One per box</span>
            <span>At least one complete solution</span>
          </div>
          <Stats
            result={result}
            compatible={compatible.length}
            onStats={onStats}
            label="compatible worlds"
          />
          <div className="demo-options">
            <label>
              <input
                type="checkbox"
                checked={candidates}
                onChange={(e) => setCandidates(e.target.checked)}
              />{" "}
              Show possible numbers
            </label>
            <button
              className="text-button"
              onClick={() => {
                setState({ placed: {} });
                setSelected(null);
              }}
            >
              ↺ Reset board
            </button>
          </div>
          <div
            className={`status-note ${complete ? "complete" : ""}`}
            role="status"
          >
            {complete
              ? "✓ Solved. Every constraint is satisfied."
              : `${filled} / ${puzzle.size ** 2} cells filled`}
          </div>
        </aside>
      </div>
    </>
  );
}
