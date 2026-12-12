import { TIMEZONE } from "../../config/constants.js";

const partsFormatter = new Intl.DateTimeFormat("en-US", {
  timeZone: TIMEZONE,
  hourCycle: "h23",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
});

export interface LocalParts {
  year: number;
  month: number; // 1–12
  day: number;
  hour: number;
  minute: number;
}

/** Componentele unei date, așa cum se văd în București. */
export function bucharestParts(date: Date): LocalParts {
  const p = Object.fromEntries(partsFormatter.formatToParts(date).map((x) => [x.type, x.value]));
  return { year: +p.year!, month: +p.month!, day: +p.day!, hour: +p.hour!, minute: +p.minute! };
}

/** Diferența București − UTC în minute la momentul dat (120 iarna, 180 vara). */
function offsetMinutes(date: Date): number {
  const p = bucharestParts(date);
  const asUtc = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute);
  return Math.round((asUtc - Math.floor(date.getTime() / 60_000) * 60_000) / 60_000);
}

/** Momentul (UTC) corespunzător orei locale din București. Ex: 19:00 în ziua dată. */
export function bucharestTime(year: number, month: number, day: number, hour = 0, minute = 0): Date {
  const guess = Date.UTC(year, month - 1, day, hour, minute);
  let result = guess - offsetMinutes(new Date(guess)) * 60_000;
  // A doua trecere corectează zilele în care se schimbă ora.
  result = guess - offsetMinutes(new Date(result)) * 60_000;
  return new Date(result);
}

/** Miezul nopții (București) pentru ziua lui `date`, mutat cu `dayOffset` zile. */
export function bucharestDayStart(date: Date, dayOffset = 0): Date {
  const p = bucharestParts(date);
  const base = new Date(Date.UTC(p.year, p.month - 1, p.day + dayOffset));
  return bucharestTime(base.getUTCFullYear(), base.getUTCMonth() + 1, base.getUTCDate());
}

/** Ora locală dată (ex: 19:00) în ziua de azi ± `dayOffset` zile, în București. */
export function bucharestAt(reference: Date, dayOffset: number, hour: number, minute = 0): Date {
  const day = bucharestParts(bucharestDayStart(reference, dayOffset));
  return bucharestTime(day.year, day.month, day.day, hour, minute);
}

export const addMinutes = (d: Date, minutes: number) => new Date(d.getTime() + minutes * 60_000);
export const addHours = (d: Date, hours: number) => addMinutes(d, hours * 60);
export const addDays = (d: Date, days: number) => addMinutes(d, days * 1440);
