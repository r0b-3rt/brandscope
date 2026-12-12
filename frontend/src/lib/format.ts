// Formatări pentru cifrele din dashboard (suma vine în bani, adică subunități de leu).
const TZ = "Europe/Bucharest";

// limba curentă pentru date și numere (o setează LanguageProvider)
let LOCALE = "ro-RO";
export const setFormatLocale = (l: string) => {
    LOCALE = l;
};

export const formatMoney = (minorUnits: number) =>
    new Intl.NumberFormat(LOCALE, { style: "currency", currency: "RON", maximumFractionDigits: 0 }).format(minorUnits / 100);

export const formatNumber = (n: number) => new Intl.NumberFormat(LOCALE).format(n);

export const formatScore = (n: number | null | undefined) => (n == null ? "–" : LOCALE.startsWith("ro") ? n.toFixed(1).replace(".", ",") : n.toFixed(1));

// „2026-12-14”, în ora României (termenele vin în UTC: 21:59Z înseamnă 23:59 în București)
export const dayKey = (d: Date | string) => new Intl.DateTimeFormat("en-CA", { timeZone: TZ }).format(new Date(d));

export const formatDay = (d: Date | string) =>
    new Intl.DateTimeFormat(LOCALE, { timeZone: TZ, day: "numeric", month: "short" }).format(new Date(d));

export const formatDayLong = (d: Date | string) =>
    new Intl.DateTimeFormat(LOCALE, { timeZone: TZ, day: "numeric", month: "short", year: "numeric" }).format(new Date(d));

// câte zile mai sunt până la o dată (negativ = a trecut)
export function daysUntil(d: Date | string, from = new Date()) {
    const a = new Date(dayKey(d) + "T00:00:00Z").getTime();
    const b = new Date(dayKey(from) + "T00:00:00Z").getTime();
    return Math.round((a - b) / 86_400_000);
}
