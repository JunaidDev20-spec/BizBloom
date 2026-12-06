import { describe, it, expect, vi, afterEach } from "vitest";
import { api, setToken } from "./api.ts";

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  localStorage.clear();
});

describe("api client", () => {
  it("retries GET network failures and then succeeds", async () => {
    const fetchMock = vi.fn()
      .mockRejectedValueOnce(new TypeError("network down"))
      .mockResolvedValueOnce(new Response(JSON.stringify({ data: { ok: true } }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      }));
    vi.stubGlobal("fetch", fetchMock);

    const result = await api.get<{ ok: boolean }>("/retry");

    expect(result).toEqual({ ok: true });
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("does not retry non-idempotent POST requests", async () => {
    const fetchMock = vi.fn().mockRejectedValue(new TypeError("network down"));
    vi.stubGlobal("fetch", fetchMock);

    await expect(api.post("/create", { name: "x" })).rejects.toThrow("network down");
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("clears the token and emits an unauthorized event on 401", async () => {
    setToken("expired-token");
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify({ error: { message: "Session expired" } }), {
      status: 401,
      headers: { "Content-Type": "application/json" },
    }));
    vi.stubGlobal("fetch", fetchMock);
    const dispatchSpy = vi.spyOn(window, "dispatchEvent");

    await expect(api.get("/protected")).rejects.toThrow("Session expired");

    expect(localStorage.getItem("youthbiz_token")).toBeNull();
    expect(dispatchSpy).toHaveBeenCalled();
    expect(dispatchSpy.mock.calls.some(([event]) => event.type === "youthbiz:unauthorized")).toBe(true);
  });
});