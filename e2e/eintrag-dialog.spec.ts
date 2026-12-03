import fs from 'node:fs';
import type { Attribut } from '../shared/api/attribute.ts';
import type { ChronikSeite } from '../shared/api/eintraege.ts';
import type { Einstellungen } from '../shared/api/einstellungen.ts';
import type { Faehigkeit } from '../shared/api/faehigkeiten.ts';
import { istTypAktiv } from '../shared/spiel/funktionen.ts';
import { expect, test, TESTDATUM, type Locator, type Page } from './uhr.ts';
import { anmelden, eintragVorschauZahl, ohneSeitlichenUeberlauf } from './helfer.ts';

async function ganzInDerReihe(reihe: Locator, chip: Locator): Promise<void> {
  await chip.evaluate((element) => {
    element.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  });
  const kasten = await chip.boundingBox();
  const rahmen = await reihe.boundingBox();
  expect(kasten).not.toBeNull();
  expect(rahmen).not.toBeNull();
  if (!kasten || !rahmen) {
    return;
  }
  expect(kasten.height).toBeGreaterThanOrEqual(48);
  expect(kasten.width).toBeGreaterThan(0);
  if (kasten.width <= rahmen.width + 1) {
    expect(kasten.x).toBeGreaterThanOrEqual(rahmen.x - 1);
    expect(kasten.x + kasten.width).toBeLessThanOrEqual(rahmen.x + rahmen.width + 1);
  }
  const beschnitten = await chip.evaluate((element) => element.scrollWidth - element.clientWidth > 1);
  expect(beschnitten).toBe(false);
}

test('Eintrag-Dialog ist ein Blatt ohne Tipp, mit lesbaren Chips und Info', async ({ page }, testInfo) => {
  fs.mkdirSync('tmp-test/eintrag-dialog', { recursive: true });
  const bild = (name: string) => page.screenshot({ path: `tmp-test/eintrag-dialog/${testInfo.project.name}-${name}.png` });
  await anmelden(page);
  await page.getByRole('button', { name: 'Eintrag loggen' }).click();
  const dialog = page.getByRole('dialog', { name: 'Was hast du getan?' });
  await expect(dialog).toBeVisible();

  await expect(dialog.getByText('Tipp: Wähl ein Vorhaben.')).toHaveCount(0);
  await expect(dialog.getByText('Tipp: Wähl ein Vorhaben oder eine Fähigkeit.')).toHaveCount(0);
  await expect(dialog.getByText('Tipp: Wähl eine Fähigkeit.')).toHaveCount(0);

  const mehr = dialog.getByRole('button', { name: 'Mehr', exact: true });
  await expect(mehr).toBeVisible();
  await expect(mehr).toHaveAttribute('aria-expanded', 'false');
  expect((await mehr.boundingBox())?.height ?? 0).toBeGreaterThanOrEqual(44);
  await expect(dialog.getByText('Tätigkeit', { exact: true })).toBeVisible();
  await expect(dialog.getByRole('group', { name: 'Dauer', exact: true })).toBeVisible();
  await expect(dialog.locator('[data-eintrag="wofuer"]')).toHaveCount(0);
  await mehr.click();
  await expect(mehr).toHaveAttribute('aria-expanded', 'true');
  const wofuer = dialog.locator('[data-eintrag="wofuer"]');
  await expect(wofuer.getByText('Wofür?', { exact: true })).toBeVisible();
  await expect(wofuer.locator('p').filter({ hasText: /^Vorhaben$/ })).toHaveCount(0);
  const rand = await wofuer.evaluate((element) => getComputedStyle(element).borderTopWidth);
  expect(rand).toBe('0px');

  const reihe = dialog.locator('.eintrag-chips');
  const reiheKasten = await reihe.boundingBox();
  const dialogKasten = await dialog.boundingBox();
  expect(reiheKasten).not.toBeNull();
  expect(dialogKasten).not.toBeNull();
  if (reiheKasten && dialogKasten) {
    expect(reiheKasten.x).toBeGreaterThanOrEqual(dialogKasten.x - 1);
    expect(reiheKasten.x + reiheKasten.width).toBeLessThanOrEqual(dialogKasten.x + dialogKasten.width + 1);
  }
  const chips = reihe.getByRole('button');
  const anzahl = await chips.count();
  expect(anzahl).toBeGreaterThan(1);
  for (let index = 0; index < anzahl; index += 1) {
    await ganzInDerReihe(reihe, chips.nth(index));
  }
  await ohneSeitlichenUeberlauf(page);
  await bild('dialog');

  const anlegen = dialog.getByRole('button', { name: '+ Tätigkeit' });
  await anlegen.click();
  const formular = page.getByRole('dialog', { name: 'Tätigkeit anlegen' });
  await expect(formular).toBeVisible();
  await formular.getByRole('button', { name: 'Schließen' }).click();
  await expect(formular).toBeHidden();
  await expect(dialog).toBeVisible();

  const info = dialog.getByRole('button', { name: /^Info/ });
  await info.scrollIntoViewIfNeeded();
  await info.click();
  const hinweis = page.getByRole('tooltip');
  await expect(hinweis).toBeVisible();
  await expect(hinweis).toContainText('Ein großes Ereignis');
  await expect(dialog.getByRole('switch', { name: 'Meilenstein' })).toHaveAttribute('aria-checked', 'false');
  const oben = await hinweis.evaluate((element) => {
    const kasten = element.getBoundingClientRect();
    const x = Math.min(window.innerWidth - 2, Math.max(2, kasten.left + kasten.width / 2));
    const y = Math.min(window.innerHeight - 2, Math.max(2, kasten.top + Math.min(16, kasten.height / 2)));
    const ziel = document.elementFromPoint(x, y);
    return {
      trifft: ziel === element || element.contains(ziel),
      z: Number(getComputedStyle(element).zIndex),
    };
  });
  expect(oben.trifft).toBe(true);
  expect(oben.z).toBeGreaterThan(90);
  await ohneSeitlichenUeberlauf(page);
  await bild('info');
  await page.keyboard.press('Escape');
  await expect(hinweis).toBeHidden();

  const eintragen = dialog.locator('.formular-fuss').getByRole('button', { name: /Eintragen/ });
  await expect(eintragen).toBeEnabled();
  await expect(eintragen).toHaveAccessibleName(/Eintragen \+\d+ XP$/);
  await expect(eintragen).not.toContainText('plus Kette');
  await expect(eintragen).not.toContainText('ca. +');
  await expect(dialog.locator('[data-plus-kette]')).toHaveCount(0);
  await dialog.locator('.formular-felder').evaluate((element) => {
    element.scrollTop = element.scrollHeight;
  });
  const knopf = await eintragen.boundingBox();
  const blatt = await dialog.boundingBox();
  expect(knopf).not.toBeNull();
  expect(blatt).not.toBeNull();
  if (knopf && blatt) {
    expect(knopf.y).toBeGreaterThanOrEqual(blatt.y);
    expect(knopf.y + knopf.height).toBeLessThanOrEqual(blatt.y + blatt.height + 1);
  }
  await bild('fuss');
});

async function loescheEintraegeDerVorlage(page: Page, vorlageId: number): Promise<void> {
  if (vorlageId <= 0) {
    return;
  }
  let cursor: string | null = null;
  const gesehen = new Set<string>();
  for (;;) {
    const parameter = new URLSearchParams({ limit: '100' });
    if (cursor !== null) {
      parameter.set('cursor', cursor);
    }
    const antwort = await page.request.get(`/api/eintraege?${parameter.toString()}`);
    if (!antwort.ok()) {
      return;
    }
    const daten = (await antwort.json()) as ChronikSeite;
    for (const zeile of daten.eintraege) {
      if (zeile.typ === 'eintrag' && zeile.eintrag.vorlageId === vorlageId) {
        await page.request.delete(`/api/eintraege/${zeile.eintrag.id}`);
      }
    }
    if (daten.naechsterCursor === null || gesehen.has(daten.naechsterCursor)) {
      return;
    }
    gesehen.add(daten.naechsterCursor);
    cursor = daten.naechsterCursor;
  }
}

async function loescheNamen(page: Page, namen: readonly string[]): Promise<void> {
  const antwort = await page.request.get('/api/vorlagen');
  if (!antwort.ok()) {
    return;
  }
  const vorlagen = (await antwort.json()) as { id: number; name: string }[];
  for (const vorlage of vorlagen) {
    if (namen.includes(vorlage.name)) {
      await page.request.delete(`/api/vorlagen/${vorlage.id}`);
    }
  }
}

async function aktivesAttribut(page: Page): Promise<number> {
  const attributAntwort = await page.request.get('/api/attribute');
  const einstellungenAntwort = await page.request.get('/api/einstellungen');
  expect(attributAntwort.ok()).toBe(true);
  expect(einstellungenAntwort.ok()).toBe(true);
  const attribute = (await attributAntwort.json()) as Attribut[];
  const einstellungen = (await einstellungenAntwort.json()) as Einstellungen;
  const treffer = attribute.find(
    (attribut) => !attribut.archiviert && istTypAktiv(einstellungen.funktionen, attribut.typ),
  );
  expect(treffer).toBeTruthy();
  if (!treffer) {
    throw new Error('Kein aktives Attribut.');
  }
  return treffer.id;
}

async function legeFest(page: Page, name: string, attributId: number, gewicht: number): Promise<void> {
  const antwort = await page.request.post('/api/vorlagen', {
    data: {
      name,
      icon: 'rocket',
      festeAnteile: true,
      gewichte: [{ attributId, gewicht }],
    },
  });
  expect(antwort.ok()).toBe(true);
}

test('Der Eintragen-Knopf zeigt die wirksame XP, feste Prozente ändern die Zahl', async ({ page }, testInfo) => {
  const halb = `Vorschau Hälfte ${testInfo.project.name}`;
  const ganz = `Vorschau Ganz ${testInfo.project.name}`;
  const namen = [halb, ganz];
  fs.mkdirSync('tmp-test/eintrag-xp', { recursive: true });
  await anmelden(page);
  await loescheNamen(page, namen);
  try {
    const attributId = await aktivesAttribut(page);
    await legeFest(page, halb, attributId, 50);
    await legeFest(page, ganz, attributId, 100);
    const halbXp = await eintragVorschauZahl(page, 0.5, {
      gewichte: [{ attributId, gewicht: 50 }],
      festeAnteile: true,
    });
    const ganzXp = await eintragVorschauZahl(page, 0.5, {
      gewichte: [{ attributId, gewicht: 100 }],
      festeAnteile: true,
    });
    expect(halbXp).toBeLessThan(ganzXp);
    await page.reload();
    await expect(page.getByRole('button', { name: 'Eintrag loggen' })).toBeVisible();
    await page.getByRole('button', { name: 'Eintrag loggen' }).click();
    const dialog = page.getByRole('dialog', { name: 'Was hast du getan?' });
    await expect(dialog).toBeVisible();
    const halbStunde = dialog.getByRole('button', { name: '30 Min', exact: true });
    if ((await halbStunde.getAttribute('aria-pressed')) !== 'true') {
      await halbStunde.click();
    }
    await expect(halbStunde).toHaveAttribute('aria-pressed', 'true');
    const chips = dialog.locator('.eintrag-chips');
    const haelfte = chips.getByRole('button', { name: halb, exact: true });
    await haelfte.scrollIntoViewIfNeeded();
    await haelfte.click();
    await expect(haelfte).toHaveAttribute('aria-pressed', 'true');
    await expect(dialog.getByRole('button', { name: `Eintragen +${halbXp} XP`, exact: true })).toBeVisible();
    await page.screenshot({ path: `tmp-test/eintrag-xp/${testInfo.project.name}-haelfte.png` });
    const volle = chips.getByRole('button', { name: ganz, exact: true });
    await volle.scrollIntoViewIfNeeded();
    await volle.click();
    await expect(volle).toHaveAttribute('aria-pressed', 'true');
    await expect(dialog.getByRole('button', { name: `Eintragen +${ganzXp} XP`, exact: true })).toBeVisible();
    await page.screenshot({ path: `tmp-test/eintrag-xp/${testInfo.project.name}-ganz.png` });
  } finally {
    await loescheNamen(page, namen);
  }
});

test.describe(() => {
  let aufraeumName = '';
  let aufraeumVorlage = 0;

  test.afterEach(async ({ page }) => {
    const name = aufraeumName;
    const vorlageId = aufraeumVorlage;
    aufraeumName = '';
    aufraeumVorlage = 0;
    if (name === '') {
      return;
    }
    await loescheEintraegeDerVorlage(page, vorlageId);
    await loescheNamen(page, [name]);
  });

  test('Der nächste Eintrag übernimmt Tätigkeit und Dauer', async ({ page }, testInfo) => {
    const name = `Letztes Mal ${testInfo.project.name}`;
    const notiz = `Merkzettel ${testInfo.project.name}`;
    aufraeumName = name;
    aufraeumVorlage = 0;
    await anmelden(page);
    const vorhanden = await page.request.get('/api/vorlagen');
    if (vorhanden.ok()) {
      const liste = (await vorhanden.json()) as { id: number; name: string }[];
      const alt = liste.find((eintrag) => eintrag.name === name);
      if (alt) {
        await loescheEintraegeDerVorlage(page, alt.id);
      }
    }
    await loescheNamen(page, [name]);
    let vorlageId = 0;
    const attributId = await aktivesAttribut(page);
    await legeFest(page, name, attributId, 100);
    const vorlagenAntwort = await page.request.get('/api/vorlagen');
    expect(vorlagenAntwort.ok()).toBe(true);
    const vorlagen = (await vorlagenAntwort.json()) as { id: number; name: string }[];
    vorlageId = vorlagen.find((eintrag) => eintrag.name === name)?.id ?? 0;
    aufraeumVorlage = vorlageId;
    expect(vorlageId).toBeGreaterThan(0);
    const faehigAntwort = await page.request.get('/api/faehigkeiten');
    expect(faehigAntwort.ok()).toBe(true);
    const faehigkeit = ((await faehigAntwort.json()) as Faehigkeit[]).find((eintrag) => !eintrag.archiviert);

    await page.getByRole('button', { name: 'Eintrag loggen' }).click();
    const dialog = page.getByRole('dialog', { name: 'Was hast du getan?' });
    await expect(dialog).toBeVisible();
    const chip = dialog.locator('.eintrag-chips').getByRole('button', { name, exact: true });
    await chip.scrollIntoViewIfNeeded();
    await chip.click();
    const halb = dialog.getByRole('button', { name: '30 Min', exact: true });
    if ((await halb.getAttribute('aria-pressed')) !== 'true') {
      await halb.click();
    }
    await expect(halb).toHaveAttribute('aria-pressed', 'true');
    await dialog.getByRole('button', { name: 'Mehr', exact: true }).click();
    await dialog.getByRole('textbox', { name: 'Notiz', exact: true }).fill(notiz);
    const schalter = dialog.getByRole('switch', { name: 'Meilenstein' });
    await schalter.click();
    await expect(schalter).toHaveAttribute('aria-checked', 'true');
    if (faehigkeit) {
      await dialog
        .locator('[data-gruppe="faehigkeit"]')
        .getByRole('button', { name: faehigkeit.name, exact: true })
        .click();
    }
    await dialog.getByRole('button', { name: /Eintragen \+\d+ XP \+ Meilenstein$/ }).click();
    await expect(dialog).toBeHidden();
    const weiter = page.getByRole('button', { name: 'Weiter', exact: true });
    if (await weiter.isVisible().catch(() => false)) {
      await weiter.click();
    }

    await page.getByRole('button', { name: 'Eintrag loggen' }).click();
    const wieder = page.getByRole('dialog', { name: 'Was hast du getan?' });
    await expect(wieder).toBeVisible();
    await expect(wieder.locator('.eintrag-chips').getByRole('button', { name, exact: true })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    await expect(wieder.getByRole('button', { name: '30 Min', exact: true })).toHaveAttribute('aria-pressed', 'true');
    await expect(wieder.locator('[data-eintrag-zuletzt]')).toHaveText('Wie beim letzten Mal');
    await wieder.getByRole('button', { name: 'Mehr', exact: true }).click();
    await expect(wieder.getByRole('textbox', { name: 'Notiz', exact: true })).toHaveValue('');
    await expect(wieder.getByRole('switch', { name: 'Meilenstein' })).toHaveAttribute('aria-checked', 'false');
    await expect(
      wieder.locator('[data-gruppe="wofuer"]').getByRole('button', { name: 'Keins', exact: true }),
    ).toHaveAttribute('aria-pressed', 'true');
    await expect(wieder.getByLabel('Datum, Heute')).toHaveValue(TESTDATUM);
    if (faehigkeit) {
      await expect(
        wieder.locator('[data-gruppe="faehigkeit"]').getByRole('button', { name: faehigkeit.name, exact: true }),
      ).toHaveAttribute('aria-pressed', 'true');
    }
    await expect(wieder.getByRole('button', { name: /Nachtragen/ })).toHaveCount(0);
    await expect(wieder.getByRole('button', { name: /\+ Meilenstein/ })).toHaveCount(0);
    const warten = page.waitForResponse(
      (antwort) => antwort.url().includes('/api/eintraege') && antwort.request().method() === 'POST',
    );
    await wieder.getByRole('button', { name: /Eintragen \+\d+ XP$/ }).click();
    const antwort = await warten;
    expect(antwort.ok()).toBe(true);
    const koerper = (await antwort.json()) as {
      eintrag: {
        vorlageId: number;
        stunden: number | null;
        notiz: string;
        meilenstein: boolean;
        vorhaben: unknown;
        erstelltAm: string;
        faehigkeit: { name: string } | null;
      };
    };
    expect(koerper.eintrag.vorlageId).toBe(vorlageId);
    expect(koerper.eintrag.stunden).toBe(0.5);
    expect(koerper.eintrag.notiz).toBe('');
    expect(koerper.eintrag.meilenstein).toBe(false);
    expect(koerper.eintrag.vorhaben).toBeNull();
    expect(koerper.eintrag.erstelltAm.startsWith(TESTDATUM)).toBe(true);
    if (faehigkeit) {
      expect(koerper.eintrag.faehigkeit?.name).toBe(faehigkeit.name);
    }
    await expect(wieder).toBeHidden();
  });
});
