import type { VorhabenMitProjekt } from '../../../../shared/api/index.ts';

/** Der zuletzt bewegte offene Titel, bei Gleichstand die höhere Id. */
export function naechsteSchritte(vorhaben: readonly VorhabenMitProjekt[]): ReadonlyMap<number, string> {
  const beste = new Map<number, VorhabenMitProjekt>();
  for (const eintrag of vorhaben) {
    if (eintrag.status !== 'offen' || eintrag.projektId === null || eintrag.titel.trim() === '') {
      continue;
    }
    const bisher = beste.get(eintrag.projektId);
    if (!bisher || istSpaeter(eintrag, bisher)) {
      beste.set(eintrag.projektId, eintrag);
    }
  }
  const schritte = new Map<number, string>();
  for (const [projektId, eintrag] of beste) {
    schritte.set(projektId, eintrag.titel);
  }
  return schritte;
}

function istSpaeter(kandidat: VorhabenMitProjekt, bisher: VorhabenMitProjekt): boolean {
  const zeit = kandidat.letzteAktivitaet ?? kandidat.erstelltAm;
  const alt = bisher.letzteAktivitaet ?? bisher.erstelltAm;
  if (zeit !== alt) {
    return zeit > alt;
  }
  return kandidat.id > bisher.id;
}
