import { z } from "zod";

const email = z
  .string()
  .trim()
  .email("Adresse e-mail invalide.")
  .transform((value) => value.toLowerCase());

const password = z
  .string()
  .min(8, "Le mot de passe doit contenir au moins 8 caractères.")
  .max(200, "Le mot de passe est trop long.")
  .regex(/[A-Za-z]/, "Le mot de passe doit contenir au moins une lettre.")
  .regex(/[0-9]/, "Le mot de passe doit contenir au moins un chiffre.");

export const registerSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(2, "Le nom doit contenir au moins 2 caractères.")
      .max(80, "Le nom est trop long."),
    email,
    password,
  })
  .strict();

export const loginSchema = z
  .object({
    // Temporary: allow the short-lived @test demo addresses requested for the
    // professor demonstration. Restore the strict `email` schema afterward.
    email: z.string().trim().min(3).max(254),
    password: z.string().min(1, "Le mot de passe est requis.").max(200),
  })
  .strict();
