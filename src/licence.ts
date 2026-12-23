// Empirical model for Great Britain. No connection to issuing records.
const alphabet = 'ABCDEFGHJKLMNPRSTUVWXYZ';

function ebcdic(c: string): number {
  const n = c.charCodeAt(0);
  if (c <= '9') return 240 + n - 48;
  if (c <= 'I') return 193 + n - 65;
  if (c <= 'R') return 209 + n - 74;
  return 226 + n - 83;
}

export function checkLetters(prefix: string): string {
  if (!/^[A-Z0-9]{14}$/.test(prefix)) throw Error('Expected 14 uppercase letters or digits.');
  const sum = [...prefix].reduce((s, c, i) => s + ebcdic(c) * (15 - i), 0);
  const value = (523 - sum % 523) % 523;
  return alphabet[value % 23] + alphabet[Math.floor(value / 23)];
}

function calendarDate(y: number, m: number, d: number): boolean {
  const date = new Date(Date.UTC(y, m - 1, d));
  return date.getUTCFullYear() === y && date.getUTCMonth() === m - 1 && date.getUTCDate() === d;
}

export type Details = {
  surname: string;
  initials: string;
  birthDate: string; // YYYY-MM-DD
  monthOffset: 0 | 50;
  discriminator?: string;
};

export function generate(details: Details): string {
  const surname = details.surname.trim().replace(/['’ -]/g, '');
  const initials = details.initials.trim();
  const digit = details.discriminator ?? '9';
  if (!/^[a-z]+$/i.test(surname)) throw Error('Use the surname spelling in A–Z.');
  if (!/^[a-z]{1,2}$/i.test(initials)) throw Error('Use one or two initials.');
  if (!/^[2-9]$/.test(digit)) throw Error('Choose a discriminator from 2 to 9.');
  if (![0, 50].includes(details.monthOffset)) throw Error('Unknown month convention.');
  const parts = /^(\d{4})-(\d{2})-(\d{2})$/.exec(details.birthDate);
  if (!parts || !calendarDate(+parts[1], +parts[2], +parts[3])) throw Error('Enter a real calendar date.');
  const [, year, month, day] = parts;
  const encodedMonth = String(+month + details.monthOffset).padStart(2, '0');
  const prefix = surname.toUpperCase().slice(0, 5).padEnd(5, '9') +
    year[2] + encodedMonth + day + year[3] + initials.toUpperCase().padEnd(2, '9') + digit;
  return prefix + checkLetters(prefix);
}

export function check(input: string) {
  const compact = input.replace(/[ -]/g, '');
  if (!/^[a-z0-9]{16}$/i.test(compact)) throw Error('Enter 16 letters or digits. Leave off the issue number.');
  const id = compact.toUpperCase();
  const prefix = id.slice(0, 14);
  if (!/^[A-Z]{1,5}9*$/.test(id.slice(0, 5)) || !/^\d{6}[A-Z][A-Z9][2-9]$/.test(prefix.slice(5)) ||
      ![...id.slice(14)].every(c => alphabet.includes(c))) throw Error('Outside the format covered by this model.');
  const month = Number(id.slice(6, 8));
  // Century is absent. Use 2000 for 00 to allow a possible leap day.
  if (!calendarDate(2000 + Number(id[5] + id[10]), month >= 50 ? month - 50 : month,
      Number(id.slice(8, 10)))) throw Error('The encoded date is impossible.');
  return { matches: checkLetters(prefix) === id.slice(14), discriminator: id[13] };
}
