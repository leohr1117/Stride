export interface WoopFelder {
  ergebnis: string;
  hindernis: string;
  plan: string;
}

export function istWoopVollstaendig(woop: WoopFelder): boolean {
  return woop.ergebnis.trim() !== '' && woop.hindernis.trim() !== '' && woop.plan.trim() !== '';
}

/** Mitte und Radius des Visionsrings, viewBox 44. Der Bogen startet bei 12 Uhr. */
export const VISIONSRING_MITTE = 22;
export const VISIONSRING_RADIUS = 19;

const VISIONSRING_UMFANG = 2 * Math.PI * VISIONSRING_RADIUS;
const VISIONSRING_VOLL = 0.999;

export interface VisionsringProjekt {
  visionId: number | null;
  organisationId: number | null;
  archiviert: boolean;
  geschafftAm: string | null;
  meilensteine: number;
}

export interface VisionsringOrganisation {
  id: number;
  visionId: number | null;
}

export interface VisionsringStand {
  abgeschlosseneProjekte: number;
  projekte: number;
  erreichteMeilensteine: number;
  meilensteine: number;
}

export interface VisionsringRechnung {
  /** null, wenn Projekte und Meilensteine fehlen. Sonst 0 bis 1. */
  anteil: number | null;
  erreicht: number;
  alle: number;
}

export interface VisionsringPunkt {
  cx: number;
  cy: number;
}

export interface VisionsringBogen {
  anteil: number | null;
  voll: boolean;
  strich: number;
  luecke: number;
  punkt: VisionsringPunkt | null;
}

function nichtNegativ(wert: number): number {
  if (!Number.isFinite(wert) || wert <= 0) {
    return 0;
  }
  return wert;
}

function bis(wert: number, obergrenze: number): number {
  return Math.min(nichtNegativ(wert), obergrenze);
}

/** (abgeschlossene Projekte + erreichte Meilensteine) / (alle Projekte + alle Meilensteine). */
export function visionsringRechnung(stand: VisionsringStand): VisionsringRechnung {
  const projekte = nichtNegativ(stand.projekte);
  const meilensteine = nichtNegativ(stand.meilensteine);
  const erreicht = bis(stand.abgeschlosseneProjekte, projekte) + bis(stand.erreichteMeilensteine, meilensteine);
  const alle = projekte + meilensteine;
  if (alle === 0) {
    return { anteil: null, erreicht: 0, alle: 0 };
  }
  return { anteil: erreicht / alle, erreicht, alle };
}

export function visionsringFuellung(stand: VisionsringStand): number | null {
  return visionsringRechnung(stand).anteil;
}

/**
 * Projekte der Vision, direkt oder über eine Organisation.
 * Archivierte Projekte fehlen, ihre Meilensteine auch.
 * Ein Meilenstein-Eintrag zählt als erreicht, weil es ihn erst dann gibt.
 */
export function visionsringStand(
  visionId: number,
  projekte: readonly VisionsringProjekt[],
  organisationen: readonly VisionsringOrganisation[],
): VisionsringStand {
  const organisationenDerVision = new Set(
    organisationen.filter((eintrag) => eintrag.visionId === visionId).map((eintrag) => eintrag.id),
  );
  let projekteZahl = 0;
  let abgeschlossen = 0;
  let meilensteine = 0;
  for (const projekt of projekte) {
    if (projekt.archiviert) {
      continue;
    }
    const direkt = projekt.visionId === visionId;
    const ueberOrganisation =
      projekt.visionId === null &&
      projekt.organisationId !== null &&
      organisationenDerVision.has(projekt.organisationId);
    if (!direkt && !ueberOrganisation) {
      continue;
    }
    projekteZahl += 1;
    if (projekt.geschafftAm !== null) {
      abgeschlossen += 1;
    }
    meilensteine += nichtNegativ(projekt.meilensteine);
  }
  return {
    abgeschlosseneProjekte: abgeschlossen,
    projekte: projekteZahl,
    erreichteMeilensteine: meilensteine,
    meilensteine,
  };
}

/** Bogen ab 12 Uhr im Uhrzeigersinn. Leer und 0 zeichnen nichts, ein voller Ring hat keinen Extra-Punkt. */
export function visionsringBogen(anteil: number | null): VisionsringBogen {
  if (anteil === null || !Number.isFinite(anteil) || anteil <= 0) {
    return { anteil: anteil === null || !Number.isFinite(anteil) ? null : 0, voll: false, strich: 0, luecke: VISIONSRING_UMFANG, punkt: null };
  }
  const begrenzt = Math.min(1, anteil);
  if (begrenzt >= VISIONSRING_VOLL) {
    return { anteil: 1, voll: true, strich: VISIONSRING_UMFANG, luecke: 0, punkt: null };
  }
  const winkel = -Math.PI / 2 + begrenzt * Math.PI * 2;
  return {
    anteil: begrenzt,
    voll: false,
    strich: begrenzt * VISIONSRING_UMFANG,
    luecke: (1 - begrenzt) * VISIONSRING_UMFANG,
    punkt: {
      cx: VISIONSRING_MITTE + Math.cos(winkel) * VISIONSRING_RADIUS,
      cy: VISIONSRING_MITTE + Math.sin(winkel) * VISIONSRING_RADIUS,
    },
  };
}
