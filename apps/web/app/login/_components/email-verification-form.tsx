"use client";

import { useState, type FormEvent } from "react";
import { toast } from "sonner";
import { authClient } from "../../../lib/auth-client";

type EmailVerificationFormProps = {
  email: string;
  onVerified: () => void;
  onBack: () => void;
};

export function EmailVerificationForm({
  email,
  onVerified,
  onBack,
}: EmailVerificationFormProps) {
  const [otp, setOtp] = useState("");
  const [isVerifying, setIsVerifying] = useState(false);
  const [isResending, setIsResending] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setIsVerifying(true);

    try {
      const { error } = await authClient.emailOtp.verifyEmail({ email, otp });
      if (error) {
        toast.error(error.message || "O código não é válido.");
        return;
      }

      toast.success("Email confirmado com sucesso.");
      onVerified();
    } catch (error) {
      console.error("Error verifying email:", error);
      toast.error("Não foi possível confirmar o email.");
    } finally {
      setIsVerifying(false);
    }
  }

  async function handleResend() {
    setIsResending(true);

    try {
      const { error } = await authClient.emailOtp.sendVerificationOtp({
        email,
        type: "email-verification",
      });

      if (error) {
        toast.error(error.message || "Não foi possível reenviar o código.");
        return;
      }

      toast.success("Enviamos um novo código para seu email.");
    } catch (error) {
      console.error("Error resending email verification code:", error);
      toast.error("Não foi possível reenviar o código.");
    } finally {
      setIsResending(false);
    }
  }

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-2xl font-semibold tracking-tight text-foreground">
          Confirme seu email
        </h2>
        <p className="mt-2 text-sm text-muted-foreground">
          Digite o código enviado para{" "}
          <span className="text-foreground">{email}</span>.
        </p>
      </div>

      <form onSubmit={handleSubmit} className="space-y-5">
        <div className="space-y-2">
          <label
            htmlFor="email-verification-code"
            className="text-sm font-medium text-foreground"
          >
            Código de confirmação
          </label>
          <input
            id="email-verification-code"
            type="text"
            inputMode="numeric"
            autoComplete="one-time-code"
            pattern="[0-9]{6}"
            maxLength={6}
            value={otp}
            onChange={(event) =>
              setOtp(event.target.value.replace(/\D/g, "").slice(0, 6))
            }
            className="h-11 w-full rounded-lg border border-input bg-card px-3.5 text-center text-lg tracking-[0.5em] text-foreground placeholder:text-muted-foreground outline-none transition focus:border-primary focus:ring-2 focus:ring-primary/10"
            required
          />
        </div>

        <button
          type="submit"
          disabled={isVerifying || otp.length !== 6}
          className="h-11 w-full rounded-lg bg-primary px-4 text-sm font-semibold text-primary-foreground shadow-sm shadow-primary/20 transition hover:bg-primary/90 disabled:cursor-not-allowed disabled:opacity-60"
        >
          {isVerifying ? "Confirmando..." : "Confirmar email"}
        </button>
      </form>

      <div className="flex items-center justify-between text-sm">
        <button
          type="button"
          onClick={onBack}
          className="text-muted-foreground transition hover:text-foreground"
        >
          Voltar
        </button>
        <button
          type="button"
          onClick={handleResend}
          disabled={isResending}
          className="font-medium text-primary transition hover:text-primary/80 disabled:opacity-60"
        >
          {isResending ? "Reenviando..." : "Reenviar código"}
        </button>
      </div>
    </div>
  );
}
