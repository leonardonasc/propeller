"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Eye, EyeOff } from "lucide-react";
import z from "zod";
import { authClient } from "../../../lib/auth-client";
import { toast } from "sonner";

type RegisterFormProps = {
    onVerificationRequired: (email: string) => void;
};

const signUpSchema = z.object({
    name: z.string().min(1, { message: "O nome é obrigatório" }),
    email: z.string().email({ message: "Email inválido" }),
    password: z.string().min(8, { message: "A senha deve ter pelo menos 8 caracteres" }),
    confirmPassword: z.string().min(1, { message: "Confirme sua senha" }),
}).refine((values) => values.password === values.confirmPassword, {
    message: "As senhas não coincidem",
    path: ["confirmPassword"],
});

type SignUpSchema = z.infer<typeof signUpSchema>;

export function RegisterForm({ onVerificationRequired }: RegisterFormProps) {
    const [showPassword, setShowPassword] = useState(false);
    const [showConfirmPassword, setShowConfirmPassword] = useState(false);
    const router = useRouter();

    const { register, handleSubmit, formState } = useForm<SignUpSchema>({
        resolver: zodResolver(signUpSchema),
    });

    async function handleSignUp({ name, email, password }: SignUpSchema) {
        try {
            const { data, error } = await authClient.signUp.email({
                name,
                email,
                password,
                callbackURL: "/dashboard",
            });

            if (error) {
                toast.error(error.message || "Não foi possível criar a conta.");
                return;
            }

            if (data?.token) {
                toast.success("Conta criada com sucesso.");
                router.replace("/dashboard");
                return;
            }

            toast.success("Enviamos um código de confirmação para seu email.");
            onVerificationRequired(email);
        } catch (error) {
            console.error("Error during sign-up:", error);
            toast.error("Não foi possível criar a conta.");
        }
    }

    return (
        <form
            onSubmit={handleSubmit(handleSignUp)}
            className="mx-auto w-full max-w-md space-y-5"
        >
            <div className="mb-7">
                <h2 className="text-2xl font-semibold tracking-tight text-foreground">
                    Criar conta
                </h2>

                <p className="mt-2 text-sm text-muted-foreground">
                    Crie sua conta para começar a organizar seus projetos.
                </p>
            </div>

            <div className="space-y-2">
                <label
                    htmlFor="name"
                    className="text-sm font-medium text-foreground"
                >
                    Nome
                </label>

                    <input
                        id="name"
                    type="text"
                    placeholder="Seu nome"
                    {...register("name", { required: "Nome é obrigatório" })}
                    className="h-11 w-full rounded-lg border border-input bg-card px-3.5 text-sm text-foreground placeholder:text-muted-foreground outline-none transition focus:border-primary focus:ring-2 focus:ring-primary/10"
                    required
                />
                {formState.errors.name && (
                    <p role="alert" className="text-xs text-red-400">
                        {formState.errors.name.message}
                    </p>
                )}
            </div>

            <div className="space-y-2">
                <label
                    htmlFor="register-email"
                    className="text-sm font-medium text-foreground"
                >
                    Email
                </label>

                    <input
                        id="register-email"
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
                    htmlFor="register-password"
                    className="text-sm font-medium text-foreground"
                >
                    Senha
                </label>

                <div className="relative">
                    <input
                        id="register-password"
                        type={showPassword ? "text" : "password"}
                        autoComplete="new-password"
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

            <div className="space-y-2">
                <label htmlFor="register-confirm-password" className="text-sm font-medium text-foreground">Confirmar senha</label>
                <div className="relative">
                    <input id="register-confirm-password" type={showConfirmPassword ? "text" : "password"} autoComplete="new-password" placeholder="Repita sua senha" {...register("confirmPassword")} className="h-11 w-full rounded-lg border border-input bg-card px-3.5 pr-11 text-sm text-foreground placeholder:text-muted-foreground outline-none transition focus:border-primary focus:ring-2 focus:ring-primary/10" required />
                    <button
                        type="button"
                        aria-label={showConfirmPassword ? "Ocultar senha de confirmação" : "Mostrar senha de confirmação"}
                        aria-pressed={showConfirmPassword}
                        onClick={() => setShowConfirmPassword((visible) => !visible)}
                        className="absolute inset-y-0 right-0 flex items-center px-3 text-muted-foreground transition hover:text-foreground"
                    >
                        {showConfirmPassword ? <EyeOff aria-hidden="true" size={18} /> : <Eye aria-hidden="true" size={18} />}
                    </button>
                </div>
                {formState.errors.confirmPassword && <p role="alert" className="text-xs text-red-400">{formState.errors.confirmPassword.message}</p>}
            </div>

            <button
                type="submit"
                disabled={formState.isSubmitting}
                className="h-11 w-full rounded-lg bg-primary px-4 text-sm font-semibold text-primary-foreground shadow-sm shadow-primary/20 transition hover:bg-primary/90 disabled:cursor-not-allowed disabled:opacity-60"
            >
                Criar conta
            </button>
        </form>
    );
}
