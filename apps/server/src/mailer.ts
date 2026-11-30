import nodemailer from 'nodemailer';
import { env } from './env';

export interface Mail {
  to: string;
  subject: string;
  text: string;
  html: string;
}

type Sender = (mail: Mail) => Promise<void>;

const smtpConfigured = Boolean(env.SMTP_HOST && env.SMTP_USER && env.SMTP_PASS);

function smtpSender(): Sender {
  const transport = nodemailer.createTransport({
    host: env.SMTP_HOST,
    port: env.SMTP_PORT,
    secure: env.SMTP_PORT === 465,
    auth: { user: env.SMTP_USER, pass: env.SMTP_PASS },
  });
  const from = env.MAIL_FROM || `Canlı Quiz <${env.SMTP_USER}>`;
  return async (mail) => {
    await transport.sendMail({ from, ...mail });
  };
}

/** SMTP yokken yerelde: e-posta gönderilmez, içeriği konsola yazılır (bağlantıyı denemek için). */
const consoleSender: Sender = async (mail) => {
  console.log(`[e-posta] Kime: ${mail.to} · Konu: ${mail.subject}\n${mail.text}`);
};

/**
 * E-posta gönderimi. Canlıda SMTP ayarlı değilse kapalıdır ve şifre sıfırlama da sunulmaz.
 * Testler `mailer.sender`'ı değiştirerek gönderilen e-postaları yakalar.
 */
export const mailer: { enabled: boolean; sender: Sender | null } = {
  enabled: smtpConfigured || env.NODE_ENV !== 'production',
  sender: smtpConfigured ? smtpSender() : env.NODE_ENV !== 'production' ? consoleSender : null,
};

export async function sendMail(mail: Mail) {
  if (!mailer.sender) throw new Error('E-posta gönderimi ayarlı değil');
  await mailer.sender(mail);
}
