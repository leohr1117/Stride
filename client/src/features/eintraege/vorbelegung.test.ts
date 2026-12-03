import { describe, expect, it } from 'vitest';
import { anfangsstand } from './vorbelegung.ts';

const allgemein = { id: 1, archiviert: false, projektId: null };
const nurProjekt = { id: 2, archiviert: false, projektId: 9 };
const archiv = { id: 3, archiviert: true, projektId: null };

const basis = {
  standardVorlageId: 1,
  vorlagen: [allgemein, nurProjekt, archiv],
  projektId: null as number | null,
  stundenVorgabe: undefined as number | null | undefined,
  faehigkeitVorgabe: null as number | null,
  faehigkeitenAn: true,
  aktiveFaehigkeiten: [4],
  vorbelegung: { vorlageId: 1, stunden: 1.5, faehigkeitId: 4 },
};

describe('anfangsstand', () => {
  it('nimmt Tätigkeit und Dauer vom letzten Mal', () => {
    expect(anfangsstand(basis)).toEqual({
      vorlageId: 1,
      stunden: 1.5,
      faehigkeitId: 4,
      hinweis: true,
    });
  });

  it('lässt eine Projekt-Tätigkeit auf der allgemeinen Stelle aus', () => {
    expect(anfangsstand({ ...basis, vorbelegung: { vorlageId: 2, stunden: 2, faehigkeitId: 4 } })).toEqual({
      vorlageId: 1,
      stunden: null,
      faehigkeitId: null,
      hinweis: false,
    });
  });

  it('behält eine gesetzte Dauer und blendet den Hinweis aus', () => {
    const stand = anfangsstand({ ...basis, stundenVorgabe: 0.25 });
    expect(stand.vorlageId).toBe(1);
    expect(stand.stunden).toBe(0.25);
    expect(stand.faehigkeitId).toBe(4);
    expect(stand.hinweis).toBe(false);
  });

  it('nimmt null als gesetzte Dauer vor der letzten Dauer', () => {
    const stand = anfangsstand({ ...basis, stundenVorgabe: null });
    expect(stand.stunden).toBeNull();
    expect(stand.hinweis).toBe(false);
    expect(stand.vorlageId).toBe(1);
  });

  it('übernimmt eine leere letzte Dauer', () => {
    const stand = anfangsstand({
      ...basis,
      vorbelegung: { vorlageId: 1, stunden: null, faehigkeitId: null },
    });
    expect(stand.stunden).toBeNull();
    expect(stand.faehigkeitId).toBeNull();
    expect(stand.hinweis).toBe(true);
  });

  it('fällt auf die Standard-Tätigkeit zurück, wenn die letzte fehlt oder archiviert ist', () => {
    expect(anfangsstand({ ...basis, vorbelegung: { vorlageId: 3, stunden: 4, faehigkeitId: 4 } })).toEqual({
      vorlageId: 1,
      stunden: null,
      faehigkeitId: null,
      hinweis: false,
    });
    expect(anfangsstand({ ...basis, vorbelegung: { vorlageId: 99, stunden: 4, faehigkeitId: 4 } }).vorlageId).toBe(1);
    expect(anfangsstand({ ...basis, vorbelegung: null }).hinweis).toBe(false);
  });

  it('behält die vorgegebene Fähigkeit und lässt eine inaktive aus', () => {
    expect(anfangsstand({ ...basis, faehigkeitVorgabe: 8 }).faehigkeitId).toBe(8);
    expect(anfangsstand({ ...basis, aktiveFaehigkeiten: [] }).faehigkeitId).toBeNull();
    expect(anfangsstand({ ...basis, faehigkeitenAn: false }).faehigkeitId).toBeNull();
  });
});
