import { httpError } from './errors.js';
import { parseDecimal } from './money.js';

export function requireString(value, label, { min = 1, max = 200 } = {}) {
  if (typeof value !== 'string') {
    throw httpError(400, 'VALIDATION', `${label} est invalide.`);
  }
  const text = value.trim();
  if (text.length < min || text.length > max) {
    throw httpError(400, 'VALIDATION', `${label} est invalide.`);
  }
  return text;
}

export function requireEmail(value) {
  const email = requireString(value, "L'email", { min: 5, max: 120 }).toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw httpError(400, 'VALIDATION', 'Email invalide.');
  }
  return email;
}

export function requirePassword(value) {
  const password = typeof value === 'string' ? value : '';
  if (password.length < 8 || password.length > 80 || !/[A-Za-z]/.test(password) || !/\d/.test(password)) {
    throw httpError(
      400,
      'VALIDATION',
      'Le mot de passe doit contenir au moins 8 caractères, une lettre et un chiffre.',
    );
  }
  return password;
}

export function requireCode(value) {
  if (typeof value !== 'string' || !/^\d{6}$/.test(value.trim())) {
    throw httpError(400, 'VALIDATION', 'Le code doit contenir 6 chiffres.');
  }
  return value.trim();
}

export function requireSide(value) {
  if (value !== 'buy' && value !== 'sell') {
    throw httpError(400, 'VALIDATION', "Le sens de l'ordre est invalide.");
  }
  return value;
}

export function requireCrypto(value) {
  if (value !== 'BTC' && value !== 'ETH' && value !== 'SOL') {
    throw httpError(400, 'VALIDATION', 'Actif inconnu. Choisissez BTC, ETH ou SOL.');
  }
  return value;
}

export function parseMoneyInput(input, decimals) {
  try {
    return parseDecimal(input, decimals);
  } catch (err) {
    throw httpError(400, 'VALIDATION', err.message);
  }
}

export function requireDepositCents(input) {
  const cents = parseMoneyInput(input, 2);
  if (cents < 1000n || cents > 500000n) {
    throw httpError(400, 'VALIDATION', 'Le dépôt doit être compris entre 10 € et 5 000 €.');
  }
  return cents;
}

export function requireBirthDate(value) {
  const text = requireString(value, 'La date de naissance', { min: 10, max: 10 });
  if (!/^\d{4}-\d{2}-\d{2}$/.test(text)) {
    throw httpError(400, 'VALIDATION', 'Date de naissance invalide.');
  }
  const birth = new Date(`${text}T00:00:00Z`);
  if (Number.isNaN(birth.getTime())) {
    throw httpError(400, 'VALIDATION', 'Date de naissance invalide.');
  }
  const limit = new Date();
  limit.setUTCFullYear(limit.getUTCFullYear() - 18);
  if (birth > limit) {
    throw httpError(400, 'VALIDATION', 'Il faut avoir au moins 18 ans.');
  }
  return text;
}
