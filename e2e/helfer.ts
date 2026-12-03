import { expect, type Locator, type Page, type Response } from '@playwright/test';
import type { Einstellungen } from '../shared/api/einstellungen.ts';
import type { KetteHeute } from '../shared/api/kette.ts';
import type { Vorlage } from '../shared/api/taetigkeiten.ts';
import type { Uebersicht } from '../shared/api/uebersicht.ts';
import { aktiveGewichte, vorschauBetrag, vorschauKettenlaengeAm, type Gewicht } from '../shared/spiel/xp.ts';
import { TEST_PASSWORT } from './testdaten.ts';
import { testJetzt } from './uhr.ts';

async function passwort(): Promise<string> {
  return TEST_PASSWORT;
}

export async function anmelden(seite: Page): Promise<void> {
  await seite.goto('/');
  await seite.locator('input[name="username"]').fill('testvoll');
  await seite.locator('input[name="password"]').fill(await passwort());
  await seite.getByRole('button', { name: 'Anmelden' }).click();
  await seite.getByRole('button', { name: /Eintrag loggen|Log entry/ }).waitFor();
  const sprache = await seite.evaluate(async () => {
    const daten = (await fetch('/api/einstellungen').then((antwort) => antwort.json())) as { sprache: string | null };
    return daten.sprache;
  });
  if (sprache === 'de') {
    return;
  }
  const ok = await seite.evaluate(async () => {
    const antwort = await fetch('/api/einstellungen', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ sprache: 'de' }),
    });
    return antwort.ok;
  });
  expect(ok).toBe(true);
  await seite.reload();
  await seite.getByRole('button', { name: 'Eintrag loggen' }).waitFor();
}

const ANMELDUNG_WARTE_MS = 30_000;

export async function warteAufAnmeldung(seite: Page): Promise<void> {
  await expect
    .poll(() => seite.evaluate(async () => (await fetch('/api/einstellungen')).ok), { timeout: ANMELDUNG_WARTE_MS })
    .toBe(true);
}

export async function ohneSeitlichenUeberlauf(seite: Page): Promise<void> {
  const ueberlauf = await seite.evaluate(
    () => document.documentElement.scrollWidth > document.documentElement.clientWidth + 1,
  );
  expect(ueberlauf).toBe(false);
}

/** Schaltet „Nur Meilensteine“ im Filterblatt aus und übernimmt das. */
export async function meilensteineAus(seite: Page): Promise<void> {
  await seite.getByRole('button', { name: 'Filter', exact: true }).click();
  const blatt = seite.getByRole('dialog', { name: 'Filter' });
  const schalter = blatt.getByRole('switch', { name: 'Nur Meilensteine' });
  if ((await schalter.getAttribute('aria-checked')) === 'true') {
    await schalter.click();
  }
  await blatt.getByRole('button', { name: 'Anwenden' }).click();
  await expect(blatt).toBeHidden();
}

export async function heuteDerWelt(seite: Page): Promise<string> {
  const antwort = await seite.request.get('/api/einstellungen');
  expect(antwort.ok()).toBe(true);
  const daten = (await antwort.json()) as { zeitzone: string | null };
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: daten.zeitzone ?? undefined,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(testJetzt());
}

export type EintragVorschauVorlage = 'standard' | string | { gewichte: readonly Gewicht[]; festeAnteile: boolean };

/** Dieselbe Zahl wie der Eintragen-Knopf für heute: Kette, Erschöpfung, Gewichte. */
export async function eintragVorschauZahl(
  seite: Page,
  stunden: number | null,
  vorlage: EintragVorschauVorlage = 'standard',
): Promise<number> {
  const [ketteAntwort, uebersichtAntwort, einstellungenAntwort] = await Promise.all([
    seite.request.get('/api/kette/heute'),
    seite.request.get('/api/uebersicht'),
    seite.request.get('/api/einstellungen'),
  ]);
  expect(ketteAntwort.ok()).toBe(true);
  expect(uebersichtAntwort.ok()).toBe(true);
  expect(einstellungenAntwort.ok()).toBe(true);
  const kette = (await ketteAntwort.json()) as KetteHeute;
  const uebersicht = (await uebersichtAntwort.json()) as Uebersicht;
  const einstellungen = (await einstellungenAntwort.json()) as Einstellungen;
  const heute = await seite.evaluate(() => {
    const zeitpunkt = new Date();
    const jahr = zeitpunkt.getFullYear();
    const monat = String(zeitpunkt.getMonth() + 1).padStart(2, '0');
    const tag = String(zeitpunkt.getDate()).padStart(2, '0');
    return `${jahr}-${monat}-${tag}`;
  });
  const aktiveTage = uebersicht.heatmap.filter((eintrag) => eintrag.xp > 0).map((eintrag) => eintrag.datum);
  const laenge = vorschauKettenlaengeAm(heute, heute, kette, aktiveTage, einstellungen.funktionen.streak);
  const lage = { kettenLaenge: laenge, erschoepfung: uebersicht.erschoepfungen };
  const attribute = [...uebersicht.attribute, ...uebersicht.status];
  let gewichte: Gewicht[] = [];
  let fest = false;
  if (typeof vorlage === 'object') {
    fest = vorlage.festeAnteile;
    gewichte = aktiveGewichte([...vorlage.gewichte], attribute, einstellungen.funktionen);
  } else {
    const vorlagenAntwort = await seite.request.get('/api/vorlagen');
    expect(vorlagenAntwort.ok()).toBe(true);
    const vorlagen = (await vorlagenAntwort.json()) as Vorlage[];
    const gewaehlt =
      vorlage === 'standard'
        ? vorlagen.find((eintrag) => !eintrag.archiviert && eintrag.projektId === null)
        : vorlagen.find((eintrag) => eintrag.name === vorlage);
    expect(gewaehlt).toBeTruthy();
    if (gewaehlt) {
      fest = gewaehlt.festeAnteile;
      gewichte = aktiveGewichte(gewaehlt.gewichte, attribute, einstellungen.funktionen);
    }
  }
  return vorschauBetrag(stunden, gewichte, fest, lage);
}

export async function auswahlZeilen(
  gruppe: Locator,
  rolle: 'radio' | 'checkbox',
  hoehe: number,
  haken: 'rechts' | 'links',
  halbFett: boolean,
): Promise<void> {
  await expect(gruppe).toHaveAttribute('data-flaeche', '');
  await expect(gruppe.locator('[data-flaeche]')).toHaveCount(0);
  const zeilen = gruppe.getByRole(rolle);
  expect(await zeilen.count()).toBeGreaterThan(0);
  await expect(gruppe.locator(`[role="${rolle}"][aria-checked="true"]`)).not.toHaveCount(0);
  const anzahl = await zeilen.count();
  for (let index = 0; index < anzahl; index += 1) {
    const masse = await zeilen.nth(index).evaluate((element) => {
      const stil = getComputedStyle(element);
      const name = element.querySelector('[data-wahl-name]');
      const zeichen = element.querySelector('svg');
      const nameKasten = name?.getBoundingClientRect();
      const zeichenKasten = zeichen?.getBoundingClientRect();
      const gewichtText = name ? getComputedStyle(name).fontWeight : '400';
      const gewicht = gewichtText === 'normal' ? 400 : Number.parseInt(gewichtText, 10);
      return {
        hoehe: element.getBoundingClientRect().height,
        rand: [stil.borderTopWidth, stil.borderRightWidth, stil.borderBottomWidth, stil.borderLeftWidth],
        radius: stil.borderTopLeftRadius,
        flaeche: stil.backgroundColor,
        gewicht,
        zeichen: zeichenKasten ? zeichenKasten.x : null,
        name: nameKasten ? nameKasten.x : null,
        gewaehlt: element.getAttribute('aria-checked') === 'true',
      };
    });
    expect(Math.abs(masse.hoehe - hoehe)).toBeLessThanOrEqual(1);
    expect(masse.rand).toEqual(['0px', '0px', '0px', '0px']);
    expect(Number.parseFloat(masse.radius)).toBe(0);
    expect(masse.flaeche).toBe('rgba(0, 0, 0, 0)');
    expect(masse.name).not.toBeNull();
    if (masse.gewaehlt) {
      expect(masse.zeichen).not.toBeNull();
      if (haken === 'rechts') {
        expect(masse.zeichen!).toBeGreaterThan(masse.name!);
      } else {
        expect(masse.zeichen!).toBeLessThan(masse.name!);
      }
      if (halbFett) {
        expect(masse.gewicht).toBeGreaterThanOrEqual(600);
      } else {
        expect(masse.gewicht).toBeLessThan(600);
      }
    } else {
      expect(masse.zeichen).toBeNull();
      expect(masse.gewicht).toBeLessThan(600);
    }
  }
}

/** Hört auf die Vorbelegung. Vor dem Öffnen des Eintrag-Dialogs aufrufen. */
export function warteVorbelegung(seite: Page): Promise<Response> {
  return seite.waitForResponse(
    (antwort) =>
      antwort.url().includes('/eintraege/zuletzt') && antwort.request().method() === 'GET' && antwort.ok(),
  );
}

/**
 * Nach der Vorbelegung den früheren Stand: erste Tätigkeit, keine Dauer,
 * keine Fähigkeit, kein Meilenstein. Ohne erste Tätigkeit bleibt die gewählte.
 */
export async function setzeEintragWieVorher(
  dialog: Locator,
  vorbelegung: Response,
  ersteTaetigkeit: boolean,
): Promise<void> {
  await expect(dialog).toBeVisible();
  const daten = (await vorbelegung.json()) as { eintrag: unknown };
  if (daten.eintrag) {
    await expect(dialog.locator('[data-eintrag-zuletzt]')).toBeVisible();
  }
  if (ersteTaetigkeit) {
    const chips = dialog.locator('.eintrag-chips').getByRole('button');
    const anzahl = await chips.count();
    let gewaehlt = false;
    for (let index = 0; index < anzahl; index += 1) {
      const name = (await chips.nth(index).innerText()).trim();
      if (name.startsWith('+')) {
        continue;
      }
      if ((await chips.nth(index).getAttribute('aria-pressed')) !== 'true') {
        await chips.nth(index).click();
      }
      gewaehlt = true;
      break;
    }
    expect(gewaehlt).toBe(true);
  }
  const dauer = dialog.locator('[data-dauer-zeile]').getByRole('button', { pressed: true });
  if ((await dauer.count()) > 0) {
    await dauer.click();
  }
  await expect(dialog.locator('[data-dauer-zeile]').getByRole('button', { pressed: true })).toHaveCount(0);
  const mehr = dialog.getByRole('button', { name: 'Mehr', exact: true });
  if ((await mehr.getAttribute('aria-expanded')) !== 'true') {
    await mehr.click();
  }
  const keine = dialog.locator('[data-gruppe="faehigkeit"]').getByRole('button', { name: 'Keine', exact: true });
  if ((await keine.count()) > 0 && (await keine.getAttribute('aria-pressed')) !== 'true') {
    await keine.click();
  }
  const meilenstein = dialog.getByRole('switch', { name: 'Meilenstein' });
  if ((await meilenstein.count()) > 0 && (await meilenstein.getAttribute('aria-checked')) === 'true') {
    await meilenstein.click();
  }
}
