/** The example's task and dependency data; none of these links live in the rules. */
// Start counts half-hour working slots from Monday 09:00 (16 = Tuesday 09:00).
// Duration is a count of half-hours. A task must fit within one workday.
export const scheduleData = {
  tasks: [
    {
      id: "research",
      label: "Research",
      color: "#dce8c7",
      start: 0,
      duration: 2,
    },
    { id: "sketch", label: "Sketch", color: "#f2dfbf", start: 3, duration: 2 },
    { id: "build", label: "Build", color: "#d7e5ed", start: 18, duration: 6 },
    { id: "review", label: "Review", color: "#e6ddef", start: 34, duration: 2 },
  ],
  dependencies: [
    { id: "research-sketch", from: "research", to: "sketch" },
    { id: "sketch-build", from: "sketch", to: "build" },
  ],
} as const;
