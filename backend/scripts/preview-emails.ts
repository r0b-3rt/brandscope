// Randează toate emailurile cu date de exemplu în storage/tmp/email-previews/, ca să le vezi în browser fără să trimiți nimic.
// Rulare: npm run emails:preview, apoi deschizi storage/tmp/email-previews/index.html.
import { mkdir, writeFile } from "node:fs/promises";
import { renderEmailHtml } from "../src/integrations/email/mailer.js";

const link = "https://brandscope.example/verify-email?token=3f9a7c21d4b84a0f9c7e5b2a1d6e8f40";
const campaign = { heading: "Iulia SCS a acceptat invitația", link: "https://brandscope.example/cont/campanii/6b1d68ce20b897f51af69c08", linkLabel: "Deschide campania" };

export const SAMPLES: { template: string; subject: string; preheader: string; vars: Record<string, string> }[] = [
  { template: "verify-email", subject: "Confirmă adresa de email pentru BrandScope", preheader: "Un click și contul tău e activ.", vars: { name: "Iulia", link } },
  { template: "reset-password", subject: "Resetează parola BrandScope", preheader: "Alege o parolă nouă.", vars: { link, minutes: "60" } },
  { template: "password-changed", subject: "Parola BrandScope a fost schimbată", preheader: "Dacă nu ai fost tu, resetează parola.", vars: { forgotLink: "https://brandscope.example/forgot-password" } },
  { template: "account-exists", subject: "Ai deja un cont BrandScope", preheader: "Intră sau resetează parola.", vars: { loginLink: "https://brandscope.example/login", forgotLink: "https://brandscope.example/forgot-password" } },
  { template: "account-activation", subject: "Activează contul BrandScope pentru Beach, Please!", preheader: "Alege-ți parola.", vars: { organization: "Beach, Please!", kind: "festival", link, days: "7" } },
  {
    template: "campaign-invitation", subject: "Cartofiseria te invită în campania „Weekendul final”", preheader: "1.500 lei pentru „Weekendul final”.",
    vars: { creatorName: "Iulia SCS", brandName: "Cartofiseria", title: "Weekendul final la Cartofiseria", product: "Cartofi prăjiți cu sos de casă", fee: "1.500 lei", deadline: "22.12.2026, 23:59", expiresAt: "16.12.2026, 18:00", link: "https://brandscope.example/cont/campanii" },
  },
  {
    template: "campaign-accepted", subject: campaign.heading, preheader: "Poate începe să urce clipuri.",
    vars: { ...campaign, message: "Iulia SCS a acceptat campania „Weekendul final la Cartofiseria”. Poate începe să urce clipuri." },
  },
  {
    template: "campaign-declined", subject: "Tudor Bass a refuzat invitația", preheader: "Poți invita pe altcineva.",
    vars: { ...campaign, heading: "Tudor Bass a refuzat invitația", message: "Tudor Bass a refuzat campania „Weekendul final la Cartofiseria”. Motiv: Nu am timp. Poți invita pe altcineva." },
  },
  {
    template: "campaign-withdrawn", subject: "Invitația a fost retrasă", preheader: "Brandul a retras invitația.",
    vars: { heading: "Invitația a fost retrasă", message: "Invitația la campania „Weekendul final la Cartofiseria” a fost retrasă de brand. Motiv: Am schimbat planul.", link: "https://brandscope.example/cont/campanii", linkLabel: "Vezi campaniile" },
  },
  {
    template: "campaign-cancelled", subject: "Campanie anulată", preheader: "Campania a fost anulată.",
    vars: { heading: "Campanie anulată", message: "Campania „Weekendul final la Cartofiseria” a fost anulată de brand. Motiv: Buget tăiat.", link: "https://brandscope.example/cont/campanii", linkLabel: "Vezi campaniile" },
  },
  { template: "campaign-update", subject: "Actualizare campanie", preheader: "Ceva nou la campanie.", vars: { ...campaign, heading: "Actualizare campanie", message: "S-a întâmplat ceva nou la campania ta." } },
];

const dir = new URL("../storage/tmp/email-previews/", import.meta.url);
await mkdir(dir, { recursive: true });
for (const s of SAMPLES) await writeFile(new URL(`${s.template}.html`, dir), await renderEmailHtml(s.template, s.vars, { title: s.subject, preheader: s.preheader }));
await writeFile(
  new URL("index.html", dir),
  `<!doctype html><meta charset="utf-8"><title>Emailuri BrandScope</title><body style="font-family:sans-serif;background:#0b0b0c;color:#f5f5f0;padding:24px"><h1>Emailuri BrandScope</h1><ul>${SAMPLES.map((s) => `<li><a style="color:#74ff41" href="${s.template}.html">${s.template}</a> · ${s.subject}</li>`).join("")}</ul>`,
);
console.log(`${SAMPLES.length} emailuri în storage/tmp/email-previews/`);
