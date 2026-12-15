import { homebaseLiveSchema, type HomebaseLive } from "@beside/domain/api";

/** Our server emits one UTF-8 JSON data line per SSE event. Keep partial lines as
 * bytes: a name (and even a CRLF) may be split across network packets. */
export async function consumeIslandStream(
  body: ReadableStream<Uint8Array>,
  receive: (value: HomebaseLive) => Promise<void>,
  touch: () => void,
) {
  const reader = body.getReader();
  let parts: Uint8Array[] = [],
    length = 0;
  let data: string | undefined;
  const decoder = new TextDecoder();
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) return;
      touch();
      let from = 0;
      while (from < value.length) {
        const newline = value.indexOf(10, from);
        const part = value.subarray(
          from,
          newline === -1 ? value.length : newline,
        );
        length += part.length;
        if (length > 4_194_304) throw new Error("Island event too large.");
        parts.push(part);
        if (newline === -1) break;
        const bytes = new Uint8Array(length);
        let offset = 0;
        for (const piece of parts) {
          bytes.set(piece, offset);
          offset += piece.length;
        }
        const line = decoder.decode(bytes).replace(/\r$/, "");
        parts = [];
        length = 0;
        if (line.startsWith("data:")) data = line.slice(5);
        else if (!line && data !== undefined) {
          const event = homebaseLiveSchema.parse(JSON.parse(data));
          data = undefined;
          await receive(event);
          touch();
        }
        from = newline + 1;
      }
    }
  } finally {
    await reader.cancel().catch(() => undefined);
    reader.releaseLock();
  }
}
