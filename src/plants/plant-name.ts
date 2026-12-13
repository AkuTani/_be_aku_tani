export function normalizePlantName(name: string): string {
  return name.trim().toLowerCase().replace(/\s+/g, ' ');
}

export function uniqueAliases(
  canonicalName: string,
  extra: string[],
): string[] {
  return [
    ...new Set(
      [canonicalName, ...extra]
        .map(normalizePlantName)
        .filter((name) => name.length > 0),
    ),
  ];
}
