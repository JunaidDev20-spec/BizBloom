import { describe, it, expect } from "vitest";
import request from "supertest";
import app from "../app.js";

describe("concurrency harness self-test", () => {
  it("releases all requests via barrier", async () => {
    const n = 5;
    let release!: () => void;
    const barrier = new Promise<void>((resolve) => { release = resolve; });
    const starts: number[] = [];
    const tasks = Array.from({ length: n }, async (_, i) => {
      const p = barrier.then(() => { starts.push(Date.now()); });
      release();
      await p;
      return i;
    });
    const results = await Promise.all(tasks);
    expect(results).toHaveLength(n);
    expect(starts).toHaveLength(n);
  });

  it("collects simultaneous HTTP responses", async () => {
    const n = 4;
    const barrier = { release: null as (() => void) | null };
    const gate = new Promise<void>((resolve) => { barrier.release = resolve; });
    const tasks = Array.from({ length: n }, async () => {
      await gate;
      return request(app).get("/health");
    });
    barrier.release!();
    const res = await Promise.all(tasks);
    expect(res).toHaveLength(n);
    res.forEach((r) => expect(r.status).toBe(200));
  });
});
