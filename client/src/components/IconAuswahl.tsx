import { ChevronRight } from 'lucide-react';
import { useId, useLayoutEffect, useRef, useState, type KeyboardEvent as ReactKeyboardEvent } from 'react';
import { ICON_THEMEN, ICONS } from '../../../shared/spiel/begriffe.ts';
import { iconLabel } from '../../../shared/spiel/iconLabel.ts';
import { tx } from '../text.ts';
import { EINGABE_STIL } from '../ui/index.ts';
import { Dialog } from './Dialog.tsx';
import { Icon } from './Icons.tsx';

function norm(text: string): string {
  return text
    .toLocaleLowerCase('de')
    .replaceAll('\u00e4', 'ae')
    .replaceAll('\u00f6', 'oe')
    .replaceAll('\u00fc', 'ue')
    .replaceAll('\u00df', 'ss');
}

function passt(deLabel: string, sichtbar: string, suche: string): boolean {
  const nadel = norm(suche.trim());
  if (nadel.length === 0) {
    return true;
  }
  return norm(deLabel).includes(nadel) || norm(sichtbar).includes(nadel);
}

function zellenKlasse(gewaehlt: boolean): string {
  return `flex h-11 w-full min-w-11 items-center justify-center rounded-lg border transition ${
    gewaehlt ? 'border-akzent bg-akzent/10' : 'border-rand text-leise hover:text-haupt'
  }`;
}

function spaltenIn(raster: HTMLElement): number {
  const zellen = [...raster.querySelectorAll<HTMLElement>('[role="gridcell"]')];
  const erste = zellen[0];
  if (!erste) {
    return 1;
  }
  const oben = erste.getBoundingClientRect().top;
  let anzahl = 0;
  for (const zelle of zellen) {
    if (Math.abs(zelle.getBoundingClientRect().top - oben) > 4) {
      break;
    }
    anzahl += 1;
  }
  return Math.max(anzahl, 1);
}

function setzeZellenFokus(knopf: HTMLButtonElement): void {
  const wurzel = knopf.closest('[data-symbol-raster]');
  const zellen = wurzel?.querySelectorAll<HTMLButtonElement>('[role="gridcell"]') ?? [];
  for (const zelle of zellen) {
    zelle.tabIndex = -1;
  }
  knopf.tabIndex = 0;
  knopf.focus();
}

function beiTaste(ereignis: ReactKeyboardEvent<HTMLDivElement>): void {
  const pfeil =
    ereignis.key === 'ArrowLeft' ||
    ereignis.key === 'ArrowRight' ||
    ereignis.key === 'ArrowUp' ||
    ereignis.key === 'ArrowDown';
  if (!pfeil) {
    return;
  }
  const aktiv = document.activeElement;
  if (!(aktiv instanceof HTMLButtonElement) || aktiv.getAttribute('role') !== 'gridcell') {
    return;
  }
  const raster = aktiv.closest<HTMLElement>('[role="grid"]');
  const wurzel = aktiv.closest('[data-symbol-raster]');
  if (!raster || !wurzel) {
    return;
  }
  const zellen = [...raster.querySelectorAll<HTMLButtonElement>('[role="gridcell"]')];
  const index = zellen.indexOf(aktiv);
  if (index < 0) {
    return;
  }
  ereignis.preventDefault();
  const spalten = spaltenIn(raster);
  const spalte = index % spalten;
  const rasterListe = [...wurzel.querySelectorAll<HTMLElement>('[role="grid"]')];
  const rasterIndex = rasterListe.indexOf(raster);
  const springe = (zielRaster: HTMLElement | undefined, zielIndex: number) => {
    if (!zielRaster) {
      return;
    }
    const zielZellen = [...zielRaster.querySelectorAll<HTMLButtonElement>('[role="gridcell"]')];
    const knopf = zielZellen[Math.min(zielIndex, zielZellen.length - 1)];
    if (knopf) {
      setzeZellenFokus(knopf);
    }
  };
  if (ereignis.key === 'ArrowLeft') {
    if (spalte > 0) {
      setzeZellenFokus(zellen[index - 1]);
    }
    return;
  }
  if (ereignis.key === 'ArrowRight') {
    if (spalte < spalten - 1 && zellen[index + 1]) {
      setzeZellenFokus(zellen[index + 1]);
    }
    return;
  }
  if (ereignis.key === 'ArrowUp') {
    if (index - spalten >= 0) {
      setzeZellenFokus(zellen[index - spalten]);
      return;
    }
    const voriges = rasterListe[rasterIndex - 1];
    if (!voriges) {
      return;
    }
    const vorZellen = [...voriges.querySelectorAll<HTMLButtonElement>('[role="gridcell"]')];
    const vorSpalten = spaltenIn(voriges);
    const rest = vorZellen.length % vorSpalten;
    const letzteReihe = rest === 0 ? vorZellen.length - vorSpalten : vorZellen.length - rest;
    springe(voriges, letzteReihe + spalte);
    return;
  }
  if (index + spalten < zellen.length) {
    setzeZellenFokus(zellen[index + spalten]);
    return;
  }
  springe(rasterListe[rasterIndex + 1], spalte);
}

function IconRaster({
  wert,
  farbe,
  onAendern,
  suche,
  mitTastatur,
}: {
  wert: string;
  farbe: string;
  onAendern: (icon: (typeof ICONS)[number]) => void;
  suche: string;
  mitTastatur: boolean;
}) {
  const rasterRef = useRef<HTMLDivElement>(null);
  const basisId = useId();
  const gruppen = ICON_THEMEN.map((thema) => ({
    name: thema.name,
    icons: thema.icons.filter((icon) => {
      const label = iconLabel(icon);
      return label !== null && passt(label, tx(label), suche);
    }),
  })).filter((gruppe) => gruppe.icons.length > 0);
  const sichtbar = gruppen.flatMap((gruppe) => gruppe.icons);
  const hatWahl = sichtbar.some((icon) => icon === wert);

  useLayoutEffect(() => {
    if (!mitTastatur) {
      return;
    }
    const ziel =
      rasterRef.current?.querySelector<HTMLElement>('[aria-selected="true"]') ??
      rasterRef.current?.querySelector<HTMLElement>('[role="gridcell"]');
    ziel?.focus();
  }, [mitTastatur]);

  let lauf = 0;

  return (
    <div ref={rasterRef} data-symbol-raster className="min-w-0" onKeyDown={beiTaste}>
      {gruppen.length === 0 ? <p className="text-sm text-leise">{tx('Kein Symbol gefunden')}</p> : null}
      {gruppen.map((gruppe, gruppenIndex) => (
        <section key={gruppe.name} className={gruppenIndex === 0 ? undefined : 'mt-4'}>
          <h3 id={`${basisId}-thema-${gruppenIndex}`} className="mb-1.5 text-[13px] font-medium leading-[18px] text-leise">
            {tx(gruppe.name)}
          </h3>
          <div
            role="grid"
            aria-labelledby={`${basisId}-thema-${gruppenIndex}`}
            className="grid gap-1.5"
            style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(44px, 1fr))' }}
          >
            {gruppe.icons.map((option) => {
              const label = iconLabel(option) ?? option;
              const index = lauf;
              lauf += 1;
              const gewaehlt = option === wert;
              const fokus = hatWahl ? gewaehlt : index === 0;
              return (
                <button
                  key={option}
                  type="button"
                  role="gridcell"
                  aria-selected={gewaehlt}
                  aria-label={tx(label)}
                  tabIndex={fokus ? 0 : -1}
                  onClick={() => onAendern(option)}
                  className={zellenKlasse(gewaehlt)}
                  style={gewaehlt ? { color: farbe } : undefined}
                >
                  <Icon name={option} className="size-5" />
                </button>
              );
            })}
          </div>
        </section>
      ))}
    </div>
  );
}

function Suchfeld({ suche, onSuche }: { suche: string; onSuche: (wert: string) => void }) {
  return (
    <input
      type="text"
      value={suche}
      placeholder={tx('Symbol suchen')}
      aria-label={tx('Symbol suchen')}
      autoComplete="off"
      spellCheck={false}
      className={`${EINGABE_STIL} mb-3 shrink-0`}
      onChange={(ereignis) => onSuche(ereignis.target.value)}
      onKeyDown={(ereignis) => {
        if (ereignis.key === 'Enter') {
          ereignis.preventDefault();
        }
      }}
    />
  );
}

function SymbolFeld({
  wert,
  farbe,
  onAendern,
  onEntfernen,
}: {
  wert: string;
  farbe: string;
  onAendern: (icon: (typeof ICONS)[number]) => void;
  onEntfernen?: () => void;
}) {
  const [offen, setOffen] = useState(false);
  const [suche, setSuche] = useState('');
  const waehle = (icon: (typeof ICONS)[number]) => {
    onAendern(icon);
    setOffen(false);
  };
  const name = wert === '' ? tx('Symbol') : `${tx('Symbol')} · ${wert}`;

  return (
    <>
      <button
        type="button"
        role="combobox"
        aria-label={name}
        aria-expanded={offen}
        aria-haspopup="dialog"
        data-zeilen="1"
        className={`${EINGABE_STIL} zeile flex h-12 w-full items-center gap-3 text-left`}
        onClick={() => {
          setSuche('');
          setOffen(true);
        }}
      >
        <span className="min-w-0 flex-1 truncate">{tx('Symbol')}</span>
        {wert !== '' ? <Icon name={wert} className="size-5 shrink-0" style={{ color: farbe }} aria-hidden /> : null}
        <ChevronRight className="zeile-pfeil size-5 shrink-0 text-leise" aria-hidden />
      </button>
      {onEntfernen && wert !== '' ? (
        <button type="button" className="mt-2 min-h-11 w-full rounded-xl text-sm font-medium text-leise" onClick={onEntfernen}>
          {tx('Entfernen')}
        </button>
      ) : null}
      <Dialog offen={offen} titel={tx('Symbol')} onSchliessen={() => setOffen(false)}>
        <div className="dialog-auswahl">
          <Suchfeld suche={suche} onSuche={setSuche} />
          <div className="dialog-auswahl-liste">
            <IconRaster wert={wert} farbe={farbe} onAendern={waehle} suche={suche} mitTastatur />
          </div>
        </div>
      </Dialog>
    </>
  );
}

export function IconAuswahl({
  wert,
  farbe,
  onAendern,
  raster = false,
  onEntfernen,
}: {
  wert: string;
  farbe: string;
  onAendern: (icon: (typeof ICONS)[number]) => void;
  raster?: boolean;
  onEntfernen?: () => void;
}) {
  const [suche, setSuche] = useState('');
  if (raster) {
    return (
      <>
        <Suchfeld suche={suche} onSuche={setSuche} />
        <IconRaster wert={wert} farbe={farbe} onAendern={onAendern} suche={suche} mitTastatur={false} />
      </>
    );
  }
  return <SymbolFeld wert={wert} farbe={farbe} onAendern={onAendern} onEntfernen={onEntfernen} />;
}
