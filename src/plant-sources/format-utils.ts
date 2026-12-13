import { LightNeed } from '../generated/prisma/enums.js';

const SOIL_TEXTURE: Record<string, string> = {
  heavy: 'berat',
  medium: 'sedang',
  light: 'ringan',
  wide: 'beragam',
  organic: 'organik',
};

export function soilTextureLabel(value: string): string {
  return value
    .split(',')
    .map((part) => {
      const key = part.trim().toLowerCase();
      return SOIL_TEXTURE[key] ?? part.trim();
    })
    .join(', ');
}

export type EcocropLightNeed = {
  value: LightNeed;
  derivation: string;
};

export function lightNeedFromEcocrop(
  value: string | undefined,
): EcocropLightNeed | null {
  const normalized = value?.trim().toLowerCase();
  if (!normalized || normalized === 'na') {
    return null;
  }

  if (normalized.includes('heavy shade')) {
    return {
      value: LightNeed.SHADE,
      derivation: `${value} -> SHADE`,
    };
  }

  if (normalized.includes('light shade') || normalized.includes('cloudy')) {
    return {
      value: LightNeed.PARTIAL_SHADE,
      derivation: `${value} -> PARTIAL_SHADE`,
    };
  }

  if (normalized.includes('very bright') || normalized.includes('clear')) {
    return {
      value: LightNeed.FULL_SUN,
      derivation: `${value} -> FULL_SUN`,
    };
  }

  return null;
}

export function lightNeedLabel(value: LightNeed): string {
  switch (value) {
    case LightNeed.FULL_SUN:
      return 'matahari penuh';
    case LightNeed.PARTIAL_SHADE:
      return 'naungan sebagian';
    case LightNeed.SHADE:
      return 'naungan';
  }
}
