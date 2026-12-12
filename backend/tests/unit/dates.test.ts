import { describe, expect, it } from "vitest";
import { bucharestAt, bucharestDayStart, bucharestParts, bucharestTime } from "../../src/core/utils/dates.js";

describe("ora României", () => {
  it("19:00 vara = 16:00 UTC, iarna = 17:00 UTC", () => {
    expect(bucharestTime(2026, 7, 10, 19).toISOString()).toBe("2026-07-10T16:00:00.000Z");
    expect(bucharestTime(2026, 12, 12, 19).toISOString()).toBe("2026-12-12T17:00:00.000Z");
  });

  it("zilele cu schimbarea orei", () => {
    // 29 martie 2026: ora 03:00 devine 04:00
    expect(bucharestTime(2026, 3, 29, 12).toISOString()).toBe("2026-03-29T09:00:00.000Z");
    expect(bucharestTime(2026, 3, 28, 12).toISOString()).toBe("2026-03-28T10:00:00.000Z");
  });

  it("începutul zilei și ora relativă la azi", () => {
    const ref = new Date("2026-12-12T08:30:00Z"); // 10:30 în București
    expect(bucharestDayStart(ref).toISOString()).toBe("2026-12-11T22:00:00.000Z");
    expect(bucharestAt(ref, -1, 19).toISOString()).toBe("2026-12-11T17:00:00.000Z");
    expect(bucharestParts(bucharestAt(ref, -1, 19))).toMatchObject({ day: 11, hour: 19, minute: 0 });
    // Trecerea peste lună
    expect(bucharestAt(new Date("2026-12-01T10:00:00Z"), -1, 0).toISOString()).toBe("2026-11-29T22:00:00.000Z");
  });
});
