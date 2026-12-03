import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { ausfuehren, eine, mitWelt, schliesseWelt } from '../../db.ts';
import { erstelleProjekt } from '../../services/struktur.ts';
import { aendereVorlage, erstelleVorlage } from '../taetigkeiten/vorlagen.ts';
import { ladeEintragVorbelegung } from './eintraege.ts';

const ordner = mkdtempSync(path.join(tmpdir(), 'stride-zuletzt-'));
const offen: string[] = [];
let nummer = 0;

function welt(): string {
  nummer += 1;
  const datei = path.join(ordner, `${nummer}.db`);
  offen.push(datei);
  return datei;
}

afterEach(() => {
  for (const datei of offen) {
    schliesseWelt(datei);
  }
  offen.length = 0;
});

function attributId(): number {
  const id = eine<{ id: number }>('SELECT id FROM attribute WHERE kennung = ?', 'koerper')?.id;
  if (id === undefined) {
    throw new Error('Körper fehlt.');
  }
  return id;
}

function vorlage(name: string, projektId?: number): number {
  return erstelleVorlage({
    name,
    icon: 'star',
    projektId,
    gewichte: [{ attributId: attributId(), gewicht: 1 }],
  }).id;
}

function eintrag(
  vorlageId: number,
  zeit: string,
  stunden: number | null,
  extras: { projektId?: number | null; faehigkeitId?: number | null; abzug?: number } = {},
): void {
  ausfuehren(
    `INSERT INTO eintraege (projekt_id, vorlage_id, faehigkeit_id, stunden, notiz, nur_abzug, erstellt_am)
     VALUES (?, ?, ?, ?, '', ?, ?)`,
    extras.projektId ?? null,
    vorlageId,
    extras.faehigkeitId ?? null,
    stunden,
    extras.abzug ?? 0,
    zeit,
  );
}

describe('Eintrag-Vorbelegung', () => {
  it('liefert keinen Eintrag, wenn noch nichts eingetragen wurde', () => {
    mitWelt(welt(), () => {
      expect(ladeEintragVorbelegung(null)).toBeNull();
    });
  });

  it('nimmt den jüngsten echten Eintrag und überspringt Abzug und archivierte Tätigkeit', () => {
    mitWelt(welt(), () => {
      const alt = vorlage('Alt');
      const aktuell = vorlage('Aktuell');
      const weg = vorlage('Weg');
      eintrag(alt, '2026-01-01T10:00:00.000Z', 1);
      eintrag(aktuell, '2026-01-02T10:00:00.000Z', 1.5);
      eintrag(weg, '2026-01-03T10:00:00.000Z', 4);
      eintrag(aktuell, '2026-01-04T10:00:00.000Z', 8, { abzug: 1 });
      aendereVorlage(weg, { archiviert: true });
      expect(ladeEintragVorbelegung(null)).toEqual({ vorlageId: aktuell, stunden: 1.5, faehigkeitId: null });
    });
  });

  it('lässt eine archivierte Fähigkeit aus und behält eine aktive', () => {
    mitWelt(welt(), () => {
      const id = vorlage('Tun');
      const faehigkeit = ausfuehren(
        `INSERT INTO faehigkeiten (name, beschreibung, farbe, icon) VALUES ('Kraft', '', '#34d399', 'star')`,
      ).id;
      eintrag(id, '2026-01-01T10:00:00.000Z', 2, { faehigkeitId: faehigkeit });
      expect(ladeEintragVorbelegung(null)?.faehigkeitId).toBe(faehigkeit);
      ausfuehren('UPDATE faehigkeiten SET archiviert = 1 WHERE id = ?', faehigkeit);
      expect(ladeEintragVorbelegung(null)).toEqual({ vorlageId: id, stunden: 2, faehigkeitId: null });
    });
  });

  it('ignoriert auf der allgemeinen Stelle eine Tätigkeit, die nur zu einem Projekt gehört', () => {
    mitWelt(welt(), () => {
      const allgemein = vorlage('Allgemein');
      const projekt = erstelleProjekt({
        name: 'Haus',
        beschreibung: '',
        visionId: null,
        organisationId: null,
        standardVorlageId: allgemein,
      });
      const nurHier = vorlage('Nur hier', projekt.id);
      eintrag(allgemein, '2026-01-01T10:00:00.000Z', 1, { projektId: projekt.id });
      eintrag(nurHier, '2026-01-02T10:00:00.000Z', 4, { projektId: projekt.id });
      expect(ladeEintragVorbelegung(null)).toEqual({ vorlageId: allgemein, stunden: 1, faehigkeitId: null });
    });
  });

  it('nimmt am Projekt den jüngsten passenden Eintrag und nicht den eines anderen Projekts', () => {
    mitWelt(welt(), () => {
      const allgemein = vorlage('Allgemein');
      const haus = erstelleProjekt({
        name: 'Haus',
        beschreibung: '',
        visionId: null,
        organisationId: null,
        standardVorlageId: allgemein,
      });
      const weg = erstelleProjekt({
        name: 'Weg',
        beschreibung: '',
        visionId: null,
        organisationId: null,
        standardVorlageId: allgemein,
      });
      const nurHaus = vorlage('Nur Haus', haus.id);
      eintrag(nurHaus, '2026-01-01T10:00:00.000Z', 2, { projektId: haus.id });
      eintrag(allgemein, '2026-01-02T10:00:00.000Z', 8, { projektId: weg.id });
      expect(ladeEintragVorbelegung(haus.id)).toEqual({ vorlageId: nurHaus, stunden: 2, faehigkeitId: null });
      eintrag(allgemein, '2026-01-03T10:00:00.000Z', 0.5, { projektId: haus.id });
      expect(ladeEintragVorbelegung(haus.id)).toEqual({ vorlageId: allgemein, stunden: 0.5, faehigkeitId: null });
      expect(ladeEintragVorbelegung(weg.id)).toEqual({ vorlageId: allgemein, stunden: 8, faehigkeitId: null });
    });
  });
});
