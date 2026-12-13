import { readdirSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { renderEmailHtml } from "../../src/integrations/email/mailer.js";

const dir = new URL("../../src/templates/emails/", import.meta.url);
const templates = readdirSync(dir).filter((f) => f.endsWith(".html") && !f.startsWith("_")).map((f) => f.replace(".html", ""));

describe("șabloanele de email", () => {
  it("avem câte un șablon pentru fiecare tip de email", () => {
    expect(templates).toEqual(
      expect.arrayContaining([
        "verify-email", "reset-password", "password-changed", "account-exists", "account-activation",
        "campaign-invitation", "campaign-accepted", "campaign-declined", "campaign-withdrawn", "campaign-cancelled", "campaign-update",
      ]),
    );
  });

  it.each(templates)("%s: intră în cadrul comun, în paleta BrandScope, fără locuri nefolosite", async (template) => {
    const html = await renderEmailHtml(template, { name: "Ana", link: "https://x.ro/a?b=1&c=2", heading: "Titlu" }, { title: "Subiect", preheader: "Previzualizare" });
    expect(html).not.toMatch(/\{\{/);
    expect(html).toContain("<title>Subiect</title>");
    expect(html).toContain("Previzualizare");
    expect(html).toContain("#74ff41"); // accentul site-ului
    expect(html).toContain("BrandScope");
  });

  it("variabilele sunt escapate (nu se poate injecta HTML)", async () => {
    const html = await renderEmailHtml("verify-email", { name: "<script>alert(1)</script>", link: "https://x.ro" }, { title: "t", preheader: "p" });
    expect(html).not.toContain("<script>alert(1)</script>");
    expect(html).toContain("&lt;script&gt;");
  });
});
