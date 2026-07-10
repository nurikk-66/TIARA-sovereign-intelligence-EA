import { getAccessToken } from "./auth";
import type { Citation } from "./types";

export type QueryStreamEvent =
  | { event: "answer_chunk"; data: { token: string } }
  | { event: "citations"; data: { citations: Citation[] } }
  | { event: "done"; data: { latency_ms: number } };

function parseSseBlock(block: string): QueryStreamEvent | null {
  const lines = block.split("\n");
  let eventName = "";
  let dataRaw = "";
  for (const line of lines) {
    if (line.startsWith("event: ")) eventName = line.slice(7).trim();
    if (line.startsWith("data: ")) dataRaw += line.slice(6);
  }
  if (!eventName || !dataRaw) return null;
  return { event: eventName, data: JSON.parse(dataRaw) } as QueryStreamEvent;
}

export async function* streamQuery(
  question: string,
  documentIds: string[]
): AsyncGenerator<QueryStreamEvent> {
  const token = getAccessToken();
  const response = await fetch("/api/v1/query", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: JSON.stringify({ question, document_ids: documentIds }),
  });

  if (!response.ok || !response.body) {
    throw new Error(`Query stream failed: ${response.status}`);
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });

    let boundary = buffer.indexOf("\n\n");
    while (boundary !== -1) {
      const block = buffer.slice(0, boundary);
      buffer = buffer.slice(boundary + 2);
      const parsed = parseSseBlock(block);
      if (parsed) yield parsed;
      boundary = buffer.indexOf("\n\n");
    }
  }
}
