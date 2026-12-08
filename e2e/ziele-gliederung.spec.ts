import fs from 'node:fs';
import { expect, test, type Locator, type Page } from './uhr.ts';
import { anmelden, ohneSeitlichenUeberlauf } from './helfer.ts';

function nah(wert: number, ziel: number): boolean {
  return Math.abs(wert - ziel) <= 1;
}

function spanne(werte: number[]): number {
  return Math.max(...werte) - Math.min(...werte);
}

async function kante(ziel: Locator): Promise<{ x: number; right: number; height: number }> {
  const kasten = await ziel.boundingBox();
  expect(kasten).not.toBeNull();
  if (!kasten) {
    return { x: 0, right: 0, height: 0 };
  }
  return { x: kasten.x, right: kasten.x + kasten.width, height: kasten.height };
}

interface Farben {
  stil: string;
  primaer: string;
  akzent: string;
  hintergrund: string;
  glimmen: boolean;
  eigeneFarben: boolean;
}

async function farben(seite: Page): Promise<Farben> {
  const antwort = await seite.request.get('/api/einstellungen');
  expect(antwort.ok()).toBe(true);
  return (await antwort.json()) as Farben;
}

async function stelleFarben(seite: Page, daten: Farben, zurueck: boolean): Promise<void> {
  const koerper = zurueck
    ? { stil: daten.stil, glimmen: daten.glimmen, farbenZuruecksetzen: true }
    : {
        stil: daten.stil,
        primaer: daten.primaer,
        akzent: daten.akzent,
        hintergrund: daten.hintergrund,
        glimmen: daten.glimmen,
      };
  const antwort = await seite.request.patch('/api/einstellungen', { data: koerper });
  expect(antwort.ok()).toBe(true);
}

test.beforeEach(async ({ page }) => {
  await anmelden(page);
});

test('Namen unter einer Vision rücken 16 px und 32 px ein, Level und Menü bleiben rechts', async ({ page }, testInfo) => {
  fs.mkdirSync('tmp-test/ziele-gliederung', { recursive: true });
  const original = await farben(page);
  let farbenGeaendert = false;
  await page.goto('/ziele');
  await expect(page.getByRole('heading', { name: 'Ziele', level: 1 })).toBeVisible();

  const fit = page.locator('section').filter({ has: page.getByRole('heading', { name: 'Fit und belastbar', level: 2 }) });
  const visionZeile = fit.locator('[data-zeile]').first();
  const org = fit.locator('[data-ast="organisation"]').filter({ has: page.getByRole('heading', { name: 'Lauftreff', level: 3 }) });
  const orgZeile = org.locator('.organisation-kopf');
  const projekt = org.locator('> .liste [data-zeile]').first();
  const direkt = fit.locator('[data-ast="vision"] [data-zeile]').first();
  await expect(orgZeile).toBeVisible();
  await expect(projekt).toBeVisible();
  await expect(direkt).toBeVisible();

  const vision = await kante(visionZeile);
  const organisation = await kante(orgZeile);
  const unter = await kante(projekt);
  const eben = await kante(direkt);
  const visionName = await kante(visionZeile.locator('h2'));
  const direktName = await kante(direkt.locator('.zeile-titel'));
  const orgName = await kante(orgZeile.locator('h3'));
  const projektName = await kante(projekt.locator('.zeile-titel'));
  expect(nah(organisation.height, 40)).toBe(true);
  expect(nah(eben.x, vision.x)).toBe(true);
  expect(nah(organisation.x, vision.x)).toBe(true);
  expect(nah(unter.x, organisation.x)).toBe(true);
  expect(nah(direktName.x - visionName.x, 16)).toBe(true);
  expect(nah(orgName.x - visionName.x, 16)).toBe(true);
  expect(nah(projektName.x - visionName.x, 32)).toBe(true);

  const visionen = page.locator('main section').filter({ has: page.locator('[data-zeile] h2') });
  const letzte = visionen.last();
  await expect(letzte.locator('[data-zeile] h2')).toBeVisible();
  const projektLvl = await page.locator('main [data-zeile]').evaluateAll((zeilen) =>
    zeilen.flatMap((zeile) => {
      if (zeile.querySelector('h2')) {
        return [];
      }
      const wert = zeile.querySelector('[data-zeile-wert]');
      if (!(wert instanceof HTMLElement)) {
        return [];
      }
      const text = (wert.textContent ?? '').replace(/\s+/g, ' ').trim();
      if (!/^Lvl \d+$/.test(text)) {
        return [];
      }
      const kasten = wert.getBoundingClientRect();
      return kasten.width > 1 ? [kasten.right] : [];
    }),
  );
  const letzteMenue = await kante(letzte.locator('.zeile-menue > button').last());
  const lvlRechts = [
    ...projektLvl,
    (await kante(direkt.locator('[data-zeile-wert]'))).right,
    (await kante(projekt.locator('[data-zeile-wert]'))).right,
  ];
  const menueRechts = [
    (await kante(orgZeile.locator('.zeile-menue > button'))).right,
    (await kante(direkt.locator('.zeile-menue > button'))).right,
    (await kante(projekt.locator('.zeile-menue > button'))).right,
    letzteMenue.right,
  ];
  expect(spanne(lvlRechts)).toBeLessThanOrEqual(0.5);
  expect(spanne(menueRechts)).toBeLessThanOrEqual(0.5);

  const frei = page.locator('section').filter({
    has: page.getByRole('heading', { name: 'Organisationen ohne Vision', exact: true, level: 2 }),
  });
  const freiProjekt = frei.locator('.organisation-einzug [data-zeile]').first();
  await expect(freiProjekt).toBeVisible();
  expect(nah((await kante(freiProjekt)).x - (await kante(frei.locator('.organisation-kopf'))).x, 16)).toBe(true);

  const koepfe = await page.locator('main .organisation-kopf').evaluateAll((knoten) =>
    knoten.map((knoten) => knoten.getBoundingClientRect().height),
  );
  expect(koepfe.length).toBeGreaterThan(0);
  for (const hoehe of koepfe) {
    expect(hoehe).toBeLessThanOrEqual(41);
    expect(nah(hoehe, 40)).toBe(true);
  }

  const punkt = org.locator('h3 [data-farbpunkt]');
  const punktKasten = await punkt.boundingBox();
  expect(punktKasten).not.toBeNull();
  expect(Math.round(punktKasten?.width ?? 0)).toBe(8);
  expect(Math.round(punktKasten?.height ?? 0)).toBe(8);

  const name = await org.locator('h3 span').last().evaluate((element) => {
    const stil = getComputedStyle(element);
    const probe = document.createElement('span');
    probe.style.color = 'var(--leise)';
    document.body.append(probe);
    const leise = getComputedStyle(probe).color;
    probe.remove();
    return {
      schrift: stil.fontSize,
      gewicht: stil.fontWeight,
      leise: stil.color === leise,
    };
  });
  expect(name.schrift).toBe('13px');
  expect(name.gewicht).toBe('600');
  expect(name.leise).toBe(true);

  const menue = await orgZeile.locator('.zeile-menue > button').boundingBox();
  expect(menue).not.toBeNull();
  expect(nah(menue?.width ?? 0, 44)).toBe(true);
  expect(nah(menue?.height ?? 0, 44)).toBe(true);

  const ring = visionZeile.locator('[data-visionsring]');
  await expect(ring).toBeVisible();
  const ringMass = await ring.evaluate((element) => {
    const kasten = element.getBoundingClientRect();
    const kreis = element.querySelector('circle');
    const zahl = element.querySelector('[data-visionszahl]');
    if (!(kreis instanceof SVGCircleElement) || !(zahl instanceof HTMLElement)) {
      return null;
    }
    const titel = element.parentElement?.querySelector('button:not([data-visionsring]) span');
    const kopf = element.closest('h2');
    if (!(titel instanceof HTMLElement) || !(kopf instanceof HTMLElement)) {
      return null;
    }
    const zahlKasten = zahl.getBoundingClientRect();
    const titelKasten = titel.getBoundingClientRect();
    const kopfKasten = kopf.getBoundingClientRect();
    const mitteX = kasten.left + kasten.width / 2;
    const mitteY = kasten.top + kasten.height / 2;
    return {
      breite: kasten.width,
      hoehe: kasten.height,
      fuellung: kreis.getAttribute('fill'),
      strich: kreis.getAttribute('stroke-dasharray'),
      farbe: kreis.getAttribute('stroke'),
      bogen: element.querySelector('[data-levelbogen]') !== null,
      zahlImRing:
        Math.abs(zahlKasten.left + zahlKasten.width / 2 - mitteX) <= 1 &&
        Math.abs(zahlKasten.top + zahlKasten.height / 2 - mitteY) <= 1,
      abstand: titelKasten.left - kasten.right,
      mitte: Math.abs(kasten.top + kasten.height / 2 - (titelKasten.top + titelKasten.height / 2)),
      links: Math.abs(kasten.left - kopfKasten.left) <= 1 && kasten.right <= titelKasten.left + 1,
      imWert: element.closest('[data-zeile-wert]') !== null,
    };
  });
  expect(ringMass).not.toBeNull();
  expect(nah(ringMass?.breite ?? 0, 44)).toBe(true);
  expect(nah(ringMass?.hoehe ?? 0, 44)).toBe(true);
  expect(ringMass?.fuellung).toBe('none');
  expect(ringMass?.strich).toBeNull();
  expect(ringMass?.bogen).toBe(false);
  expect(ringMass?.zahlImRing).toBe(true);
  expect(ringMass?.links).toBe(true);
  expect(ringMass?.imWert).toBe(false);
  expect(nah(ringMass?.abstand ?? 99, 12)).toBe(true);
  expect((ringMass?.mitte ?? 99) <= 1).toBe(true);
  await expect(ring.locator('[data-visionszahl]')).toBeVisible();
  await expect(ring.locator('[data-visionszahl]')).not.toContainText('Lvl');
  await expect(visionZeile.locator('[data-zeile-wert]')).toHaveCount(0);
  await expect(visionZeile.locator('.h-1')).toHaveCount(0);
  const visionsfarbe = await page.evaluate(async () => {
    const antwort = await fetch('/api/ziele');
    if (!antwort.ok) {
      throw new Error('Ziele nicht geladen');
    }
    const koerper = (await antwort.json()) as { visionen: { titel: string; farbe: string }[] };
    return koerper.visionen.find((eintrag) => eintrag.titel === 'Fit und belastbar')?.farbe ?? '';
  });
  expect(ringMass?.farbe).toBe(visionsfarbe);
  const ruhig = page.locator('section').filter({ has: page.getByRole('heading', { name: 'Ruhiger Alltag', level: 2 }) });
  const ruhigKopf = ruhig.locator('.vision-kopf');
  await expect(ruhigKopf.locator('[data-visionsring]')).toHaveCount(0);
  await expect(ruhigKopf.locator('[data-farbpunkt]')).toBeVisible();
  await expect(ruhigKopf.locator('[data-zeile-wert]')).toHaveCount(0);

  const level = await page.locator('main [data-zeile-wert]').evaluateAll((knoten) => {
    const probe = document.createElement('span');
    probe.style.color = 'var(--leise)';
    document.body.append(probe);
    const leise = getComputedStyle(probe).color;
    probe.remove();
    return knoten
      .filter((knoten) => (knoten.textContent ?? '').includes('Lvl'))
      .map((knoten) => {
        const stil = getComputedStyle(knoten);
        return stil.color === leise && knoten.classList.contains('lvl-pille') && stil.borderRadius === '999px';
      });
  });
  expect(level.length).toBeGreaterThan(0);
  expect(level.every(Boolean)).toBe(true);

  const adresse = await projekt.locator('a[href^="/projekte/"]').getAttribute('href');
  const projekte = await page.evaluate(async () => {
    const antwort = await fetch('/api/ziele');
    if (!antwort.ok) {
      throw new Error('Ziele nicht geladen');
    }
    const koerper = (await antwort.json()) as {
      projekte: {
        id: number;
        name: string;
        geschafftAm: string | null;
        standardVorlageId: number | null;
        kette: { laenge: number; angeknackst: boolean };
      }[];
    };
    return koerper.projekte;
  });
  const eintrag = projekte.find((zeile) => zeile.id === Number(adresse?.split('/').pop()));
  expect(eintrag).toBeTruthy();
  const kette = eintrag?.kette;
  const neben = projekt.locator('.zeile-neben');
  const titel = projekt.locator('.zeile-titel');
  await expect(titel).toHaveText(eintrag?.name ?? '');
  await expect(titel).not.toContainText('Abgeschlossen');
  await expect(projekt).not.toContainText('Einträge');
  await expect(projekt).not.toContainText('Vorhaben offen');
  if (kette !== undefined && kette.laenge >= 2) {
    await expect(neben).toHaveCount(1);
    await expect(neben).toHaveText(/^\d[\d.]* Tage/);
    if (kette.angeknackst) {
      await expect(neben).toContainText('angeknackst');
    } else {
      await expect(neben).not.toContainText('angeknackst');
    }
  } else {
    await expect(neben).toHaveCount(0);
  }
  await ohneSeitlichenUeberlauf(page);
  await page.goto(adresse ?? '/ziele');
  const stand = page.locator('[data-projekt-stand]');
  await expect(stand).toContainText(/Eintr/);
  await expect(stand).toContainText('Vorhaben offen');
  if (eintrag?.geschafftAm) {
    await expect(stand).toContainText('Abgeschlossen');
  } else {
    await expect(stand).not.toContainText('Abgeschlossen');
  }
  await page.goto('/ziele');

  const vorlageId = projekte.find((zeile) => zeile.standardVorlageId !== null)?.standardVorlageId;
  expect(vorlageId).toBeTruthy();
  const lose = await page.request.post('/api/projekte', {
    data: {
      name: 'Lose ohne Vision',
      beschreibung: '',
      visionId: null,
      organisationId: null,
      standardVorlageId: vorlageId,
    },
  });
  expect(lose.ok()).toBe(true);
  const loseId = ((await lose.json()) as { id: number }).id;
  try {
    await page.goto('/ziele');
    const ohne = page.locator('section').filter({
      has: page.getByRole('heading', { name: 'Ohne Vision', exact: true, level: 2 }),
    });
    const loseZeile = ohne.locator('[data-zeile]').filter({ hasText: 'Lose ohne Vision' });
    await expect(loseZeile).toBeVisible();
    const polster = await loseZeile
      .locator('.zeilen-text')
      .evaluate((element) => Number.parseFloat(getComputedStyle(element).paddingInlineStart));
    expect(polster).toBe(0);
    expect(nah((await kante(loseZeile.locator('.zeile-titel'))).x, visionName.x)).toBe(true);
  } finally {
    await page.request.delete(`/api/projekte/${loseId}`);
  }

  const breite = testInfo.project.name === 'handy' ? '390' : '1440';
  const aufnahme = async (name: string, dunkel: boolean) => {
    await page.emulateMedia({ colorScheme: dunkel ? 'dark' : 'light' });
    if (original.eigeneFarben || original.stil !== 'standard') {
      await stelleFarben(page, { ...original, stil: 'standard' }, true);
      farbenGeaendert = true;
    }
    await page.goto('/ziele');
    await expect(page.locator('html')).toHaveAttribute('data-schema', dunkel ? 'dark' : 'light');
    await expect(page.getByRole('heading', { name: 'Fit und belastbar', level: 2 })).toBeVisible();
    await expect(page.getByText('Lädt …')).toHaveCount(0);
    await expect
      .poll(() =>
        page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--flaeche').trim().toLowerCase()),
      )
      .toBe(dunkel ? '#202020' : '#ffffff');
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.screenshot({ path: `tmp-test/ziele-gliederung/${name}-oben.png` });
    const ziel = page.locator('main section').filter({ has: page.locator('[data-zeile] h2') }).last();
    await ziel.evaluate((element) => element.scrollIntoView({ block: 'center', inline: 'nearest' }));
    await page.screenshot({ path: `tmp-test/ziele-gliederung/${name}-vision.png` });
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.screenshot({ path: `tmp-test/ziele-gliederung/${name}.png`, fullPage: true });
  };
  try {
    await aufnahme(`${breite}-hell`, false);
    await aufnahme(`${breite}-dunkel`, true);
  } finally {
    if (farbenGeaendert) {
      await stelleFarben(page, original, !original.eigeneFarben);
    }
  }
});

test('Ab fünf Projekten klappt die Vision zu und der nächste Schritt bleibt am Projekt', async ({ page }) => {
  test.setTimeout(60_000);
  const ziele = await page.request.get('/api/ziele');
  expect(ziele.ok()).toBe(true);
  const bestand = (await ziele.json()) as {
    projekte: { standardVorlageId: number | null }[];
  };
  const vorlageId = bestand.projekte.find((zeile) => zeile.standardVorlageId !== null)?.standardVorlageId;
  expect(vorlageId).toBeTruthy();

  const vision = await page.request.post('/api/visionen', {
    data: {
      titel: 'Probevision',
      beschreibung: '',
      farbe: '#a78bfa',
      woopErgebnis: '',
      woopHindernis: '',
      woopPlan: '',
      level: null,
    },
  });
  expect(vision.ok()).toBe(true);
  const visionId = ((await vision.json()) as { id: number }).id;
  const projektIds: number[] = [];
  let vorhabenId: number | null = null;
  try {
    for (let nummer = 1; nummer <= 4; nummer += 1) {
      const angelegt = await page.request.post('/api/projekte', {
        data: {
          name: `Probeprojekt ${nummer}`,
          beschreibung: '',
          visionId,
          organisationId: null,
          standardVorlageId: vorlageId,
        },
      });
      expect(angelegt.ok()).toBe(true);
      projektIds.push(((await angelegt.json()) as { id: number }).id);
    }
    const schritt = await page.request.post(`/api/projekte/${projektIds[0]}/vorhaben`, {
      data: { titel: 'Probeschritt' },
    });
    expect(schritt.ok()).toBe(true);
    vorhabenId = ((await schritt.json()) as { id: number }).id;

    await page.goto('/ziele');
    const abschnitt = page.locator('section').filter({
      has: page.getByRole('heading', { name: 'Probevision', exact: true, level: 2 }),
    });
    await expect(abschnitt).toHaveCount(1);
    for (let nummer = 1; nummer <= 4; nummer += 1) {
      await expect(abschnitt.getByText(`Probeprojekt ${nummer}`, { exact: true })).toBeVisible();
    }
    await expect(abschnitt.getByRole('button', { name: '+4 weitere', exact: true })).toHaveCount(0);
    await expect(abschnitt.getByRole('button', { name: 'Probevision einklappen', exact: true })).toBeVisible();

    const fuenftes = await page.request.post('/api/projekte', {
      data: {
        name: 'Probeprojekt 5',
        beschreibung: '',
        visionId,
        organisationId: null,
        standardVorlageId: vorlageId,
      },
    });
    expect(fuenftes.ok()).toBe(true);
    projektIds.push(((await fuenftes.json()) as { id: number }).id);

    await page.goto('/ziele');
    const zusammen = abschnitt.locator('[data-zeile]').filter({ hasText: '+5 weitere' });
    await expect(zusammen).toBeVisible();
    await expect(zusammen).toHaveText('+5 weitere');
    expect(await zusammen.innerText()).not.toMatch(/[›•·|/]| - | > /);
    expect(nah((await zusammen.boundingBox())?.height ?? 0, 48)).toBe(true);
    await expect(abschnitt.getByRole('button', { name: '+5 weitere', exact: true })).toBeVisible();
    await expect(abschnitt.getByRole('button', { name: 'Probevision ausklappen', exact: true })).toBeVisible();
    for (let nummer = 1; nummer <= 5; nummer += 1) {
      await expect(abschnitt.getByText(`Probeprojekt ${nummer}`, { exact: true })).toHaveCount(0);
    }

    await abschnitt.getByRole('button', { name: '+5 weitere', exact: true }).click();
    for (let nummer = 1; nummer <= 5; nummer += 1) {
      await expect(abschnitt.getByText(`Probeprojekt ${nummer}`, { exact: true })).toBeVisible();
    }
    const zeile = abschnitt.locator('[data-zeile]').filter({ hasText: 'Probeprojekt 1' });
    await expect(zeile.locator('.zeile-titel')).toHaveText('Probeprojekt 1');
    const naechster = zeile.locator('[data-naechster-schritt]');
    await expect(naechster).toHaveText('Als Nächstes, Probeschritt');
    const schrittText = await naechster.innerText();
    expect(schrittText).not.toContain('Probevision');
    expect(schrittText).not.toMatch(/[›•·|/]| - | > /);
    const herkunft = zeile.locator('xpath=ancestor::*[@data-herkunft-projekt][1]');
    await expect(herkunft).toHaveAttribute('data-herkunft-vision', 'Probevision');
    await expect(herkunft).toHaveAttribute('data-herkunft-projekt', 'Probeprojekt 1');
    const kopfKasten = await abschnitt.getByRole('heading', { name: 'Probevision', exact: true, level: 2 }).boundingBox();
    const titelKasten = await zeile.locator('.zeile-titel').boundingBox();
    const schrittKasten = await naechster.boundingBox();
    expect(kopfKasten).not.toBeNull();
    expect(titelKasten).not.toBeNull();
    expect(schrittKasten).not.toBeNull();
    expect((kopfKasten?.y ?? 1) < (titelKasten?.y ?? 0)).toBe(true);
    expect((schrittKasten?.y ?? 0) > (titelKasten?.y ?? 0)).toBe(true);
    expect(Math.abs((schrittKasten?.x ?? 0) - (titelKasten?.x ?? 0))).toBeLessThanOrEqual(2);

    await abschnitt.getByRole('button', { name: 'Probevision einklappen', exact: true }).click();
    await expect(abschnitt.getByRole('button', { name: '+5 weitere', exact: true })).toBeVisible();
    await expect(abschnitt.getByText('Probeprojekt 1', { exact: true })).toHaveCount(0);
  } finally {
    if (vorhabenId !== null) {
      await page.request.delete(`/api/vorhaben/${vorhabenId}`);
    }
    for (const id of projektIds) {
      await page.request.delete(`/api/projekte/${id}`);
    }
    await page.request.delete(`/api/visionen/${visionId}`);
  }
});
