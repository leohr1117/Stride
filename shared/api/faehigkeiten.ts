import { ICONS, type IconName } from '../spiel/begriffe.ts';
import type { LevelInfo } from '../spiel/level.ts';
import type { Belohnung } from './belohnung.ts';

export function knotenSymbol(icon: string | null | undefined): IconName | null {
  if (typeof icon !== 'string' || icon.length === 0) {
    return null;
  }
  return (ICONS as readonly string[]).includes(icon) ? (icon as IconName) : null;
}

export interface SkillKnoten {
  id: number;
  elternId: number | null;
  titel: string;
  beschreibung: string;
  freigeschaltetAm: string | null;
  xp: number;
  icon: string | null;
  loeschbar: boolean;
}

export interface SkillKnotenDaten {
  titel: string;
  beschreibung: string;
  elternId: number | null;
  icon?: string | null;
}

export interface Faehigkeit {
  id: number;
  name: string;
  beschreibung: string;
  farbe: string;
  icon: string;
  archiviert: boolean;
  loeschbar: boolean;
  level: LevelInfo;
  stufe: string;
  anzahlEintraege: number;
  knoten: SkillKnoten[];
}

export interface FaehigkeitDaten {
  name: string;
  beschreibung: string;
  farbe: string;
  icon: string;
}

export interface SkillErgebnis {
  faehigkeit: Faehigkeit;
  belohnung: Belohnung;
}
