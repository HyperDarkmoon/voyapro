import type { Metadata } from "next";
import { AuthForm } from "@/components/auth-form";

export const metadata: Metadata = {
  title: "Connexion",
  description: "Connectez-vous à votre compte VoyaPro.",
};

export default function LoginPage() {
  return <AuthForm mode="login" />;
}
