import { scheduleData } from "./schedule-data.ts";
export { scheduleData } from "./schedule-data.ts";

export const weekDays = [
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
] as const;
export const slotsPerDay = 16;
export const scheduleTasks = scheduleData.tasks.map((task) => task.id);
export type ScheduleTask = string;
export type ScheduleEdge = "start" | "duration" | "move";
export interface ScheduleGesture {
  task: string;
  edge: ScheduleEdge;
}
export interface ScheduledTask {
  id: string;
  label: string;
  color: string;
  start: number;
  duration: number;
  locked?: boolean;
}
export interface Dependency {
  id: string;
  from: string;
  to: string;
}
export type DependencyGesture =
  | { kind: "add"; from: string }
  | { kind: "rewire"; id: string };
export interface ScheduleState {
  tasks: ScheduledTask[];
  dependencies: Dependency[];
  draft?: { from: string; to: string };
}

export const initialSchedule: ScheduleState = {
  tasks: scheduleData.tasks.map((task) => ({ ...task })),
  dependencies: scheduleData.dependencies.map((edge) => ({ ...edge })),
};

export const scheduleGestureKey = ({ task, edge }: ScheduleGesture) =>
  `${task}-${edge}`;
export const dependencyGestureKey = (gesture: DependencyGesture) =>
  gesture.kind === "add" ? `add:${gesture.from}` : `rewire:${gesture.id}`;
export const scheduleStateKey = ({ tasks, dependencies }: ScheduleState) =>
  JSON.stringify([
    tasks.map(({ id, start, duration, locked }) => ({
      id,
      start,
      duration,
      locked: !!locked,
    })),
    [...dependencies].sort((a, b) => a.id.localeCompare(b.id)),
  ]);
export const commitSchedule = ({
  tasks,
  dependencies,
}: ScheduleState): ScheduleState => ({ tasks, dependencies });
export const taskDay = (task: ScheduledTask) =>
  Math.floor(task.start / slotsPerDay);
export const taskEnd = (task: ScheduledTask) => task.start + task.duration;

/** Clock time within a workday: 0 is 09:00 and 16 is 17:00. */
export function scheduleTime(boundary: number): string {
  const minutes = 9 * 60 + boundary * 30;
  return `${String(Math.floor(minutes / 60)).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`;
}
export const taskTimeLabel = (task: ScheduledTask) =>
  `${weekDays[taskDay(task)]} ${scheduleTime(task.start % slotsPerDay)} – ${scheduleTime((task.start % slotsPerDay) + task.duration)}`;

export function parseSchedule(
  atoms: string[],
  state: ScheduleState = initialSchedule,
): ScheduleState {
  const spans = new Map<string, { start: number; duration: number }>();
  for (const atom of atoms) {
    const match = /^span\(([a-z][a-z0-9_]*),(\d+),(\d+)\)$/.exec(atom);
    if (match)
      spans.set(match[1]!, {
        start: Number(match[2]),
        duration: Number(match[3]) - Number(match[2]),
      });
  }
  const tasks = state.tasks.map((task) => {
    const span = spans.get(task.id);
    if (!span) throw new Error("Solver returned an incomplete schedule.");
    return { ...task, ...span };
  });
  return {
    tasks,
    dependencies: state.dependencies.map((edge) => ({ ...edge })),
    ...(state.draft ? { draft: state.draft } : {}),
  };
}

/** Task and graph data become facts. A start move fixes all durations; a duration drag unlocks just one. */
export function scheduleProgram(
  rules: string,
  state: ScheduleState,
  gesture?: ScheduleGesture,
  creatingId?: string,
): string {
  const facts: string[] = [];
  for (const task of state.tasks) {
    facts.push(
      `task(${task.id}).`,
      `current(${task.id},${task.start},${taskEnd(task)}).`,
    );
    if (task.locked) facts.push(`locked(${task.id}).`);
    if (task.id === creatingId) {
      facts.push(`new_task(${task.id}).`);
      continue;
    }
    facts.push(
      gesture?.task === task.id && gesture.edge === "duration"
        ? `fixed_start(${task.id},${task.start}).`
        : `fixed_duration(${task.id},${task.duration}).`,
    );
    if (creatingId) facts.push(`fixed_start(${task.id},${task.start}).`);
  }
  for (const edge of state.dependencies)
    facts.push(`before(${edge.from},${edge.to}).`);
  return `${facts.join("\n")}\n${rules}`;
}

export function creationSeed(state: ScheduleState): ScheduleState {
  let number = 1;
  while (state.tasks.some((task) => task.id === `task_${number}`)) number++;
  return {
    tasks: [
      ...state.tasks,
      {
        id: `task_${number}`,
        label: "New task",
        color: ["#dce8c7", "#f2dfbf", "#d7e5ed", "#e6ddef"][number % 4]!,
        start: 0,
        duration: 1,
        locked: false,
      },
    ],
    dependencies: state.dependencies,
  };
}

export function dependencyCandidates(
  state: ScheduleState,
  gesture: DependencyGesture,
): ScheduleState[] {
  const existing =
    gesture.kind === "rewire"
      ? state.dependencies.find((edge) => edge.id === gesture.id)
      : undefined;
  const from = gesture.kind === "add" ? gesture.from : existing?.from;
  if (!from || !state.tasks.some((task) => task.id === from)) return [];
  const base = state.dependencies.filter((edge) => edge.id !== existing?.id);
  return state.tasks
    .filter(
      (task) =>
        task.id !== from &&
        !base.some((edge) => edge.from === from && edge.to === task.id),
    )
    .map(({ id: to }) => ({
      tasks: state.tasks,
      dependencies: [
        ...base,
        { id: existing?.id ?? `link-${from}-${to}`, from, to },
      ],
      ...(gesture.kind === "add" ? { draft: { from, to } } : {}),
    }));
}

export function removeScheduleTask(
  state: ScheduleState,
  id: string,
): ScheduleState {
  return {
    tasks: state.tasks.filter((task) => task.id !== id),
    dependencies: state.dependencies.filter(
      (edge) => edge.from !== id && edge.to !== id,
    ),
  };
}
