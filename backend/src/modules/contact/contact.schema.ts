import { z } from "zod";

export const contactSchema = z.object({
  name: z.string().trim().min(2, "Scrie-ți numele.").max(120),
  email: z.string().trim().toLowerCase().pipe(z.email("Adresa de email nu e validă.")),
  message: z.string().trim().min(10, "Mesajul trebuie să aibă cel puțin 10 caractere.").max(4000),
});
