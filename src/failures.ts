import { BookingApiError, CrenoConflictError, CrenoPlanLimitError, CrenoRateLimitError, CrenoTenantSuspendedError } from "./api.js";

// Turnstile codes that mean the setup is wrong, so every visitor is blocked:
// a bad, unknown or disabled site key, or a domain that is not allowed. The
// other codes are about one visitor (a slow challenge, a wrong clock).
// https://developers.cloudflare.com/turnstile/troubleshooting/client-side-errors/error-codes/
const SETUP_CODES = new Set(["110100", "110110", "110200", "400020", "400021", "400070"]);

export function isBotCheckSetupError(code: unknown): boolean {
  return SETUP_CODES.has(String(code));
}

// The code to report for a failed API call, or null when nothing is broken: a
// slot somebody else took, a business that is suspended or over its plan (the
// API already raises that one), a burst of clicks, or a lost connection.
export function reportableCode(err: unknown): string | null {
  if (!(err instanceof BookingApiError)) return null;
  if (
    err instanceof CrenoConflictError ||
    err instanceof CrenoTenantSuspendedError ||
    err instanceof CrenoPlanLimitError ||
    err instanceof CrenoRateLimitError
  )
    return null;
  return String(err.status);
}
