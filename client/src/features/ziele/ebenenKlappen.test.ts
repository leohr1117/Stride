import { describe, expect, it } from 'vitest';
import { faengtEingeklapptAn, weitereAnzahl, ZUSAMMEN_AB } from './ebenenKlappen.tsx';

describe('einklappbare Ebenen', () => {
  it('klappt eine Vision erst ab fünf Projekten von selbst zu', () => {
    expect(ZUSAMMEN_AB).toBe(5);
    expect(faengtEingeklapptAn(4)).toBe(false);
    expect(faengtEingeklapptAn(5)).toBe(true);
    expect(faengtEingeklapptAn(8)).toBe(true);
  });

  it('nennt die Projekte, und ohne Projekte die Gruppen', () => {
    expect(weitereAnzahl(5, 1)).toBe(5);
    expect(weitereAnzahl(0, 2)).toBe(2);
    expect(weitereAnzahl(0, 0)).toBe(0);
  });
});
