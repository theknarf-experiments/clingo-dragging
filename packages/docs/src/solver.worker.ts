import { enumerate } from "@clingo-dragging/solver";

self.onmessage = async (event: MessageEvent<string>) => {
  try {
    self.postMessage({ ok: true, ...(await enumerate(event.data)) });
  } catch (error) {
    self.postMessage({
      ok: false,
      error: error instanceof Error ? error.message : String(error),
    });
  }
};
