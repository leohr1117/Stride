import { expect, test } from './uhr.ts';
import { anmelden } from './helfer.ts';

test.beforeEach(async ({ page }) => {
  await anmelden(page);
});

test('Symbolauswahl zeigt 15 Themen, sucht deutsch und lässt Funken aus', async ({ page }) => {
  await page.goto('/mehr/inhalte');
  await page.getByRole('button', { name: '+ Tätigkeit anlegen', exact: true }).click();
  const formular = page.getByRole('dialog', { name: 'Tätigkeit anlegen' });
  const zeile = formular.getByRole('combobox', { name: /^Symbol · / });
  await expect(zeile.locator('.lucide-sparkles')).toBeVisible();
  await zeile.click();
  const raster = page.getByRole('dialog', { name: 'Symbol', exact: true });
  await expect(raster.getByRole('heading', { level: 3 })).toHaveCount(15);
  await expect(raster.getByRole('heading', { name: 'Sport und Bewegung', exact: true })).toBeVisible();
  await expect(raster.getByRole('heading', { name: 'Reisen', exact: true })).toBeVisible();
  await expect(raster.getByRole('gridcell', { name: 'sparkles', exact: true })).toHaveCount(0);
  const hantel = raster.getByRole('gridcell', { name: 'Hantel', exact: true });
  await expect(hantel).toBeFocused();
  const kasten = await hantel.boundingBox();
  expect(kasten).not.toBeNull();
  expect(Math.round(kasten?.width ?? 0)).toBeGreaterThanOrEqual(44);
  expect(Math.round(kasten?.height ?? 0)).toBeGreaterThanOrEqual(44);
  await page.keyboard.press('ArrowRight');
  await expect(raster.getByRole('gridcell', { name: 'Fahrrad', exact: true })).toBeFocused();

  const suche = raster.getByRole('textbox', { name: 'Symbol suchen', exact: true });
  await suche.fill('segel');
  await expect(raster.getByRole('gridcell', { name: 'Segelboot', exact: true })).toBeVisible();
  await expect(raster.getByRole('heading', { name: 'Reisen', exact: true })).toHaveCount(0);
  await expect(raster.getByRole('gridcell', { name: 'Hantel', exact: true })).toHaveCount(0);

  await suche.fill('blatt');
  await raster.getByRole('gridcell', { name: 'Blatt', exact: true }).click();
  await expect(raster).toBeHidden();
  await expect(zeile.locator('.lucide-leaf')).toBeVisible();
  await expect(formular.locator('[data-symbol-raster]')).toHaveCount(0);
});

test('das aria-label folgt der Sprache, die Suche bleibt deutsch', async ({ page }) => {
  try {
    const gesetzt = await page.evaluate(async () => {
      const antwort = await fetch('/api/einstellungen', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ sprache: 'fr' }),
      });
      return antwort.ok;
    });
    expect(gesetzt).toBe(true);
    await page.reload();
    await page.goto('/mehr/inhalte');
    await page.getByRole('button', { name: '+ Créer une activité', exact: true }).click();
    const formular = page.getByRole('dialog', { name: 'Créer une activité' });
    await formular.getByRole('combobox', { name: /^Icône · / }).click();
    const raster = page.getByRole('dialog', { name: 'Icône', exact: true });
    await expect(raster.getByRole('heading', { name: 'Voyages', exact: true })).toBeVisible();
    await expect(raster.getByRole('gridcell', { name: 'Haltère', exact: true })).toBeVisible();
    await raster.getByRole('textbox', { name: 'Chercher une icône', exact: true }).fill('hantel');
    await expect(raster.getByRole('gridcell', { name: 'Haltère', exact: true })).toBeVisible();
    await expect(raster.getByRole('heading', { name: 'Voyages', exact: true })).toHaveCount(0);
  } finally {
    await page.evaluate(async () => {
      await fetch('/api/einstellungen', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ sprache: 'de' }),
      });
    });
  }
});
