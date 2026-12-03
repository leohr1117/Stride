export const ATTRIBUT_TYPEN = ['attribut', 'status'] as const;
export type AttributTyp = (typeof ATTRIBUT_TYPEN)[number];

export const ATTRIBUT_TYP_INFO: Record<AttributTyp, { label: string; mehrzahl: string }> = {
  attribut: { label: 'Können', mehrzahl: 'Können' },
  status: { label: 'Haben', mehrzahl: 'Haben' },
};

export const KOENNEN_KENNUNGEN = [
  'koerper',
  'geist',
  'disziplin',
  'intellekt',
  'soziales',
  'kreativitaet',
  'motorik',
  'mut',
  'vitalitaet',
  'fuehrung',
] as const;
export const STATUS_KENNUNGEN = [
  'einfluss',
  'ressourcen',
  'autoritaet',
  'reichweite',
  'ansehen',
  'netzwerk',
  'freiheit',
  'vermaechtnis',
  'beziehungen',
  'qualifikation',
] as const;
export const ATTRIBUT_KENNUNGEN = [...KOENNEN_KENNUNGEN, ...STATUS_KENNUNGEN] as const;
export type KoennenKennung = (typeof KOENNEN_KENNUNGEN)[number];
export type AttributKennung = (typeof ATTRIBUT_KENNUNGEN)[number];

export const VORHABEN_STATUS = ['offen', 'geschafft', 'gescheitert', 'losgelassen'] as const;
export type VorhabenStatus = (typeof VORHABEN_STATUS)[number];

export const VORHABEN_STATUS_LABEL: Record<VorhabenStatus, string> = {
  offen: 'Offen',
  geschafft: 'Geschafft',
  gescheitert: 'Gescheitert',
  losgelassen: 'Losgelassen',
};

export const ABSCHLUESSE = ['geschafft', 'gescheitert'] as const;
export type Abschluss = (typeof ABSCHLUESSE)[number];

export const DAUER_OPTIONEN: { stunden: number; label: string }[] = [
  { stunden: 0.25, label: '15 Min' },
  { stunden: 0.5, label: '30 Min' },
  { stunden: 1, label: '1 Std' },
  { stunden: 2, label: '2 Std' },
  { stunden: 4, label: '4 Std' },
  { stunden: 8, label: 'Ganzer Tag' },
];

export const DREYFUS_STUFEN: { abLevel: number; name: string }[] = [
  { abLevel: 1, name: 'Novize' },
  { abLevel: 10, name: 'Fortgeschrittener Anfänger' },
  { abLevel: 30, name: 'Kompetent' },
  { abLevel: 75, name: 'Gewandt' },
  { abLevel: 150, name: 'Experte' },
  { abLevel: 300, name: 'Meister' },
  { abLevel: 600, name: 'Großmeister' },
];

export function dreyfusStufe(level: number): string {
  let stufe = DREYFUS_STUFEN[0].name;
  for (const eintrag of DREYFUS_STUFEN) {
    if (level >= eintrag.abLevel) {
      stufe = eintrag.name;
    }
  }
  return stufe;
}

const SPORT_ICONS = [
  'dumbbell',
  'bike',
  'mountain',
  'flame',
  'target',
  'footprints',
  'volleyball',
  'trophy',
  'medal',
  'timer',
  'waves',
  'sailboat',
  'tent-tree',
  'person-standing',
  'biceps-flexed',
] as const;
const GESUNDHEIT_ICONS = [
  'heart-pulse',
  'battery-charging',
  'activity',
  'pill',
  'stethoscope',
  'apple',
  'salad',
  'droplet',
  'moon',
  'bed',
  'smile',
  'heart',
] as const;
const ERNAEHRUNG_ICONS = ['chef-hat', 'utensils', 'cooking-pot', 'carrot', 'coffee', 'cup-soda', 'soup', 'wheat'] as const;
const LERNEN_ICONS = [
  'book-open',
  'graduation-cap',
  'brain',
  'languages',
  'library',
  'notebook-pen',
  'pencil',
  'glasses',
  'microscope',
  'flask-conical',
  'calculator',
  'atom',
  'globe',
  'lightbulb',
] as const;
const MUSIK_ICONS = ['guitar', 'music', 'piano', 'drum', 'mic', 'headphones', 'radio', 'disc-3', 'audio-lines'] as const;
const KUNST_ICONS = [
  'palette',
  'camera',
  'feather',
  'pen-tool',
  'brush',
  'scissors',
  'film',
  'clapperboard',
  'image',
  'shapes',
] as const;
const ARBEIT_ICONS = [
  'briefcase',
  'clipboard-list',
  'megaphone',
  'hammer',
  'wrench',
  'rocket',
  'presentation',
  'chart-line',
  'calendar-check',
  'list-checks',
  'mail',
  'building-2',
] as const;
const PROGRAMMIEREN_ICONS = ['code', 'network', 'terminal', 'cpu', 'laptop', 'server', 'bot', 'database', 'git-branch'] as const;
const FINANZEN_ICONS = ['coins', 'landmark', 'wallet', 'piggy-bank', 'chart-pie', 'receipt', 'banknote'] as const;
const ALLTAG_ICONS = ['house', 'shopping-cart', 'washing-machine', 'sofa', 'key', 'car', 'bus', 'train-front', 'lamp', 'shirt'] as const;
const SOZIALES_ICONS = ['users', 'handshake', 'baby', 'dog', 'cat', 'gift', 'message-circle', 'phone', 'party-popper', 'hand'] as const;
const NATUR_ICONS = ['sprout', 'trees', 'flower-2', 'sun', 'cloud-sun', 'snowflake', 'fish', 'bird', 'leaf'] as const;
const WERTE_ICONS = [
  'compass',
  'gem',
  'magnet',
  'award',
  'crown',
  'sunrise',
  'hourglass',
  'infinity',
  'anchor',
  'flag',
  'shield',
] as const;
const REISEN_ICONS = ['plane', 'map', 'map-pin', 'luggage', 'ship'] as const;
const SPIELE_ICONS = ['gamepad', 'puzzle', 'dices', 'chess-knight', 'club'] as const;

export const ICON_THEMEN = [
  { name: 'Sport und Bewegung', icons: SPORT_ICONS },
  { name: 'Gesundheit und Körper', icons: GESUNDHEIT_ICONS },
  { name: 'Ernährung', icons: ERNAEHRUNG_ICONS },
  { name: 'Lernen und Wissen', icons: LERNEN_ICONS },
  { name: 'Musik', icons: MUSIK_ICONS },
  { name: 'Kunst und Kreativität', icons: KUNST_ICONS },
  { name: 'Arbeit und Karriere', icons: ARBEIT_ICONS },
  { name: 'Programmieren und Technik', icons: PROGRAMMIEREN_ICONS },
  { name: 'Finanzen', icons: FINANZEN_ICONS },
  { name: 'Alltag und Haushalt', icons: ALLTAG_ICONS },
  { name: 'Soziales und Familie', icons: SOZIALES_ICONS },
  { name: 'Natur und Draußen', icons: NATUR_ICONS },
  { name: 'Werte und Haltung', icons: WERTE_ICONS },
  { name: 'Reisen', icons: REISEN_ICONS },
  { name: 'Spiele und Hobbys', icons: SPIELE_ICONS },
] as const;

export const ICONS = [
  ...SPORT_ICONS,
  ...GESUNDHEIT_ICONS,
  ...ERNAEHRUNG_ICONS,
  ...LERNEN_ICONS,
  ...MUSIK_ICONS,
  ...KUNST_ICONS,
  ...ARBEIT_ICONS,
  ...PROGRAMMIEREN_ICONS,
  ...FINANZEN_ICONS,
  ...ALLTAG_ICONS,
  ...SOZIALES_ICONS,
  ...NATUR_ICONS,
  ...WERTE_ICONS,
  ...REISEN_ICONS,
  ...SPIELE_ICONS,
  'sparkles',
] as const;
export type IconName = (typeof ICONS)[number];

export const FARBE = {
  rot: '#f87171',
  orange: '#fb923c',
  gelb: '#facc15',
  gruen: '#34d399',
  tuerkis: '#2dd4bf',
  blau: '#60a5fa',
  indigo: '#818cf8',
  violett: '#a78bfa',
  pink: '#f472b6',
  schiefer: '#94a3b8',
} as const;

export const NEUTRAL_FARBE = FARBE.schiefer;

export const FARBEN = [
  FARBE.rot,
  FARBE.orange,
  FARBE.gelb,
  FARBE.gruen,
  FARBE.tuerkis,
  FARBE.blau,
  FARBE.indigo,
  FARBE.violett,
  FARBE.pink,
  FARBE.schiefer,
] as const;

export const GRENZEN = {
  nameMax: 80,
  beschreibungMax: 500,
  notizMax: 2000,
  stundenMin: 0.25,
  stundenMax: 24,
  vorlageGewichtMax: 100,
  vorlageAttributeMax: 6,
  visionLevelMax: 99999,
  preisMax: 100000,
} as const;
