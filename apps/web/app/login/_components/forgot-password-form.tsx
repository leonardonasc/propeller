"use client";

import { useState, type FormEvent } from "react";
import { Eye, EyeOff } from "lucide-react";
import { toast } from "sonner";
import { authClient } from "../../../lib/auth-client";

type ForgotPasswordFormProps = {
  onBack: () => void;
  title?: string;
  backLabel?: string;
  successMessage?: string;
};

export function ForgotPasswordForm({
  onBack,
  title = "Esqueci minha senha",
  backLabel = "Voltar ao login",
  successMessage = "Senha alterada. Entre com sua nova senha.",
}: ForgotPasswordFormProps) {
  const [email, setEmail] = useState("");
  const [otp, setOtp] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [step, setStep] = useState<"email" | "reset">("email");
  const [isSending, setIsSending] = useState(false);
  const [isResetting, setIsResetting] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);

  async function sendCode() {
    setIsSending(true);
    try {
      const { error } = await authClient.emailOtp.requestPasswordReset({ email });
      if (error) {
        toast.error(error.message || "Não foi possível solicitar a recuperação.");
        return;
      }

      setStep("reset");
      toast.success("Se a conta puder ser recuperada, enviaremos um código.");
    } catch (error) {
      console.error("Error requesting password reset:", error);
      toast.error("Não foi possível solicitar a recuperação.");
    } finally {
      setIsSending(false);
    }
  }

  async function handleRequest(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    await sendCode();
  }

  async function handleReset(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (password !== confirmPassword) {
      toast.error("As senhas não coincidem.");
      return;
    }

    setIsResetting(true);
    try {
      const { error } = await authClient.emailOtp.resetPassword({
        email,
        otp,
        password,
      });
      if (error) {
        toast.error(error.message || "O código não é válido ou expirou.");
        return;
      }

      toast.success(successMessage);
      onBack();
    } catch (error) {
      console.error("Error resetting password:", error);
      toast.error("Não foi possível redefinir a senha.");
    } finally {
      setIsResetting(false);
    }
  }

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-2xl font-semibold tracking-tight text-foreground">
          {title}
        </h2>
        <p className="mt-2 text-sm text-muted-foreground">
          {step === "email"
            ? "Informe o email da conta para receber um código de recuperação."
            : `Digite o código enviado para ${email} e escolha uma nova senha.`}
        </p>
      </div>

      {step === "email" ? (
        <form onSubmit={handleRequest} className="space-y-5">
          <label className="block space-y-2 text-sm font-medium text-foreground">
            Email
            <input
              type="email"
              autoComplete="email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              placeholder="voce@email.com"
              required
              className="h-11 w-full rounded-lg border border-input bg-card px-3.5 text-sm text-foreground outline-none transition focus:border-primary focus:ring-2 focus:ring-primary/10"
            />
          </label>
          <button
            type="submit"
            disabled={isSending}
            className="h-11 w-full rounded-lg bg-primary px-4 text-sm font-semibold text-primary-foreground transition hover:bg-primary/90 disabled:opacity-60"
          >
            {isSending ? "Enviando..." : "Enviar código"}
          </button>
        </form>
      ) : (
        <form onSubmit={handleReset} className="space-y-4">
          <label className="block space-y-2 text-sm font-medium text-foreground">
            Código de recuperação
            <input
              value={otp}
              onChange={(event) => setOtp(event.target.value.replace(/\D/g, "").slice(0, 6))}
              inputMode="numeric"
              autoComplete="one-time-code"
              pattern="[0-9]{6}"
              maxLength={6}
              required
              className="h-11 w-full rounded-lg border border-input bg-card px-3.5 text-center text-lg tracking-[0.5em] text-foreground outline-none focus:border-primary"
            />
          </label>
          <label className="block space-y-2 text-sm font-medium text-foreground">
            Nova senha
            <span className="relative block">
              <input
                type={showPassword ? "text" : "password"}
                autoComplete="new-password"
                minLength={8}
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                required
                className="h-11 w-full rounded-lg border border-input bg-card px-3.5 pr-11 text-sm text-foreground outline-none focus:border-primary"
              />
              <button
                type="button"
                aria-label={showPassword ? "Ocultar nova senha" : "Mostrar nova senha"}
                aria-pressed={showPassword}
                onClick={() => setShowPassword((visible) => !visible)}
                className="absolute inset-y-0 right-0 flex items-center px-3 text-muted-foreground hover:text-foreground"
              >
                {showPassword ? <EyeOff aria-hidden="true" size={18} /> : <Eye aria-hidden="true" size={18} />}
              </button>
            </span>
          </label>
          <label className="block space-y-2 text-sm font-medium text-foreground">
            Confirme a nova senha
            <span className="relative block">
              <input
                type={showConfirmPassword ? "text" : "password"}
                autoComplete="new-password"
                minLength={8}
                value={confirmPassword}
                onChange={(event) => setConfirmPassword(event.target.value)}
                required
                className="h-11 w-full rounded-lg border border-input bg-card px-3.5 pr-11 text-sm text-foreground outline-none focus:border-primary"
              />
              <button
                type="button"
                aria-label={showConfirmPassword ? "Ocultar confirmação" : "Mostrar confirmação"}
                aria-pressed={showConfirmPassword}
                onClick={() => setShowConfirmPassword((visible) => !visible)}
                className="absolute inset-y-0 right-0 flex items-center px-3 text-muted-foreground hover:text-foreground"
              >
                {showConfirmPassword ? <EyeOff aria-hidden="true" size={18} /> : <Eye aria-hidden="true" size={18} />}
              </button>
            </span>
          </label>
          <button
            type="submit"
            disabled={isResetting || otp.length !== 6 || password.length < 8}
            className="h-11 w-full rounded-lg bg-primary px-4 text-sm font-semibold text-primary-foreground transition hover:bg-primary/90 disabled:opacity-60"
          >
            {isResetting ? "Salvando..." : "Redefinir senha"}
          </button>
          <button
            type="button"
            onClick={() => void sendCode()}
            disabled={isSending}
            className="w-full text-sm font-medium text-primary hover:text-primary/80 disabled:opacity-60"
          >
            {isSending ? "Reenviando..." : "Reenviar código"}
          </button>
        </form>
      )}

      <button
        type="button"
        onClick={onBack}
        className="text-sm text-muted-foreground transition hover:text-foreground"
      >
        {backLabel}
      </button>
    </div>
  );
}
