import { describe, expect, it, vi } from "vitest";
import {
  createApiClient,
  BookingApiError,
  CrenoAuthenticationError,
  CrenoForbiddenError,
  CrenoNotFoundError,
  CrenoValidationError,
  CrenoConflictError,
  CrenoPlanLimitError,
  CrenoRateLimitError,
  CrenoTenantSuspendedError,
} from "../src/api.js";

function jsonResponse(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
}

describe("createApiClient", () => {
  it("sends the API key and client-library headers", async () => {
    const fetchMock = vi.fn(async (_url: string, init: RequestInit) => {
      const headers = init.headers as Record<string, string>;
      expect(headers["X-API-Key"]).toBe("pk_live_test");
      expect(headers["X-Client-Library"]).toBe("react");
      return jsonResponse(200, []);
    });
    vi.stubGlobal("fetch", fetchMock);
    await createApiClient("https://api.test", "pk_live_test").fetchServiceTypes();
    expect(fetchMock).toHaveBeenCalledTimes(1);
    vi.unstubAllGlobals();
  });

  it.each([
    [401, CrenoAuthenticationError],
    [403, CrenoForbiddenError],
    [404, CrenoNotFoundError],
    [400, CrenoValidationError],
    [409, CrenoConflictError],
    [429, CrenoRateLimitError],
    [500, BookingApiError],
  ])("maps %i responses to the right exception class", async (status, ExpectedError) => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => jsonResponse(status, { error: "nope" })),
    );
    await expect(createApiClient("https://api.test", "pk_live_test").fetchServiceTypes()).rejects.toBeInstanceOf(
      ExpectedError,
    );
    vi.unstubAllGlobals();
  });

  it("carries limitType and plan on a plan-limit error", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => jsonResponse(402, { error: "limit reached", limitType: "bookingsPerMonth", plan: "starter" })),
    );
    try {
      await createApiClient("https://api.test", "pk_live_test").fetchServiceTypes();
      expect.unreachable();
    } catch (err) {
      expect(err).toBeInstanceOf(CrenoPlanLimitError);
      expect((err as CrenoPlanLimitError).limitType).toBe("bookingsPerMonth");
      expect((err as CrenoPlanLimitError).plan).toBe("starter");
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it("maps createBooking failures to the same taxonomy", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => jsonResponse(409, { error: "slot taken" })),
    );
    await expect(
      createApiClient("https://api.test", "pk_live_test").createBooking({
        startAt: "2026-08-03T13:00:00.000Z",
        customerName: "Jane Doe",
        customerEmail: "jane@example.com",
      }),
    ).rejects.toBeInstanceOf(CrenoConflictError);
    vi.unstubAllGlobals();
  });
});

// Suspension answers 403, the same code an origin the tenant has not allowed
// gets. They mean opposite things to whoever is reading the widget: one is an
// installation mistake the business can fix, the other is the business being
// switched off, which the customer cannot fix and should not be told to retry.
// The body's `code` is what separates them.
describe("suspended tenants", () => {
  function stub(status: number, body: unknown) {
    vi.stubGlobal("fetch", vi.fn(async () => jsonResponse(status, body)));
    return createApiClient("https://api.test", "pk_test");
  }

  it("maps a 403 carrying code tenant_suspended to its own class", async () => {
    const api = stub(403, { error: "This business is not currently accepting bookings.", code: "tenant_suspended" });
    await expect(api.fetchServiceTypes()).rejects.toBeInstanceOf(CrenoTenantSuspendedError);
  });

  it("still catches as CrenoForbiddenError, so existing handlers keep working", async () => {
    const api = stub(403, { error: "nope", code: "tenant_suspended" });
    await expect(api.fetchServiceTypes()).rejects.toBeInstanceOf(CrenoForbiddenError);
  });

  it("leaves a plain origin 403 as CrenoForbiddenError and nothing narrower", async () => {
    const api = stub(403, { error: "Origin not allowed for this tenant", code: "origin_not_allowed" });
    await expect(api.fetchServiceTypes()).rejects.not.toBeInstanceOf(CrenoTenantSuspendedError);
    await expect(api.fetchServiceTypes()).rejects.toBeInstanceOf(CrenoForbiddenError);
  });

  it("does not guess from the message when the code is absent", async () => {
    // An older API, or a proxy that ate the body. Falling back to the broader
    // class is right; sniffing the prose for the word "suspended" is not.
    const api = stub(403, { error: "This business is suspended." });
    await expect(api.fetchServiceTypes()).rejects.not.toBeInstanceOf(CrenoTenantSuspendedError);
  });

  it("applies on the booking POST too, not only the GETs", async () => {
    const api = stub(403, { error: "nope", code: "tenant_suspended" });
    await expect(
      api.createBooking({ startAt: "2026-01-01T09:00:00Z", customerName: "A", customerEmail: "a@test.local" }),
    ).rejects.toBeInstanceOf(CrenoTenantSuspendedError);
  });
});
