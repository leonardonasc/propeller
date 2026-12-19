import type { Resend } from 'resend';

export type AuthOTPType =
  'sign-in' | 'email-verification' | 'forget-password' | 'change-email';

const emailContent: Record<
  AuthOTPType,
  { subject: string; description: string }
> = {
  'sign-in': {
    subject: 'Seu código de acesso ao Propeller',
    description: 'Use este código para entrar na sua conta.',
  },
  'email-verification': {
    subject: 'Confirme seu email no Propeller',
    description: 'Use este código para confirmar seu endereço de email.',
  },
  'forget-password': {
    subject: 'Redefina sua senha do Propeller',
    description: 'Use este código para redefinir sua senha.',
  },
  'change-email': {
    subject: 'Confirme a alteração do seu email',
    description: 'Use este código para confirmar a alteração do seu email.',
  },
};

export async function sendAuthOTP(
  resend: Resend,
  from: string,
  { email, otp, type }: { email: string; otp: string; type: AuthOTPType },
  assertRateLimit: (email: string) => Promise<void>,
) {
  await assertRateLimit(email);
  const { subject, description } = emailContent[type];
  const { error } = await resend.emails.send({
    from,
    to: email,
    subject,
    text: `${description}\n\n${otp}\n\nO código expira em 5 minutos.`,
    html: `<div style="font-family:Arial,sans-serif;max-width:480px;margin:0 auto;color:#0f172a"><h1 style="font-size:22px">Propeller</h1><p>${description}</p><p style="font-size:32px;font-weight:700;letter-spacing:8px">${otp}</p><p style="color:#64748b">O código expira em 5 minutos. Se você não solicitou este código, ignore este email.</p></div>`,
  });

  if (error) {
    throw new Error(
      `Resend failed to send the authentication email: ${error.message}`,
    );
  }
}
