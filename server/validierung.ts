import { z } from 'zod';
import { EMAIL_MAX, NAME_MAX, NACHRICHT_MAX, istKontaktEmail } from '../shared/kontakt.ts';
import { AKTIVIERUNGS_MODI, INVESTITIONS_ARTEN, SICHERUNG_APP, ZEITRAEUME } from '../shared/api/index.ts';
import { ABSCHLUESSE, ATTRIBUT_KENNUNGEN, FARBE, GRENZEN, ICONS } from '../shared/spiel/begriffe.ts';
import { VERFALL_STUFEN } from '../shared/spiel/belastung.ts';
import { PRIORITAET_FORMAT, UHRZEIT_FORMAT, UHRZEIT_MUSTER, WIEDERHOLUNGEN, WOCHENTAG_FORMAT } from '../shared/spiel/aufgabe.ts';
import { DATUM_HINWEIS } from '../shared/spiel/datum.ts';
import { EBENEN } from '../shared/spiel/ebenen.ts';
import { FUNKTIONEN } from '../shared/spiel/funktionen.ts';
import { istLeiste, LEISTEN_SEITEN } from '../shared/spiel/leiste.ts';
import { PASSWORT_MAX, PASSWORT_MIN } from '../shared/spiel/passwort.ts';
import { FOKUS_IDS, GEBURTSJAHR_MIN, PROFILNAME_MAX, ZIELSTREBIGKEITEN } from '../shared/spiel/profil.ts';
import { EFFEKT_STUFEN } from '../shared/spiel/effekte.ts';
import { istHexFarbe } from '../shared/spiel/farben.ts';
import { PALETTE_NAME_MAX } from '../shared/features/darstellung/eigenePaletten.ts';
import { STILE } from '../shared/features/darstellung/stile.ts';
import { SPRACHEN } from '../shared/sprache/kern.ts';
import {
  GEWICHT_EINHEITEN,
  GEWICHT_MINDEST,
  SAETZE_BIS,
  SAETZE_HINWEIS,
  SEKUNDEN_MINDEST,
  UEBUNGS_ARTEN,
  WIEDERHOLUNGEN_MINDEST,
} from '../shared/spiel/training.ts';
import { UEBERSICHT_KARTEN_IDS } from '../shared/spiel/uebersichtKarten.ts';
import { VISION } from '../shared/spiel/xp.ts';

z.config(z.locales.de());

const SEITE_STANDARD = 30;
const SEITE_MAX = 100;

const pflichtText = (feld: string, max: number) =>
  z.string().trim().min(1, `${feld} darf nicht leer sein.`).max(max, `${feld} darf höchstens ${max} Zeichen haben.`);
const freiText = (feld: string, max: number) =>
  z.string().trim().max(max, `${feld} darf höchstens ${max} Zeichen haben.`);
const id = z.coerce.number().int().positive();
const optionaleId = z.number().int().positive().nullable();
const farbe = z.string().refine(istHexFarbe, `Die Farbe muss als Hex-Wert angegeben werden, z. B. ${FARBE.gruen}.`);
const archiviert = { archiviert: z.boolean().optional() };
const datum = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, DATUM_HINWEIS);
const stunden = z
  .number()
  .min(GRENZEN.stundenMin, `Die Dauer muss mindestens ${GRENZEN.stundenMin} Stunden sein.`)
  .max(GRENZEN.stundenMax, `Die Dauer darf höchstens ${GRENZEN.stundenMax} Stunden sein.`)
  .nullable();

export const idParameter = z.object({ id });

/** POST /api/kette/schutz nimmt keinen Inhalt. */
export const schutzSchema = z.object({}).strict();

/** Genau eines von Zahl oder „Nicht fragen“. Beides zusammen ist ungültig. */
export const bewertungSchema = z.union([
  z.object({ wert: z.number().int().min(1).max(5) }).strict(),
  z.object({ nie: z.literal(true) }).strict(),
]);

export const attributAktivierungSchema = z.object({
  kennung: z.enum(ATTRIBUT_KENNUNGEN),
  modus: z.enum(AKTIVIERUNGS_MODI).default('behalten'),
  level: z.number().int().min(1, 'Das Level muss mindestens 1 sein.').max(GRENZEN.visionLevelMax).nullable().default(null),
});

export const attributAenderungSchema = z
  .object({
    beschreibung: freiText('Die Beschreibung', GRENZEN.beschreibungMax),
    farbe,
    icon: z.enum(ICONS),
    verfallZeit: z.enum(VERFALL_STUFEN),
    erschoepfung: z.boolean(),
    erschoepfungZiel: optionaleId,
  })
  .partial()
  .extend(archiviert);

const gewichteSchema = z
  .array(
    z.object({
      attributId: z.number().int().positive(),
      gewicht: z.number().int().min(1).max(GRENZEN.vorlageGewichtMax),
    }),
  )
  .max(GRENZEN.vorlageAttributeMax, `Eine Tätigkeit darf höchstens ${GRENZEN.vorlageAttributeMax} Attribute haben.`)
  .refine(
    (gewichte) => new Set(gewichte.map((gewicht) => gewicht.attributId)).size === gewichte.length,
    'Jedes Attribut darf nur einmal vorkommen.',
  );

const abzuegeSchema = z
  .array(
    z.object({
      attributId: z.number().int().positive(),
      prozent: z.number().int().min(1).max(GRENZEN.vorlageGewichtMax),
    }),
  )
  .max(GRENZEN.vorlageAttributeMax, `Eine Tätigkeit darf höchstens ${GRENZEN.vorlageAttributeMax} Attribute haben.`)
  .refine(
    (abzuege) => new Set(abzuege.map((abzug) => abzug.attributId)).size === abzuege.length,
    'Jedes Attribut darf nur einmal vorkommen.',
  );

export const ANTEIL_SUMME = 'Zusammen höchstens 100 %.';
export const ANTEIL_PLUS = 'Mindestens ein Attribut mit Plus.';
export const ANTEIL_BEIDES = 'Ein Attribut steht nicht zugleich bei Plus und Abzug.';

export function anteileFehler(daten: {
  festeAnteile: boolean;
  gewichte: { attributId: number; gewicht: number }[];
  abzuege: { attributId: number; prozent: number }[];
}): string | null {
  const plus = new Set(daten.gewichte.map((gewicht) => gewicht.attributId));
  if (daten.abzuege.some((abzug) => plus.has(abzug.attributId))) {
    return ANTEIL_BEIDES;
  }
  if (daten.gewichte.length + daten.abzuege.length > GRENZEN.vorlageAttributeMax) {
    return `Eine Tätigkeit darf höchstens ${GRENZEN.vorlageAttributeMax} Attribute haben.`;
  }
  if (!daten.festeAnteile) {
    if (!daten.gewichte.some((gewicht) => gewicht.gewicht > 0)) {
      return 'Eine Tätigkeit braucht mindestens ein Attribut.';
    }
    return null;
  }
  if (!daten.gewichte.some((gewicht) => gewicht.gewicht > 0) && daten.abzuege.length === 0) {
    return ANTEIL_PLUS;
  }
  let summe = 0;
  for (const gewicht of daten.gewichte) {
    summe += gewicht.gewicht;
  }
  if (summe > GRENZEN.vorlageGewichtMax) {
    return ANTEIL_SUMME;
  }
  return null;
}

const vorlageObjekt = z.object({
  name: pflichtText('Der Name', GRENZEN.nameMax),
  icon: z.enum(ICONS),
  gewichte: gewichteSchema,
  projektId: optionaleId.nullish(),
  festeAnteile: z.boolean().optional(),
  abzuege: abzuegeSchema.optional(),
});

function pruefeVorlageAnteile(
  daten: {
    festeAnteile?: boolean;
    gewichte?: { attributId: number; gewicht: number }[];
    abzuege?: { attributId: number; prozent: number }[];
  },
  ctx: { addIssue: (fehler: string) => void },
): void {
  if (daten.gewichte === undefined) {
    return;
  }
  const fehler = anteileFehler({
    festeAnteile: daten.festeAnteile === true,
    gewichte: daten.gewichte,
    abzuege: daten.abzuege ?? [],
  });
  if (fehler) {
    ctx.addIssue(fehler);
  }
}

export const vorlageSchema = vorlageObjekt.superRefine(pruefeVorlageAnteile);
export const vorlageAenderungSchema = vorlageObjekt.partial().extend(archiviert).superRefine(pruefeVorlageAnteile);
export const vorlageReihenfolgeSchema = z.object({
  ids: z.array(z.number().int().positive()).max(500),
});

export const visionSchema = z.object({
  titel: pflichtText('Der Titel', GRENZEN.nameMax),
  beschreibung: freiText('Die Beschreibung', GRENZEN.beschreibungMax),
  farbe,
  woopErgebnis: freiText('Das Ergebnis', GRENZEN.beschreibungMax),
  woopHindernis: freiText('Das Hindernis', GRENZEN.beschreibungMax),
  woopPlan: freiText('Der Plan', GRENZEN.beschreibungMax),
  level: z
    .number()
    .int('Das Level muss eine ganze Zahl sein.')
    .min(VISION.minLevel, `Eine Vision braucht mindestens Level ${VISION.minLevel}.`)
    .max(GRENZEN.visionLevelMax, `Das Level darf höchstens ${GRENZEN.visionLevelMax} sein.`)
    .nullable(),
});
export const visionAenderungSchema = visionSchema.partial().extend(archiviert);

export const organisationSchema = z.object({
  name: pflichtText('Der Name', GRENZEN.nameMax),
  beschreibung: freiText('Die Beschreibung', GRENZEN.beschreibungMax),
  farbe,
  visionId: optionaleId,
});
export const organisationAenderungSchema = organisationSchema.partial().extend(archiviert);

export const projektSchema = z.object({
  name: pflichtText('Der Name', GRENZEN.nameMax),
  beschreibung: freiText('Die Beschreibung', GRENZEN.beschreibungMax),
  visionId: optionaleId,
  organisationId: optionaleId,
  standardVorlageId: z.number().int().positive(),
  abschlussVorlageId: z.number().int().positive().nullable().optional(),
});
const investitionsZielSchema = z.object({
  art: z.enum(INVESTITIONS_ARTEN),
  id: z.number().int().positive(),
});

const investitionsGroesse = z.number().int().min(0).max(3);

export const projektAenderungSchema = projektSchema.partial().extend({
  ...archiviert,
  investition: z.boolean().optional(),
  investitionZiel: investitionsZielSchema.nullable().optional(),
  investitionRessourcen: z.boolean().optional(),
  investitionGroesse: investitionsGroesse.optional(),
  geschafft: z.boolean().optional(),
});

const eigenesZielSchema = z.object({
  art: z.enum(['vision', 'projekt']),
  id: z.number().int().positive(),
});

const ZIEL_FEHLT = 'Wähle ein Attribut, ein Projekt oder eine Fähigkeit.';

const investitionFelder = {
  name: pflichtText('Der Name', GRENZEN.nameMax),
  icon: z.enum(ICONS),
  groesse: investitionsGroesse,
  attributId: z.number().int().positive().nullable().optional(),
  ziel: eigenesZielSchema.nullable().optional(),
  faehigkeitId: z.number().int().positive().nullable().optional(),
  bezahltAttributId: z.number().int().positive().nullable().optional(),
  betrag: z.number().int().min(0).optional(),
};

export const investitionSchema = z
  .object(investitionFelder)
  .refine((daten) => daten.attributId != null || daten.ziel != null || daten.faehigkeitId != null, ZIEL_FEHLT);

export const investitionAenderungSchema = z
  .object({
    name: investitionFelder.name.optional(),
    icon: investitionFelder.icon.optional(),
    groesse: investitionFelder.groesse.optional(),
    attributId: investitionFelder.attributId,
    ziel: investitionFelder.ziel,
    faehigkeitId: investitionFelder.faehigkeitId,
    bezahltAttributId: investitionFelder.bezahltAttributId,
    betrag: investitionFelder.betrag,
    archiviert: z.boolean().optional(),
  })
  .refine((daten) => !(daten.attributId === null && daten.ziel === null && daten.faehigkeitId === null), ZIEL_FEHLT);

export const vorhabenSchema = z.object({
  titel: pflichtText('Der Titel', GRENZEN.nameMax),
});

export const vorhabenAnlegenSchema = vorhabenSchema.extend({
  projektId: z.number().int().positive(),
});

export const vorhabenAenderungSchema = z.object({
  titel: pflichtText('Der Titel', GRENZEN.nameMax).optional(),
  boss: z
    .object({
      deadline: datum,
    })
    .nullable()
    .optional(),
});

export const faehigkeitSchema = z.object({
  name: pflichtText('Der Name', GRENZEN.nameMax),
  beschreibung: freiText('Die Beschreibung', GRENZEN.beschreibungMax),
  farbe,
  icon: z.enum(ICONS),
});
export const faehigkeitAenderungSchema = faehigkeitSchema.partial().extend(archiviert);

export const knotenSchema = z.object({
  titel: pflichtText('Der Titel', GRENZEN.nameMax),
  beschreibung: freiText('Die Beschreibung', GRENZEN.beschreibungMax),
  elternId: optionaleId,
  icon: z.enum(ICONS).nullable().optional(),
});
export const knotenAenderungSchema = knotenSchema.omit({ elternId: true }).partial();

const vorhabenWahlSchema = z
  .discriminatedUnion('art', [
    z.object({ art: z.literal('bestehend'), id: z.number().int().positive() }),
    z.object({ art: z.literal('neu'), titel: pflichtText('Der Titel des Vorhabens', GRENZEN.nameMax) }),
  ])
  .nullable();

export const eintragSchema = z.object({
  projektId: z.number().int().positive().nullable(),
  vorlageId: z.number().int().positive(),
  vorhaben: vorhabenWahlSchema,
  abschluss: z.enum(ABSCHLUESSE).nullable(),
  erkenntnis: freiText('Die Erkenntnis', GRENZEN.notizMax),
  stunden,
  notiz: freiText('Die Notiz', GRENZEN.notizMax),
  meilenstein: z.boolean(),
  faehigkeitId: optionaleId,
  datum: z.string().nullable(),
});

const wahrheitswert = z.enum(['true', 'false']).transform((wert) => wert === 'true');

const idListe = z.preprocess((wert) => {
  if (wert === undefined || wert === '') {
    return undefined;
  }
  const roh = Array.isArray(wert) ? wert.flatMap((eintrag) => String(eintrag).split(',')) : String(wert).split(',');
  const teile = roh.map((eintrag) => eintrag.trim()).filter(Boolean);
  return teile.length > 0 ? teile : undefined;
}, z.array(id).optional());

export const eintragZuletztSchema = z.object({
  projektId: id.optional(),
});

export const eintragAbfrageSchema = z.object({
  visionId: id.optional(),
  organisationId: id.optional(),
  visionIds: idListe,
  organisationIds: idListe,
  projektId: id.optional(),
  vorlageId: id.optional(),
  faehigkeitId: id.optional(),
  nurMeilensteine: wahrheitswert.optional(),
  cursor: z.string().optional(),
  limit: z.coerce.number().int().min(1).max(SEITE_MAX).default(SEITE_STANDARD),
});

export const basisAufgabeSchema = z.object({
  name: pflichtText('Der Name', GRENZEN.nameMax),
  icon: z.enum(ICONS),
  projektId: z.number().int().positive().nullable(),
  vorlageId: optionaleId,
  stunden,
});
export const basisAufgabeAenderungSchema = basisAufgabeSchema.partial().extend(archiviert);

const aufgabePrioritaet = z
  .number()
  .int(PRIORITAET_FORMAT)
  .min(1, PRIORITAET_FORMAT)
  .max(4, PRIORITAET_FORMAT)
  .nullable();

export const aufgabeSchema = z.object({
  name: pflichtText('Der Name', GRENZEN.nameMax),
  icon: z.literal('clipboard-list'),
  projektId: optionaleId,
  organisationId: optionaleId,
  visionId: optionaleId,
  vorlageId: optionaleId,
  stunden,
  faelligAm: datum.nullable(),
  faelligUm: z.string().nullable(),
  wiederholung: z.enum(WIEDERHOLUNGEN),
  wochentage: z.array(z.number().int()),
  prioritaet: aufgabePrioritaet,
  nurHeute: z.boolean(),
  meilenstein: z.boolean(),
  gegner: z.boolean(),
  boss: z.boolean(),
  deadline: datum.nullable(),
});
export const aufgabeAenderungSchema = aufgabeSchema.partial().extend(archiviert);
export const aufgabeAbfrageSchema = z.object({
  archiv: z.literal('1').optional(),
});

const saetze = z.number().int(SAETZE_HINWEIS).min(1, SAETZE_HINWEIS).max(SAETZE_BIS, SAETZE_HINWEIS);
const wiederholungen = z.number().int(WIEDERHOLUNGEN_MINDEST).min(1, WIEDERHOLUNGEN_MINDEST).nullable();
const sekunden = z.number().int(SEKUNDEN_MINDEST).min(1, SEKUNDEN_MINDEST).nullable();
const gramm = z.number().int(GEWICHT_MINDEST).min(1, GEWICHT_MINDEST).nullable();
const wochentag = z.number().int(WOCHENTAG_FORMAT).min(1, WOCHENTAG_FORMAT).max(7, WOCHENTAG_FORMAT);

const planEintragSchema = z.object({
  name: pflichtText('Der Name', GRENZEN.nameMax),
  art: z.enum(UEBUNGS_ARTEN),
  zielSaetze: saetze.nullable(),
  zielWiederholungen: wiederholungen,
  zielGewichtG: gramm,
  zielSekunden: sekunden,
  aufwaermSaetze: saetze.nullable(),
  aufwaermWiederholungen: wiederholungen,
  aufwaermGewichtG: gramm,
  aufwaermSekunden: sekunden,
});

export const trainingsplanSchema = z.object({
  name: pflichtText('Der Name', GRENZEN.nameMax),
  wochentage: z.array(wochentag),
  projektId: optionaleId,
  vorlageId: optionaleId,
  uebungen: z.array(planEintragSchema),
});
export const trainingsplanAenderungSchema = trainingsplanSchema.partial().extend(archiviert);
export const uebungSchema = z.object({
  name: pflichtText('Der Name', GRENZEN.nameMax),
  art: z.enum(UEBUNGS_ARTEN),
});
export const uebungAenderungSchema = uebungSchema.partial().extend(archiviert);
export const trainingAbfrageSchema = z.object({
  archiv: z.literal('1').optional(),
});
export const einheitStartSchema = z.object({
  planId: z.number().int().positive(),
});

export const titelSchema = z.object({
  schluessel: z.string().max(GRENZEN.nameMax).nullable(),
});

export const wocheParameter = z.object({ woche: datum });

export const rueckblickAbfrageSchema = z.object({ woche: datum.optional() });

export const rueckblickSchema = z.object({
  gut: freiText('Die Antwort', GRENZEN.notizMax),
  lernen: freiText('Die Antwort', GRENZEN.notizMax),
  fokus: freiText('Die Antwort', GRENZEN.notizMax),
});

export const statistikAbfrageSchema = z.object({
  zeitraum: z.enum(ZEITRAEUME).default('3m'),
});

/** Alte Schlüssel `aufgaben` und `training` und andere Unbekannte fallen weg, der Rest der Änderung bleibt gültig. */
function bekannteKarten(wert: unknown): unknown {
  if (typeof wert !== 'object' || wert === null || Array.isArray(wert)) {
    return wert;
  }
  const bekannt = new Set<string>(UEBERSICHT_KARTEN_IDS);
  const kopie: Record<string, boolean> = {};
  for (const [schluessel, eintrag] of Object.entries(wert)) {
    if (bekannt.has(schluessel) && typeof eintrag === 'boolean') {
      kopie[schluessel] = eintrag;
    }
  }
  return kopie;
}

function bekannteFunktionen(wert: unknown): unknown {
  if (typeof wert !== 'object' || wert === null || Array.isArray(wert)) {
    return wert;
  }
  const bekannt = new Set<string>(FUNKTIONEN);
  const kopie: Record<string, boolean> = {};
  for (const [schluessel, eintrag] of Object.entries(wert)) {
    if (bekannt.has(schluessel) && typeof eintrag === 'boolean') {
      kopie[schluessel] = eintrag;
    }
  }
  return kopie;
}

export const einstellungenAenderungSchema = z.object({
  charakterName: pflichtText('Der Name', PROFILNAME_MAX).optional(),
  sound: z.boolean().optional(),
  geburtsjahr: z.number().int().min(GEBURTSJAHR_MIN).max(new Date().getFullYear()).nullable().optional(),
  zielstrebigkeit: z.enum(ZIELSTREBIGKEITEN).optional(),
  fokus: z
    .array(z.enum(FOKUS_IDS))
    .refine((ids) => new Set(ids).size === ids.length, 'Jeden Fokus nur einmal.')
    .optional(),
  profilAngelegt: z.boolean().optional(),
  startZiel: z
    .object({
      art: z.enum(['vision', 'projekt', 'faehigkeit']),
      name: pflichtText('Der Name', GRENZEN.nameMax),
    })
    .optional(),
  stil: z.preprocess((wert) => (wert === 'schlicht' ? 'standard' : wert), z.enum(STILE).optional()),
  primaer: z.string().refine(istHexFarbe, 'Die Primärfarbe braucht das Format #rrggbb.').optional(),
  akzent: z.string().refine(istHexFarbe, 'Die Akzentfarbe braucht das Format #rrggbb.').optional(),
  hintergrund: z.string().refine(istHexFarbe, 'Die Hintergrundfarbe braucht das Format #rrggbb.').optional(),
  farbenZuruecksetzen: z.boolean().optional(),
  paletteNeu: z
    .object({
      name: z.string().trim().min(1, 'Der Name darf nicht leer sein.').max(PALETTE_NAME_MAX, 'Der Name darf höchstens 40 Zeichen haben.'),
      primaer: z.string().refine(istHexFarbe, 'Die Primärfarbe braucht das Format #rrggbb.'),
      akzent: z.string().refine(istHexFarbe, 'Die Akzentfarbe braucht das Format #rrggbb.'),
      hintergrund: z.string().refine(istHexFarbe, 'Die Hintergrundfarbe braucht das Format #rrggbb.'),
      stil: z.enum(STILE).optional(),
    })
    .optional(),
  paletteAendern: z
    .object({
      id: z.string().trim().min(1).max(80),
      name: z.string().trim().min(1, 'Der Name darf nicht leer sein.').max(PALETTE_NAME_MAX, 'Der Name darf höchstens 40 Zeichen haben.'),
      primaer: z.string().refine(istHexFarbe, 'Die Primärfarbe braucht das Format #rrggbb.'),
      akzent: z.string().refine(istHexFarbe, 'Die Akzentfarbe braucht das Format #rrggbb.'),
      hintergrund: z.string().refine(istHexFarbe, 'Die Hintergrundfarbe braucht das Format #rrggbb.'),
    })
    .optional(),
  paletteLoeschen: z.string().trim().min(1).max(80).optional(),
  vorbildFavoritDazu: z.string().trim().min(1).max(80).optional(),
  vorbildFavoritWeg: z.string().trim().min(1).max(80).optional(),
  vorbildFavoritIndex: z.number().int().min(0).max(500).optional(),
  glimmen: z.boolean().optional(),
  effekte: z.enum(EFFEKT_STUFEN).optional(),
  funktionen: z.preprocess(bekannteFunktionen, z.partialRecord(z.enum(FUNKTIONEN), z.boolean())).optional(),
  ebenen: z.partialRecord(z.enum(EBENEN), z.boolean()).optional(),
  mobilLeiste: z
    .array(z.string())
    .max(LEISTEN_SEITEN.length)
    .refine(istLeiste, 'Die Leiste enthält eine unbekannte oder doppelte Seite.')
    .optional(),
  sprache: z.enum(SPRACHEN).optional(),
  zeitzone: z
    .string()
    .trim()
    .min(1)
    .max(100)
    .refine((wert) => istZeitzone(wert), 'Die Zeitzone ist ungültig.')
    .optional(),
  gewichtEinheit: z.enum(GEWICHT_EINHEITEN).optional(),
  uebersichtKarten: z.preprocess(bekannteKarten, z.partialRecord(z.enum(UEBERSICHT_KARTEN_IDS), z.boolean())).optional(),
  bewertungTesten: z.boolean().optional(),
  angebotTesten: z.boolean().optional(),
});

function istZeitzone(wert: string): boolean {
  try {
    Intl.DateTimeFormat('en-US', { timeZone: wert });
    return true;
  } catch {
    return false;
  }
}

export function beschreibeValidierungsfehler(fehler: z.ZodError): string {
  const erster = fehler.issues[0];
  if (!erster) {
    return 'Ungültige Eingabe.';
  }
  const feld = erster.path.join('.');
  return feld ? `${erster.message} (${feld})` : erster.message;
}

const versionsnummer = z.string().regex(/^\d+\.\d+\.\d+$/, 'Die Version hat das Format 1.2.3.');

export const versionHinweisSchema = z
  .object({
    benachrichtigt: versionsnummer.optional(),
    gesehen: versionsnummer.optional(),
  })
  .refine((wert) => wert.benachrichtigt !== undefined || wert.gesehen !== undefined, 'Eine Version fehlt.');

const datenWert = z.union([z.string(), z.number(), z.null()]);

export const datenImportSchema = z.object({
  app: z.literal(SICHERUNG_APP, { error: 'Das ist keine Wupo-Sicherung.' }),
  schemaVersion: z.number().int().min(1),
  exportiertAm: z.string(),
  tabellen: z.record(z.string(), z.array(z.record(z.string(), datenWert))),
});

const TOKEN_MIN = 10;
const TOKEN_MAX = 200;
const ADRESSE_MAX = 2000;

export const todoistTokenSchema = z.object({
  token: z
    .string()
    .trim()
    .min(TOKEN_MIN, 'Der Todoist-Token ist zu kurz.')
    .max(TOKEN_MAX, 'Der Todoist-Token ist zu lang.'),
});

export const todoistParameter = z.object({ todoistId: z.string().min(1).max(TOKEN_MAX) });

const todoistZiel = z.enum(['vision', 'projekt', 'vorhaben']).nullable();
const labelStunden = z
  .number()
  .min(0)
  .max(GRENZEN.stundenMax, `Die Dauer darf höchstens ${GRENZEN.stundenMax} Stunden sein.`)
  .nullable()
  .refine(
    (wert) => wert === null || wert === 0 || wert >= GRENZEN.stundenMin,
    `Die Dauer muss mindestens ${GRENZEN.stundenMin} Stunden sein.`,
  );

export const todoistZuordnungSchema = z.object({
  projektId: optionaleId,
  vorlageId: optionaleId,
  stunden,
  zielArt: todoistZiel.optional(),
  zielId: optionaleId.optional(),
  faehigkeitId: optionaleId.optional(),
  abschluss: z.enum(['geschafft', 'gescheitert']).nullable().optional(),
  erkenntnis: freiText('Die Erkenntnis', GRENZEN.notizMax).optional(),
  notiz: freiText('Die Notiz', GRENZEN.notizMax).optional(),
  meilenstein: z.boolean().optional(),
  aktiv: z.boolean().optional(),
});

export const todoistLabelSchema = z.object({
  aktiv: z.boolean(),
  zielArt: todoistZiel,
  zielId: optionaleId,
  projektId: optionaleId,
  vorlageId: optionaleId,
  stunden: labelStunden,
  faehigkeitId: z.number().int().min(0).nullable(),
  abschluss: z.enum(['geschafft', 'gescheitert', 'offen']).nullable(),
  erkenntnis: freiText('Die Erkenntnis', GRENZEN.notizMax),
  notiz: freiText('Die Notiz', GRENZEN.notizMax),
  meilenstein: z.boolean().nullable(),
});

export const todoistReihenfolgeSchema = z.object({
  ids: z.array(z.string().min(1).max(TOKEN_MAX)).max(500),
});

export const todoistOhneSchema = z.object({
  art: z.enum(['keine', 'standard']),
  vorlageId: optionaleId,
});

export const kalenderPruefSchema = z.object({
  adresse: pflichtText('Die Adresse', ADRESSE_MAX),
});

const kalenderKern = z.object({
  name: pflichtText('Der Name', GRENZEN.nameMax),
  adresse: pflichtText('Die Adresse', ADRESSE_MAX),
  projektId: z.number().int().positive().nullable(),
  vorlageId: optionaleId.default(null),
  filter: freiText('Der Filter', GRENZEN.nameMax).default(''),
});

export const kalenderSchema = kalenderKern.refine(
  (daten) => daten.projektId !== null || daten.vorlageId !== null,
  'Wähle eine Tätigkeit.',
);

export const kalenderAenderungSchema = kalenderKern.omit({ adresse: true }).partial();

const HINWEIS_SCHLUESSEL_MAX = 200;
const HTTPS_ADRESSE = 'Die Adresse muss mit https:// beginnen.';

function istHttpsAdresse(wert: string): boolean {
  try {
    return new URL(wert).protocol === 'https:';
  } catch {
    return false;
  }
}

function httpsAdresse() {
  return pflichtText('Die Adresse', ADRESSE_MAX).refine(istHttpsAdresse, HTTPS_ADRESSE);
}

function hinweisSchluessel() {
  return pflichtText('Der Schlüssel', HINWEIS_SCHLUESSEL_MAX);
}

export const hinweisAboSchema = z
  .object({
    endpoint: httpsAdresse(),
    p256dh: hinweisSchluessel(),
    auth: hinweisSchluessel(),
  })
  .strict();

export const hinweisAboEndeSchema = z
  .object({
    endpoint: httpsAdresse(),
  })
  .strict();

export const hinweisAenderungSchema = z
  .object({
    ruheVon: z.string().regex(UHRZEIT_MUSTER, UHRZEIT_FORMAT).optional(),
    ruheBis: z.string().regex(UHRZEIT_MUSTER, UHRZEIT_FORMAT).optional(),
    streak: z.boolean().optional(),
    rueckkehr: z.boolean().optional(),
    boss: z.boolean().optional(),
  })
  .strict();

export const hinweisAngebotSchema = z.object({ nie: z.literal(true) }).strict();

export { PASSWORT_MAX, PASSWORT_MIN };
export const BENUTZER_MAX = 40;

const benutzernameText = z
  .string()
  .trim()
  .min(1, 'Der Benutzername darf nicht leer sein.')
  .max(BENUTZER_MAX, `Der Benutzername darf höchstens ${BENUTZER_MAX} Zeichen haben.`);

const passwortText = z
  .string()
  .min(PASSWORT_MIN, `Das Passwort muss mindestens ${PASSWORT_MIN} Zeichen haben.`)
  .max(PASSWORT_MAX, `Das Passwort darf höchstens ${PASSWORT_MAX} Zeichen haben.`);

export const anmeldeSchema = z.object({
  benutzername: benutzernameText.optional(),
  passwort: passwortText,
});

export const benutzernameSchema = z.object({ benutzername: benutzernameText });

export const kontoSchema = z.object({
  benutzername: benutzernameText,
  passwort: passwortText,
  profilname: pflichtText('Der Profilname', PROFILNAME_MAX).optional(),
});

export const passwortAenderungSchema = z.object({
  bisher: z.string().min(1, 'Das bisherige Passwort fehlt.'),
  neu: passwortText,
});

export const kontoLoeschenSchema = z.object({
  passwort: z.string().min(1, 'Passwort darf nicht leer sein.'),
});

export const kontaktSchema = z.object({
  name: z.string().trim().max(NAME_MAX, 'Der Name darf höchstens 80 Zeichen haben.').optional(),
  email: z
    .string()
    .trim()
    .max(EMAIL_MAX, 'Die E-Mail-Adresse darf höchstens 200 Zeichen haben.')
    .refine((wert) => wert.length === 0 || istKontaktEmail(wert), 'Die E-Mail-Adresse ist ungültig.')
    .optional(),
  nachricht: z
    .string()
    .trim()
    .min(1, 'Die Nachricht fehlt.')
    .max(NACHRICHT_MAX, 'Die Nachricht darf höchstens 4000 Zeichen haben.'),
});
