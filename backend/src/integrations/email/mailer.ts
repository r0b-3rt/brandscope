import { readFile } from "node:fs/promises";
import nodemailer, { type Transporter } from "nodemailer";
import { env } from "../../config/env.js";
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

/** Fără SMTP (P4), linkul apare în consola serverului. */
export async function sendVerificationEmail(to: string, name: string, link: string): Promise<void> {
  if (!smtpConfigured) {
    logger.warn({ to, link }, "SMTP neconfigurat: linkul de verificare e aici");
    return;
  }
  const html = await renderTemplate("verify-email", { name, link });
  await getTransporter().sendMail({
    from: env.MAIL_FROM,
    to,
    subject: "Confirmă adresa de email pentru BrandScope",
    html,
    text: `Bun venit în BrandScope, ${name}! Confirmă emailul: ${link} (valabil 24 de ore).`,
  });
}
