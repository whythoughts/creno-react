import { DateTime } from "luxon";
import { afterEach, describe, expect, it, vi } from "vitest";
import { buildMonthGrid, currentMonth } from "../src/calendar-utils.js";

afterEach(() => vi.useRealTimers());

const VISITORS = ["America/Vancouver", "America/Toronto", "America/Halifax", "UTC", "Europe/Paris", "Asia/Tokyo"];
const BUSINESSES = ["America/Vancouver", "America/Toronto", "America/St_Johns", "Asia/Tokyo"];

describe.each(BUSINESSES)("a business in %s", (business) => {
  it.each(VISITORS)("offers its own today to a visitor in %s", (visitor) => {
    vi.useFakeTimers({ now: new Date("2026-12-15T17:00:00Z") });
    const today = DateTime.now().setZone(business).toISODate();
    const days = buildMonthGrid(currentMonth(visitor), business);

    expect(days.filter((d) => d.isToday).map((d) => d.iso)).toEqual([today]);
    expect(days.filter((d) => d.isPast).every((d) => d.iso < today!)).toBe(true);
    expect(days.find((d) => d.iso === today)!.isPast).toBe(false);
  });
});

it("knows which month the business is in at the turn of the year", () => {
  vi.useFakeTimers({ now: new Date("2027-01-01T02:00:00Z") });
  expect(currentMonth("America/Toronto").toISODate()).toBe("2026-12-01");
  expect(currentMonth("Asia/Tokyo").toISODate()).toBe("2027-01-01");
});
