// Minimal SSE (Server-Sent Events) client with the API shape of @microsoft/fetch-event-source,
// built on expo/fetch so it runs on native: the original library is browser-oriented and crashes
// in its dispose() (touches document/window) once a stream ends. Unlike the original, this client
// never auto-reconnects — errors reject the promise.

import { fetch as expoFetch } from "expo/fetch";

export interface EventSourceMessage {
  id: string;
  event: string;
  data: string;
}

export type FetchLike = (url: string, init?: RequestInit) => Promise<Response>;

export interface FetchEventSourceOptions extends RequestInit {
  /** Called once the response headers arrive; throw here to reject (e.g. unexpected status). */
  onopen?: (response: Response) => void | Promise<void>;
  /** Called for each complete event as it is parsed off the stream. */
  onmessage?: (message: EventSourceMessage) => void;
  /** Called when the server closes the stream normally. */
  onclose?: () => void;
  /**
   * Called on any failure (network error, non-2xx status, throw from onopen, abort). Throwing
   * here rejects the promise with that error — mirroring @microsoft/fetch-event-source, where it
   * also stops the retry loop (this client never retries).
   */
  onerror?: (err: unknown) => void;
  /**
   * Fetch implementation; defaults to expo/fetch, the WinterCG streaming fetch (also the global
   * fetch on native by default). The explicit default keeps this working if
   * EXPO_PUBLIC_USE_RN_FETCH=1 is ever set.
   */
  fetch?: FetchLike;
}

/**
 * Consumes complete events from the buffered text, returning them plus the incomplete remainder.
 * Events are separated by a blank line; lines starting with ':' are comments (keepalives).
 */
function drainSseBuffer(buffer: string): {
  events: EventSourceMessage[];
  rest: string;
} {
  const events: EventSourceMessage[] = [];
  // A trailing lone '\r' can be half of a CRLF split across chunks; since it cannot complete an
  // event separator by itself it safely stays in `rest` until the next chunk arrives.
  const parts = buffer.replace(/\r\n/g, "\n").split("\n\n");
  const rest = parts.pop() ?? "";

  for (const part of parts) {
    let id = "";
    let event = "message";
    const dataLines: string[] = [];

    for (const line of part.split("\n")) {
      if (!line || line.startsWith(":")) {
        continue;
      }
      const colon = line.indexOf(":");
      const field = colon === -1 ? line : line.slice(0, colon);
      let value = colon === -1 ? "" : line.slice(colon + 1);
      if (value.startsWith(" ")) {
        value = value.slice(1);
      }

      if (field === "event") {
        event = value;
      } else if (field === "data") {
        dataLines.push(value);
      } else if (field === "id") {
        id = value;
      }
      // 'retry' is not used by this server.
    }

    if (dataLines.length > 0) {
      events.push({ id, event, data: dataLines.join("\n") });
    }
  }

  return { events, rest };
}

/**
 * Opens `input` as an SSE stream and dispatches parsed events to the callbacks. Resolves when the
 * stream closes normally; rejects on failure (after `onerror` runs).
 */
export async function fetchEventSource(
  input: string,
  {
    onopen,
    onmessage,
    onclose,
    onerror,
    fetch: fetchImpl,
    ...requestInit
  }: FetchEventSourceOptions,
): Promise<void> {
  const request = fetchImpl ?? (expoFetch as unknown as FetchLike);

  try {
    const response = await request(input, requestInit);
    if (!response.ok) {
      throw new Error(
        `SSE request failed: ${response.status} ${await response.text()}`,
      );
    }
    await onopen?.(response);
    if (!response.body) {
      throw new Error("SSE request failed: empty response body");
    }

    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let buffer = "";

    for (;;) {
      const { done, value } = await reader.read();
      if (done) {
        break;
      }

      buffer += decoder.decode(value, { stream: true });
      const drained = drainSseBuffer(buffer);
      buffer = drained.rest;
      for (const ev of drained.events) {
        onmessage?.(ev);
      }
    }

    // Flush the decoder and any trailing event not terminated by a blank line.
    buffer += decoder.decode();
    for (const ev of drainSseBuffer(buffer + "\n\n").events) {
      onmessage?.(ev);
    }
    onclose?.();
  } catch (err) {
    onerror?.(err);
    throw err;
  }
}
