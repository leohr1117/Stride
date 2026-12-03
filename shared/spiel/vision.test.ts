import { describe, expect, it } from 'vitest';
import {
  VISIONSRING_MITTE,
  VISIONSRING_RADIUS,
  visionsringBogen,
  visionsringFuellung,
  visionsringRechnung,
  visionsringStand,
  type VisionsringOrganisation,
  type VisionsringProjekt,
} from './vision.ts';

const UMFANG = 2 * Math.PI * VISIONSRING_RADIUS;

function projekt(teil: Partial<VisionsringProjekt> & Pick<VisionsringProjekt, 'visionId'>): VisionsringProjekt {
  return {
    visionId: teil.visionId,
    organisationId: teil.organisationId ?? null,
    archiviert: teil.archiviert ?? false,
    geschafftAm: teil.geschafftAm ?? null,
    meilensteine: teil.meilensteine ?? 0,
  };
}

describe('visionsringRechnung', () => {
  it('bleibt leer ohne Projekte und ohne Meilensteine', () => {
    expect(visionsringFuellung({ abgeschlosseneProjekte: 0, projekte: 0, erreichteMeilensteine: 0, meilensteine: 0 })).toBeNull();
    expect(visionsringRechnung({ abgeschlosseneProjekte: 0, projekte: 0, erreichteMeilensteine: 0, meilensteine: 0 })).toEqual({
      anteil: null,
      erreicht: 0,
      alle: 0,
    });
  });

  it('zählt abgeschlossene Projekte und erreichte Meilensteine gegen alle', () => {
    const stand = { abgeschlosseneProjekte: 1, projekte: 3, erreichteMeilensteine: 2, meilensteine: 4 };
    expect(visionsringRechnung(stand)).toEqual({ anteil: 3 / 7, erreicht: 3, alle: 7 });
  });

  it('ist 0, solange nichts abgeschlossen und kein Meilenstein erreicht ist', () => {
    expect(visionsringFuellung({ abgeschlosseneProjekte: 0, projekte: 2, erreichteMeilensteine: 0, meilensteine: 0 })).toBe(0);
  });

  it('wird voll, wenn alles abgeschlossen oder erreicht ist', () => {
    expect(visionsringFuellung({ abgeschlosseneProjekte: 2, projekte: 2, erreichteMeilensteine: 0, meilensteine: 0 })).toBe(1);
    expect(visionsringFuellung({ abgeschlosseneProjekte: 0, projekte: 0, erreichteMeilensteine: 4, meilensteine: 4 })).toBe(1);
  });

  it('nimmt erreichte Meilensteine und alle Meilensteine getrennt', () => {
    expect(visionsringFuellung({ abgeschlosseneProjekte: 0, projekte: 0, erreichteMeilensteine: 1, meilensteine: 4 })).toBe(0.25);
  });

  it('begrenzt überzählige Abschlüsse und ungültige Zahlen', () => {
    expect(visionsringFuellung({ abgeschlosseneProjekte: 5, projekte: 2, erreichteMeilensteine: 9, meilensteine: 1 })).toBe(1);
    expect(visionsringFuellung({ abgeschlosseneProjekte: -1, projekte: 2, erreichteMeilensteine: Number.NaN, meilensteine: 0 })).toBe(0);
  });
});

describe('visionsringStand', () => {
  const organisationen: VisionsringOrganisation[] = [
    { id: 10, visionId: 1 },
    { id: 11, visionId: null },
  ];

  it('zählt direkte und Organisations-Projekte, nicht fremde und nicht archivierte', () => {
    const stand = visionsringStand(
      1,
      [
        projekt({ visionId: 1, geschafftAm: '2026-11-01', meilensteine: 2 }),
        projekt({ visionId: 1 }),
        projekt({ visionId: null, organisationId: 10, meilensteine: 1 }),
        projekt({ visionId: null, organisationId: 11, geschafftAm: '2026-11-02', meilensteine: 4 }),
        projekt({ visionId: 2, geschafftAm: '2026-11-03', meilensteine: 8 }),
        projekt({ visionId: 1, archiviert: true, geschafftAm: '2026-11-04', meilensteine: 5 }),
      ],
      organisationen,
    );
    expect(stand).toEqual({
      abgeschlosseneProjekte: 1,
      projekte: 3,
      erreichteMeilensteine: 3,
      meilensteine: 3,
    });
  });

  it('bleibt leer, wenn nur Archiviertes zur Vision gehört', () => {
    const stand = visionsringStand(1, [projekt({ visionId: 1, archiviert: true, meilensteine: 2 })], organisationen);
    expect(visionsringFuellung(stand)).toBeNull();
  });
});

describe('visionsringBogen', () => {
  it('zeichnet bei leer und bei 0 weder Strich noch Punkt', () => {
    expect(visionsringBogen(null).punkt).toBeNull();
    expect(visionsringBogen(null).strich).toBe(0);
    expect(visionsringBogen(0)).toMatchObject({ anteil: 0, voll: false, strich: 0, punkt: null });
  });

  it('legt ein Viertel im Uhrzeigersinn auf 3 Uhr und die Hälfte auf 6 Uhr', () => {
    const viertel = visionsringBogen(0.25).punkt;
    const haelfte = visionsringBogen(0.5).punkt;
    expect(viertel).toEqual({ cx: VISIONSRING_MITTE + VISIONSRING_RADIUS, cy: VISIONSRING_MITTE });
    expect(haelfte?.cx).toBeCloseTo(VISIONSRING_MITTE, 8);
    expect(haelfte?.cy).toBeCloseTo(VISIONSRING_MITTE + VISIONSRING_RADIUS, 8);
    expect(visionsringBogen(0.5).strich).toBeCloseTo(UMFANG / 2, 8);
    expect(visionsringBogen(0.5).luecke).toBeCloseTo(UMFANG / 2, 8);
  });

  it('schließt einen vollen Ring ohne Extra-Punkt', () => {
    expect(visionsringBogen(1)).toMatchObject({ anteil: 1, voll: true, punkt: null });
  });
});
