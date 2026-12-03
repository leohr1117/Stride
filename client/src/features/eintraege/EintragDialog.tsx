import { tx } from '../../text.ts';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ChevronRight, Plus, Swords, Trophy } from 'lucide-react';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import type { EintragDaten, VorhabenMitProjekt, VorhabenWahl } from '../../../../shared/api/index.ts';
import { GRENZEN } from '../../../../shared/spiel/begriffe.ts';
import { standardEbenen } from '../../../../shared/spiel/ebenen.ts';
import { taetigkeitPasst, taetigkeitenFuerProjekt } from '../../../../shared/spiel/taetigkeit.ts';
import { istAn } from '../../../../shared/spiel/sichtbarkeit.ts';
import { aktiveGewichte, MEILENSTEIN_INFO, vorschauBetrag, vorschauKettenlaengeAm } from '../../../../shared/spiel/xp.ts';
import { api, SCHLUESSEL } from '../../api/index.ts';
import { merkeAngebotFaellig } from '../uebersicht/angebotStand.ts';
import { merkeBewertungFaellig } from '../uebersicht/bewertungStand.ts';
import { lokalesDatum, tagesUeberschrift, zahl } from '../../format.ts';
import { useSichtbarkeit } from '../../funktionen.ts';
import { useFeiern } from '../../components/Belohnung.tsx';
import { Dialog } from '../../components/Dialog.tsx';
import { Icon } from '../../components/Icons.tsx';
import { NeueTaetigkeit } from '../taetigkeiten/TaetigkeitFormular.tsx';
import { Chip, EINGABE_STIL, Feld, Fehlermeldung, Formular as FormularKasten, InfoHinweis, Knopf, SchalterBahn, Segmentauswahl } from '../../ui/index.ts';
import { dauerAnfang, dauerPruefung, type DauerStand } from '../dauerFeld.ts';
import { DauerWahl } from './DauerWahl.tsx';
import { anfangsstand } from './vorbelegung.ts';

export interface EintragVorgabe {
  projektId?: number;
  vorhabenId?: number;
  faehigkeitId?: number;
  stunden?: number | null;
}

type Ergebnis = 'dran' | 'geschafft' | 'gescheitert';

interface Formular {
  projektId: number | null;
  vorlageId: number | null;
  vorhabenId: number | null;
  ergebnis: Ergebnis;
  erkenntnis: string;
  meilenstein: boolean;
  faehigkeitId: number | null;
  stunden: number | null;
  dauerText: string;
  dauerEigene: boolean;
  notiz: string;
  datum: string;
}

interface VorhabenChip {
  id: number;
  titel: string;
  anlauf: number;
  boss: boolean;
  projektId: number | null;
  benutzt: string;
}

const CHIP_ZEILE = 'chip-reihe flex min-w-0 max-w-full flex-nowrap gap-2 overflow-x-auto pe-4 pb-1';
const GRUPPE = 'mb-2 text-[13px] leading-[18px] font-semibold text-leise';

function DatumZeile({ wert, heute, onAendern }: { wert: string; heute: string; onAendern: (wert: string) => void }) {
  const abweichend = wert !== '' && wert !== heute;
  const text = abweichend ? tagesUeberschrift(wert) : tx("Heute");
  return (
    <label className="relative flex min-h-12 cursor-pointer items-center gap-3 overflow-hidden rounded-xl border border-rand px-3 focus-within:border-akzent">
      <span className="text-sm font-medium">{tx("Datum")}</span>
      <span className={`ml-auto text-sm ${abweichend ? 'font-medium' : 'text-leise'}`}>{text}</span>
      <input
        type="date"
        aria-label={abweichend ? tx('Datum, {text}', { text }) : tx('Datum, Heute')}
        max={heute}
        value={wert}
        onChange={(ereignis) => onAendern(ereignis.target.value)}
        className="absolute inset-0 h-full w-full min-w-0 cursor-pointer opacity-0"
      />
    </label>
  );
}

function eintragAktion(nachtragen: boolean, xp: string, meilenstein: boolean): string {
  const aktion = tx(nachtragen ? 'Nachtragen' : 'Eintragen');
  return tx(meilenstein ? '{aktion} +{xp} XP + Meilenstein' : '{aktion} +{xp} XP', { aktion, xp });
}

function leeresFormular(): Formular {
  return {
    projektId: null,
    vorlageId: null,
    vorhabenId: null,
    ergebnis: 'dran',
    erkenntnis: '',
    meilenstein: false,
    faehigkeitId: null,
    stunden: null,
    dauerText: '',
    dauerEigene: false,
    notiz: '',
    datum: lokalesDatum(new Date()),
  };
}

interface VorlageKurz {
  id: number;
  archiviert: boolean;
  projektId: number | null;
}

function ersteVorlage(vorlagen: VorlageKurz[], projektId: number | null): number | null {
  return vorlagen.find((vorlage) => !vorlage.archiviert && taetigkeitPasst(vorlage.projektId, projektId))?.id ?? null;
}

function vorlageFuerProjekt(vorlagen: VorlageKurz[], aktuelleId: number | null, projektId: number | null): number | null {
  const aktuelle = vorlagen.find((vorlage) => vorlage.id === aktuelleId);
  if (aktuelle && !aktuelle.archiviert && taetigkeitPasst(aktuelle.projektId, projektId)) {
    return aktuelle.id;
  }
  return ersteVorlage(vorlagen, projektId);
}

function chipAusVorhaben(vorhaben: VorhabenMitProjekt): VorhabenChip {
  return {
    id: vorhaben.id,
    titel: vorhaben.titel,
    anlauf: vorhaben.anlauf,
    boss: vorhaben.boss !== null,
    projektId: vorhaben.projektId,
    benutzt: vorhaben.letzteAktivitaet ?? vorhaben.erstelltAm,
  };
}

export function EintragDialog({
  offen,
  vorgabe,
  onSchliessen,
}: {
  offen: boolean;
  vorgabe: EintragVorgabe;
  onSchliessen: () => void;
}) {
  const queryClient = useQueryClient();
  const feiern = useFeiern();
  const sichtbarkeit = useSichtbarkeit();
  const funktionen = sichtbarkeit.funktionen;
  const bosseAn = istAn('bossAngriffe', sichtbarkeit);
  const { data: einstellungen, isPending: einstellungenLaden } = useQuery({
    queryKey: SCHLUESSEL.einstellungen,
    queryFn: api.einstellungen,
  });
  const ebenen = einstellungen?.ebenen ?? standardEbenen();
  const { data: projekte = [], isPending: projekteLaden } = useQuery({
    queryKey: SCHLUESSEL.projektauswahl,
    queryFn: api.projektauswahl,
    enabled: offen,
  });
  const { data: vorlagen = [], isPending: vorlagenLaden } = useQuery({
    queryKey: SCHLUESSEL.vorlagen,
    queryFn: api.vorlagen,
    enabled: offen,
  });
  const { data: kette } = useQuery({
    queryKey: SCHLUESSEL.ketteHeute,
    queryFn: api.ketteHeute,
    enabled: offen,
  });
  const { data: uebersicht } = useQuery({
    queryKey: SCHLUESSEL.uebersicht,
    queryFn: api.uebersicht,
    enabled: offen,
  });
  const { data: faehigkeiten = [], isPending: faehigkeitenLaden } = useQuery({
    queryKey: SCHLUESSEL.faehigkeiten,
    queryFn: api.faehigkeiten,
    enabled: offen,
  });
  const vorhabenNoetig = offen && ebenen.vorhaben;
  const { data: laufendes, isPending: laufendPending } = useQuery({
    queryKey: SCHLUESSEL.laufendes,
    queryFn: api.laufendes,
    enabled: vorhabenNoetig,
  });
  const offeneZiele = [...(laufendes?.bosse ?? []), ...(laufendes?.vorhaben ?? [])];
  const startVorhaben = ebenen.vorhaben ? offeneZiele.find((eintrag) => eintrag.id === vorgabe.vorhabenId) : undefined;
  const startProjekt = ebenen.projekte ? projekte.find((eintrag) => eintrag.id === vorgabe.projektId) : undefined;
  const projektFuerLetztes = ebenen.projekte ? (startVorhaben?.projektId ?? startProjekt?.id ?? null) : null;
  const datenBereit =
    offen && !einstellungenLaden && !projekteLaden && !vorlagenLaden && (!vorhabenNoetig || !laufendPending);

  const [formular, setFormular] = useState<Formular>(leeresFormular);
  const [neuesVorhaben, setNeuesVorhaben] = useState('');
  const [neueTaetigkeit, setNeueTaetigkeit] = useState(false);
  const [taetigkeitFehler, setTaetigkeitFehler] = useState<string | null>(null);
  const [dauerErzwungen, setDauerErzwungen] = useState(false);
  const [mehrOffen, setMehrOffen] = useState(false);
  const [hinweisLetztes, setHinweisLetztes] = useState(false);
  const chipReihe = useRef<HTMLDivElement>(null);
  const dauerEingabe = useRef<HTMLInputElement>(null);
  const initialisiert = useRef(false);

  useEffect(() => {
    if (!offen) {
      initialisiert.current = false;
      setNeueTaetigkeit(false);
      setTaetigkeitFehler(null);
      setDauerErzwungen(false);
      setMehrOffen(false);
      setHinweisLetztes(false);
      return;
    }
    if (initialisiert.current || !datenBereit) {
      return;
    }
    if (funktionen.faehigkeiten && faehigkeitenLaden) {
      return;
    }
    let abbruch = false;
    let angewandt = false;
    initialisiert.current = true;
    const projektId = projektFuerLetztes;
    const vorhabenId = startVorhaben?.id ?? null;
    const standardId = projektId != null ? (projekte.find((eintrag) => eintrag.id === projektId)?.vorlageId ?? null) : null;
    const eingabe = {
      standardVorlageId: vorlageFuerProjekt(vorlagen, standardId, projektId),
      vorlagen,
      projektId,
      stundenVorgabe: vorgabe.stunden,
      faehigkeitVorgabe: funktionen.faehigkeiten && vorgabe.faehigkeitId ? vorgabe.faehigkeitId : null,
      faehigkeitenAn: funktionen.faehigkeiten,
      aktiveFaehigkeiten: faehigkeiten.filter((eintrag) => !eintrag.archiviert).map((eintrag) => eintrag.id),
    };
    const uebernehmen = (letzte: Awaited<ReturnType<typeof api.eintragVorbelegung>>) => {
      if (abbruch) {
        return;
      }
      angewandt = true;
      const stand = anfangsstand({ ...eingabe, vorbelegung: letzte });
      const startDauer = dauerAnfang(stand.stunden);
      setFormular({
        ...leeresFormular(),
        projektId,
        vorhabenId,
        vorlageId: stand.vorlageId,
        faehigkeitId: stand.faehigkeitId,
        stunden: startDauer.stunden,
        dauerText: startDauer.text,
        dauerEigene: startDauer.eigene,
      });
      setHinweisLetztes(stand.hinweis);
      setNeuesVorhaben('');
    };
    void api.eintragVorbelegung(projektId).then(uebernehmen, () => uebernehmen(null));
    return () => {
      abbruch = true;
      if (!angewandt) {
        initialisiert.current = false;
      }
    };
  }, [
    offen,
    datenBereit,
    projektFuerLetztes,
    startVorhaben,
    faehigkeitenLaden,
    faehigkeiten,
    projekte,
    vorlagen,
    vorgabe,
    funktionen.faehigkeiten,
  ]);

  useEffect(() => {
    if (!offen || !hinweisLetztes) {
      return;
    }
    const reihe = chipReihe.current;
    const gedrueckt = reihe?.querySelector<HTMLElement>('[aria-pressed="true"]');
    if (!reihe || !gedrueckt) {
      return;
    }
    const rahmen = reihe.getBoundingClientRect();
    const kasten = gedrueckt.getBoundingClientRect();
    if (kasten.left < rahmen.left) {
      reihe.scrollLeft -= rahmen.left - kasten.left;
    } else if (kasten.right > rahmen.right) {
      reihe.scrollLeft += kasten.right - rahmen.right;
    }
  }, [offen, hinweisLetztes, formular.vorlageId]);

  const eintragen = useMutation({
    mutationFn: (daten: EintragDaten) => api.erstelleEintrag(daten),
    onSuccess: (ergebnis) => {
      merkeBewertungFaellig(queryClient, ergebnis);
      merkeAngebotFaellig(queryClient, ergebnis);
      void queryClient.invalidateQueries();
      onSchliessen();
      feiern(ergebnis.belohnung);
    },
  });

  const vorhabenAnlegen = useMutation({
    mutationFn: ({ projektId, titel }: { projektId: number; titel: string }) => api.erstelleVorhaben(projektId, titel),
    onSuccess: async (vorhaben) => {
      setNeuesVorhaben('');
      await queryClient.invalidateQueries({ queryKey: SCHLUESSEL.projektauswahl });
      setFormular((aktuell) => ({
        ...aktuell,
        vorhabenId: vorhaben.id,
        projektId: ebenen.projekte ? vorhaben.projektId : null,
        ergebnis: 'dran',
      }));
      void queryClient.invalidateQueries();
    },
  });

  const aendern = (aenderung: Partial<Formular>) => setFormular((aktuell) => ({ ...aktuell, ...aenderung }));

  const ausstehenderTitel = neuesVorhaben.trim();
  const geerbteProjektId = ebenen.projekte ? (vorgabe.projektId ?? null) : null;
  const gewaehltesProjektId = !ebenen.projekte
    ? null
    : formular.vorhabenId !== null
      ? formular.projektId
      : ausstehenderTitel
        ? geerbteProjektId
        : formular.projektId;
  const aktiveVorlagen = taetigkeitenFuerProjekt(vorlagen, gewaehltesProjektId);
  const vorlage = aktiveVorlagen.find((eintrag) => eintrag.id === formular.vorlageId);
  const aktiveFaehigkeiten = faehigkeiten.filter((faehigkeit) => !faehigkeit.archiviert);
  const faehigkeit = aktiveFaehigkeiten.find((eintrag) => eintrag.id === formular.faehigkeitId);
  const mitVorhaben = formular.vorhabenId !== null;
  const istMeilenstein = mitVorhaben ? formular.ergebnis === 'geschafft' : formular.meilenstein;
  const heute = lokalesDatum(new Date());
  const nachtragen = formular.datum !== '' && formular.datum !== heute;

  const vorhabenChips: VorhabenChip[] = offeneZiele
    .filter((eintrag) => vorgabe.projektId === undefined || eintrag.projektId === vorgabe.projektId)
    .map(chipAusVorhaben)
    .sort((a, b) => b.benutzt.localeCompare(a.benutzt) || b.id - a.id);
  const zeigtVorhaben = ebenen.vorhaben;
  const zeigtFaehigkeit = funktionen.faehigkeiten && aktiveFaehigkeiten.length > 0;
  const zeigtWofuer = zeigtVorhaben || zeigtFaehigkeit;

  const vorhabenUebernehmen = () => {
    if (!ebenen.vorhaben || geerbteProjektId === null || !ausstehenderTitel || vorhabenAnlegen.isPending) {
      return;
    }
    vorhabenAnlegen.mutate({ projektId: geerbteProjektId, titel: ausstehenderTitel });
  };

  const dauerStand = (): DauerStand => ({
    stunden: formular.stunden,
    text: formular.dauerText,
    eigene: formular.dauerEigene,
  });
  const dauerJetzt = dauerPruefung(dauerStand(), dauerErzwungen);
  const tag = formular.datum || heute;
  const aktiveTage = (uebersicht?.heatmap ?? []).filter((eintrag) => eintrag.xp > 0).map((eintrag) => eintrag.datum);
  const laenge = kette ? vorschauKettenlaengeAm(tag, heute, kette, aktiveTage, funktionen.streak) : 0;
  const lage = { kettenLaenge: laenge, erschoepfung: uebersicht?.erschoepfungen ?? [] };
  const gewichte = vorlage
    ? aktiveGewichte(vorlage.gewichte, [...(uebersicht?.attribute ?? []), ...(uebersicht?.status ?? [])], funktionen)
    : [];
  const knopfXp = zahl(vorschauBetrag(dauerJetzt.stunden, gewichte, vorlage?.festeAnteile ?? false, lage));

  const setzeDauer = (naechstes: DauerStand) => {
    setDauerErzwungen(false);
    setHinweisLetztes(false);
    aendern({ stunden: naechstes.stunden, dauerText: naechstes.text, dauerEigene: naechstes.eigene });
  };

  const absenden = (ereignis: FormEvent) => {
    ereignis.preventDefault();
    if (!vorlage) {
      setTaetigkeitFehler('Wähl eine Tätigkeit.');
      const knopf = chipReihe.current?.querySelector('button');
      if (knopf instanceof HTMLButtonElement) {
        knopf.focus();
      }
      return;
    }
    setTaetigkeitFehler(null);
    const dauerBeimSenden = dauerPruefung(dauerStand(), true);
    if (dauerBeimSenden.fehler || dauerBeimSenden.unfertig) {
      setDauerErzwungen(true);
      dauerEingabe.current?.focus();
      return;
    }
    let vorhaben: VorhabenWahl = null;
    if (ebenen.vorhaben && formular.vorhabenId !== null) {
      vorhaben = { art: 'bestehend', id: formular.vorhabenId };
    } else if (ebenen.vorhaben && ausstehenderTitel && geerbteProjektId !== null) {
      vorhaben = { art: 'neu', titel: ausstehenderTitel };
    }
    const abschluss = formular.vorhabenId !== null && formular.ergebnis !== 'dran' ? formular.ergebnis : null;

    eintragen.mutate({
      projektId: ebenen.projekte ? gewaehltesProjektId : null,
      vorlageId: vorlage.id,
      vorhaben,
      abschluss,
      erkenntnis: abschluss === 'gescheitert' ? formular.erkenntnis : '',
      stunden: dauerBeimSenden.stunden,
      notiz: formular.notiz,
      meilenstein: vorhaben === null && formular.meilenstein,
      faehigkeitId: funktionen.faehigkeiten ? (faehigkeit?.id ?? null) : null,
      datum: formular.datum || null,
    });
  };

  return (
    <>
    <Dialog offen={offen} titel={tx("Was hast du getan?")} onSchliessen={onSchliessen}>
      <FormularKasten onAbsenden={absenden} abstand="space-y-4" className="min-w-0">
        <div data-gruppe="taetigkeit" data-feld-fehler={taetigkeitFehler ? '' : undefined}>
          <div className="mb-2 flex min-w-0 items-baseline gap-2">
            <p className="shrink-0 text-[13px] leading-[18px] font-semibold text-leise">{tx("Tätigkeit")}</p>
            {hinweisLetztes ? (
              <p className="min-w-0 truncate text-[13px] leading-[18px] text-leise" data-eintrag-zuletzt="">
                {tx('Wie beim letzten Mal')}
              </p>
            ) : null}
          </div>
          <div ref={chipReihe} className={`${CHIP_ZEILE} eintrag-chips`}>
            {aktiveVorlagen.map((eintrag) => (
              <Chip
                key={eintrag.id}
                aktiv={eintrag.id === formular.vorlageId}
                name={eintrag.name}
                onClick={() => {
                  setTaetigkeitFehler(null);
                  if (eintrag.id !== formular.vorlageId) {
                    setHinweisLetztes(false);
                  }
                  aendern({ vorlageId: eintrag.id });
                }}
              >
                <Icon name={eintrag.icon} className="size-4 shrink-0" aria-hidden="true" />
                {eintrag.name}
              </Chip>
            ))}
            <Chip aktiv={false} onClick={() => setNeueTaetigkeit(true)}>
              {tx("+ Tätigkeit")}
            </Chip>
          </div>
          {taetigkeitFehler ? (
            <p className="mt-2 text-[13px] leading-[18px] text-gefahr" role="alert">
              <span aria-hidden="true">⚠ </span>
              {tx(taetigkeitFehler)}
            </p>
          ) : null}
        </div>

        <DauerWahl stand={dauerStand()} onAendern={setzeDauer} fehler={dauerJetzt.fehler} eingabeRef={dauerEingabe} />

        <button
          type="button"
          className="flex min-h-11 w-full items-center gap-1 text-left text-sm font-semibold"
          aria-expanded={mehrOffen}
          data-eintrag-mehr=""
          onClick={() => setMehrOffen((offen) => !offen)}
        >
          {tx('Mehr')}
          <ChevronRight className={`size-4 shrink-0 ${mehrOffen ? 'rotate-90' : ''}`} aria-hidden="true" />
        </button>
        {mehrOffen ? (
          <>
        {zeigtWofuer && (
          <section data-eintrag="wofuer" className="min-w-0 space-y-4">
            {zeigtVorhaben && (
              <div data-gruppe="wofuer" className="min-w-0 space-y-4">
                <div>
                  <p className={GRUPPE}>{tx("Wofür?")}</p>
                  <div className={CHIP_ZEILE}>
                  <Chip
                    aktiv={formular.vorhabenId === null && ausstehenderTitel === ''}
                    onClick={() => {
                      setNeuesVorhaben('');
                      const naechsteVorlage = vorlageFuerProjekt(vorlagen, formular.vorlageId, geerbteProjektId);
                      if (naechsteVorlage !== formular.vorlageId) {
                        setHinweisLetztes(false);
                      }
                      aendern({
                        vorhabenId: null,
                        projektId: geerbteProjektId,
                        ergebnis: 'dran',
                        vorlageId: naechsteVorlage,
                      });
                    }}
                  >
                    {tx("Keins")}
                  </Chip>
                  {vorhabenChips.map((eintrag) => (
                    <Chip
                      key={eintrag.id}
                      aktiv={formular.vorhabenId === eintrag.id}
                      name={eintrag.anlauf > 1 ? `${eintrag.titel} ${tx('{anlauf}. Anlauf', { anlauf: eintrag.anlauf })}` : eintrag.titel}
                      onClick={() => {
                        setNeuesVorhaben('');
                        const naechstesProjekt = ebenen.projekte ? eintrag.projektId : null;
                        const naechsteVorlage = vorlageFuerProjekt(vorlagen, formular.vorlageId, naechstesProjekt);
                        if (naechsteVorlage !== formular.vorlageId) {
                          setHinweisLetztes(false);
                        }
                        aendern({
                          vorhabenId: eintrag.id,
                          projektId: naechstesProjekt,
                          ergebnis: 'dran',
                          vorlageId: naechsteVorlage,
                        });
                      }}
                    >
                      {bosseAn && eintrag.boss && <Swords className="size-4 shrink-0 text-gefahr" aria-hidden="true" />}
                      {eintrag.titel}
                      {eintrag.anlauf > 1 && (
                        <span className="shrink-0 text-xs text-leise">{tx('{anlauf}. Anlauf', { anlauf: eintrag.anlauf })}</span>
                      )}
                    </Chip>
                  ))}
                  </div>
                </div>
                {geerbteProjektId !== null && (
                  <div className="flex min-w-0 gap-2">
                    <input
                      className={`${EINGABE_STIL} min-w-0`}
                      aria-label={tx("Neues Vorhaben")}
                      placeholder={tx("Neues Vorhaben")}
                      maxLength={GRENZEN.nameMax}
                      value={neuesVorhaben}
                      onChange={(ereignis) => {
                        setNeuesVorhaben(ereignis.target.value);
                        if (ereignis.target.value.trim() !== '') {
                          const naechsteVorlage = vorlageFuerProjekt(vorlagen, formular.vorlageId, geerbteProjektId);
                          if (naechsteVorlage !== formular.vorlageId) {
                            setHinweisLetztes(false);
                          }
                          aendern({
                            vorhabenId: null,
                            projektId: geerbteProjektId,
                            ergebnis: 'dran',
                            vorlageId: naechsteVorlage,
                          });
                        }
                      }}
                      onKeyDown={(ereignis) => {
                        if (ereignis.key === 'Enter') {
                          ereignis.preventDefault();
                          vorhabenUebernehmen();
                        }
                      }}
                    />
                    <Knopf
                      className="size-12 shrink-0 px-0"
                      onClick={vorhabenUebernehmen}
                      disabled={!ausstehenderTitel || vorhabenAnlegen.isPending}
                      aria-label={tx("Vorhaben anlegen")}
                    >
                      <Plus className="size-4" />
                    </Knopf>
                  </div>
                )}
                <Fehlermeldung fehler={vorhabenAnlegen.error} />
              </div>
            )}
            {zeigtFaehigkeit && (
              <div data-gruppe="faehigkeit" className="min-w-0">
                <p className={GRUPPE}>{tx(zeigtVorhaben ? "Fähigkeit" : "Wofür?")}</p>
                <div className={CHIP_ZEILE}>
                  <Chip aktiv={formular.faehigkeitId === null} onClick={() => aendern({ faehigkeitId: null })}>
                    {tx("Keine")}
                  </Chip>
                  {aktiveFaehigkeiten.map((eintrag) => (
                    <Chip
                      key={eintrag.id}
                      aktiv={formular.faehigkeitId === eintrag.id}
                      farbe={eintrag.farbe}
                      name={eintrag.name}
                      onClick={() => aendern({ faehigkeitId: eintrag.id })}
                    >
                      <Icon name={eintrag.icon} className="size-4 shrink-0" style={{ color: eintrag.farbe }} aria-hidden="true" />
                      {eintrag.name}
                    </Chip>
                  ))}
                </div>
              </div>
            )}
          </section>
        )}

        {mitVorhaben ? (
          <>
            <Feld label={tx("Stand")}>
              <Segmentauswahl<Ergebnis>
                optionen={[
                  { wert: 'dran', label: tx("Dran geblieben") },
                  { wert: 'geschafft', label: tx("Geschafft") },
                  { wert: 'gescheitert', label: tx("Gescheitert") },
                ]}
                wert={formular.ergebnis}
                onAendern={(ergebnis) => aendern({ ergebnis })}
              />
            </Feld>
            {formular.ergebnis === 'gescheitert' && (
              <Feld label={tx("Was nimmst du mit?")}>
                <textarea
                  className={`${EINGABE_STIL} min-h-16`}
                  maxLength={GRENZEN.notizMax}
                  value={formular.erkenntnis}
                  onChange={(ereignis) => aendern({ erkenntnis: ereignis.target.value })}
                />
              </Feld>
            )}
          </>
        ) : (
          <div className="meilenstein-zeile flex min-h-12 items-center">
            <button
              type="button"
              tabIndex={-1}
              aria-hidden="true"
              onClick={() => aendern({ meilenstein: !formular.meilenstein })}
              className="flex min-h-12 min-w-0 items-center gap-3 pr-1 text-left"
            >
              <Trophy className={`size-5 shrink-0 ${formular.meilenstein ? 'text-fortschritt' : 'text-leise'}`} />
              <span className="truncate text-sm font-medium">{tx("Meilenstein")}</span>
            </button>
            <InfoHinweis
              name="Meilenstein"
              text={MEILENSTEIN_INFO}
              knopfKlasse="inline-flex size-12 shrink-0 items-center justify-center rounded-full text-leise hover:text-haupt"
            />
            <button
              type="button"
              role="switch"
              aria-checked={formular.meilenstein}
              aria-label={tx("Meilenstein")}
              onClick={() => aendern({ meilenstein: !formular.meilenstein })}
              className="ml-auto flex h-12 min-w-12 shrink-0 items-center justify-end pl-2"
            >
              <SchalterBahn an={formular.meilenstein} />
            </button>
          </div>
        )}

        <Feld label={tx("Notiz")}>
          <textarea
            className={`${EINGABE_STIL} min-h-16 resize-y`}
            maxLength={GRENZEN.notizMax}
            value={formular.notiz}
            onChange={(ereignis) => aendern({ notiz: ereignis.target.value })}
          />
        </Feld>

        <DatumZeile wert={formular.datum} heute={heute} onAendern={(datum) => aendern({ datum })} />
          </>
        ) : null}

        <Fehlermeldung fehler={eintragen.error} />

        <Knopf type="submit" variante="primaer" className="w-full py-3 text-base" aria-busy={eintragen.isPending || undefined}>
          {eintragen.isPending ? tx("Wird eingetragen …") : eintragAktion(nachtragen, knopfXp, istMeilenstein)}
        </Knopf>
      </FormularKasten>
    </Dialog>
    <NeueTaetigkeit
      offen={neueTaetigkeit}
      projektId={gewaehltesProjektId}
      projektName={
        gewaehltesProjektId === null ? null : (projekte.find((eintrag) => eintrag.id === gewaehltesProjektId)?.name ?? null)
      }
      onSchliessen={() => setNeueTaetigkeit(false)}
      onAngelegt={(angelegt) => {
        setTaetigkeitFehler(null);
        setHinweisLetztes(false);
        aendern({ vorlageId: angelegt.id });
      }}
    />
    </>
  );
}
