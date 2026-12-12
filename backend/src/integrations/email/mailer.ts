import { readFile } from "node:fs/promises";
import nodemailer, { type Transporter } from "nodemailer";
import { env, isProduction } from "../../config/env.js";
import { logger } from "../../config/logger.js";

const TEMPLATES_DIR = new URL("../../templates/emails/", import.meta.url);

let transporter: Transporter | null = null;

export const smtpConfigured = Boolean(env.SMTP_HOST);

function getTransporter(): Transporter {
  transporter ??= nodemailer.createTransport({
    host: env.SMTP_HOST,
    port: env.SMTP_PORT,
    secure: env.SMTP_PORT === 465,
    auth: env.SMTP_USER ? { user: env.SMTP_USER, pass: env.SMTP_PASS } : undefined,
  });
  return transporter;
}

const escapeHtml = (s: string) =>
  s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

async function renderTemplate(name: string, vars: Record<string, string>): Promise<string> {
  const html = await readFile(new URL(`${name}.html`, TEMPLATES_DIR), "utf8");
  return html.replace(/\{\{(\w+)\}\}/g, (_, key: string) => escapeHtml(vars[key] ?? ""));
}

interface Mail {
  to: string;
  subject: string;
  template: string;
  vars: Record<string, string>;
  text: string;
  /** Linkul din email, afișat în consolă doar în dezvoltare, când nu e SMTP. */
  devLink?: string;
}

async function send({ to, subject, template, vars, text, devLink }: Mail): Promise<void> {
  if (!smtpConfigured) {
    // În producție env.ts cere SMTP, deci aici ajungem doar în dezvoltare.
    if (!isProduction) logger.warn({ to, subject, link: devLink }, "SMTP neconfigurat: emailul nu a plecat");
    return;
  }
  const html = await renderTemplate(template, vars);
  await getTransporter().sendMail({ from: env.MAIL_FROM, to, subject, html, text });
}

/**
 * Trimite fără să aștepte (răspunsul API nu depinde de serverul de email și durează la fel
 * indiferent dacă emailul există). Erorile ajung doar în log.
 */
export function sendInBackground(task: Promise<void>, what: string): void {
  task.catch((err: unknown) => logger.error({ err: (err as Error)?.message, what }, "Emailul nu a putut fi trimis"));
}

export function sendVerificationEmail(to: string, name: string, link: string): Promise<void> {
  return send({
    to,
    subject: "Confirmă adresa de email pentru BrandScope",
    template: "verify-email",
    vars: { name, link },
    text: `Bun venit în BrandScope, ${name}! Confirmă emailul: ${link} (valabil 24 de ore).`,
    devLink: link,
  });
}

export function sendPasswordResetEmail(to: string, link: string, validMinutes: number): Promise<void> {
  return send({
    to,
    subject: "Resetează parola BrandScope",
    template: "reset-password",
    vars: { link, minutes: String(validMinutes) },
    text:
      `Ai cerut resetarea parolei BrandScope. Alege o parolă nouă aici: ${link} ` +
      `(valabil ${validMinutes} de minute, o singură dată). Dacă nu ai cerut tu, ignoră mesajul; parola rămâne aceeași.`,
    devLink: link,
  });
}

export function sendPasswordChangedEmail(to: string, forgotLink: string): Promise<void> {
  return send({
    to,
    subject: "Parola BrandScope a fost schimbată",
    template: "password-changed",
    vars: { forgotLink },
    text:
      "Parola contului tău BrandScope a fost schimbată și toate sesiunile vechi au fost închise. " +
      `Nu ai fost tu? Resetează parola imediat: ${forgotLink}`,
  });
}

export function sendAccountExistsEmail(to: string, loginLink: string, forgotLink: string): Promise<void> {
  return send({
    to,
    subject: "Ai deja un cont BrandScope",
    template: "account-exists",
    vars: { loginLink, forgotLink },
    text:
      `Cineva (probabil tu) a încercat să facă un cont nou cu această adresă, dar ai deja unul. ` +
      `Intră în cont: ${loginLink}. Ai uitat parola? ${forgotLink}`,
  });
}

export interface CampaignInvitationMail {
  creatorName: string;
  brandName: string;
  title: string;
  product: string;
  /** Deja formatate pentru afișare („1.500 lei”, „22.12.2026, 23:59”). */
  fee: string;
  deadline: string;
  expiresAt: string;
  link: string;
}

export function sendCampaignInvitationEmail(to: string, mail: CampaignInvitationMail): Promise<void> {
  return send({
    to,
    subject: `${mail.brandName} te invită în campania „${mail.title}”`,
    template: "campaign-invitation",
    vars: { ...mail },
    text:
      `Salut, ${mail.creatorName}! ${mail.brandName} te invită în campania „${mail.title}” (${mail.product}). ` +
      `Onorariu: ${mail.fee}. Termen pentru clipuri: ${mail.deadline}. Răspunde până la ${mail.expiresAt}: ${mail.link}`,
    devLink: mail.link,
  });
}

export interface CampaignUpdateMail {
  /** Titlul mare din email, ex. „Iulia SCS a acceptat invitația”. */
  heading: string;
  /** Un paragraf cu ce s-a întâmplat. */
  message: string;
  link: string;
  linkLabel: string;
}

/** Notificări scurte despre o campanie: răspuns la invitație, invitație retrasă, campanie anulată. */
export function sendCampaignUpdateEmail(to: string, mail: CampaignUpdateMail): Promise<void> {
  return send({
    to,
    subject: mail.heading,
    template: "campaign-update",
    vars: { ...mail },
    text: `${mail.heading}. ${mail.message} ${mail.linkLabel}: ${mail.link}`,
    devLink: mail.link,
  });
}
