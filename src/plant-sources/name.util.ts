export function normalizeName(value: string): string {
  return value
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function scientificKey(value: string): string {
  const tokens = normalizeName(value)
    .split(' ')
    .filter((token) => token && token !== 'x');

  if (tokens.length < 2) {
    return tokens[0] ?? '';
  }

  const result = [tokens[0], tokens[1]];
  const ranks = ['var', 'ssp', 'subsp', 'f', 'form', 'hybrid'];

  for (let index = 2; index < tokens.length; index += 1) {
    if (ranks.includes(tokens[index]) && tokens[index + 1]) {
      result.push(tokens[index], tokens[index + 1]);
      index += 1;
    } else {
      break;
    }
  }

  return result.join(' ');
}
