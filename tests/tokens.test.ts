import test from "node:test";
import assert from "node:assert/strict";
import { estimateTokens, remoteCounter, withFallback } from "../src/tokens.ts";

test("empty text costs nothing", () => {
  assert.equal(estimateTokens("   \n "), 0);
});

test("longer text costs more", () => {
  const short = estimateTokens("hello world");
  const long = estimateTokens("hello world ".repeat(40));
  assert.ok(long > short);
});

test("remote counter posts the text and rounds the reply", async () => {
  const calls: string[] = [];
  const fake = async (input: string, init: { body: string }) => {
    calls.push(`${input} ${init.body}`);
    return { ok: true, status: 200, json: async () => ({ tokens: 41.6 }) };
  };
  const counter = remoteCounter("http://127.0.0.1:9/tokens", fake as never);
  assert.equal(await counter("abc"), 42);
  assert.match(calls[0], /127\.0\.0\.1:9\/tokens/);
  assert.match(calls[0], /"text":"abc"/);
});

test("remote failures fall back to the estimator", async () => {
  const failing = async () => {
    throw new Error("offline");
  };
  const counter = withFallback(remoteCounter("http://127.0.0.1:9/tokens", failing as never));
  assert.equal(await counter("hello world"), estimateTokens("hello world"));
});
