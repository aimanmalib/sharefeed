import { describe, expect, it } from "vitest";
import { dateText, duration, fixed, multiplierText, tpl } from "../src/format.ts";

const units = { d: "{n} d", h: "{n} h", m: "{n} min", s: "{n} s" };

describe("format", () => {
  it("fixed rounds down and groups thousands", () => {
    expect(fixed(68576000000n, 8)).toBe("685.76");
    expect(fixed(8572999999n, 8)).toBe("85.72");
    expect(fixed(123456789012345n, 8)).toBe("1,234,567.89");
    expect(fixed(5n, 8)).toBe("0.00");
    expect(fixed(-150n, 2)).toBe("-1.50");
    expect(fixed(7n, 0, 2)).toBe("7.00");
  });
  it("multiplierText: whole WAD plain, fractional to 6 places", () => {
    expect(multiplierText(8n * 10n ** 18n)).toBe("8");
    expect(multiplierText(1000537939576369481n)).toBe("1.000537");
    expect(multiplierText(1558821201905386994n)).toBe("1.558821");
  });
  it("tpl fills known names and leaves unknown ones visible", () => {
    expect(tpl("{a} and {b}", { a: 1 })).toBe("1 and {b}");
  });
  it("duration shows the two largest units", () => {
    expect(duration(25595, units)).toBe("7 h 6 min");
    expect(duration(172800, units)).toBe("2 d");
    expect(duration(90061, units)).toBe("1 d 1 h");
    expect(duration(0, units)).toBe("0 s");
    expect(duration(-5, units)).toBe("0 s");
  });
  it("dateText is UTC", () => {
    expect(dateText(1795150800, "en")).toMatch(/2026/);
    expect(dateText(1795150800, "en", true)).toMatch(/05:00/);
  });
});
