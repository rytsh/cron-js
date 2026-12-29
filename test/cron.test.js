import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "node:test";

const wasmUrl = new URL("../wasm/module.wasm", import.meta.url);
const time = new Date("2024-01-01T00:00:00Z");

// Each entry point needs its own copy of the module state in cron.js,
// select it with ENTRY=node or ENTRY=browser.
const entry = process.env.ENTRY ?? "node";

if (entry === "browser") {
  globalThis.fetch = async () => new Response(await readFile(wasmUrl));
}

const { init, Cron } = await import(
  entry === "browser" ? "../dist/browser.js" : "../dist/index.js"
);
await init();

test(`${entry}: next and prev`, () => {
  const cron = new Cron("0 7 * * 1-5");
  assert.equal(cron.next(time).toISOString(), "2024-01-01T07:00:00.000Z");
  assert.equal(cron.prev(time).toISOString(), "2023-12-29T07:00:00.000Z");
});

test(`${entry}: nextN and prevN`, () => {
  const cron = new Cron(["0 7 * * *", "0 9 * * *"]);
  assert.deepEqual(
    cron.nextN(3, time).map((t) => t.toISOString()),
    ["2024-01-01T07:00:00.000Z", "2024-01-01T09:00:00.000Z", "2024-01-02T07:00:00.000Z"]
  );
  assert.deepEqual(
    cron.prevN(2, time).map((t) => t.toISOString()),
    ["2023-12-31T09:00:00.000Z", "2023-12-31T07:00:00.000Z"]
  );
});

test(`${entry}: invalid spec throws`, () => {
  assert.throws(() => new Cron("bad"), /Invalid cron spec: bad/);
  assert.throws(() => new Cron("x".repeat(10000)), /Invalid cron spec/);
});

test(`${entry}: named time zones`, () => {
  const newYork = new Cron("TZ=America/New_York 0 7 * * *");
  assert.equal(newYork.next(time).toISOString(), "2024-01-01T12:00:00.000Z");
  assert.equal(newYork.next(new Date("2024-07-01T00:00:00Z")).toISOString(), "2024-07-01T11:00:00.000Z");
  assert.equal(newYork.prev(time).toISOString(), "2023-12-31T12:00:00.000Z");

  const istanbul = new Cron("CRON_TZ=Europe/Istanbul 0 7 * * *");
  assert.equal(istanbul.next(time).toISOString(), "2024-01-01T04:00:00.000Z");

  assert.throws(() => new Cron("TZ=No/Where 0 7 * * *"), /Invalid cron spec/);
});

test(`${entry}: many instances keep working`, () => {
  const first = new Cron("*/5 * * * *");
  for (let i = 0; i < 20000; i++) {
    const cron = new Cron("0 7 * * *");
    assert.equal(cron.nextN(3, time)[0].toISOString(), "2024-01-01T07:00:00.000Z");
    assert.equal(first.next(time).toISOString(), "2024-01-01T00:05:00.000Z");
  }
});
