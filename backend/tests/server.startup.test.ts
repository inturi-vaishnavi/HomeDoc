import assert from "node:assert/strict";
import { test } from "node:test";
import { startAfterStorageInitialization } from "../src/startup";

test("starts listening only after storage initialization completes", async () => {
  const events: string[] = [];
  let resolveInitialization: (() => void) | undefined;

  const startup = startAfterStorageInitialization(
    () =>
      new Promise<void>((resolve) => {
        events.push("initialize");
        resolveInitialization = resolve;
      }),
    () => {
      events.push("listen");
    },
    () => {
      events.push("error");
    },
  );

  assert.deepEqual(events, ["initialize"]);
  assert.ok(resolveInitialization);
  resolveInitialization();

  assert.equal(await startup, true);
  assert.deepEqual(events, ["initialize", "listen"]);
});

test("does not listen and reports initialization failure", async () => {
  const initializationFailure = new Error("storage initialization failed");
  let listenCalled = false;
  let reportedError: unknown;

  const started = await startAfterStorageInitialization(
    async () => {
      throw initializationFailure;
    },
    () => {
      listenCalled = true;
    },
    (error) => {
      reportedError = error;
    },
  );

  assert.equal(started, false);
  assert.equal(listenCalled, false);
  assert.equal(reportedError, initializationFailure);
});
