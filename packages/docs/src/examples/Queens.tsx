import { useMemo, useState } from "react";
import { translate, type Draggable } from "dragology";
import { parseWorld, worldOutcomes, type World } from "@clingo-dragging/solver";
import rules from "@clingo-dragging/solver/programs/queens.lp?raw";
import { useWorlds } from "../useWorlds";
import { DragCanvas, SolverStatus, Stats, type DemoProps } from "../shared";

export function Queens({ onStats }: DemoProps) {
  const result = useWorlds(rules);
  const worlds = useMemo(
    () =>
      result.status === "ready"
        ? result.models.map((a) => parseWorld(a, "queen"))
        : [],
    [result],
  );
  const [chosen, setChosen] = useState<World | null>(null);
  const [selected, setSelected] = useState("0");
  const state = chosen ?? worlds[0];
  const draggable = useMemo<Draggable<World>>(
    () =>
      ({ state, d, draggedId, setState }) => {
        const active = draggedId?.replace("queen-", "") ?? selected;
        const targets = worldOutcomes(worlds, state, active);
        const rows = new Set(targets.map((w) => w.positions[active]));
        return (
          <g>
            {Array.from({ length: 25 }, (_, cell) => {
              const col = cell % 5,
                row = Math.floor(cell / 5);
              const legal = String(col) === active && rows.has(row);
              return (
                <g
                  id={`square-${col}-${row}`}
                  transform={translate(55 + col * 84, 34 + row * 84)}
                  role="button"
                  tabIndex={0}
                  aria-label={`Column ${col + 1}, row ${row + 1}`}
                  onClick={() => {
                    const next = targets.find(
                      (w) =>
                        String(col) === active && w.positions[active] === row,
                    );
                    if (next) setState(next);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      const next = targets.find(
                        (w) =>
                          String(col) === active && w.positions[active] === row,
                      );
                      if (next) setState(next);
                    }
                  }}
                >
                  <rect
                    dragologyKey="background"
                    width={84}
                    height={84}
                    fill={
                      legal
                        ? "#e2ebcf"
                        : (col + row) % 2
                          ? "#e9e9df"
                          : "#fffefa"
                    }
                  />
                  {legal && (
                    <circle
                      dragologyKey="target"
                      transform={translate(42, 42)}
                      r={27}
                      stroke="#9aaf73"
                      strokeDasharray="3 4"
                      fill="none"
                    />
                  )}
                </g>
              );
            })}
            {Object.entries(state.positions).map(([col, row]) => (
              <g
                id={`queen-${col}`}
                transform={translate(97 + Number(col) * 84, 76 + row * 84)}
                dragologyZIndex={draggedId === `queen-${col}` ? "/1" : false}
                dragologyOnDrag={() =>
                  d
                    .closest(worldOutcomes(worlds, state, col))
                    .whenFar(state, { gap: 34 })
                    .withFloating()
                    .withDropTransition(220)
                }
                onClick={() => setSelected(col)}
                role="button"
                tabIndex={0}
                aria-label={`Select queen in column ${Number(col) + 1}`}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    setSelected(col);
                  }
                }}
                style={{ cursor: "grab" }}
              >
                <circle
                  r={29}
                  fill={col === active ? "#465d39" : "#fafcf5"}
                  stroke="#b8c5a3"
                />
                <text
                  textAnchor="middle"
                  dominantBaseline="central"
                  fontSize={38}
                  fill={col === active ? "#fff" : "#465d39"}
                  pointerEvents="none"
                >
                  ♛
                </text>
              </g>
            ))}
            {Array.from({ length: 5 }, (_, i) => (
              <text
                dragologyKey={`column-label-${i}`}
                transform={translate(97 + i * 84, 483)}
                textAnchor="middle"
                fontSize={12}
                fill="#8a8f80"
              >
                {String.fromCharCode(65 + i)}
              </text>
            ))}
            <text
              transform={translate(265, 528)}
              textAnchor="middle"
              fill="#8a8f80"
              fontSize={12}
            >
              Five queens. No shared lines of attack.
            </text>
          </g>
        );
      },
    [worlds, selected],
  );

  return (
    <div className="experiment-body">
      <div className="stage" data-testid="queens-stage">
        {state ? (
          <DragCanvas
            draggable={draggable}
            state={state}
            onDropState={setChosen}
          />
        ) : (
          <SolverStatus result={result} />
        )}
      </div>
      <aside className="experiment-notes">
        <div className="eyebrow">THE INTERACTION</div>
        <h3>Move one. Reconsider all.</h3>
        <p>
          Drag a queen along its column. The other queens rearrange into a
          complete, conflict-free world.
        </p>
        <p className="muted">
          Click a queen to see its possible rows, then click a highlighted
          square. For each target, we choose a world that moves the others as
          little as possible.
        </p>
        <div className="rule-list">
          <span>One queen per column</span>
          <span>No shared rows</span>
          <span>No shared diagonals</span>
        </div>
        <Stats
          result={result}
          compatible={worlds.length}
          onStats={onStats}
          label="valid arrangements"
        />
        <button
          className="text-button"
          onClick={() => {
            setChosen(null);
            setSelected("0");
          }}
        >
          ↺ Reset queens
        </button>
        <div className="status-note">All five queens stay on the board.</div>
      </aside>
    </div>
  );
}
