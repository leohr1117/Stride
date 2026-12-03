import fs from 'node:fs';
import { expect, test, type Locator, type Page } from './uhr.ts';
import { anmelden } from './helfer.ts';
import { visionsringRechnung, visionsringStand } from '../shared/spiel/vision.ts';

const VISION = 'Freistehend';
const LEVEL = 4242;

interface LvlKante {
  text: string;
  rechts: number;
  vision: boolean;
  projekt: boolean;
  listeOhneMenue: boolean;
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

async function lvlKanten(seite: Page): Promise<LvlKante[]> {
  return seite.locator('main [data-zeile-wert]').evaluateAll((knoten) =>
    knoten.flatMap((knoten) => {
      const text = (knoten.textContent ?? '').trim();
      if (!/^Lvl \d+$/.test(text)) {
        return [];
      }
      const kasten = knoten.getBoundingClientRect();
      if (kasten.width < 1 || kasten.height < 1) {
        return [];
      }
      const zeile = knoten.closest('[data-zeile]');
      const liste = zeile?.closest('.liste') ?? null;
      return [
        {
          text,
          rechts: kasten.right,
          vision: Boolean(zeile?.querySelector('h2')),
          projekt: Boolean(zeile?.querySelector('a[href^="/projekte/"]')),
          listeOhneMenue: !liste?.querySelector('.zeile-menue > button'),
        },
      ];
    }),
  );
}

test.beforeEach(async ({ page }) => {
  await anmelden(page);
});

test('Die rechte Kante aller Level auf Ziele liegt auf einer Linie', async ({ page }, testInfo) => {
  test.setTimeout(120_000);
  const original = await farben(page);
  let visionId: number | null = null;
  let farbenGeaendert = false;
  try {
    const angelegt = await page.request.post('/api/visionen', {
      data: {
        titel: VISION,
        beschreibung: '',
        farbe: '#cc3366',
        woopErgebnis: '',
        woopHindernis: '',
        woopPlan: '',
        level: LEVEL,
      },
    });
    expect(angelegt.ok()).toBe(true);
    visionId = ((await angelegt.json()) as { id: number }).id;

    await page.goto('/ziele');
    await expect(page.getByRole('heading', { name: 'Ziele', level: 1 })).toBeVisible();
    const kopf = page.getByRole('heading', { name: VISION, level: 2 });
    const abschnitt = page.locator('section').filter({ has: kopf });
    await expect(abschnitt).toHaveCount(1);
    await expect(abschnitt.locator('a[href^="/projekte/"]')).toHaveCount(0);
    await expect(page.locator('section').filter({ has: page.locator('a[href^="/projekte/"]') }).first()).toBeVisible();

    if (testInfo.project.name === 'handy') {
      expect(page.viewportSize()?.width).toBe(390);
    }
    const kanten = await lvlKanten(page);
    expect(kanten.some((kante) => kante.vision)).toBe(false);
    expect(kanten.some((kante) => kante.projekt)).toBe(true);
    const rechte = kanten.map((kante) => kante.rechts);
    const spanne = Math.max(...rechte) - Math.min(...rechte);
    expect(spanne, kanten.map((kante) => `${kante.text} ${kante.rechts.toFixed(2)}`).join(', ')).toBeLessThanOrEqual(0.5);
    const kopfZeile = abschnitt.locator('.vision-kopf');
    await expect(kopfZeile.locator('[data-zeile-wert]')).toHaveCount(0);
    const ring = kopfZeile.locator('[data-visionsring]');
    await expect(ring).toBeVisible();
    await expect(ring.locator('[data-visionszahl]')).toHaveText(String(LEVEL));
    await expect(ring.locator('[data-visionszahl]')).not.toContainText('Lvl');
    await expect(ring).toHaveAttribute('data-visionsanteil', 'leer');
    await expect(ring.locator('[data-visionsfuellung]')).toHaveCount(0);
    await expect(ring.locator('[data-visionspunkt]')).toHaveCount(0);
    const ringKasten = await ring.boundingBox();
    const titelKasten = await kopfZeile.locator('h2 button:not([data-visionsring]) span').boundingBox();
    expect(ringKasten && titelKasten && ringKasten.x < titelKasten.x).toBeTruthy();
    expect(Math.round(ringKasten?.width ?? 0)).toBe(44);
    expect(Math.round(ringKasten?.height ?? 0)).toBe(44);
    const mitMenue = page
      .locator('main section')
      .filter({ has: page.locator('[data-visionsring]') })
      .filter({ has: page.locator('.zeile-menue > button') })
      .first();
    await expect(mitMenue.locator('.vision-kopf [data-visionsring]')).toBeVisible();
    await expect(mitMenue.locator('.vision-kopf [data-zeile-wert]')).toHaveCount(0);
    const menueRechts = await page.locator('main .zeile-menue > button').evaluateAll((knoten) =>
      knoten
        .map((knoten) => knoten.getBoundingClientRect())
        .filter((kasten) => kasten.width > 1 && kasten.height > 1)
        .map((kasten) => kasten.right),
    );
    expect(menueRechts.length).toBeGreaterThan(0);
    expect(Math.max(...menueRechts) - Math.min(...menueRechts)).toBeLessThanOrEqual(0.5);

    fs.mkdirSync('tmp-test/ziele-lvl', { recursive: true });
    const aufnahme = async (name: string, breite: number, dunkel: boolean) => {
      await page.setViewportSize({ width: breite, height: breite >= 1440 ? 900 : 844 });
      await page.emulateMedia({ colorScheme: dunkel ? 'dark' : 'light' });
      if (original.eigeneFarben || original.stil !== 'standard') {
        await stelleFarben(page, { ...original, stil: 'standard' }, true);
        farbenGeaendert = true;
      }
      await page.goto('/ziele');
      await expect(page.locator('html')).toHaveAttribute('data-schema', dunkel ? 'dark' : 'light');
      await expect
        .poll(() =>
          page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--flaeche').trim().toLowerCase()),
        )
        .toBe(dunkel ? '#202020' : '#ffffff');
      await expect(page.getByRole('heading', { name: VISION, level: 2 })).toBeVisible();
      await page.evaluate(() => window.scrollTo(0, 0));
      await page.screenshot({ path: `tmp-test/ziele-lvl/${name}-oben.png` });
      if (breite >= 1440) {
        await page.screenshot({ path: `tmp-test/ziele-lvl/${name}-seite.png`, fullPage: true });
      }
      const ziel = page.getByRole('heading', { name: VISION, level: 2 });
      await ziel.evaluate((element) => element.scrollIntoView({ block: 'center', inline: 'nearest' }));
      await page.screenshot({ path: `tmp-test/ziele-lvl/${name}-vision.png` });
    };
    const bilder: ReadonlyArray<readonly [string, number, boolean]> =
      testInfo.project.name === 'handy'
        ? [
            ['390-hell', 390, false],
            ['390-dunkel', 390, true],
            ['360-hell', 360, false],
            ['360-dunkel', 360, true],
          ]
        : [
            ['1440-hell', 1440, false],
            ['1440-dunkel', 1440, true],
          ];
    for (const [name, breite, dunkel] of bilder) {
      await aufnahme(name, breite, dunkel);
    }
  } finally {
    if (visionId !== null) {
      await page.request.delete(`/api/visionen/${visionId}`);
    }
    if (farbenGeaendert) {
      await stelleFarben(page, original, !original.eigeneFarben);
    }
  }
});

const RINGPROBE = 'Ringprobe';
const RINGPROBE_LEVEL = 1000;
const RING_MITTE = 22;
const RING_RADIUS = 19;

interface ZieleAntwort {
  visionen: { id: number; titel: string; level: number | null }[];
  organisationen: { id: number; visionId: number | null }[];
  projekte: {
    id: number;
    visionId: number | null;
    organisationId: number | null;
    archiviert: boolean;
    geschafftAm: string | null;
    meilensteine: number;
    standardVorlageId: number;
  }[];
}

async function zieleLaden(seite: Page): Promise<ZieleAntwort> {
  const antwort = await seite.request.get('/api/ziele');
  expect(antwort.ok()).toBe(true);
  return (await antwort.json()) as ZieleAntwort;
}

async function ringForm(ring: Locator): Promise<{
  anteil: string | null;
  drehung: string | null;
  dash: string | null;
  spur: { fill: string | null; dash: string | null };
  punkt: { cx: number; cy: number } | null;
  punktImRing: { x: number; y: number } | null;
}> {
  return ring.evaluate((element) => {
    const spur = element.querySelector('circle');
    const fuellung = element.querySelector('[data-visionsfuellung]');
    const punkt = element.querySelector('[data-visionspunkt]');
    const kasten = element.getBoundingClientRect();
    const punktKasten = punkt instanceof Element ? punkt.getBoundingClientRect() : null;
    return {
      anteil: element.getAttribute('data-visionsanteil'),
      drehung: fuellung?.getAttribute('transform') ?? null,
      dash: fuellung?.getAttribute('stroke-dasharray') ?? null,
      spur: {
        fill: spur?.getAttribute('fill') ?? null,
        dash: spur?.getAttribute('stroke-dasharray') ?? null,
      },
      punkt:
        punkt instanceof SVGCircleElement
          ? { cx: Number(punkt.getAttribute('cx')), cy: Number(punkt.getAttribute('cy')) }
          : null,
      punktImRing: punktKasten
        ? {
            x: punktKasten.left + punktKasten.width / 2 - kasten.left,
            y: punktKasten.top + punktKasten.height / 2 - kasten.top,
          }
        : null,
    };
  });
}

async function loesche(seite: Page, pfad: string): Promise<void> {
  const antwort = await seite.request.delete(pfad);
  if (antwort.status() !== 204 && antwort.status() !== 404) {
    throw new Error(`Löschen ${pfad} Status ${antwort.status()}`);
  }
}

test('Der Visionsring füllt sich nach Projekten und Meilensteinen', async ({ page }) => {
  test.setTimeout(120_000);
  await page.goto('/ziele');
  await expect(page.getByRole('heading', { name: 'Ziele', level: 1 })).toBeVisible();

  const ruhig = page.locator('section').filter({ has: page.getByRole('heading', { name: 'Ruhiger Alltag', level: 2 }) });
  await expect(ruhig.locator('[data-visionsring]')).toHaveCount(0);
  await expect(ruhig.locator('[data-farbpunkt]').first()).toBeVisible();

  const bestand = await zieleLaden(page);
  const fit = bestand.visionen.find((eintrag) => eintrag.titel === 'Fit und belastbar');
  if (!fit || fit.level === null) {
    throw new Error('Fit und belastbar hat kein Level');
  }
  const fitStand = visionsringStand(fit.id, bestand.projekte, bestand.organisationen);
  const fitRechnung = visionsringRechnung(fitStand);
  expect(fitStand.abgeschlosseneProjekte).toBeGreaterThan(0);
  expect(fitStand.projekte).toBeGreaterThan(fitStand.abgeschlosseneProjekte);
  expect(fitRechnung.anteil).toBeGreaterThan(0);
  expect(fitRechnung.anteil).toBeLessThan(1);
  const fitText = `${fitRechnung.erreicht}/${fitRechnung.alle}`;
  const fitRing = page
    .locator('section')
    .filter({ has: page.getByRole('heading', { name: 'Fit und belastbar', level: 2 }) })
    .locator('.vision-kopf [data-visionsring]');
  await expect(fitRing).toHaveAttribute('data-visionsanteil', fitText);
  await fitRing.scrollIntoViewIfNeeded();
  const fitForm = await ringForm(fitRing);
  expect(fitForm.spur.fill).toBe('none');
  expect(fitForm.spur.dash).toBeNull();
  expect(fitForm.drehung).toBe(`rotate(-90 ${RING_MITTE} ${RING_MITTE})`);
  const fitWinkel = -Math.PI / 2 + (fitRechnung.anteil ?? 0) * Math.PI * 2;
  expect(fitForm.punkt?.cx).toBeCloseTo(RING_MITTE + Math.cos(fitWinkel) * RING_RADIUS, 4);
  expect(fitForm.punkt?.cy).toBeCloseTo(RING_MITTE + Math.sin(fitWinkel) * RING_RADIUS, 4);

  await page.getByRole('button', { name: 'Fit und belastbar', exact: true }).click();
  const fitDialog = page.getByRole('dialog', { name: 'Fit und belastbar' });
  await expect(fitDialog.locator('header [data-farbpunkt]')).toBeVisible();
  await expect(fitDialog.locator('[data-visionsring]')).toHaveAttribute('data-visionsanteil', fitText);
  await expect(fitDialog.locator('[data-visionszahl]')).toHaveText(String(fit.level));
  await page.keyboard.press('Escape');
  await expect(fitDialog).toBeHidden();

  const vorlagenAntwort = await page.request.get('/api/vorlagen');
  expect(vorlagenAntwort.ok()).toBe(true);
  const vorlagen = (await vorlagenAntwort.json()) as { id: number; archiviert: boolean; projektId: number | null }[];
  const vorlage = vorlagen.find((eintrag) => !eintrag.archiviert && eintrag.projektId === null);
  if (!vorlage) {
    throw new Error('Keine freie Vorlage');
  }

  let visionId: number | null = null;
  let mitMeilenstein: number | null = null;
  let offen: number | null = null;
  let eintragId: number | null = null;
  try {
    const angelegt = await page.request.post('/api/visionen', {
      data: {
        titel: RINGPROBE,
        beschreibung: '',
        farbe: '#3366cc',
        woopErgebnis: '',
        woopHindernis: '',
        woopPlan: '',
        level: RINGPROBE_LEVEL,
      },
    });
    expect(angelegt.ok()).toBe(true);
    visionId = ((await angelegt.json()) as { id: number }).id;

    const erstelleProjekt = async (name: string): Promise<number> => {
      const antwort = await page.request.post('/api/projekte', {
        data: {
          name,
          beschreibung: '',
          visionId,
          organisationId: null,
          standardVorlageId: vorlage.id,
        },
      });
      expect(antwort.ok()).toBe(true);
      return ((await antwort.json()) as { id: number }).id;
    };
    mitMeilenstein = await erstelleProjekt('Ringprobe mit Meilenstein');
    offen = await erstelleProjekt('Ringprobe offen');

    const eintrag = await page.request.post('/api/eintraege', {
      data: {
        projektId: mitMeilenstein,
        vorlageId: vorlage.id,
        vorhaben: null,
        abschluss: null,
        erkenntnis: '',
        stunden: null,
        notiz: '',
        meilenstein: true,
        faehigkeitId: null,
        datum: null,
      },
    });
    expect(eintrag.ok()).toBe(true);
    eintragId = ((await eintrag.json()) as { eintrag: { id: number } }).eintrag.id;

    await page.goto('/ziele');
    const kopf = page.getByRole('heading', { name: RINGPROBE, level: 2 });
    const ring = page.locator('section').filter({ has: kopf }).locator('.vision-kopf [data-visionsring]');
    await expect(ring).toBeVisible();
    await expect(ring.locator('[data-visionszahl]')).toHaveText(String(RINGPROBE_LEVEL));
    await ring.scrollIntoViewIfNeeded();
    const form = await ringForm(ring);
    expect(form.anteil).toBe('1/3');
    expect(form.spur.fill).toBe('none');
    expect(form.spur.dash).toBeNull();
    expect(form.drehung).toBe(`rotate(-90 ${RING_MITTE} ${RING_MITTE})`);
    const teile = (form.dash ?? '').split(/[\s,]+/).map(Number);
    const umfang = 2 * Math.PI * RING_RADIUS;
    expect(teile[0] / umfang).toBeCloseTo(1 / 3, 2);
    expect(teile[1] / umfang).toBeCloseTo(2 / 3, 2);
    expect(form.punkt).not.toBeNull();
    expect(form.punkt?.cx ?? 0).toBeGreaterThan(RING_MITTE);
    expect(form.punkt?.cy ?? 0).toBeGreaterThan(RING_MITTE);
    const winkel = -Math.PI / 2 + (1 / 3) * Math.PI * 2;
    expect(form.punkt?.cx).toBeCloseTo(RING_MITTE + Math.cos(winkel) * RING_RADIUS, 4);
    expect(form.punkt?.cy).toBeCloseTo(RING_MITTE + Math.sin(winkel) * RING_RADIUS, 4);
    expect(form.punktImRing).not.toBeNull();
    expect(Math.abs((form.punktImRing?.x ?? 0) - (form.punkt?.cx ?? 0))).toBeLessThanOrEqual(2);
    expect(Math.abs((form.punktImRing?.y ?? 0) - (form.punkt?.cy ?? 0))).toBeLessThanOrEqual(2);

    await kopf.getByRole('button', { name: RINGPROBE, exact: true }).click();
    const dialog = page.getByRole('dialog', { name: RINGPROBE });
    await expect(dialog.locator('header [data-farbpunkt]')).toBeVisible();
    const dialogRing = dialog.locator('[data-visionsring]');
    await expect(dialogRing).toHaveAttribute('data-visionsanteil', '1/3');
    await expect(dialogRing.locator('[data-visionszahl]')).toHaveText(String(RINGPROBE_LEVEL));
    const dialogKasten = await dialogRing.boundingBox();
    expect(Math.round(dialogKasten?.width ?? 0)).toBe(44);
    expect(Math.round(dialogKasten?.height ?? 0)).toBe(44);
    const dialogForm = await ringForm(dialogRing);
    expect(dialogForm.drehung).toBe(`rotate(-90 ${RING_MITTE} ${RING_MITTE})`);
    expect(dialogForm.punkt?.cx ?? 0).toBeGreaterThan(RING_MITTE);
    expect(dialogForm.punkt?.cy ?? 0).toBeGreaterThan(RING_MITTE);
    await page.keyboard.press('Escape');
    await expect(dialog).toBeHidden();

    const archiv = await page.request.patch(`/api/projekte/${mitMeilenstein}`, { data: { archiviert: true } });
    expect(archiv.ok()).toBe(true);
    await page.goto('/ziele');
    const nachArchiv = page
      .locator('section')
      .filter({ has: page.getByRole('heading', { name: RINGPROBE, level: 2 }) })
      .locator('.vision-kopf [data-visionsring]');
    await expect(nachArchiv).toHaveAttribute('data-visionsanteil', '0/1');
    await expect(nachArchiv.locator('[data-visionsfuellung]')).toHaveCount(0);
    await expect(nachArchiv.locator('[data-visionspunkt]')).toHaveCount(0);
    await expect(nachArchiv.locator('[data-visionszahl]')).toHaveText(String(RINGPROBE_LEVEL));
  } finally {
    if (eintragId !== null) {
      await loesche(page, `/api/eintraege/${eintragId}`);
    }
    if (mitMeilenstein !== null) {
      await loesche(page, `/api/projekte/${mitMeilenstein}`);
    }
    if (offen !== null) {
      await loesche(page, `/api/projekte/${offen}`);
    }
    if (visionId !== null) {
      await loesche(page, `/api/visionen/${visionId}`);
    }
  }
});
