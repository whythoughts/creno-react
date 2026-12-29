import { afterEach, describe, expect, it, vi } from "vitest";
import {
  BookingApiError,
  createApiClient,
  CrenoConflictError,
  CrenoPlanLimitError,
  CrenoRateLimitError,
  CrenoTenantSuspendedError,
  CrenoValidationError,
} from "../src/api.js";
import { isBotCheckSetupError, reportableCode } from "../src/failures.js";

afterEach(() => vi.unstubAllGlobals());

describe("failure reports", () => {
  it("tells a wrong setup from one doubtful visitor", () => {
    expect(isBotCheckSetupError("110200")).toBe(true);
    expect(isBotCheckSetupError(110200)).toBe(true);
    expect(isBotCheckSetupError("110600")).toBe(false);
    expect(isBotCheckSetupError("300030")).toBe(false);
  });

  it("reports what is broken and stays quiet about what is not", () => {
    expect(reportableCode(new BookingApiError("x", 500))).toBe("500");
    expect(reportableCode(new CrenoValidationError("x", 400))).toBe("400");
    expect(reportableCode(new CrenoConflictError("x", 409))).toBeNull();
    expect(reportableCode(new CrenoTenantSuspendedError("x", 403))).toBeNull();
    expect(reportableCode(new CrenoPlanLimitError("x", 402, null))).toBeNull();
    expect(reportableCode(new CrenoRateLimitError("x", 429))).toBeNull();
    expect(reportableCode(new TypeError("Failed to fetch"))).toBeNull();
  });

  it("sends only a kind and a code, and never throws", async () => {
    const fetchMock = vi.fn(async (_url: string, _init: RequestInit) => {
      throw new TypeError("offline");
    });
    vi.stubGlobal("fetch", fetchMock);
    await createApiClient("https://api.test", "pk").reportFailure("bot_check", "110200");
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe("https://api.test/v1/public/widget-failures");
    expect(JSON.parse(init.body as string)).toEqual({ kind: "bot_check", code: "110200" });
  });
});
