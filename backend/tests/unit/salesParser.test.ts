import { describe, expect, it } from "vitest";
import { parseSalesText } from "../../src/modules/sales-data/pdfParser.service.js";

describe("parserul de vânzări", () => {
  it("citește intervale, ore întregi, sume cu mii și coduri", () => {
    const r = parseSalesText([
      "Cartofiseria — raport zilnic", "Data: 10.07.2026",
      "19:00-20:00 | Cartofi mari | 14 | 1.350,50 | beach20",
      "23:30-00:30 | Cartofi mici | 2 | 30 | -",
      "Total: 16",
    ].join("\n"));
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.date).toBe("10.07.2026");
    expect(r.entries[0]).toMatchObject({ product: "Cartofi mari", quantity: 14, amount: 135050, discountCode: "BEACH20" });
    expect(r.entries[0]!.from.toISOString()).toBe("2026-07-10T16:00:00.000Z"); // 19:00 la București (vară)
    expect(r.entries[1]!.discountCode).toBeNull();
    expect(r.entries[1]!.to.getTime() - r.entries[1]!.from.getTime()).toBe(3_600_000); // peste miezul nopții
  });

  it("refuză fișierul în loc să ghicească", () => {
    expect(parseSalesText("19:00 | Cartofi | 1 | 10 | -")).toMatchObject({ ok: false, error: expect.stringContaining("data") });
    expect(parseSalesText("31.02.2026\n19:00 | Cartofi | 1 | 10 | -")).toMatchObject({ ok: false, error: expect.stringContaining("nu e validă") });
    expect(parseSalesText("10.07.2026\n19:00 | Cartofi | multe | 10 | -")).toMatchObject({ ok: false, error: expect.stringContaining("Linia 2") });
    expect(parseSalesText("10.07.2026\n25:00 | Cartofi | 1 | 10 | -")).toMatchObject({ ok: false, error: expect.stringContaining("oră invalidă") });
    expect(parseSalesText("10.07.2026\nNimic aici")).toMatchObject({ ok: false });
  });
});
