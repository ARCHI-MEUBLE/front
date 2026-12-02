// Contrôle des identifiants d'entreprise saisis dans l'admin (mentions des factures), comme le backend
// (CompanyIds.php) : une faute de frappe se recopierait sur toutes les factures suivantes, qui ne se corrigent plus.
// - SIREN (9 chiffres) et SIRET (14 chiffres) : clé de Luhn ; les SIRET de La Poste (SIREN 356000000) suivent une autre
//   règle (somme des chiffres multiple de 5).
// - N° de TVA français : FR + clé (12 + 3 × (SIREN mod 97)) mod 97 sur 2 chiffres + SIREN.

const LA_POSTE_SIREN = '356000000';

export function compactDigits(value: string): string {
  return value.replace(/\s+/g, '');
}

export function luhnValid(digits: string): boolean {
  let sum = 0;
  for (let i = 0; i < digits.length; i++) {
    let digit = Number(digits[digits.length - 1 - i]);
    if (i % 2 === 1) {
      digit *= 2;
      if (digit > 9) digit -= 9;
    }
    sum += digit;
  }
  return sum % 10 === 0;
}

// SIREN contenu dans un SIREN ou un SIRET valide ; null si le numéro est invalide
export function sirenOf(value: string): string | null {
  const digits = compactDigits(value);
  if (/^\d{9}$/.test(digits)) return luhnValid(digits) ? digits : null;
  if (!/^\d{14}$/.test(digits) || !luhnValid(digits.slice(0, 9))) return null;
  const valid = digits.startsWith(LA_POSTE_SIREN)
    ? digits.split('').reduce((sum, digit) => sum + Number(digit), 0) % 5 === 0
    : luhnValid(digits);
  return valid ? digits.slice(0, 9) : null;
}

export function vatNumberFor(siren: string): string {
  const key = (12 + 3 * (Number(siren) % 97)) % 97;
  return `FR${String(key).padStart(2, '0')}${siren}`;
}

export function sirenError(value: string): string | null {
  if (value.trim() === '') return null;
  return sirenOf(value) === null
    ? 'SIREN ou SIRET invalide : 9 ou 14 chiffres, dont le dernier est une clé de contrôle. Vérifiez une faute de frappe.'
    : null;
}

export function vatNumberError(value: string, sirenValue: string): string | null {
  const vat = compactDigits(value).toUpperCase();
  if (vat === '') return null;
  if (!/^FR\d{11}$/.test(vat)) return 'N° de TVA invalide : « FR » suivi de 11 chiffres (2 chiffres de clé puis le SIREN).';
  if (vatNumberFor(vat.slice(4)) !== vat) return 'N° de TVA invalide : sa clé ne correspond pas au SIREN qu’il contient.';
  const siren = sirenOf(sirenValue);
  if (siren !== null && vat.slice(4) !== siren) return `Le n° de TVA ne correspond pas au SIREN saisi (attendu : ${vatNumberFor(siren)}).`;
  return null;
}
