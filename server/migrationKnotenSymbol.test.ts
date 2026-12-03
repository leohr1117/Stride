import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { afterAll, afterEach, describe, expect, it } from 'vitest';
import { ausfuehren, eine, migriere, mitWelt, schliesseWelt } from './db.ts';
import { aendereEinstellungen } from './features/einstellungen/einstellungen.ts';
import { aendereKnoten, erstelleFaehigkeit, erstelleKnoten, ladeFaehigkeit } from './features/faehigkeiten/faehigkeiten.ts';
import { MIGRATIONEN } from './migrationen.ts';
import { knotenAenderungSchema, knotenSchema } from './validierung.ts';

const ordner = mkdtempSync(path.join(tmpdir(), 'stride-migration-knoten-symbol-'));
const offen: DatabaseSync[] = [];
const welten: string[] = [];
let nummer = 0;

function datenbank(): DatabaseSync {
  nummer += 1;
  const db = new DatabaseSync(path.join(ordner, `${nummer}.db`));
  db.exec('PRAGMA foreign_keys = ON');
  offen.push(db);
  return db;
}

function welt(): string {
  nummer += 1;
  const datei = path.join(ordner, `welt-${nummer}.db`);
  welten.push(datei);
  return datei;
}

function version(db: DatabaseSync): number {
  return (db.prepare('PRAGMA user_version').get() as { user_version: number }).user_version;
}

function spalten(db: DatabaseSync): string[] {
  return (db.prepare(`SELECT name FROM pragma_table_info('skill_knoten') ORDER BY cid`).all() as { name: string }[]).map(
    (zeile) => zeile.name,
  );
}

afterEach(() => {
  for (const db of offen) {
    db.close();
  }
  offen.length = 0;
  for (const datei of welten) {
    schliesseWelt(datei);
  }
  welten.length = 0;
});

afterAll(() => {
  for (const db of offen) {
    db.close();
  }
  for (const datei of welten) {
    schliesseWelt(datei);
  }
});

describe('Symbol am Fähigkeitsknoten', () => {
  it('hängt die Spalte einmal an und lässt bestehende Knoten ohne Symbol', () => {
    const db = datenbank();
    migriere(db, 38);
    expect(version(db)).toBe(38);
    expect(spalten(db)).not.toContain('icon');
    const faehigkeit = db.prepare(`INSERT INTO faehigkeiten (name, beschreibung, farbe, icon) VALUES ('Lesen', '', '#112233', 'book-open')`).run();
    const faehigkeitId = Number(faehigkeit.lastInsertRowid);
    db.prepare(`INSERT INTO skill_knoten (faehigkeit_id, eltern_id, titel, beschreibung) VALUES (?, NULL, 'Kapitel', '')`).run(faehigkeitId);

    migriere(db);
    expect(version(db)).toBe(MIGRATIONEN.length);
    expect(spalten(db)).toContain('icon');
    const info = db.prepare(`SELECT "notnull" AS pflicht, dflt_value AS vorgabe FROM pragma_table_info('skill_knoten') WHERE name = 'icon'`).get() as {
      pflicht: number;
      vorgabe: string | null;
    };
    expect(info.pflicht).toBe(0);
    expect(info.vorgabe).toBeNull();
    const zeile = db.prepare(`SELECT titel, beschreibung, icon FROM skill_knoten WHERE faehigkeit_id = ?`).get(faehigkeitId) as {
      titel: string;
      beschreibung: string;
      icon: string | null;
    };
    expect(zeile).toEqual({ titel: 'Kapitel', beschreibung: '', icon: null });

    migriere(db);
    expect(version(db)).toBe(MIGRATIONEN.length);
    expect(
      db.prepare(`SELECT titel, icon FROM skill_knoten WHERE faehigkeit_id = ?`).get(faehigkeitId),
    ).toEqual({ titel: 'Kapitel', icon: null });
    expect(db.prepare('PRAGMA foreign_key_check').all()).toEqual([]);
  });

  it('speichert ein Symbol und fällt sonst auf keinen Wert zurück', () => {
    expect(knotenSchema.parse({ titel: 'A', beschreibung: '', elternId: null }).icon).toBeUndefined();
    expect(knotenSchema.parse({ titel: 'A', beschreibung: '', elternId: null, icon: null }).icon).toBeNull();
    expect(knotenSchema.parse({ titel: 'A', beschreibung: '', elternId: null, icon: 'dumbbell' }).icon).toBe('dumbbell');
    expect(() => knotenSchema.parse({ titel: 'A', beschreibung: '', elternId: null, icon: 'kein-symbol' })).toThrow();
    expect(knotenAenderungSchema.parse({}).icon).toBeUndefined();
    expect(knotenAenderungSchema.parse({ icon: null }).icon).toBeNull();

    mitWelt(welt(), () => {
      aendereEinstellungen({ funktionen: { faehigkeiten: true } });
      const faehigkeit = erstelleFaehigkeit({ name: 'Lesen', beschreibung: '', farbe: '#112233', icon: 'book-open' });
      const ohne = erstelleKnoten(faehigkeit.id, { titel: 'Ohne', beschreibung: '', elternId: null });
      const leer = ohne.knoten.find((knoten) => knoten.titel === 'Ohne');
      expect(leer?.icon).toBeNull();

      const mit = erstelleKnoten(faehigkeit.id, { titel: 'Mit', beschreibung: '', elternId: null, icon: 'dumbbell' });
      const gesetzt = mit.knoten.find((knoten) => knoten.titel === 'Mit');
      expect(gesetzt?.icon).toBe('dumbbell');
      if (!gesetzt) {
        throw new Error('Knoten fehlt.');
      }

      const bleibend = aendereKnoten(gesetzt.id, { titel: 'Hantel' });
      expect(bleibend.knoten.find((knoten) => knoten.id === gesetzt.id)?.icon).toBe('dumbbell');

      const weg = aendereKnoten(gesetzt.id, { icon: null });
      expect(weg.knoten.find((knoten) => knoten.id === gesetzt.id)?.icon).toBeNull();

      const wieder = aendereKnoten(gesetzt.id, { icon: 'bike' });
      expect(wieder.knoten.find((knoten) => knoten.id === gesetzt.id)?.icon).toBe('bike');

      ausfuehren(`UPDATE skill_knoten SET icon = ? WHERE id = ?`, 'kein-symbol', gesetzt.id);
      expect(eine<{ icon: string | null }>(`SELECT icon FROM skill_knoten WHERE id = ?`, gesetzt.id)?.icon).toBe('kein-symbol');
      expect(ladeFaehigkeit(faehigkeit.id).knoten.find((knoten) => knoten.id === gesetzt.id)?.icon).toBeNull();

      ausfuehren(`UPDATE skill_knoten SET icon = ? WHERE id = ?`, '', gesetzt.id);
      expect(ladeFaehigkeit(faehigkeit.id).knoten.find((knoten) => knoten.id === gesetzt.id)?.icon).toBeNull();
    });
  });
});
