import assert from "node:assert/strict";
import { it } from "node:test";
import { consumeIslandStream } from "./island-stream.ts";

it("handles split UTF-8 and CRLF, ignores keepalives and drops incomplete frames", async () => {
  const snapshot = {
    joinCursor: "1",
    gardenRevision: "0",
    membersVersion: "a".repeat(32),
    members: [{ id: "visitor", name: "Lía" }],
    joinedUserIds: [],
  };
  const bytes = new TextEncoder().encode(
    ": keepalive\r\n\r\ndata: " +
      JSON.stringify(snapshot) +
      "\r\n\r\ndata: partial",
  );
  const body = new ReadableStream<Uint8Array>({
    start(c) {
      for (const byte of bytes) c.enqueue(Uint8Array.of(byte));
      c.close();
    },
  });
  const received: unknown[] = [];
  await consumeIslandStream(
    body,
    async (e) => {
      received.push(e);
    },
    () => {},
  );
  assert.deepEqual(received, [snapshot]);
});

it("cancels an open connection when a malformed frame is received", async () => {
  let cancelled = false;
  const body = new ReadableStream<Uint8Array>({
    start(c) {
      c.enqueue(new TextEncoder().encode("data: {}\n\n"));
    },
    cancel() {
      cancelled = true;
    },
  });
  await assert.rejects(
    consumeIslandStream(
      body,
      async () => {},
      () => {},
    ),
  );
  assert.equal(cancelled, true);
});
