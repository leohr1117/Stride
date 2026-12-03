import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { ICON_THEMEN, ICONS } from '../../../shared/spiel/begriffe.ts';
import { iconLabel } from '../../../shared/spiel/iconLabel.ts';
import { ZIEL_SPRACHEN } from '../../../shared/sprache/kern.ts';
import { hatSchluessel, texteDer } from '../../../shared/sprache/index.ts';
import { ICON_KOMPONENTEN, Icon } from './Icons.tsx';

const ALT = [
  'heart-pulse',
  'leaf',
  'target',
  'brain',
  'users',
  'handshake',
  'coins',
  'crown',
  'megaphone',
  'hammer',
  'book-open',
  'dumbbell',
  'palette',
  'battery-charging',
  'clipboard-list',
  'rocket',
  'sparkles',
  'flame',
  'code',
  'briefcase',
  'mountain',
  'compass',
  'gem',
  'magnet',
  'wrench',
  'lightbulb',
  'guitar',
  'gamepad',
  'camera',
  'bike',
  'chef-hat',
  'sprout',
  'languages',
  'shield',
  'award',
  'network',
  'feather',
  'landmark',
  'hand',
  'flag',
  'heart',
  'graduation-cap',
] as const;

function svg(name: string): string {
  return renderToStaticMarkup(createElement(Icon, { name }));
}

describe('Symbole', () => {
  it('behält die bisherigen Schlüssel und löst jeden auf', () => {
    expect(ALT).toHaveLength(42);
    for (const name of ALT) {
      expect(ICONS, name).toContain(name);
      expect(ICON_KOMPONENTEN[name], name).toBeTruthy();
    }
    expect(Object.keys(ICON_KOMPONENTEN).sort()).toEqual([...ICONS].sort());
    for (const name of ICONS) {
      expect(svg(name), name).toContain('<svg');
    }
    const funken = svg('sparkles');
    expect(svg('gibt-es-nicht')).toBe(funken);
    expect(funken).toContain('lucide-sparkles');
    expect(svg('gamepad')).toContain('lucide-gamepad-2');
    expect(svg('dumbbell')).toContain('lucide-dumbbell');
  });

  it('bietet 146 Symbole in 15 Themen und lässt sparkles aus dem Raster', () => {
    const raster = ICON_THEMEN.flatMap((thema) => [...thema.icons]);
    expect(ICON_THEMEN).toHaveLength(15);
    expect(raster).toHaveLength(146);
    expect(new Set(raster).size).toBe(146);
    expect(raster).not.toContain('sparkles');
    expect([...ICONS]).toEqual([...raster, 'sparkles']);
    for (const name of raster) {
      expect(iconLabel(name), name).toBeTruthy();
    }
    expect(iconLabel('sparkles')).toBeNull();
  });

  it('hat für jedes Label und jedes Thema alle Sprachen', () => {
    const texte = [
      ...new Set([...Object.values(iconLabelWerte()), ...ICON_THEMEN.map((thema) => thema.name), 'Symbol suchen', 'Kein Symbol gefunden']),
    ];
    for (const text of texte) {
      expect(hatSchluessel(text), text).toBe(true);
      for (const sprache of ZIEL_SPRACHEN) {
        expect(texteDer(sprache).get(text), `${sprache} ${text}`).toBeTruthy();
      }
    }
  });
});

function iconLabelWerte(): string[] {
  return ICON_THEMEN.flatMap((thema) => thema.icons.map((icon) => iconLabel(icon) ?? ''));
}
