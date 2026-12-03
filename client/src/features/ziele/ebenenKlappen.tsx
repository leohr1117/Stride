import { ChevronRight } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { leseText, merke } from '../../speicher.ts';
import { tx } from '../../text.ts';
import { zahl } from '../../format.ts';
import { Zeile } from '../../components/Zeile.tsx';

const SPEICHER_PRAEFIX = 'stride.eingeklappt.';

/** Ab dieser Projektzahl startet eine Vision eingeklappt. */
export const ZUSAMMEN_AB = 5;

export function faengtEingeklapptAn(projekte: number): boolean {
  return projekte >= ZUSAMMEN_AB;
}

/** Sichtbare Zahl hinter „+n weitere“: die Projekte, ohne Projekte die Gruppen. */
export function weitereAnzahl(projekte: number, gruppen: number): number {
  if (projekte > 0) {
    return projekte;
  }
  return gruppen;
}

function startEingeklappt(schluessel: string, anfang: boolean): boolean {
  const wert = leseText(schluessel);
  if (wert === null) {
    return anfang;
  }
  return wert === '1';
}

function useKlapp(kennung: string, anfang: boolean): readonly [boolean, () => void] {
  const schluessel = `${SPEICHER_PRAEFIX}${kennung}`;
  const [eingeklappt, setEingeklappt] = useState(() => startEingeklappt(schluessel, anfang));
  const umschalten = () => {
    setEingeklappt((aktuell) => {
      const neu = !aktuell;
      merke(schluessel, neu);
      return neu;
    });
  };
  return [eingeklappt, umschalten];
}

export interface KlappSteuerung {
  knopf: ReactNode;
  offen: boolean;
}

function KlappKnopf({
  art,
  offen,
  name,
  onToggle,
}: {
  art: 'menue' | 'flaeche';
  offen: boolean;
  name: string;
  onToggle: () => void;
}) {
  const label = tx(offen ? '{name} einklappen' : '{name} ausklappen', { name });
  if (art === 'flaeche') {
    return (
      <button
        type="button"
        aria-expanded={offen}
        aria-label={label}
        onClick={onToggle}
        className="pointer-events-auto absolute inset-0 z-0 border-0 bg-transparent p-0"
      />
    );
  }
  return (
    <button
      type="button"
      aria-expanded={offen}
      aria-label={label}
      onClick={onToggle}
      className="flex items-center justify-center border-0 bg-transparent p-0 text-leise"
    >
      <ChevronRight aria-hidden className={`size-5 ${offen ? 'rotate-90' : ''}`} />
    </button>
  );
}

function WeitereZeile({ anzahl, einzug, onOeffnen }: { anzahl: number; einzug?: string; onOeffnen: () => void }) {
  const text = tx('+{anzahl} weitere', { anzahl: zahl(anzahl) });
  return (
    <Zeile
      typ="aktion"
      onKlick={onOeffnen}
      name={text}
      className={einzug ?? ''}
      titel={<span className="block min-w-0 truncate text-[13px] leading-[18px] font-normal text-leise">{text}</span>}
    />
  );
}

export function KlappEbene({
  kennung,
  name,
  anzahl,
  anfang,
  art,
  einzug,
  huelle,
  kopf,
  children,
}: {
  kennung: string;
  name: string;
  anzahl: number;
  anfang: boolean;
  art: 'menue' | 'flaeche';
  einzug?: string;
  huelle?: string;
  kopf: (steuerung: KlappSteuerung) => ReactNode;
  children: ReactNode;
}) {
  const [eingeklappt, umschalten] = useKlapp(kennung, anfang && anzahl > 0);
  const offen = !eingeklappt;
  const knopf =
    anzahl > 0 ? <KlappKnopf art={art} offen={offen} name={name} onToggle={umschalten} /> : null;
  const weitere = <WeitereZeile anzahl={anzahl} einzug={einzug} onOeffnen={umschalten} />;
  return (
    <>
      {kopf({ knopf, offen })}
      {anzahl > 0 && eingeklappt ? (huelle ? <div className={huelle}>{weitere}</div> : weitere) : children}
    </>
  );
}
