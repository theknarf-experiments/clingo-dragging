import { translate, type DragSpecBuilder, type SetState } from "dragology";
import {
  commitSchedule,
  dependencyGestureKey,
  taskDay,
  slotsPerDay,
  type DependencyGesture,
  type ScheduleOptions,
  type ScheduleState,
  type ScheduledTask,
} from "@clingo-dragging/solver";

const cardAt = (task: ScheduledTask) => ({
  x: 108 + taskDay(task) * 196,
  y: 68 + (task.start % slotsPerDay) * 28,
});
const outputAt = (task: ScheduledTask) => ({
  x: cardAt(task).x + 164,
  y: cardAt(task).y + task.duration * 28 - 12,
});
const inputAt = (state: ScheduleState, from: string, to: string) => {
  const task = state.tasks.find((task) => task.id === to)!;
  const index = state.tasks.findIndex((task) => task.id === from);
  return {
    x: cardAt(task).x,
    y:
      cardAt(task).y +
      8 +
      index *
        Math.min(
          6,
          Math.max(
            0,
            (task.duration * 28 - 16) / Math.max(1, state.tasks.length - 1),
          ),
        ),
  };
};

export function dependencyGestureFromId(id: string): DependencyGesture {
  return id.startsWith("dependency-add-")
    ? { kind: "add", from: id.slice("dependency-add-".length) }
    : { kind: "rewire", id: id.slice("dependency-target-".length) };
}
function targetOf(state: ScheduleState, gesture: DependencyGesture) {
  return gesture.kind === "add"
    ? state.draft?.to
    : state.dependencies.find((edge) => edge.id === gesture.id)?.to;
}

/** Plain SVG functions let Dragology see the links and cards in the same world. */
export function drawDependencies({
  state,
  original,
  d,
  draggedId,
  setState,
  options,
  selected,
  onSelect,
}: {
  state: ScheduleState;
  original: ScheduleState;
  d: DragSpecBuilder<ScheduleState>;
  draggedId: string | null;
  setState: SetState<ScheduleState>;
  options?: ScheduleOptions;
  selected: DependencyGesture | null;
  onSelect: (gesture: DependencyGesture | null) => void;
}) {
  const active = draggedId?.startsWith("dependency-")
    ? dependencyGestureFromId(draggedId)
    : selected;
  const outcomes = (gesture: DependencyGesture) =>
    options?.connections[dependencyGestureKey(gesture)] ?? [];
  const targets = active ? outcomes(active) : [];
  const supported = new Set(
    active ? targets.map((world) => targetOf(world, active)) : [],
  );
  const choose = (to: string) => {
    if (!active) return;
    const world = targets.find((world) => targetOf(world, active) === to);
    if (world) setState(commitSchedule(world));
  };
  const spec = (gesture: DependencyGesture) => {
    const worlds = outcomes(gesture);
    return d
      .closest([
        d
          .closest(
            worlds.length
              ? worlds.map((world) =>
                  d.dropTarget(
                    `dependency-node-${targetOf(world, gesture)}`,
                    world,
                    { boundsState: original },
                  ),
                )
              : [state],
          )
          .whenFar(state, { gap: 0 }),
        ...(gesture.kind === "rewire"
          ? [
              d.dropTarget(
                "trash-bin",
                {
                  tasks: state.tasks,
                  dependencies: state.dependencies.filter(
                    (edge) => edge.id !== gesture.id,
                  ),
                },
                { boundsState: original },
              ),
            ]
          : []),
      ])
      .withFloating()
      .onDrop(commitSchedule)
      .withDropTransition(160);
  };

  const lines = (
    <g id="dependency-lines" pointerEvents="none">
      {state.dependencies.map((edge) => {
        const from = outputAt(
            state.tasks.find((task) => task.id === edge.from)!,
          ),
          to = inputAt(state, edge.from, edge.to);
        return (
          <g id={`dependency-line-${edge.id}`}>
            <path
              dragologyKey="line"
              d={`M ${from.x} ${from.y} C ${from.x + 28} ${from.y}, ${to.x - 28} ${to.y}, ${to.x} ${to.y}`}
              fill="none"
              stroke="#97ac7d"
              strokeWidth={1.6}
            />
            <path
              dragologyKey="arrow"
              transform={translate(to.x - 8, to.y)}
              d="M -4 -4 L 1 0 L -4 4"
              fill="none"
              stroke="#78975a"
              strokeWidth={1.5}
            />
          </g>
        );
      })}
    </g>
  );
  const controls = (
    <g id="dependency-controls">
      {state.tasks.map((task) => {
        // Freeze hit areas during a connection gesture even if the valid preview
        // has to reschedule the target task.
        const hit = active
          ? (original.tasks.find((old) => old.id === task.id) ?? task)
          : task;
        const at = cardAt(hit);
        return (
          <g
            id={`dependency-node-${task.id}`}
            className="dependency-target-hit"
            transform={translate(at.x, at.y)}
            role="button"
            tabIndex={active ? 0 : -1}
            aria-labelledby={`connect-name-${task.id}`}
            onClick={() => choose(task.id)}
            onKeyDown={(event) => {
              if (event.key === "Enter" || event.key === " ") {
                event.preventDefault();
                choose(task.id);
              }
            }}
          >
            <rect
              dragologyKey="hit"
              transform={translate(0, 2)}
              width={164}
              height={hit.duration * 28 - 4}
              rx={5}
              fill="#93b36c"
              fillOpacity={supported.has(task.id) ? 0.12 : 0}
              stroke="#718e53"
              strokeOpacity={supported.has(task.id) ? 0.9 : 0}
              strokeDasharray="4 3"
            />
          </g>
        );
      })}
      {state.dependencies.map((edge) => {
        const at = inputAt(state, edge.from, edge.to),
          gesture: DependencyGesture = { kind: "rewire", id: edge.id };
        return (
          <g
            id={`dependency-target-${edge.id}`}
            transform={translate(at.x, at.y)}
            dragologyZIndex={"/1"}
            dragologyOnDrag={() => spec(gesture)}
            onClick={() => onSelect(gesture)}
            role="button"
            tabIndex={0}
            aria-labelledby={`rewire-name-${edge.id}`}
            onKeyDown={(event) => {
              if (event.key === "Enter" || event.key === " ") {
                event.preventDefault();
                onSelect(gesture);
              }
            }}
            style={{ cursor: "grab" }}
          >
            <circle dragologyKey="hit" r={10} fill="transparent" />
            <circle
              dragologyKey="port"
              r={4}
              fill="#fdfef9"
              stroke="#829b68"
              strokeWidth={1.5}
            />
          </g>
        );
      })}
      {state.tasks.map((task) => {
        const at =
          state.draft?.from === task.id
            ? inputAt(state, task.id, state.draft.to)
            : outputAt(task);
        const gesture: DependencyGesture = { kind: "add", from: task.id };
        return (
          <g
            id={`dependency-add-${task.id}`}
            transform={translate(at.x, at.y)}
            dragologyZIndex={"/1"}
            dragologyOnDrag={() => spec(gesture)}
            onClick={() => onSelect(gesture)}
            role="button"
            tabIndex={0}
            aria-labelledby={`add-name-${task.id}`}
            onKeyDown={(event) => {
              if (event.key === "Enter" || event.key === " ") {
                event.preventDefault();
                onSelect(gesture);
              }
            }}
            style={{ cursor: "crosshair" }}
          >
            <circle dragologyKey="hit" r={11} fill="transparent" />
            <circle
              dragologyKey="port"
              r={6}
              fill="#fdfef9"
              stroke="#99b17f"
              strokeWidth={1.2}
            />
            <path
              dragologyKey="plus"
              d="M -2.5 0 H 2.5 M 0 -2.5 V 2.5"
              stroke="#77975a"
              strokeWidth={1.2}
              pointerEvents="none"
            />
          </g>
        );
      })}
    </g>
  );
  return { lines, controls };
}

export function DependencyData({
  state,
  selected,
  onSelect,
  onChange,
}: {
  state: ScheduleState;
  selected: DependencyGesture | null;
  onSelect: (gesture: DependencyGesture | null) => void;
  onChange: (state: ScheduleState) => void;
}) {
  const labels = Object.fromEntries(
    state.tasks.map((task) => [task.id, task.label]),
  );
  return (
    <>
      <div className="week-links" data-testid="dependency-list">
        <span>Dependencies</span>
        {state.dependencies.map((edge) => (
          <span className="week-link" key={edge.id}>
            <button
              aria-pressed={
                selected?.kind === "rewire" && selected.id === edge.id
              }
              onClick={() => onSelect({ kind: "rewire", id: edge.id })}
            >
              {labels[edge.from]} → {labels[edge.to]}
            </button>
            <button
              aria-label={`Remove ${labels[edge.from]} to ${labels[edge.to]}`}
              onClick={() => {
                onSelect(null);
                onChange({
                  tasks: state.tasks,
                  dependencies: state.dependencies.filter(
                    (other) => other.id !== edge.id,
                  ),
                });
              }}
            >
              ×
            </button>
          </span>
        ))}
        {state.dependencies.length ? (
          <button
            className="text-button"
            onClick={() => {
              onSelect(null);
              onChange({ tasks: state.tasks, dependencies: [] });
            }}
          >
            Clear links
          </button>
        ) : (
          <span>No links — tasks can be reordered freely.</span>
        )}
        {selected && (
          <button className="text-button" onClick={() => onSelect(null)}>
            Cancel linking (Esc)
          </button>
        )}
      </div>
      <details className="dependency-data week-data">
        <summary>Live task + link data</summary>
        <pre data-testid="schedule-data">
          {JSON.stringify(
            { tasks: state.tasks, dependencies: state.dependencies },
            null,
            2,
          )}
        </pre>
      </details>
    </>
  );
}
