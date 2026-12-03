import { expect, test, type Page } from './uhr.ts';
import { anmelden, ohneSeitlichenUeberlauf } from './helfer.ts';

interface ZielProjekt {
  id: number;
  name: string;
  archiviert: boolean;
  kette: { laenge: number };
}

interface ZielVorhaben {
  id: number;
  projektId: number | null;
  titel: string;
  status: string;
  erstelltAm: string;
  letzteAktivitaet?: string;
}

function spaeter(kandidat: ZielVorhaben, bisher: ZielVorhaben): boolean {
  const zeit = kandidat.letzteAktivitaet ?? kandidat.erstelltAm;
  const alt = bisher.letzteAktivitaet ?? bisher.erstelltAm;
  if (zeit !== alt) {
    return zeit > alt;
  }
  return kandidat.id > bisher.id;
}

function naechsterTitel(vorhaben: ZielVorhaben[], projektId: number): string | null {
  let beste: ZielVorhaben | null = null;
  for (const eintrag of vorhaben) {
    if (eintrag.projektId !== projektId || eintrag.status !== 'offen' || eintrag.titel.trim() === '') {
      continue;
    }
    if (!beste || spaeter(eintrag, beste)) {
      beste = eintrag;
    }
  }
  return beste?.titel ?? null;
}

async function pruefeNaechsteSchritte(seite: Page): Promise<void> {
  const antwort = await seite.request.get('/api/ziele');
  expect(antwort.ok()).toBe(true);
  const bestand = (await antwort.json()) as { projekte: ZielProjekt[]; vorhaben: ZielVorhaben[] };
  const sichtbar = bestand.projekte.filter((projekt) => !projekt.archiviert);
  expect(sichtbar.some((projekt) => naechsterTitel(bestand.vorhaben, projekt.id) !== null)).toBe(true);
  for (const projekt of sichtbar) {
    const zeile = seite.locator('main [data-zeile]').filter({ has: seite.locator(`a[href="/projekte/${projekt.id}"]`) });
    await expect(zeile).toHaveCount(1);
    await expect(zeile.locator('.zeile-titel')).toHaveText(projekt.name);
    await expect(zeile.locator('[data-zeile-wert]')).toHaveText(/^Lvl \d+$/);
    await expect(zeile).not.toContainText('Vorhaben offen');
    await expect(zeile).not.toContainText(/\d+\s+Einträge/);
    const titel = naechsterTitel(bestand.vorhaben, projekt.id);
    const schritt = zeile.locator('[data-naechster-schritt]');
    const kette = zeile.locator('.zeile-neben');
    const mitKette = projekt.kette.laenge >= 2;
    if (titel) {
      const text = `Als Nächstes, ${titel}`;
      await expect(schritt).toHaveCount(1);
      await expect(schritt).toHaveText(text);
      await expect(zeile).toHaveAttribute('data-zeilen', '2');
      const nameKasten = await zeile.locator('.zeile-titel').boundingBox();
      const schrittKasten = await schritt.boundingBox();
      expect(nameKasten && schrittKasten).toBeTruthy();
      if (nameKasten && schrittKasten) {
        expect(schrittKasten.y).toBeGreaterThan(nameKasten.y + nameKasten.height - 4);
        expect(Math.abs(schrittKasten.x - nameKasten.x)).toBeLessThanOrEqual(2);
      }
      const leise = await schritt.evaluate((element) => {
        const probe = document.createElement('span');
        probe.style.color = 'var(--leise)';
        element.append(probe);
        const soll = getComputedStyle(probe).color;
        probe.remove();
        return { farbe: getComputedStyle(element).color, soll };
      });
      expect(leise.farbe).toBe(leise.soll);
    } else {
      await expect(schritt).toHaveCount(0);
      await expect(zeile).toHaveAttribute('data-zeilen', mitKette ? '2' : '1');
    }
    if (mitKette) {
      await expect(kette).toHaveCount(1);
      await expect(kette).toHaveText(/^\d[\d.]* Tage(?: · angeknackst)?$/);
      await expect(kette.locator('[data-naechster-schritt]')).toHaveCount(0);
      if (titel) {
        const schrittKasten = await schritt.boundingBox();
        const ketteKasten = await kette.boundingBox();
        expect(schrittKasten && ketteKasten).toBeTruthy();
        if (schrittKasten && ketteKasten) {
          expect(ketteKasten.y - schrittKasten.y).toBeGreaterThan(8);
        }
      }
    } else {
      await expect(kette).toHaveCount(0);
    }
    const kasten = await zeile.boundingBox();
    expect(Math.round(kasten?.height ?? 0)).toBe(titel || mitKette ? 64 : 48);
  }
}

test.beforeEach(async ({ page }) => {
  await anmelden(page);
});

async function kopfSlot(seite: Page): Promise<{ anzeige: string; breite: number; abstand: number | null; polster: number }> {
  return seite.locator('header.mobilkopf').evaluate((kopf) => {
    const innen = kopf.querySelector(':scope > div');
    const slot = kopf.querySelector('[data-kopf-aktion]');
    const profil = kopf.querySelector('a[href="/charakter"]');
    if (!innen || !slot) {
      return { anzeige: '', breite: -1, abstand: null, polster: -1 };
    }
    const slotKasten = slot.getBoundingClientRect();
    const innenKasten = innen.getBoundingClientRect();
    const polster = parseFloat(getComputedStyle(innen).paddingRight);
    const profilKasten = profil?.getBoundingClientRect();
    return {
      anzeige: getComputedStyle(slot).display,
      breite: slotKasten.width,
      abstand: profilKasten ? innenKasten.right - polster - profilKasten.right : null,
      polster,
    };
  });
}

test('Ziele, Laufend und Projekt folgen der Liste', async ({ page }, testInfo) => {
  const bild = (name: string) =>
    page.screenshot({ path: `tmp-test/ziele-aufbau/${testInfo.project.name}-${name}.png`, fullPage: true });

  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Heute', level: 1 })).toBeVisible();
  const slot = await kopfSlot(page);
  expect(slot.anzeige).toBe('contents');
  expect(slot.breite).toBe(0);
  expect(slot.abstand).not.toBeNull();
  expect(Math.abs(slot.abstand ?? 99)).toBeLessThanOrEqual(1);
  expect(slot.polster).toBe(testInfo.project.name === 'handy' ? 16 : 32);

  await page.goto('/ziele');
  await expect(page.getByRole('heading', { name: 'Ziele', level: 1 })).toBeVisible();
  await page.getByRole('button', { name: 'Neu', exact: true }).click();
  const menue = page.getByRole('menu', { name: 'Neu' });
  await expect(menue.getByRole('menuitem')).toHaveText(['Vision', 'Organisation', 'Projekt']);
  await expect(menue.getByRole('menuitem', { name: 'Vorhaben' })).toHaveCount(0);
  await page.keyboard.press('Escape');
  await page.getByRole('link', { name: /Laufend · \d/ }).click();
  await expect(page).toHaveURL(/\/laufend$/);
  await expect(page.getByRole('heading', { name: 'Laufend', level: 1 })).toBeVisible();
  await expect(page.getByText('Lädt …')).toHaveCount(0);
  await expect(page.locator('main [data-boss-ring]').first()).toBeVisible();
  await expect(page.getByRole('button', { name: 'Weiter', exact: true }).first()).toBeVisible();
  await ohneSeitlichenUeberlauf(page);
  await bild('laufend');
  const bossZeile = page.locator('main .zeile').filter({ has: page.locator('[data-boss-ring]') }).first();
  const bossTitel = (await bossZeile.locator('p').first().innerText()).trim();
  await bossZeile.getByRole('button', { name: bossTitel, exact: true }).click();
  const blatt = page.getByRole('dialog', { name: 'Boss', exact: true });
  const stand = blatt.locator('[data-boss-stand]');
  await expect(stand.getByText(/Erwacht · seit |Entsteht · /).first()).toBeVisible();
  await expect(stand.getByText(/\d+ Eintr(ag|äge) · .+ Std/).first()).toBeVisible();
  await blatt.getByRole('button', { name: 'Schließen', exact: true }).click();
  await expect(blatt).toBeHidden();

  await page.goto('/ziele');
  await expect(page.getByText('Lädt …')).toHaveCount(0);
  const visionen = page.locator('main section').filter({ has: page.locator('[data-zeile] h2') });
  expect(await visionen.count()).toBeGreaterThan(0);
  const flaechen = await visionen.evaluateAll((knoten) =>
    knoten.map((knoten) => knoten.querySelectorAll('[data-flaeche]').length),
  );
  expect(flaechen.every((zahl) => zahl === 1)).toBe(true);
  const fit = page.locator('section').filter({ has: page.getByRole('heading', { name: 'Fit und belastbar', level: 2 }) });
  const kopf = fit.locator('.vision-kopf');
  const ring = kopf.locator('[data-visionsring]');
  await expect(ring).toBeVisible();
  await expect(kopf.locator('[data-zeile-wert]')).toHaveCount(0);
  await expect(kopf.locator('[data-farbpunkt]')).toHaveCount(0);
  await expect(fit.locator('[data-levelbogen]')).toHaveCount(0);
  await expect(fit.locator('.h-1')).toHaveCount(0);
  const lage = await ring.evaluate((element) => {
    const kasten = element.getBoundingClientRect();
    const titel = element.parentElement?.querySelector('button:not([data-visionsring]) span');
    if (!(titel instanceof HTMLElement)) {
      return null;
    }
    const titelKasten = titel.getBoundingClientRect();
    return {
      breite: kasten.width,
      hoehe: kasten.height,
      abstand: titelKasten.left - kasten.right,
      links: kasten.right <= titelKasten.left + 1,
    };
  });
  expect(lage).not.toBeNull();
  expect(Math.abs((lage?.breite ?? 0) - 44)).toBeLessThanOrEqual(1);
  expect(Math.abs((lage?.hoehe ?? 0) - 44)).toBeLessThanOrEqual(1);
  expect(lage?.links).toBe(true);
  expect(Math.abs((lage?.abstand ?? 99) - 12)).toBeLessThanOrEqual(1);
  const zahl = ring.locator('[data-visionszahl]');
  await expect(zahl).toBeVisible();
  await expect(zahl).not.toContainText('Lvl');
  await page.getByRole('button', { name: 'Fit und belastbar', exact: true }).click();
  const vision = page.getByRole('dialog', { name: 'Fit und belastbar' });
  await expect(vision).toBeVisible();
  await vision.getByRole('button', { name: 'Aktionen für Fit und belastbar', exact: true }).click();
  await expect(page.getByRole('menuitem', { name: 'Bearbeiten', exact: true })).toBeVisible();
  await page.keyboard.press('Escape');
  await page.keyboard.press('Escape');
  await pruefeNaechsteSchritte(page);
  await ohneSeitlichenUeberlauf(page);
  await bild('ziele');

  await page.getByRole('link', { name: /App bauen/ }).click();
  await expect(page).toHaveURL(/\/projekte\/\d+$/);
  await expect(page.getByRole('button', { name: 'Projekt bearbeiten', exact: true })).toHaveCount(0);
  const name = (await page.locator('[data-projektname]').innerText()).trim();
  await page.getByRole('button', { name: `Aktionen für ${name}`, exact: true }).click();
  await expect(page.getByRole('menuitem', { name: 'Bearbeiten', exact: true })).toBeVisible();
  await expect(page.getByRole('menuitem', { name: 'Archivieren', exact: true })).toBeVisible();
  await page.keyboard.press('Escape');

  await expect(page.getByText('Neues Vorhaben', { exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Hinzufügen', exact: true })).toBeVisible();
  const vorhaben = page.locator('main .rounded-2xl').first();
  await vorhaben.getByRole('button', { name: /Aktionen für/ }).click();
  await expect(page.getByRole('menuitem', { name: 'Umbenennen', exact: true })).toBeVisible();
  await expect(page.getByRole('menuitem', { name: 'Loslassen', exact: true })).toBeVisible();
  await page.keyboard.press('Escape');

  const nurHier = page.locator('section').filter({ has: page.getByRole('heading', { name: 'Nur für dieses Projekt' }) });
  await expect(nurHier.getByRole('button', { name: '+ Tätigkeit nur für dieses Projekt', exact: true })).toBeVisible();
  const basis = page.getByRole('heading', { name: 'Basis', exact: true });
  if (await basis.count()) {
    await expect(page.getByRole('button', { name: '+ Basis-Aufgabe', exact: true })).toBeVisible();
  }
  const investition = page.locator('#projekt-investition');
  if (await investition.count()) {
    await expect(investition).toContainText(/Aus|\+\d+ %/);
  }
  await ohneSeitlichenUeberlauf(page);
  await bild('projekt');

  const ziel = await page.evaluate(async () => {
    const ziele = (await fetch('/api/ziele').then((antwort) => antwort.json())) as {
      projekte: { id: number; name: string; archiviert: boolean }[];
    };
    return ziele.projekte.find((eintrag) => !eintrag.archiviert) ?? null;
  });
  expect(ziel).not.toBeNull();
  if (!ziel) {
    return;
  }
  try {
    const archiv = await page.request.patch(`/api/projekte/${ziel.id}`, { data: { archiviert: true } });
    expect(archiv.ok()).toBe(true);
    await page.evaluate(() => {
      localStorage.removeItem('stride.eingeklappt.ziele-archiv');
      localStorage.removeItem('ascend.eingeklappt.ziele-archiv');
    });
    await page.goto('/ziele');
    const knopf = page.getByRole('button', { name: 'Archiv', exact: true });
    await expect(knopf).toHaveAttribute('aria-expanded', 'false');
    await knopf.click();
    await expect(page.getByRole('link', { name: ziel.name }).first()).toBeVisible();
    await ohneSeitlichenUeberlauf(page);
    await bild('archiv');
  } finally {
    await page.request.patch(`/api/projekte/${ziel.id}`, { data: { archiviert: false } });
  }
});
