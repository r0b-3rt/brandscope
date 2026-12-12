import { readFile } from "node:fs/promises";
import nodemailer, { type Transporter } from "nodemailer";
import { env, isProduction } from "../../config/env.js";
import { logger } from "../../config/logger.js";

const TEMPLATES_DIR = new URL("../../templates/emails/", import.meta.url);

let transporter: Transporter | null = null;

/** API-ul Gmail pe HTTPS are prioritate față de SMTP (unele găzduiri blochează porturile SMTP). */
const gmailApiConfigured = () => Boolean(env.GMAIL_CLIENT_ID && env.GMAIL_CLIENT_SECRET && env.GMAIL_REFRESH_TOKEN);
export const smtpConfigured = gmailApiConfigured() || Boolean(env.SMTP_HOST);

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
  if (!gmailApiConfigured() && !env.SMTP_HOST) {
    // În producție env.ts cere SMTP, deci aici ajungem doar în dezvoltare.
    if (!isProduction) logger.warn({ to, subject, link: devLink }, "SMTP neconfigurat: emailul nu a plecat");
    return;
  }
  const html = await renderTemplate(template, vars);
  const message = { from: env.MAIL_FROM, to, subject, html, text };
  if (gmailApiConfigured()) await sendWithGmailApi(message);
  else await getTransporter().sendMail(message);
}

// ---------- API-ul Gmail (HTTPS) ----------

let gmailToken: { value: string; expiresAt: number } | null = null;

/** Pentru teste: uită tokenul Gmail păstrat în memorie. */
export function resetGmailToken() {
  gmailToken = null;
}

/** Token de acces din refresh token (valabil ~1 oră; îl refolosim până aproape de expirare). */
async function gmailAccessToken(): Promise<string> {
  if (gmailToken && gmailToken.expiresAt > Date.now() + 60_000) return gmailToken.value;
  const res = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      client_id: env.GMAIL_CLIENT_ID!,
      client_secret: env.GMAIL_CLIENT_SECRET!,
      refresh_token: env.GMAIL_REFRESH_TOKEN!,
      grant_type: "refresh_token",
    }),
    signal: AbortSignal.timeout(15_000),
  });
  const body = (await res.json().catch(() => ({}))) as { access_token?: string; expires_in?: number; error?: string };
  if (!res.ok || !body.access_token) throw new Error(`Gmail: tokenul nu a putut fi reînnoit (${body.error ?? res.status})`);
  gmailToken = { value: body.access_token, expiresAt: Date.now() + (body.expires_in ?? 3600) * 1000 };
  return gmailToken.value;
}

/** Construiește mesajul cu nodemailer (fără să-l trimită) și îl trimite prin gmail.googleapis.com. */
async function sendWithGmailApi(message: { from: string; to: string; subject: string; html: string; text: string }) {
  const composer = nodemailer.createTransport({ streamTransport: true, buffer: true, newline: "unix" });
  const built = await composer.sendMail(message);
  const raw = Buffer.from(built.message as Buffer).toString("base64url");
  const res = await fetch("https://gmail.googleapis.com/gmail/v1/users/me/messages/send", {
    method: "POST",
    headers: { authorization: `Bearer ${await gmailAccessToken()}`, "content-type": "application/json" },
    body: JSON.stringify({ raw }),
    signal: AbortSignal.timeout(20_000),
  });
  if (!res.ok) {
    const detail = (await res.json().catch(() => ({}))) as { error?: { message?: string } };
    if (res.status === 401) gmailToken = null;
    throw new Error(`Gmail: emailul nu a plecat (${res.status} ${detail.error?.message ?? ""})`.trim());
  }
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

export interface AccountActivationMail {
  organization: string;
  /** Ce fel de cont, ex. „festival”, „coleg la festival”, „admin BrandScope”. */
  kind: string;
  link: string;
  days: number;
}

/** Cont creat de echipa BrandScope (festival, admin): link pentru prima parolă. */
export function sendAccountActivationEmail(to: string, mail: AccountActivationMail): Promise<void> {
  return send({
    to,
    subject: `Activează contul BrandScope pentru ${mail.organization}`,
    template: "account-activation",
    vars: { organization: mail.organization, kind: mail.kind, link: mail.link, days: String(mail.days) },
    text:
      `Echipa BrandScope a creat contul ${mail.organization} (${mail.kind}) pentru adresa ta. ` +
      `Alege-ți parola aici: ${mail.link} (valabil ${mail.days} zile, o singură dată).`,
    devLink: mail.link,
  });
}
