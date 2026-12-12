import { z } from "zod";

/**
 * Corpul trimis de ESP32. `.strict()`: orice câmp în plus (ex: adrese MAC) e refuzat.
 * Placa trimite doar numere pe minut; adresele MAC rămân pe placă, ca hash cu sare zilnică.
 */
export const sensorCountsSchema = z
  .object({
    counts: z
      .array(z.object({ minute: z.coerce.date(), count: z.number().int().min(0).max(10_000) }).strict())
      .min(1, "Trimite cel puțin o minută.")
      .max(120, "Cel mult 120 de minute într-o cerere."),
    /** Simulatorul își marchează datele; implicit ESP32. */
    source: z.enum(["ESP32", "SIMULATOR"]).default("ESP32"),
  })
  .strict();

export type SensorCountsInput = z.infer<typeof sensorCountsSchema>;
