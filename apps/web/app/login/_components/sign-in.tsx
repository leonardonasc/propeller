"use client";

import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Eye, EyeOff } from "lucide-react";
import z from "zod";
import { authClient } from "../../../lib/auth-client";
import { toast } from "sonner";

type LoginFormProps = {
    onVerificationRequired: (email: string) => void;
    onForgotPassword: () => void;
};

const signInSchema = z.object({
    email: z.string().email({ message: "Email inválido" }),
    password: z.string().min(6, { message: "A senha deve ter pelo menos 6 caracteres" }),
});

type SignInSchema = z.infer<typeof signInSchema>;

export function LoginForm({ onVerificationRequired, onForgotPassword }: LoginFormProps) {
    const [showPassword, setShowPassword] = useState(false);

    const { register, handleSubmit, formState } = useForm<SignInSchema>({
        resolver: zodResolver(signInSchema),
    });

    async function handleSignIn({ email, password }: SignInSchema) {
        try {
            const { error } = await authClient.signIn.email({
                email,
                password,
                callbackURL: "/dashboard",
            });

            if (error) {
                if (error.code === "EMAIL_NOT_VERIFIED") {
                    toast.info("Enviamos um código para confirmar seu email.");
                    onVerificationRequired(email);
                    return;
                }
                toast.error(error.message || "Não foi possível realizar o login.");
                return;
            }
        } catch (error) {
            console.error("Error during sign-in:", error);
            toast.error("Não foi possível realizar o login.");
        }
    }

    return (
        <form
            onSubmit={handleSubmit(handleSignIn)}
            className="mx-auto w-full max-w-md space-y-5"
        >

            <div className="space-y-2">
                <label
                    htmlFor="email"
                    className="text-sm font-medium text-foreground"
                >
                    Email
                </label>

                    <input
                        id="email"
                    type="email"
                    placeholder="voce@email.com"
                    {...register("email", { required: "Email é obrigatório" })}
                    className="h-11 w-full rounded-lg border border-input bg-card px-3.5 text-sm text-foreground placeholder:text-muted-foreground outline-none transition focus:border-primary focus:ring-2 focus:ring-primary/10"
                    required
                />
                {formState.errors.email && (
                    <p role="alert" className="text-xs text-red-400">
                        {formState.errors.email.message}
                    </p>
                )}
            </div>

            <div className="space-y-2">
                <label
                    htmlFor="password"
                    className="text-sm font-medium text-foreground"
                >
                    Senha
                </label>

                <div className="relative">
                    <input
                        id="password"
                        type={showPassword ? "text" : "password"}
                        autoComplete="current-password"
                        placeholder="••••••••"
                        {...register("password", { required: "Senha é obrigatória" })}
                        className="h-11 w-full rounded-lg border border-input bg-card px-3.5 pr-11 text-sm text-foreground placeholder:text-muted-foreground outline-none transition focus:border-primary focus:ring-2 focus:ring-primary/10"
                        required
                    />
                    <button
                        type="button"
                        aria-label={showPassword ? "Ocultar senha" : "Mostrar senha"}
                        aria-pressed={showPassword}
                        onClick={() => setShowPassword((visible) => !visible)}
                        className="absolute inset-y-0 right-0 flex items-center px-3 text-muted-foreground transition hover:text-foreground"
                    >
                        {showPassword ? <EyeOff aria-hidden="true" size={18} /> : <Eye aria-hidden="true" size={18} />}
                    </button>
                </div>
                {formState.errors.password && (
                    <p role="alert" className="text-xs text-red-400">
                        {formState.errors.password.message}
                    </p>
                )}
            </div>

            <div className="-mt-2 flex justify-end">
                <button
                    type="button"
                    onClick={onForgotPassword}
                    className="text-sm font-medium text-primary transition hover:text-primary/80"
                >
                    Esqueci minha senha
                </button>
            </div>

            <button
                type="submit"
                disabled={formState.isSubmitting}
                className="h-11 w-full rounded-lg bg-primary px-4 text-sm font-semibold text-primary-foreground shadow-sm shadow-primary/20 transition hover:bg-primary/90 disabled:cursor-not-allowed disabled:opacity-60"
            >
                Entrar
            </button>
        </form>
    );
}
