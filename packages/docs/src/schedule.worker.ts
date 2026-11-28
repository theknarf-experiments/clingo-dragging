import { prepareSchedule, type ScheduleState } from "@clingo-dragging/solver";

self.onmessage = async ({
  data,
}: MessageEvent<{ rules: string; state: ScheduleState }>) => {
  try {
    self.postMessage({
      ok: true,
      options: await prepareSchedule(data.rules, data.state),
    });
  } catch (error) {
    self.postMessage({
      ok: false,
      error: error instanceof Error ? error.message : String(error),
    });
  }
};
