/** Bani întregi, în subunitate (bani), niciodată negativi. */
export const moneyValidator = {
  validator: (v: unknown) => v === null || v === undefined || (Number.isInteger(v) && (v as number) >= 0),
  message: "Suma trebuie să fie un număr întreg pozitiv, în bani.",
};

/** Număr întreg ≥ 0 (vizualizări, like-uri, cantități). */
export const countValidator = {
  validator: (v: unknown) => v === null || v === undefined || (Number.isInteger(v) && (v as number) >= 0),
  message: "Valoarea trebuie să fie un număr întreg pozitiv.",
};

export function truncateToMinute(value: Date | string | number): Date {
  const d = new Date(value);
  d.setUTCSeconds(0, 0);
  return d;
}
