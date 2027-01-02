import type { Thread } from "@/assistant/history";
export type Result = {
  remaining?: number;
  threads?: Thread[];
  error?: string;
  code?: string;
};
export async function streamText(
  input: unknown,
  progress: (label: string) => void,
): Promise<Result> {
  const response = await fetch("/api/assistant", {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-room-chat": "1" },
    body: JSON.stringify(input),
  });
  if (!response.ok || !response.body) throw Error("Assistant unavailable");
  const reader = response.body.pipeThrough(new TextDecoderStream()).getReader();
  let pending = "";
  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) throw Error("Incomplete assistant response");
      pending += value;
      const lines = pending.split("\n");
      pending = lines.pop() ?? "";
      for (const line of lines) {
        const item = JSON.parse(line);
        if (item.label) progress(item.label);
        if (item.result) return item.result;
      }
    }
  } finally {
    reader.releaseLock();
  }
}
