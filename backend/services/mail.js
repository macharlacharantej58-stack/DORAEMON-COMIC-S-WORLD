import nodemailer from "nodemailer";
import { env } from "../config/env.js";

export async function sendMail(to, subject, text) {
  if (!env.smtp.host || !env.smtp.user || !env.smtp.pass) {
    console.warn(`Email not sent because SMTP is not configured: ${subject}`);
    return false;
  }
  const transporter = nodemailer.createTransport({
    host: env.smtp.host,
    port: env.smtp.port,
    secure: env.smtp.port === 465,
    auth: { user: env.smtp.user, pass: env.smtp.pass },
  });
  await transporter.sendMail({ from: env.emailFrom, to, subject, text });
  return true;
}

