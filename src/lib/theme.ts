// Farben und Abstände wie im Prototyp.
export const C = {
  bg: '#F4F5F1',
  card: '#FFFFFF',
  ink: '#14161A',
  ink2: '#44484F',
  muted: '#5B6068',
  faint: '#9AA0A6',
  line: '#EDEFE9',
  border: '#DADDD5',
  accent: '#1F6F54',
  accentSoft: '#E3F1EA',
  accentDark: '#174F3C',
  warnSoft: '#FBEBD3',
  warn: '#8A4B08',
  dangerSoft: '#FBE0DC',
  danger: '#9B2C1F',
  blueSoft: '#DDE8F8',
  blue: '#1D4F99',
  tealSoft: '#D9F0EC',
  teal: '#0F5F58',
  purpleSoft: '#EDE3F7',
  purple: '#5B2B8C',
  graySoft: '#ECEDEA',
};

export const font = {
  display: 'Space Grotesk, Inter, system-ui, sans-serif',
  body: 'Inter, system-ui, sans-serif',
};

const tints = ['#F3E3C8', '#F6D4D0', '#D6E2F5', '#DDE9D2', '#E6DDF1', '#F8DCCB', '#D4ECE8'];
export function tintFor(name: string): string {
  let n = 0;
  for (const ch of name) n += ch.charCodeAt(0);
  return tints[n % tints.length];
}
