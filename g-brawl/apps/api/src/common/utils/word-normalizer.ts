export function normalizeWord(value: string): string {
  return value
    .trim()
    .toLocaleUpperCase('fr-FR')
    .replaceAll(String.fromCharCode(0x0152), 'OE')
    .replaceAll(String.fromCharCode(0x00C6), 'AE')
    .normalize('NFKD')
    .replace(/\p{M}/gu, '');
}
