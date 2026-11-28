import { useCallback, useMemo, useState } from "react";
import { translate, Vec2, type Draggable } from "dragology";
import {
  commitSchedule,
  dependencyGestureKey,
  initialSchedule,
  removeScheduleTask,
  scheduleGestureKey,
  scheduleTime,
  slotsPerDay,
  taskDay,
  taskTimeLabel,
  weekDays,
  type DependencyGesture,
  type ScheduleGesture,
  type ScheduleState,
} from "@clingo-dragging/solver";
import rules from "@clingo-dragging/solver/programs/schedule.lp?raw";
import { useSchedule } from "../useSchedule";
import { DragCanvas, SolverStatus, Stats, type DemoProps } from "../shared";
import {
  DependencyData,
  dependencyGestureFromId,
  drawDependencies,
} from "./Dependencies";
import { TaskNameEditor } from "./TaskNameEditor";

const dayX = (day: number) => 100 + day * 196;
const timeY = (boundary: number) => 68 + boundary * 28;
const defaultSelection: ScheduleGesture = { task: "sketch", edge: "duration" };
function gestureFromId(id: string): ScheduleGesture {
  const [, task, edge] = id.split("-");
  return { task, edge } as ScheduleGesture;
}

export function Schedule({ onStats }: DemoProps) {
  const [state, setState] = useState<ScheduleState>(initialSchedule);
  const [chosen, setChosen] = useState<ScheduleGesture>(defaultSelection);
  const selected = state.tasks.some((task) => task.id === chosen.task)
    ? chosen
    : { task: state.tasks[0]?.id ?? "", edge: "start" as const };
  const [connection, setConnection] = useState<DependencyGesture | null>(null);
  const result = useSchedule(rules, state);
  const options = result.status === "ready" ? result.options : undefined;
  const commit = (next: ScheduleState) => {
    setConnection(null);
    const created = next.tasks.find(
      (task) => !state.tasks.some((previous) => previous.id === task.id),
    );
    if (created) setChosen({ task: created.id, edge: "duration" });
    setState((previous) =>
      commitSchedule({
        ...next,
        tasks: next.tasks.map((task) => {
          const current = previous.tasks.find((old) => old.id === task.id);
          return current
            ? { ...task, label: current.label, color: current.color }
            : task;
        }),
      }),
    );
  };
  const rename = useCallback(
    (id: string, label: string) =>
      setState((previous) => ({
        ...previous,
        tasks: previous.tasks.map((task) =>
          task.id === id ? { ...task, label } : task,
        ),
      })),
    [],
  );
  const activeTask = state.tasks.find((task) => task.id === selected.task);
  const original = state;

  const draggable = useMemo<Draggable<ScheduleState>>(
    () =>
      ({ state, d, draggedId, setState }) => {
        const active = draggedId?.startsWith("task-")
          ? gestureFromId(draggedId)
          : selected;
        const linking = connection || draggedId?.startsWith("dependency-");
        const targets = linking
          ? []
          : (options?.timing[scheduleGestureKey(active)] ?? []);
        const links = drawDependencies({
          state,
          original,
          d,
          draggedId,
          setState,
          options,
          selected: connection,
          onSelect: setConnection,
        });
        const cellFor = (world: ScheduleState, gesture: ScheduleGesture) => {
          const task = world.tasks.find((task) => task.id === gesture.task)!;
          return {
            day: taskDay(task),
            boundary:
              (task.start % slotsPerDay) +
              (gesture.edge === "duration" ? task.duration : 0),
          };
        };
        const supported = new Set(
          targets.map((world) => {
            const cell = cellFor(world, active);
            return `${cell.day}-${cell.boundary}`;
          }),
        );
        const chooseTime = (day: number, boundary: number) => {
          const next = targets.find((world) => {
            const cell = cellFor(world, active);
            return cell.day === day && cell.boundary === boundary;
          });
          if (next) setState(next);
        };
        const select = (gesture: ScheduleGesture) => {
          setChosen(gesture);
          setConnection(null);
        };
        const trashSelection = () => {
          if (connection?.kind === "rewire")
            setState({
              tasks: state.tasks,
              dependencies: state.dependencies.filter(
                (edge) => edge.id !== connection.id,
              ),
            });
          else if (!connection)
            setState(removeScheduleTask(state, active.task));
        };
        const dragSpec = (gesture: ScheduleGesture) => {
          const worlds = options?.timing[scheduleGestureKey(gesture)] ?? [];
          // Preview the nearest complete valid world throughout the gesture.
          // Cell hit tests left gaps that reset dependent tasks to the original
          // schedule; floating also hid the dragged card's half-hour snapping.
          return d
            .closest([
              d.closest(worlds.length ? worlds : [state], { stickiness: 0 }),
              d.dropTarget(
                "trash-bin",
                removeScheduleTask(state, gesture.task),
                { boundsState: state },
              ),
            ])
            .withDropTransition(160);
        };
        const createSpec = (start: number) => {
          const worlds = options?.creation[start] ?? [];
          if (!worlds.length) return d.fixed(state);
          const seed =
            worlds.find((world) => world.tasks.at(-1)!.duration === 1) ??
            worlds[0]!;
          const task = seed.tasks.at(-1)!;
          const follow = d
            .closest([
              d.closest(worlds, { stickiness: 0 }),
              d.dropTarget("trash-bin", state, { boundsState: seed }),
            ])
            .withInitContext(() => ({ anchorPos: Vec2(0, 0) }))
            .withDropTransition(160);
          return d.switchToStateAndFollow(
            seed,
            `task-${task.id}-duration`,
            follow,
          );
        };
        const resizeEdge = (task: ScheduleState["tasks"][number]) => {
          const id = `task-${task.id}-duration`,
            gesture = { task: task.id, edge: "duration" as const };
          const x = 82,
            y = task.duration * 28;
          return (
            <g
              id={id}
              transform={translate(x, y)}
              className="task-resize"
              data-locked={task.locked ? 1 : 0}
              dragologyOnDrag={() => dragSpec(gesture)}
              role="button"
              tabIndex={0}
              aria-labelledby={`resize-name-${task.id}`}
              onClick={() => select(gesture)}
              onKeyDown={(event) => {
                if (event.key === "Delete" || event.key === "Backspace") {
                  event.preventDefault();
                  setState(removeScheduleTask(state, task.id));
                }
                if (event.key === "Enter" || event.key === " ") {
                  event.preventDefault();
                  select(gesture);
                }
              }}
              style={{ cursor: "ns-resize" }}
            >
              <rect
                dragologyKey="hit"
                transform={translate(-82, -6)}
                width={164}
                height={12}
                fill="transparent"
              />
              <path
                dragologyKey="edge"
                className="resize-cue"
                d="M -76 -2 H 76"
                stroke="#7f9a65"
                strokeWidth={2}
              />
              <path
                dragologyKey="grip"
                className="resize-cue"
                d="M -12 -2 H 12"
                stroke="#67864c"
                strokeWidth={3}
                strokeLinecap="round"
              />
            </g>
          );
        };
        return (
          <g>
            <text
              id="week-heading"
              transform={translate(20, 23)}
              fontSize={10}
              fill="#819272"
            >
              09:00–17:00 / 30 MIN
            </text>
            {Array.from({ length: 17 }, (_, boundary) => (
              <text
                id={`clock-${boundary}`}
                transform={translate(34, timeY(boundary) + 4)}
                fontSize={11}
                fill={boundary % 2 ? "#a4ad99" : "#7c8b6f"}
              >
                {scheduleTime(boundary)}
              </text>
            ))}
            {weekDays.map((day, index) => (
              <g id={`day-${index}`} transform={translate(dayX(index), 0)}>
                <text
                  dragologyKey="heading"
                  transform={translate(90, 38)}
                  textAnchor="middle"
                  fontSize={13}
                  fontWeight={500}
                  fill="#536d40"
                >
                  {day}
                </text>
                <rect
                  dragologyKey="background"
                  transform={translate(0, 68)}
                  width={180}
                  height={448}
                  rx={5}
                  fill="#fafbf6"
                  stroke="#e3e9d9"
                />
              </g>
            ))}
            {weekDays.flatMap((day, index) =>
              Array.from({ length: 17 }, (_, boundary) => (
                <g
                  id={`time-${index}-${boundary}`}
                  transform={translate(dayX(index), timeY(boundary))}
                  role="button"
                  tabIndex={0}
                  aria-label={`Set time to ${day} ${scheduleTime(boundary)}`}
                  onClick={() => chooseTime(index, boundary)}
                  onKeyDown={(event) => {
                    if (event.key === "Enter" && event.shiftKey) {
                      event.preventDefault();
                      const created = options?.creation[
                        index * slotsPerDay + boundary
                      ]?.find((world) => world.tasks.at(-1)!.duration === 1);
                      if (created) setState(created);
                      return;
                    }
                    if (event.key === "Enter" || event.key === " ") {
                      event.preventDefault();
                      chooseTime(index, boundary);
                    }
                  }}
                  style={{ cursor: "pointer" }}
                >
                  <rect
                    id={`slot-${index}-${boundary}`}
                    transform={translate(0, -10)}
                    width={180}
                    height={20}
                    dragologyOnDrag={
                      boundary < 16 &&
                      options?.creation[index * slotsPerDay + boundary]?.length
                        ? () => createSpec(index * slotsPerDay + boundary)
                        : false
                    }
                    fill={
                      supported.has(`${index}-${boundary}`)
                        ? "#e7efda"
                        : "#fafbf6"
                    }
                    fillOpacity={
                      supported.has(`${index}-${boundary}`) ? 0.85 : 0
                    }
                  />
                  <path
                    dragologyKey="line"
                    d="M 0 0 H 180"
                    stroke={boundary % 2 ? "#e8eddf" : "#dce4d0"}
                    strokeDasharray={boundary % 2 ? "3 5" : "none"}
                    pointerEvents="none"
                  />
                </g>
              )),
            )}
            {links.lines}
            {state.tasks.map((task) => {
              const x = dayX(taskDay(task)) + 8,
                y = timeY(task.start % slotsPerDay);
              const short = task.duration === 1;
              const activeHere = active.task === task.id;
              const gesture: ScheduleGesture = { task: task.id, edge: "move" };
              return (
                <g id={`task-${task.id}`} transform={translate(x, y)}>
                  <g
                    id={`task-${task.id}-move`}
                    className="task-body"
                    data-locked={task.locked ? 1 : 0}
                    dragologyOnDrag={() => dragSpec(gesture)}
                    role="button"
                    tabIndex={0}
                    aria-labelledby={`move-name-${task.id}`}
                    onClick={() => select(gesture)}
                    onKeyDown={(event) => {
                      if (event.key === "Delete" || event.key === "Backspace") {
                        event.preventDefault();
                        setState(removeScheduleTask(state, task.id));
                      }
                      if (event.key === "Enter" || event.key === " ") {
                        event.preventDefault();
                        select(gesture);
                      }
                    }}
                    style={{ cursor: "grab" }}
                  >
                    <rect
                      dragologyKey="body"
                      transform={translate(0, 2)}
                      width={164}
                      height={task.duration * 28 - 4}
                      rx={5}
                      fill={task.color}
                      stroke={activeHere ? "#71885d" : "#00000012"}
                      strokeWidth={activeHere ? 1.5 : 1}
                    />
                    <text
                      dragologyKey="grip"
                      transform={translate(10, short ? 17 : 27)}
                      fontSize={9}
                      fill="#8b967f"
                    >
                      ⠿
                    </text>
                    <foreignObject
                      dragologyKey="name-editor"
                      transform={translate(27, short ? 3 : 12)}
                      width={112}
                      height={24}
                    >
                      <TaskNameEditor
                        label={task.label}
                        onCommit={(name) => rename(task.id, name)}
                      />
                    </foreignObject>
                    <g
                      id={`task-${task.id}-lock`}
                      className="task-lock"
                      transform={translate(151, 14)}
                      role="button"
                      tabIndex={0}
                      aria-labelledby={`lock-name-${task.id}`}
                      onPointerDown={(event) => event.stopPropagation()}
                      onClick={(event) => {
                        event.stopPropagation();
                        setState(
                          (previous) => ({
                            ...previous,
                            tasks: previous.tasks.map((item) =>
                              item.id === task.id
                                ? { ...item, locked: !item.locked }
                                : item,
                            ),
                          }),
                          { transition: false },
                        );
                      }}
                      onKeyDown={(event) => {
                        event.stopPropagation();
                        if (event.key === "Enter" || event.key === " ") {
                          event.preventDefault();
                          setState(
                            (previous) => ({
                              ...previous,
                              tasks: previous.tasks.map((item) =>
                                item.id === task.id
                                  ? { ...item, locked: !item.locked }
                                  : item,
                              ),
                            }),
                            { transition: false },
                          );
                        }
                      }}
                      style={{ cursor: "pointer" }}
                    >
                      <rect
                        dragologyKey="hit"
                        transform={translate(-10, -10)}
                        width={20}
                        height={20}
                        rx={4}
                        fill="transparent"
                      />
                      <rect
                        dragologyKey="body"
                        transform={translate(-4, 0)}
                        width={8}
                        height={7}
                        rx={1.5}
                        fill={task.locked ? "#728b57" : "#fdfef933"}
                        stroke="#829b69"
                        strokeWidth={1}
                      />
                      <path
                        dragologyKey="closed"
                        d="M -3 0 V -3 A 3 3 0 0 1 3 -3 V 0"
                        fill="none"
                        stroke="#708c54"
                        strokeWidth={1.2}
                        opacity={task.locked ? 1 : 0}
                      />
                      <path
                        dragologyKey="open"
                        d="M -3 0 V -4 A 3 3 0 0 1 3 -4"
                        fill="none"
                        stroke="#8ea27c"
                        strokeWidth={1.2}
                        opacity={task.locked ? 0 : 1}
                      />
                    </g>
                    <text
                      dragologyKey="duration"
                      transform={translate(29, 43)}
                      opacity={short ? 0 : 1}
                      fontSize={9}
                      fill="#819371"
                    >
                      {task.duration * 30} min
                    </text>
                    {resizeEdge(task)}
                  </g>
                </g>
              );
            })}
            {links.controls}
            <g
              id="trash-bin"
              transform={translate(1025, 552)}
              role="button"
              tabIndex={0}
              aria-label="Delete selected item"
              onClick={trashSelection}
              onKeyDown={(event) => {
                if (event.key === "Enter") trashSelection();
              }}
              style={{ cursor: "pointer" }}
            >
              <rect
                dragologyKey="background"
                transform={translate(-43, -16)}
                width={86}
                height={32}
                rx={5}
                fill="#fbf3eb"
                stroke="#cfbda7"
                strokeDasharray="4 3"
              />
              <text
                dragologyKey="label"
                textAnchor="middle"
                transform={translate(0, 4)}
                fontSize={10}
                fill="#ab8e70"
                pointerEvents="none"
              >
                ⌫ TRASH
              </text>
            </g>
            <text
              id="week-caption"
              transform={translate(510, 554)}
              textAnchor="middle"
              fontSize={11}
              fill="#8b9b7c"
            >
              Drag empty space to create · drag a task to move · drag its bottom
              edge to resize
            </text>
          </g>
        );
      },
    [options, selected.task, selected.edge, rename, connection],
  );

  const count = connection
    ? (options?.connections[dependencyGestureKey(connection)]?.length ?? 0)
    : (options?.timing[scheduleGestureKey(selected)]?.length ?? 0);
  return (
    <>
      <div className="sr-only">
        {state.tasks.map((task) => (
          <span key={task.id}>
            <span id={`move-name-${task.id}`}>Move {task.label}</span>
            <span id={`resize-name-${task.id}`}>
              Resize {task.label} duration
            </span>
            <span id={`connect-name-${task.id}`}>Connect to {task.label}</span>
            <span id={`add-name-${task.id}`}>
              Add dependency from {task.label}
            </span>
            <span id={`lock-name-${task.id}`}>
              {task.locked ? "Unlock" : "Lock"} {task.label}
            </span>
          </span>
        ))}
        {state.dependencies.map((edge) => (
          <span key={edge.id} id={`rewire-name-${edge.id}`}>
            Rewire dependency from{" "}
            {state.tasks.find((task) => task.id === edge.from)!.label}
          </span>
        ))}
      </div>
      <div className="week-toolbar">
        <span>Monday–Friday · 09:00–17:00</span>
        <span>30-minute steps · scroll sideways on smaller screens ↔</span>
      </div>
      <div
        className={`week-scroll${connection ? " linking" : ""}`}
        data-testid="schedule-stage"
        aria-busy={result.status === "loading"}
        onKeyDown={(event) => {
          if (event.key === "Escape") setConnection(null);
        }}
      >
        {result.status === "error" ? (
          <SolverStatus result={result} />
        ) : (
          <div className="week-canvas">
            <DragCanvas
              draggable={draggable}
              state={state}
              canvasWidth={1100}
              canvasHeight={578}
              onDropState={commit}
              onDragStatus={(status) => {
                if (status.type !== "dragging" || !status.behaviorCtx.draggedId)
                  return;
                if (status.behaviorCtx.draggedId.startsWith("dependency-")) {
                  const gesture = dependencyGestureFromId(
                    status.behaviorCtx.draggedId,
                  );
                  setConnection((previous) =>
                    previous &&
                    dependencyGestureKey(previous) ===
                      dependencyGestureKey(gesture)
                      ? previous
                      : gesture,
                  );
                  return;
                }
                if (!status.behaviorCtx.draggedId.startsWith("task-")) return;
                const gesture = gestureFromId(status.behaviorCtx.draggedId);
                setConnection(null);
                setChosen((previous) =>
                  previous.task === gesture.task &&
                  previous.edge === gesture.edge
                    ? previous
                    : gesture,
                );
              }}
            />
          </div>
        )}
      </div>
      <div className="week-notes">
        <div>
          <div className="eyebrow">A WEEK YOU CAN RESHAPE</div>
          <h3>Start time. Duration. Dependencies.</h3>
          <p>
            Drag through empty space to create a task. Move tasks by dragging
            their bodies; resize them by dragging the bottom edge. Drop a task
            on TRASH to delete it and its links.
          </p>
          <p>
            Connect tasks with their + ports. Drag an arrow endpoint to rewire a
            dependency, or drop it on the same trash bin to remove the link.
            Click a card’s lock to pin its start and duration; click again to
            unlock.
          </p>
          <p className="muted">
            Research → Sketch → Build is a chain. Review is independent. All
            other durations stay fixed. Tasks stay within one day; dependencies
            may cross days. Keyboard: select a task or resize edge, then a time.
            Shift+Enter on an empty slot creates a task; Delete removes a
            focused task.
          </p>
          <button
            className="text-button"
            onClick={() => {
              setState(initialSchedule);
              setChosen(defaultSelection);
              setConnection(null);
            }}
          >
            ↺ Reset schedule
          </button>
        </div>
        <div>
          {activeTask && (
            <div
              className="schedule-selection"
              data-testid="schedule-selection"
            >
              <strong>{activeTask.label}</strong>
              <span>
                {taskTimeLabel(activeTask)} · {activeTask.duration * 30} min
              </span>
              <span>
                {selected.edge === "duration"
                  ? "Adjusting duration"
                  : "Moving start time"}
              </span>
            </div>
          )}
          <Stats
            result={{
              status: result.status,
              elapsedMs: options?.elapsedMs,
              summary: "Prepared valid gestures",
            }}
            compatible={count}
            onStats={onStats}
            label={
              connection ? "valid connection targets" : "valid time targets"
            }
          />
          <div className="status-note" role="status">
            {result.status === "loading"
              ? "Updating valid moves…"
              : "Ready. Every drop preserves the current data constraints."}
          </div>
        </div>
      </div>
      <DependencyData
        state={state}
        selected={connection}
        onSelect={setConnection}
        onChange={commit}
      />
    </>
  );
}
