import { tx } from '../../text.ts';
import { useQuery } from '@tanstack/react-query';
import { ChevronRight, Plus } from 'lucide-react';
import { createContext, useContext, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { useLocation, useNavigate } from 'react-router';
import { createPortal } from 'react-dom';
import type { Organisation, Projekt, Vision, VorhabenMitProjekt } from '../../../../shared/api/index.ts';
import { ZIEL_MARKE, zielTitel } from '../../../../shared/spiel/ebenen.ts';
import {
  VISIONSRING_MITTE,
  VISIONSRING_RADIUS,
  visionsringBogen,
  visionsringRechnung,
  visionsringStand,
  type VisionsringStand,
} from '../../../../shared/spiel/vision.ts';
import { api, SCHLUESSEL } from '../../api/index.ts';
import { useFeiern } from '../../components/Belohnung.tsx';
import { KettenAnzeige } from '../../components/KettenAnzeige.tsx';
import { KopfAktion } from '../../components/Kopf.tsx';
import { SchnellMenueKnopf, SchnellZeile, useSchnellAktion } from '../../components/SchnellAktion.tsx';
import { useEintragOeffnen } from '../../components/Layout.tsx';
import { Dialog } from '../../components/Dialog.tsx';
import { DichteZeilen, Liste, Zeile } from '../../components/Zeile.tsx';
import { Abschnitt } from '../../components/Ausklappbar.tsx';
import { AbschnittKopf, Farbpunkt, Fehlermeldung, Knopf, Ladeanzeige, Leer, LevelStufe } from '../../ui/index.ts';
import { ZielDialog, type ZielBearbeitung } from './ZielDialoge.tsx';
import { ZielMarke } from '../../components/ZielMarke.tsx';
import { kurzesDatum, zahl } from '../../format.ts';
import { useEbenen } from '../../funktionen.ts';
import { gliedereProjekte } from '../../projektHierarchie.ts';
import { KlappEbene, faengtEingeklapptAn, weitereAnzahl } from './ebenenKlappen.tsx';
import { naechsteSchritte } from './naechsterSchritt.ts';
import { useMutation, useQueryClient } from '@tanstack/react-query';

const KEINE_SCHRITTE: ReadonlyMap<number, string> = new Map();
const SchritteKontext = createContext<ReadonlyMap<number, string>>(KEINE_SCHRITTE);

export function ZieleSeite() {
  const ebenen = useEbenen();
  const { data: ziele, error, isPending } = useQuery({ queryKey: SCHLUESSEL.ziele, queryFn: api.ziele });
  const laufend = useQuery({
    queryKey: SCHLUESSEL.laufendes,
    queryFn: api.laufendes,
    enabled: ebenen.vorhaben,
  });
  const [bearbeitung, setBearbeitung] = useState<ZielBearbeitung>(null);
  const [menue, setMenue] = useState<{ x: number; y: number } | null>(null);
  const ort = useLocation();
  const navigiere = useNavigate();
  const anlegen = (ort.state as { anlegen?: string } | null)?.anlegen;
  useEffect(() => {
    if (anlegen !== 'vision' && anlegen !== 'projekt') {
      return;
    }
    if (anlegen === 'vision' && ebenen.visionen) {
      setBearbeitung({ art: 'vision', vision: null });
    }
    if (anlegen === 'projekt' && ebenen.projekte) {
      setBearbeitung({ art: 'projekt', projekt: null, visionId: null, organisationId: null });
    }
    navigiere(ort.pathname, { replace: true, state: null });
  }, [anlegen, ebenen.projekte, ebenen.visionen, navigiere, ort.pathname]);
  const [detailId, setDetailId] = useState<number | null>(null);

  const neuPunkte = [
    ebenen.visionen ? { id: 'vision', label: tx('Vision') } : null,
    ebenen.organisationen ? { id: 'organisation', label: tx('Organisation') } : null,
    ebenen.projekte ? { id: 'projekt', label: tx('Projekt') } : null,
  ].filter((eintrag): eintrag is { id: string; label: string } => eintrag !== null);

  const oeffneMenue = (knopf: HTMLElement) => {
    const kasten = knopf.getBoundingClientRect();
    setMenue({ x: kasten.left, y: kasten.bottom });
  };
  const waehleNeu = (id: string) => {
    setMenue(null);
    if (id === 'vision') {
      setBearbeitung({ art: 'vision', vision: null });
    }
    if (id === 'organisation') {
      setBearbeitung({ art: 'organisation', organisation: null });
    }
    if (id === 'projekt') {
      setBearbeitung({ art: 'projekt', projekt: null, visionId: null, organisationId: null });
    }
  };

  if (isPending) {
    return <Ladeanzeige />;
  }
  if (error) {
    return <Fehlermeldung fehler={error} />;
  }

  const aktiv = <T extends { archiviert: boolean }>(liste: T[]) => liste.filter((eintrag) => !eintrag.archiviert);
  const aktiveVisionen = ebenen.visionen ? aktiv(ziele.visionen) : [];
  const aktiveOrganisationen = ebenen.organisationen ? aktiv(ziele.organisationen) : [];
  const aktiveProjekte = ebenen.projekte ? aktiv(ziele.projekte) : [];
  const gliederung = gliedereProjekte(aktiveProjekte, aktiveVisionen, aktiveOrganisationen, {
    leereVisionen: true,
    leereOrganisationen: true,
  });
  const archivVisionen = ebenen.visionen ? ziele.visionen.filter((vision) => vision.archiviert) : [];
  const archivOrganisationen = ebenen.organisationen ? ziele.organisationen.filter((organisation) => organisation.archiviert) : [];
  const archivProjekte = ebenen.projekte ? ziele.projekte.filter((projekt) => projekt.archiviert) : [];
  const archivZahl = archivVisionen.length + archivOrganisationen.length + archivProjekte.length;
  const ohneProjekt = ziele.vorhaben.filter((eintrag) => eintrag.projektId === null && eintrag.status === 'offen');
  const laufendZahl = (laufend.data?.bosse.length ?? 0) + (laufend.data?.vorhaben.length ?? 0);
  const allesAus = !ebenen.visionen && !ebenen.organisationen && !ebenen.projekte && !ebenen.vorhaben;
  const hatZiele =
    gliederung.visionen.length > 0 ||
    gliederung.freieOrganisationen.length > 0 ||
    gliederung.lose.length > 0 ||
    (ebenen.vorhaben && !ebenen.projekte && ziele.vorhaben.length > 0) ||
    ohneProjekt.length > 0 ||
    archivZahl > 0;
  const neuesProjekt = (visionId: number | null, organisationId: number | null) =>
    setBearbeitung({ art: 'projekt', projekt: null, visionId, organisationId });
  const detail = detailId === null ? null : (ziele.visionen.find((vision) => vision.id === detailId) ?? null);
  const schritte = ebenen.vorhaben ? naechsteSchritte(ziele.vorhaben) : KEINE_SCHRITTE;

  return (
    <SchritteKontext.Provider value={schritte}>
    <DichteZeilen>
    <div className="ziele-seite space-y-6">
      {neuPunkte.length > 0 && (
        <KopfAktion>
          <Knopf
            variante="primaer"
            className="h-[36px]! min-h-[36px]! rounded-full! py-0! text-[14px]! whitespace-nowrap"
            aria-haspopup="menu"
            aria-expanded={menue !== null}
            onClick={(ereignis) => oeffneMenue(ereignis.currentTarget)}
          >
            <Plus className="size-4! shrink-0" aria-hidden="true" />
            {tx('Neu')}
          </Knopf>
        </KopfAktion>
      )}
      {menue && (
        <NeuMenue anker={menue} punkte={neuPunkte} onWahl={waehleNeu} onSchliessen={() => setMenue(null)} />
      )}

      {ebenen.vorhaben && (
        <Liste>
          <Zeile
            nach="/laufend"
            titel={tx('Laufend · {anzahl}', { anzahl: zahl(laufendZahl) })}
            name={tx('Laufend · {anzahl}', { anzahl: zahl(laufendZahl) })}
          />
        </Liste>
      )}

      {allesAus && <Leer text={tx('Alle Ziel-Stufen sind aus.')} />}
      {!allesAus && !hatZiele && (
        <Leer
          text={tx('Noch keine Ziele.')}
          aktion={
            neuPunkte.length > 0 ? (
              <Knopf variante="primaer" onClick={(ereignis) => oeffneMenue(ereignis.currentTarget)}>
                {tx('Ziel anlegen')}
              </Knopf>
            ) : undefined
          }
        />
      )}

      {gliederung.visionen.map((ast) => {
        const projekte =
          ast.direkte.length + ast.organisationen.reduce((summe, gruppe) => summe + gruppe.projekte.length, 0);
        return (
          <section key={ast.vision.id}>
            <Liste className={ast.vision.level !== null ? 'menue-spalte' : ''}>
              <KlappEbene
                kennung={`vision-${ast.vision.id}`}
                name={ast.vision.titel}
                anzahl={weitereAnzahl(projekte, ast.organisationen.length)}
                anfang={faengtEingeklapptAn(projekte)}
                art="menue"
                einzug={namensEinzugKlasse(16)}
                kopf={({ knopf }) => (
                  <VisionKopf
                    vision={ast.vision}
                    stand={visionsringStand(ast.vision.id, ziele.projekte, ziele.organisationen)}
                    onOeffnen={() => setDetailId(ast.vision.id)}
                    klapp={knopf}
                  />
                )}
              >
                {ast.direkte.map((projekt) => (
                  <div
                    key={projekt.id}
                    data-ast="vision"
                    data-herkunft-projekt={projekt.name}
                    data-herkunft-vision={ast.vision.titel}
                  >
                    <ProjektZeile projekt={projekt} namensEinzug={16} />
                  </div>
                ))}
                {ast.organisationen.map((gruppe) => (
                  <OrgAst
                    key={gruppe.organisation.id}
                    organisation={gruppe.organisation}
                    projekte={gruppe.projekte}
                    kopfEinzug={16}
                    projektEinzug={32}
                    listenKlasse="liste"
                    visionName={ast.vision.titel}
                    onBearbeiten={() => setBearbeitung({ art: 'organisation', organisation: gruppe.organisation })}
                  />
                ))}
              </KlappEbene>
            </Liste>
          </section>
        );
      })}

      {ebenen.visionen && gliederung.lose.length > 0 && (
        <section>
          <AbschnittKopf titel={tx('Ohne {name}', { name: tx(ZIEL_MARKE.visionen.name) })} />
          <Liste>
            {gliederung.lose.map((projekt) => (
              <div key={projekt.id} data-herkunft-projekt={projekt.name}>
                <ProjektZeile projekt={projekt} />
              </div>
            ))}
          </Liste>
        </section>
      )}

      {ebenen.visionen && ebenen.organisationen && gliederung.freieOrganisationen.length > 0 && (
        <section>
          <AbschnittKopf
            titel={tx('{mehrzahl} ohne {name}', {
              mehrzahl: tx(ZIEL_MARKE.organisationen.mehrzahl),
              name: tx(ZIEL_MARKE.visionen.name),
            })}
          />
          <Liste>
            {gliederung.freieOrganisationen.map((gruppe) => (
              <OrgAst
                key={gruppe.organisation.id}
                organisation={gruppe.organisation}
                projekte={gruppe.projekte}
                kopfEinzug={0}
                projektEinzug={0}
                listenKlasse="liste organisation-einzug"
                onBearbeiten={() => setBearbeitung({ art: 'organisation', organisation: gruppe.organisation })}
              />
            ))}
          </Liste>
        </section>
      )}

      {!ebenen.visionen && ebenen.organisationen && gliederung.freieOrganisationen.length > 0 && (
        <Liste>
          {gliederung.freieOrganisationen.map((gruppe) => (
            <OrgAst
              key={gruppe.organisation.id}
              organisation={gruppe.organisation}
              projekte={gruppe.projekte}
              kopfEinzug={0}
              projektEinzug={0}
              listenKlasse="liste organisation-einzug"
              onBearbeiten={() => setBearbeitung({ art: 'organisation', organisation: gruppe.organisation })}
            />
          ))}
        </Liste>
      )}

      {!ebenen.visionen && ebenen.projekte && gliederung.lose.length > 0 && (
        <Liste>
          {gliederung.lose.map((projekt) => (
            <div key={projekt.id} data-herkunft-projekt={projekt.name}>
              <ProjektZeile projekt={projekt} />
            </div>
          ))}
        </Liste>
      )}

      {ebenen.vorhaben && !ebenen.projekte && <VorhabenBereich vorhaben={ziele.vorhaben} />}
      {ebenen.vorhaben && ebenen.projekte && ohneProjekt.length > 0 && <FreieVorhaben vorhaben={ohneProjekt} />}

      {archivZahl > 0 && (
        <Abschnitt titel="Archiv" zusatz={`(${zahl(archivZahl)})`} kennung="ziele-archiv" anfangEingeklappt>
          <Liste>
            {archivVisionen.map((vision) => (
              <ArchivVision
                key={vision.id}
                vision={vision}
                stand={visionsringStand(vision.id, ziele.projekte, ziele.organisationen)}
                onOeffnen={() => setDetailId(vision.id)}
                onBearbeiten={() => setBearbeitung({ art: 'vision', vision })}
              />
            ))}
            {archivOrganisationen.map((organisation) => (
              <ArchivOrganisation
                key={organisation.id}
                organisation={organisation}
                onBearbeiten={() => setBearbeitung({ art: 'organisation', organisation })}
              />
            ))}
            {archivProjekte.map((projekt) => (
              <ProjektZeile key={projekt.id} projekt={projekt} />
            ))}
          </Liste>
        </Abschnitt>
      )}

      <ZielDialog bearbeitung={bearbeitung} onSchliessen={() => setBearbeitung(null)} />
      {detail && (
        <VisionDetail
          vision={detail}
          stand={visionsringStand(detail.id, ziele.projekte, ziele.organisationen)}
          organisationen={
            ebenen.organisationen ? ziele.organisationen.filter((organisation) => organisation.visionId === detail.id && !organisation.archiviert) : []
          }
          projekteVonOrganisation={(id) =>
            ebenen.projekte ? aktiveProjekte.filter((projekt) => projekt.organisationId === id) : []
          }
          mitProjekten={ebenen.projekte}
          onSchliessen={() => setDetailId(null)}
          onBearbeiten={() => {
            setDetailId(null);
            setBearbeitung({ art: 'vision', vision: detail });
          }}
          onOrganisationBearbeiten={(organisation) => {
            setDetailId(null);
            setBearbeitung({ art: 'organisation', organisation });
          }}
          onProjektNeu={(visionId, organisationId) => {
            setDetailId(null);
            neuesProjekt(visionId, organisationId);
          }}
        />
      )}
    </div>
    </DichteZeilen>
    </SchritteKontext.Provider>
  );
}

function NeuMenue({
  anker,
  punkte,
  onWahl,
  onSchliessen,
}: {
  anker: { x: number; y: number };
  punkte: { id: string; label: string }[];
  onWahl: (id: string) => void;
  onSchliessen: () => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [stil, setStil] = useState({ top: anker.y, left: anker.x });
  useLayoutEffect(() => {
    const kasten = ref.current?.getBoundingClientRect();
    if (!kasten) {
      return;
    }
    let links = anker.x;
    let oben = anker.y;
    if (links + kasten.width > window.innerWidth - 8) {
      links = window.innerWidth - kasten.width - 8;
    }
    if (oben + kasten.height > window.innerHeight - 8) {
      oben = Math.max(8, anker.y - kasten.height);
    }
    setStil({ top: Math.max(8, oben), left: Math.max(8, links) });
  }, [anker]);
  useEffect(() => {
    ref.current?.querySelector<HTMLButtonElement>('[role="menuitem"]')?.focus();
    const beiTaste = (ereignis: KeyboardEvent) => {
      if (ereignis.key !== 'Escape') {
        return;
      }
      ereignis.preventDefault();
      onSchliessen();
    };
    const beiZeiger = (ereignis: PointerEvent) => {
      const ziel = ereignis.target;
      if (ziel instanceof Node && ref.current?.contains(ziel)) {
        return;
      }
      onSchliessen();
    };
    window.addEventListener('keydown', beiTaste, true);
    document.addEventListener('pointerdown', beiZeiger);
    return () => {
      window.removeEventListener('keydown', beiTaste, true);
      document.removeEventListener('pointerdown', beiZeiger);
    };
  }, [onSchliessen]);

  return createPortal(
    <div
      ref={ref}
      role="menu"
      aria-label={tx('Neu')}
      style={stil}
      className="fixed z-[95] min-w-44 rounded-xl border border-rand bg-flaeche py-1 shadow-lg"
    >
      {punkte.map((punkt) => (
        <button
          key={punkt.id}
          type="button"
          role="menuitem"
          className="block w-full px-3 py-2.5 text-left text-sm hover:bg-flaeche-2"
          onClick={() => onWahl(punkt.id)}
        >
          {punkt.label}
        </button>
      ))}
    </div>,
    document.body,
  );
}

function visionTitel(vision: Vision, onOeffnen: () => void, stand: VisionsringStand) {
  const level = vision.level;
  const titelId = `vision-titel-${vision.id}`;
  return (
    <h2
      aria-labelledby={titelId}
      className={`pointer-events-auto flex w-full min-w-0 items-center text-base font-semibold leading-[22px]${level !== null ? ' gap-[12px]' : ''}`}
    >
      {level !== null ? (
        <VisionRing level={level} farbe={vision.farbe} stand={stand} onOeffnen={onOeffnen} />
      ) : (
        <Farbpunkt farbe={vision.farbe} className="me-2" />
      )}
      <button type="button" onClick={onOeffnen} className="pointer-events-auto min-w-0 flex-1 border-0 bg-transparent p-0 text-left">
        <span id={titelId} className="block min-w-0 truncate">
          {vision.titel}
        </span>
      </button>
    </h2>
  );
}

function organisationsTitel(
  organisation: Organisation,
  klapp: { knopf: ReactNode; offen: boolean } | null = null,
) {
  return (
    <>
      {klapp?.knopf}
      <h3
        className={`flex min-w-0 items-center text-[13px] font-semibold leading-[18px] text-leise${klapp ? ' w-full' : ''}`}
      >
        <Farbpunkt farbe={organisation.farbe} groesse={8} className="me-2" />
        <span className="min-w-0 truncate">{organisation.name}</span>
        {klapp ? (
          <ChevronRight aria-hidden className={`ms-1 size-4 shrink-0${klapp.offen ? ' rotate-90' : ''}`} />
        ) : null}
      </h3>
    </>
  );
}

function VisionRing({
  level,
  farbe,
  stand,
  onOeffnen,
}: {
  level: number;
  farbe: string;
  stand: VisionsringStand;
  onOeffnen?: () => void;
}) {
  const ganz = tx('Lvl {level}', { level });
  const roh = String(level);
  const stelle = ganz.lastIndexOf(roh);
  const prefix = stelle >= 0 ? ganz.slice(0, stelle) : '';
  const sichtbar = stelle >= 0 ? ganz.slice(stelle) : ganz;
  const rechnung = visionsringRechnung(stand);
  const bogen = visionsringBogen(rechnung.anteil);
  const anteil = rechnung.alle === 0 ? 'leer' : `${rechnung.erreicht}/${rechnung.alle}`;
  const grafik = (
    <>
      <svg viewBox="0 0 44 44" className="pointer-events-none absolute inset-0 size-full" aria-hidden="true">
        <circle cx={VISIONSRING_MITTE} cy={VISIONSRING_MITTE} r={VISIONSRING_RADIUS} fill="none" stroke={farbe} strokeWidth="1.5" />
        {bogen.voll ? (
          <circle
            data-visionsfuellung=""
            cx={VISIONSRING_MITTE}
            cy={VISIONSRING_MITTE}
            r={VISIONSRING_RADIUS}
            fill="none"
            stroke={farbe}
            strokeWidth="3"
          />
        ) : null}
        {bogen.anteil !== null && bogen.anteil > 0 && !bogen.voll ? (
          <circle
            data-visionsfuellung=""
            cx={VISIONSRING_MITTE}
            cy={VISIONSRING_MITTE}
            r={VISIONSRING_RADIUS}
            fill="none"
            stroke={farbe}
            strokeWidth="3"
            strokeLinecap="round"
            strokeDasharray={`${bogen.strich} ${bogen.luecke}`}
            transform={`rotate(-90 ${VISIONSRING_MITTE} ${VISIONSRING_MITTE})`}
          />
        ) : null}
        {bogen.punkt ? (
          <circle data-visionspunkt="" cx={bogen.punkt.cx} cy={bogen.punkt.cy} r="2" fill={farbe} />
        ) : null}
      </svg>
      <span className="sr-only">{prefix}</span>
      <LevelStufe level={level} className="relative zahl text-[10px] leading-none font-semibold" data-visionszahl="">
        {sichtbar}
      </LevelStufe>
    </>
  );
  const klasse = 'pointer-events-auto relative inline-flex size-11 shrink-0 items-center justify-center border-0 bg-transparent p-0 text-inherit';
  if (!onOeffnen) {
    return (
      <span data-visionsring="" data-visionsanteil={anteil} className={klasse}>
        {grafik}
      </span>
    );
  }
  return (
    <button type="button" data-visionsring="" data-visionsanteil={anteil} onClick={onOeffnen} className={klasse}>
      {grafik}
    </button>
  );
}

function VisionKopf({
  vision,
  stand,
  onOeffnen,
  klapp,
}: {
  vision: Vision;
  stand: VisionsringStand;
  onOeffnen: () => void;
  klapp?: ReactNode;
}) {
  return (
    <Zeile
      typ="lesen"
      className="vision-kopf"
      name={vision.titel}
      titel={visionTitel(vision, onOeffnen, stand)}
      menue={klapp}
    />
  );
}

function namensEinzugKlasse(einzug: 0 | 16 | 32): string {
  if (einzug === 16) {
    return '[&_.zeilen-text]:ps-[16px]';
  }
  if (einzug === 32) {
    return '[&_.zeilen-text]:ps-[32px]';
  }
  return '';
}

function OrganisationsKopf({
  organisation,
  onBearbeiten,
  namensEinzug = 0,
  klapp = null,
}: {
  organisation: Organisation;
  onBearbeiten: () => void;
  namensEinzug?: 0 | 16;
  klapp?: { knopf: ReactNode; offen: boolean } | null;
}) {
  const einzug = namensEinzugKlasse(namensEinzug);
  return (
    <SchnellZeile
      hintergrund="bg-flaeche"
      eintraege={[{ art: 'archivieren', id: 'bearbeiten', label: 'Bearbeiten' }]}
      onEintrag={() => onBearbeiten()}
      ziel={{
        art: 'organisation',
        id: organisation.id,
        name: organisation.name,
        archiviert: organisation.archiviert,
        loeschbar: organisation.loeschbar,
      }}
    >
      {(menue) => (
        <Zeile
          typ="lesen"
          className={`organisation-kopf${organisation.archiviert ? ' opacity-50' : ''}${einzug ? ` ${einzug}` : ''}`}
          name={organisation.name}
          titel={organisationsTitel(organisation, klapp)}
          menue={menue}
        />
      )}
    </SchnellZeile>
  );
}

function OrgAst({
  organisation,
  projekte,
  kopfEinzug,
  projektEinzug,
  listenKlasse,
  visionName,
  onBearbeiten,
}: {
  organisation: Organisation;
  projekte: Projekt[];
  kopfEinzug: 0 | 16;
  projektEinzug: 0 | 32;
  listenKlasse: string;
  visionName?: string;
  onBearbeiten: () => void;
}) {
  return (
    <div data-ast="organisation">
      <KlappEbene
        kennung={`organisation-${organisation.id}`}
        name={organisation.name}
        anzahl={projekte.length}
        anfang={false}
        art="flaeche"
        einzug={namensEinzugKlasse(projektEinzug)}
        huelle={listenKlasse}
        kopf={({ knopf, offen }) => (
          <OrganisationsKopf
            organisation={organisation}
            namensEinzug={kopfEinzug}
            onBearbeiten={onBearbeiten}
            klapp={projekte.length > 0 ? { knopf, offen } : null}
          />
        )}
      >
        {projekte.length > 0 && (
          <div className={listenKlasse}>
            {projekte.map((projekt) => (
              <div key={projekt.id} data-herkunft-projekt={projekt.name} data-herkunft-vision={visionName}>
                <ProjektZeile projekt={projekt} namensEinzug={projektEinzug} />
              </div>
            ))}
          </div>
        )}
      </KlappEbene>
    </div>
  );
}

function ProjektZeile({ projekt, namensEinzug = 0 }: { projekt: Projekt; namensEinzug?: 0 | 16 | 32 }) {
  const einzug = namensEinzugKlasse(namensEinzug);
  const mitKette = projekt.kette.laenge >= 2;
  const schritt = useContext(SchritteKontext).get(projekt.id);
  return (
    <SchnellZeile
      hintergrund="bg-flaeche"
      ziel={{ art: 'projekt', id: projekt.id, name: projekt.name, archiviert: projekt.archiviert, loeschbar: projekt.loeschbar }}
    >
      {(menue) => (
        <Zeile
          typ="lesen"
          nach={`/projekte/${projekt.id}`}
          name={projekt.name}
          className={`${projekt.archiviert ? 'opacity-50' : ''}${einzug ? ` ${einzug}` : ''}`}
          unterzeile={schritt ? tx('Als Nächstes, {schritt}', { schritt }) : undefined}
          neben={
            mitKette ? (
              <span className="inline-flex min-w-0 items-center [&_svg]:size-3!">
                <KettenAnzeige kette={projekt.kette} />
              </span>
            ) : undefined
          }
          menue={menue}
          titel={projekt.name}
          rechts={
            <span className="flex min-w-0 items-center gap-3">
              <LevelStufe
                level={projekt.level.level}
                className="zeile-wert lvl-pille zahl shrink-0"
                data-zeile-wert=""
              >
                {tx('Lvl {level}', { level: projekt.level.level })}
              </LevelStufe>
            </span>
          }
        />
      )}
    </SchnellZeile>
  );
}

function VisionDetail({
  vision,
  stand,
  organisationen,
  projekteVonOrganisation,
  mitProjekten,
  onSchliessen,
  onBearbeiten,
  onOrganisationBearbeiten,
  onProjektNeu,
}: {
  vision: Vision;
  stand: VisionsringStand;
  organisationen: Organisation[];
  projekteVonOrganisation: (organisationId: number) => Projekt[];
  mitProjekten: boolean;
  onSchliessen: () => void;
  onBearbeiten: () => void;
  onOrganisationBearbeiten: (organisation: Organisation) => void;
  onProjektNeu: (visionId: number | null, organisationId: number | null) => void;
}) {
  const abschluss = useVisionAbschluss(vision);
  const davor = [
    { id: 'bearbeiten', label: 'Bearbeiten', onWahl: onBearbeiten },
    ...(abschluss.punkt ? [abschluss.punkt] : []),
  ];
  return (
    <Dialog
      offen
      titel={vision.titel}
      vorTitel={<Farbpunkt farbe={vision.farbe} className="me-2" />}
      onSchliessen={onSchliessen}
      menu={
        <SchnellMenue ziel={vision} davor={davor} />
      }
    >
      <div className="space-y-4">
        {vision.level !== null ? (
          <div>
            <VisionRing level={vision.level} farbe={vision.farbe} stand={stand} />
          </div>
        ) : null}
        {abschluss.fehler}
        {vision.beschreibung ? <p className="text-sm">{vision.beschreibung}</p> : null}
        {vision.woopPlan ? (
          <div className="space-y-1">
            <p className="text-sm font-medium">{tx('Plan')}</p>
            <p className="text-sm leading-snug">{vision.woopPlan}</p>
          </div>
        ) : null}
        <p className="zahl text-sm text-leise">{visionStand(vision)}</p>
        {organisationen.map((organisation) => (
          <div key={organisation.id} className="space-y-2 border-t border-rand pt-3">
            <div className="flex items-center justify-between gap-2">
              <span className="flex min-w-0 items-center gap-2 text-sm font-medium">
                <Farbpunkt farbe={organisation.farbe} />
                <span className="truncate">{organisation.name}</span>
              </span>
              <SchnellMenue
                ziel={organisation}
                davor={[{ id: 'bearbeiten', label: 'Bearbeiten', onWahl: () => onOrganisationBearbeiten(organisation) }]}
              />
            </div>
            <ProjektListe projekte={projekteVonOrganisation(organisation.id)} />
            {mitProjekten && (
              <Knopf variante="leise" className="px-2 py-1" onClick={() => onProjektNeu(null, organisation.id)}>
                <Plus className="size-4" />
                <ZielMarke ebene="projekte" />
              </Knopf>
            )}
          </div>
        ))}
        {mitProjekten && (
          <Knopf variante="leise" className="px-2 py-1" onClick={() => onProjektNeu(vision.id, null)}>
            <Plus className="size-4" />
            <ZielMarke ebene="projekte" />
          </Knopf>
        )}
      </div>
    </Dialog>
  );
}

function SchnellMenue({
  ziel,
  davor,
}: {
  ziel: Vision | Organisation;
  davor: { id: string; label: string; onWahl: () => void }[];
}) {
  const art = 'titel' in ziel ? 'vision' : 'organisation';
  const name = 'titel' in ziel ? ziel.titel : ziel.name;
  return (
    <SchnellMenueKnopf
      ziel={{ art, id: ziel.id, name, archiviert: ziel.archiviert, loeschbar: ziel.loeschbar }}
      davor={davor}
    />
  );
}

function useVisionAbschluss(vision: Vision): {
  punkt: { id: string; label: string; onWahl: () => void } | null;
  fehler: ReactNode;
} {
  const schnell = useSchnellAktion();
  const queryClient = useQueryClient();
  const feiern = useFeiern();
  const erreichen = useMutation({
    mutationFn: () => api.erreicheVision(vision.id),
    onSuccess: (ergebnis) => {
      void queryClient.invalidateQueries();
      feiern(ergebnis.belohnung);
    },
  });
  const zuruecknehmen = useMutation({
    mutationFn: () => api.nimmVisionZurueck(vision.id),
    onSuccess: () => {
      void queryClient.invalidateQueries();
      schnell.melde(tx('Zurückgenommen'), () => {
        erreichen.mutate();
      });
    },
  });

  const punkt =
    vision.level !== null && vision.erreichtAm
      ? {
          id: 'zuruecknehmen',
          label: 'Zurücknehmen',
          onWahl: () => {
            if (!zuruecknehmen.isPending) {
              zuruecknehmen.mutate();
            }
          },
        }
      : vision.level !== null && !vision.archiviert
        ? {
            id: 'erreicht',
            label: 'Erreicht',
            onWahl: () => {
              if (!erreichen.isPending) {
                erreichen.mutate();
              }
            },
          }
        : null;

  return { punkt, fehler: <Fehlermeldung fehler={erreichen.error ?? zuruecknehmen.error} /> };
}

function visionStand(vision: Vision): string {
  const teile: string[] = [];
  if (vision.level !== null) {
    teile.push(tx('Level {level}', { level: zahl(vision.level) }));
    teile.push(tx('Beute {xp} XP', { xp: zahl(vision.beute) }));
  }
  teile.push(`${zahl(vision.meilensteine)} ${vision.meilensteine === 1 ? tx('Meilenstein') : tx('Meilensteine')}`);
  teile.push(`${zahl(vision.xpGesamt)} XP`);
  if (vision.erreichtAm) {
    teile.push(tx('erreicht {datum}', { datum: kurzesDatum(vision.erreichtAm) }));
  }
  return teile.join(' · ');
}

function ProjektListe({ projekte }: { projekte: Projekt[] }) {
  if (projekte.length === 0) {
    return null;
  }
  return (
    <div className="space-y-2">
      {projekte.map((projekt) => (
        <ProjektZeile key={projekt.id} projekt={projekt} />
      ))}
    </div>
  );
}

function VorhabenBereich({ vorhaben }: { vorhaben: VorhabenMitProjekt[] }) {
  const eintragOeffnen = useEintragOeffnen();
  const offene = vorhaben.filter((eintrag) => eintrag.status === 'offen');
  const fertig = vorhaben.filter((eintrag) => eintrag.status !== 'offen');
  if (offene.length === 0 && fertig.length === 0) {
    return null;
  }
  return (
    <section>
      <AbschnittKopf titel={tx(zielTitel('vorhaben'))} />
      {offene.length > 0 && (
        <Liste>
          {offene.map((eintrag) => (
            <SchnellZeile
              key={eintrag.id}
              hintergrund="bg-flaeche"
              ziel={{ art: 'vorhaben', id: eintrag.id, name: eintrag.titel, loeschbar: eintrag.loeschbar }}
            >
              {(menue) => (
                <Zeile
                  typ="lesen"
                  titel={eintrag.titel}
                  menue={menue}
                  rechts={
                    <Knopf variante="text" className="-my-1 shrink-0" data-schnell-frei="" onClick={() => eintragOeffnen({ vorhabenId: eintrag.id })}>
                      {tx('Weiter')}
                    </Knopf>
                  }
                />
              )}
            </SchnellZeile>
          ))}
        </Liste>
      )}
      {fertig.length > 0 && (
        <Abschnitt titel="Abgeschlossen" zusatz={`(${zahl(fertig.length)})`} kennung="ziele-vorhaben-fertig" anfangEingeklappt>
          <Liste>
            {fertig.map((eintrag) => (
              <Zeile key={eintrag.id} typ="lesen" className="text-leise" titel={eintrag.titel} />
            ))}
          </Liste>
        </Abschnitt>
      )}
    </section>
  );
}

function FreieVorhaben({ vorhaben }: { vorhaben: VorhabenMitProjekt[] }) {
  const eintragOeffnen = useEintragOeffnen();
  return (
    <section>
      <AbschnittKopf titel={tx('Ohne Projekt')} />
      <Liste>
        {vorhaben.map((eintrag) => (
          <SchnellZeile
            key={eintrag.id}
            hintergrund="bg-flaeche"
            ziel={{ art: 'vorhaben', id: eintrag.id, name: eintrag.titel, loeschbar: eintrag.loeschbar }}
          >
            {(menue) => (
              <Zeile
                typ="lesen"
                titel={eintrag.titel}
                menue={menue}
                rechts={
                  <Knopf variante="text" className="-my-1 shrink-0" data-schnell-frei="" onClick={() => eintragOeffnen({ vorhabenId: eintrag.id })}>
                    {tx('Weiter')}
                  </Knopf>
                }
              />
            )}
          </SchnellZeile>
        ))}
      </Liste>
    </section>
  );
}

function ArchivVision({
  vision,
  stand,
  onOeffnen,
  onBearbeiten,
}: {
  vision: Vision;
  stand: VisionsringStand;
  onOeffnen: () => void;
  onBearbeiten: () => void;
}) {
  return (
    <SchnellZeile
      hintergrund="bg-flaeche"
      eintraege={[{ art: 'archivieren', id: 'bearbeiten', label: 'Bearbeiten' }]}
      onEintrag={() => onBearbeiten()}
      ziel={{ art: 'vision', id: vision.id, name: vision.titel, archiviert: true, loeschbar: vision.loeschbar }}
    >
      {(menue) => (
        <Zeile typ="lesen" className="opacity-50" name={vision.titel} titel={visionTitel(vision, onOeffnen, stand)} menue={menue} />
      )}
    </SchnellZeile>
  );
}

function ArchivOrganisation({ organisation, onBearbeiten }: { organisation: Organisation; onBearbeiten: () => void }) {
  return (
    <SchnellZeile
      hintergrund="bg-flaeche"
      eintraege={[{ art: 'archivieren', id: 'bearbeiten', label: 'Bearbeiten' }]}
      onEintrag={() => onBearbeiten()}
      ziel={{
        art: 'organisation',
        id: organisation.id,
        name: organisation.name,
        archiviert: true,
        loeschbar: organisation.loeschbar,
      }}
    >
      {(menue) => (
        <Zeile
          typ="lesen"
          className="organisation-kopf opacity-50"
          name={organisation.name}
          titel={organisationsTitel(organisation)}
          menue={menue}
        />
      )}
    </SchnellZeile>
  );
}
