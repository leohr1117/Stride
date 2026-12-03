import { ChevronRight } from 'lucide-react';
import { createContext, useContext, type CSSProperties, type ReactNode } from 'react';
import { Link } from 'react-router';
import { tx } from '../text.ts';
import { Flaeche } from '../ui/Flaeche.tsx';
import { InfoHinweis, SchalterBahn } from '../ui/index.ts';

const ZeilenDicht = createContext(false);

export function DichteZeilen({ children }: { children: ReactNode }) {
  return <ZeilenDicht.Provider value={true}>{children}</ZeilenDicht.Provider>;
}

const INFO_IN_ZEILE =
  "relative inline-flex size-4 items-center justify-center rounded-full text-leise hover:text-haupt before:absolute before:inset-x-0 before:-top-[14px] before:-bottom-[14px] before:content-['']";
const ABSCHNITT = 'ueberschrift abschnittskopf mb-2 text-[13px] font-semibold leading-[18px] tracking-normal text-leise normal-case';
const TITEL_ALT = 'min-w-0 text-base leading-6 break-words';
const TITEL_NEU = 'zeile-titel text-base min-w-0 overflow-hidden text-ellipsis whitespace-nowrap';
const NEBEN_ALT = 'truncate text-[13px] leading-[18px] text-leise';
const NEBEN_NEU = 'zeile-neben truncate text-[13px] leading-[18px] text-leise';
const UNTER_ALT = 'truncate text-[13px] leading-[18px] text-leise';
const UNTER_NEU = 'zeile-naechstes block min-w-0 max-w-full truncate text-[13px] leading-[18px] text-leise';
const WERT_ALT = 'max-w-40 truncate text-right text-[15px] leading-5 text-leise';
const WERT_NEU = 'zeile-wert zahl max-w-40 shrink-0 truncate text-right text-[15px] leading-5 text-leise';
const RAHMEN_ALT = 'zeile relative flex min-h-12 items-center gap-3 px-4 py-3';
const RAHMEN_NEU = 'zeile relative flex w-full min-w-0 items-center gap-3 px-4';

function titelKlasse(titel: ReactNode, dicht: boolean, farbe = ''): string {
  if (!dicht) {
    return farbe ? `${TITEL_ALT} ${farbe}` : TITEL_ALT;
  }
  const basis = typeof titel === 'string' ? TITEL_NEU : 'zeile-titel text-base min-w-0';
  return farbe ? `${basis} ${farbe}` : basis;
}

export type ZeilenArt = 'navigation' | 'auswahl' | 'lesen' | 'aktion';

function nameVon(titel: ReactNode, name?: string): string {
  if (name) {
    return name;
  }
  return typeof titel === 'string' ? titel : tx("Eintrag");
}

function artVon(eingabe: {
  gefahr: boolean;
  pfeil?: boolean;
  onKlick?: () => void;
  nach?: string;
  href?: string;
}): ZeilenArt {
  if (eingabe.gefahr) {
    return 'aktion';
  }
  if (eingabe.pfeil === false) {
    return eingabe.onKlick || eingabe.href ? 'aktion' : 'lesen';
  }
  if (eingabe.onKlick && !eingabe.nach && !eingabe.href) {
    return 'auswahl';
  }
  if (!eingabe.nach && !eingabe.href && !eingabe.onKlick) {
    return 'lesen';
  }
  return 'navigation';
}

export function Liste({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <Flaeche className={className}>{children}</Flaeche>;
}

export function ZeilenGruppe({
  titel,
  aktion,
  zwischen,
  children,
}: {
  titel?: string;
  aktion?: ReactNode;
  zwischen?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section>
      {titel ? (
        <div className="gruppen-kopf flex items-center justify-between gap-3">
          <h2 className={`min-w-0 text-balance break-words ${ABSCHNITT}`}>{tx(titel)}</h2>
          {aktion ? <div className="mb-2 shrink-0">{aktion}</div> : null}
        </div>
      ) : null}
      {zwischen}
      <Liste>{children}</Liste>
    </section>
  );
}

export function AnlegeZeile({ text, onKlick }: { text: string; onKlick: () => void }) {
  const sichtbar = `+ ${tx(text)}`;
  return <Zeile typ="aktion" titel={sichtbar} name={sichtbar} onKlick={onKlick} />;
}

export function Zeile({
  titel,
  name,
  info,
  wert,
  nach,
  href,
  download = false,
  onKlick,
  rechts,
  menue,
  pfeil,
  gefahr = false,
  symbol,
  symbolKlasse,
  listenEinzug,
  neben,
  unterzeile,
  typ,
  id,
  className = '',
  deaktiviert = false,
}: {
  titel: ReactNode;
  name?: string;
  info?: string;
  wert?: ReactNode;
  nach?: string;
  href?: string;
  download?: boolean;
  onKlick?: () => void;
  rechts?: ReactNode;
  menue?: ReactNode;
  pfeil?: boolean;
  gefahr?: boolean;
  symbol?: ReactNode;
  symbolKlasse?: string;
  listenEinzug?: string;
  neben?: ReactNode;
  unterzeile?: ReactNode;
  typ?: ZeilenArt;
  id?: string;
  className?: string;
  deaktiviert?: boolean;
}) {
  const bezeichnung = nameVon(titel, name);
  const art = typ ?? artVon({ gefahr, pfeil, onKlick, nach, href });
  const zeigePfeil = !deaktiviert && (art === 'navigation' || art === 'auswahl');
  const titelFarbe = art === 'aktion' ? (gefahr ? 'text-gefahr' : 'text-haupt') : '';
  const einzug = { '--liste-einzug': listenEinzug ?? (symbol ? '48px' : '16px') } as CSSProperties;
  const dicht = useContext(ZeilenDicht);
  return (
    <div
      id={id}
      data-zeile={art}
      data-zeilen={dicht ? (neben || unterzeile ? '2' : '1') : undefined}
      data-hat-menue={dicht && menue ? '' : undefined}
      aria-disabled={deaktiviert ? true : undefined}
      style={einzug}
      className={`${dicht ? RAHMEN_NEU : RAHMEN_ALT} ${className}`}
    >
      {deaktiviert ? (
        <button
          type="button"
          disabled
          aria-disabled={true}
          aria-label={bezeichnung}
          className="absolute inset-0 z-0 disabled:cursor-not-allowed"
        />
      ) : null}
      {nach && !deaktiviert ? <Link to={nach} aria-label={bezeichnung} className="absolute inset-0 z-0" /> : null}
      {href && !deaktiviert ? (
        <a href={href} download={download || undefined} aria-label={bezeichnung} className="absolute inset-0 z-0" />
      ) : null}
      {onKlick && !nach && !href && !deaktiviert ? (
        <button type="button" onClick={onKlick} aria-label={bezeichnung} className="absolute inset-0 z-0" />
      ) : null}
      {symbol ? (
        <span
          className={
            symbolKlasse ?? 'pointer-events-none flex size-5 shrink-0 items-center justify-center text-leise [&_svg]:size-5'
          }
        >
          {symbol}
        </span>
      ) : null}
      <span className="zeilen-text pointer-events-none flex min-w-0 flex-1 flex-col justify-center">
        <span className="flex min-w-0 items-center">
          <span className={deaktiviert ? `${titelKlasse(titel, dicht, titelFarbe)} opacity-60` : titelKlasse(titel, dicht, titelFarbe)}>{titel}</span>
          {info ? (
            <span className="pointer-events-auto inline-flex self-center">
              <InfoHinweis text={info} name={typeof titel === 'string' ? titel : name} knopfKlasse={INFO_IN_ZEILE} />
            </span>
          ) : null}
        </span>
        {unterzeile ? (
          <span
            className={deaktiviert ? `${dicht ? UNTER_NEU : UNTER_ALT} opacity-60` : dicht ? UNTER_NEU : UNTER_ALT}
            data-naechster-schritt=""
          >
            {unterzeile}
          </span>
        ) : null}
        {neben ? (
          <span className={deaktiviert ? `${dicht ? NEBEN_NEU : NEBEN_ALT} opacity-60` : dicht ? NEBEN_NEU : NEBEN_ALT}>{neben}</span>
        ) : null}
      </span>
      {dicht ? (
        <>
          {wert != null && wert !== '' ? (
            <span data-zeile-wert="" className={deaktiviert ? `pointer-events-none ${WERT_NEU} opacity-60` : `pointer-events-none ${WERT_NEU}`}>
              {wert}
            </span>
          ) : null}
          {rechts ? <span className="pointer-events-auto relative z-10 shrink-0">{rechts}</span> : null}
          <span className="zeile-menue relative z-10">{menue}</span>
          {zeigePfeil ? <ChevronRight className="zeile-pfeil pointer-events-none size-5 shrink-0 text-leise" aria-hidden /> : null}
        </>
      ) : (
        <span className="pointer-events-none flex shrink-0 items-center gap-2">
          {wert != null && wert !== '' ? <span className={deaktiviert ? `${WERT_ALT} opacity-60` : WERT_ALT}>{wert}</span> : null}
          {rechts ? <span className="pointer-events-auto relative z-10">{rechts}</span> : null}
          {menue ? <span className="pointer-events-auto relative z-10">{menue}</span> : null}
          {zeigePfeil ? <ChevronRight className="zeile-pfeil size-5 shrink-0 text-leise" aria-hidden /> : null}
        </span>
      )}
    </div>
  );
}

export function ZeileSchalter({
  titel,
  name,
  info,
  untertitel,
  an,
  onAendern,
  deaktiviert = false,
  neben,
  symbol,
  id,
  className = '',
}: {
  titel: ReactNode;
  name?: string;
  info?: string;
  untertitel?: string;
  an: boolean;
  onAendern: (an: boolean) => void;
  deaktiviert?: boolean;
  neben?: ReactNode;
  symbol?: ReactNode;
  id?: string;
  className?: string;
}) {
  const bezeichnung = nameVon(titel, name);
  const einzug = { '--liste-einzug': symbol ? '48px' : '16px' } as CSSProperties;
  const gedimmt = deaktiviert ? 'opacity-60' : '';
  return (
    <div
      id={id}
      data-zeile="schalter"
      style={einzug}
      className={`${RAHMEN_ALT} ${className}`}
    >
      <button
        type="button"
        role="switch"
        aria-checked={an}
        aria-label={bezeichnung}
        disabled={deaktiviert}
        onClick={() => onAendern(!an)}
        className="absolute inset-0 z-0 disabled:cursor-not-allowed"
      />
      {symbol ? (
        <span className={`pointer-events-none flex size-5 shrink-0 items-center justify-center text-leise [&_svg]:size-5 ${gedimmt}`}>
          {symbol}
        </span>
      ) : null}
      <span className="pointer-events-none flex min-w-0 flex-1 flex-col justify-center">
        <span className="flex min-w-0 items-center">
          <span className={`${TITEL_ALT} ${gedimmt}`}>{titel}</span>
          {info ? (
            <span className="pointer-events-auto inline-flex self-center">
              <InfoHinweis text={info} name={typeof titel === 'string' ? titel : name} knopfKlasse={INFO_IN_ZEILE} />
            </span>
          ) : null}
        </span>
        {untertitel ? <span className={`${NEBEN_ALT} ${gedimmt}`}>{untertitel}</span> : null}
      </span>
      <span className={`pointer-events-none flex shrink-0 items-center gap-3 ${gedimmt}`}>
        {neben ? <span className="pointer-events-auto relative z-10">{neben}</span> : null}
        <SchalterBahn an={an} />
      </span>
    </div>
  );
}
