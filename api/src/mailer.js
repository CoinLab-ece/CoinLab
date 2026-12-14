import nodemailer from 'nodemailer';
import { config } from './config.js';

let transport;

function getTransport() {
  if (!transport) {
    transport = nodemailer.createTransport({
      host: config.smtpHost,
      port: config.smtpPort,
      secure: false,
    });
  }
  return transport;
}

export async function sendAlertEmail({ to, name, title, body }) {
  const text = [
    `Bonjour ${name},`,
    '',
    body,
    '',
    'Message envoyé par CoinLab, plateforme de simulation.',
    "Aucun euro réel et aucun crypto-actif réel ne sont en jeu.",
  ].join('\n');
  try {
    await getTransport().sendMail({
      from: config.mailFrom,
      to,
      subject: title,
      text,
    });
  } catch (err) {
    console.error('email non envoyé :', err.message);
  }
}
