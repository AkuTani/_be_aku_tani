import { LightNeed } from '../generated/prisma/enums.js';
import { lightNeedFromEcocrop, lightNeedLabel } from './format-utils.js';

describe('lightNeedFromEcocrop', () => {
  it.each([
    ['very bright', LightNeed.FULL_SUN, 'very bright -> FULL_SUN'],
    ['clear skies', LightNeed.FULL_SUN, 'clear skies -> FULL_SUN'],
    ['cloudy skies', LightNeed.PARTIAL_SHADE, 'cloudy skies -> PARTIAL_SHADE'],
    ['light shade', LightNeed.PARTIAL_SHADE, 'light shade -> PARTIAL_SHADE'],
    ['heavy shade', LightNeed.SHADE, 'heavy shade -> SHADE'],
  ])('maps %s to %s', (source, expected, derivation) => {
    expect(lightNeedFromEcocrop(source)).toEqual({
      value: expected,
      derivation,
    });
  });

  it('returns null when the source is empty or unknown', () => {
    expect(lightNeedFromEcocrop(undefined)).toBeNull();
    expect(lightNeedFromEcocrop('')).toBeNull();
    expect(lightNeedFromEcocrop('NA')).toBeNull();
  });
});

describe('lightNeedLabel', () => {
  it('returns Indonesian labels', () => {
    expect(lightNeedLabel(LightNeed.FULL_SUN)).toBe('matahari penuh');
    expect(lightNeedLabel(LightNeed.PARTIAL_SHADE)).toBe('naungan sebagian');
    expect(lightNeedLabel(LightNeed.SHADE)).toBe('naungan');
  });
});
