import { describe, expect, it } from 'vitest';
import { knotenSymbol } from './faehigkeiten.ts';

describe('Knotensymbol', () => {
  it('fällt ohne bekanntes Symbol auf die XP-Zahl zurück', () => {
    expect(knotenSymbol(null)).toBeNull();
    expect(knotenSymbol(undefined)).toBeNull();
    expect(knotenSymbol('')).toBeNull();
    expect(knotenSymbol('kein-symbol')).toBeNull();
    expect(knotenSymbol('dumbbell')).toBe('dumbbell');
    expect(knotenSymbol('sparkles')).toBe('sparkles');
  });
});
