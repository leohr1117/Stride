import { useLayoutEffect, useRef, type RefObject } from 'react';
import { createPortal } from 'react-dom';
import { CircleCheck } from 'lucide-react';
import type { Belohnung } from '../../../shared/api/index.ts';
import { halteSeiteStill, nachRuhigemVerlauf, useFokusKreis, verlaufEintragZurueck } from './Dialog.tsx';
import { zahl } from '../format.ts';
import { tx } from '../text.ts';
import { Knopf } from '../ui/index.ts';

let szeneLauf = 0;

function useAbschlussVerlauf(aktiv: boolean, onSchliessen: () => void, fensterRef: RefObject<HTMLDivElement | null>): void {
  const schliessen = useRef(onSchliessen);
  schliessen.current = onSchliessen;

  useLayoutEffect(() => {
    if (!aktiv) {
      return;
    }
    let weg = false;
    let eintrag: string | null = null;
    let legtGerade = false;
    let skriptRueckweg = 0;
    let nutzerVerlaesstEigenen = false;
    let eintragRuht = false;
    let ruheTimer = 0;
    const seitenHref = location.href;
    const seitenBasis = { ...((history.state ?? {}) as Record<string, unknown>) };
    delete seitenBasis.dialog;
    const seitenZustand = history.state === null ? null : seitenBasis;
    const urBack = history.back.bind(history);
    const urGo = history.go.bind(history);
    history.back = () => {
      skriptRueckweg += 1;
      urBack();
    };
    history.go = (delta?: number) => {
      if (typeof delta === 'number' && delta < 0) {
        skriptRueckweg += 1;
      }
      urGo(delta);
    };
    const zustandJetzt = () => history.state as { abschlussSzene?: unknown } | null;
    const aufEigenemEintrag = () => eintrag !== null && zustandJetzt()?.abschlussSzene === eintrag;
    const legeEintrag = () => {
      if (legtGerade || weg || eintrag === null) {
        return;
      }
      if (aufEigenemEintrag() && location.href === seitenHref) {
        return;
      }
      const basis: Record<string, unknown> = { ...(seitenZustand ?? {}) };
      delete basis.dialog;
      basis.abschlussSzene = eintrag;
      legtGerade = true;
      try {
        history.pushState(basis, '', seitenHref);
        eintragRuht = false;
        window.clearTimeout(ruheTimer);
        ruheTimer = window.setTimeout(() => {
          eintragRuht = true;
        }, 0);
      } finally {
        legtGerade = false;
      }
    };
    const seiteHalten = () => {
      if (legtGerade || weg || location.href === seitenHref) {
        return;
      }
      legtGerade = true;
      try {
        history.pushState(seitenZustand, '', seitenHref);
      } finally {
        legtGerade = false;
      }
    };
    const navigation = (window as Window & { navigation?: EventTarget }).navigation;
    const beiNavigate = (event: Event) => {
      const info = event as Event & { navigationType?: string; userInitiated?: boolean };
      if (info.navigationType !== 'traverse') {
        return;
      }
      const skript = skriptRueckweg > 0;
      if (skript) {
        skriptRueckweg -= 1;
      }
      nutzerVerlaesstEigenen = info.userInitiated === true && !skript && eintragRuht && aufEigenemEintrag();
    };
    const fremdOderDrain = (ereignis?: PopStateEvent) => {
      ereignis?.stopImmediatePropagation();
      nachRuhigemVerlauf(() => {
        if (weg) {
          return;
        }
        if (eintrag === null) {
          seiteHalten();
          return;
        }
        legeEintrag();
      });
    };
    const beiPop = (ereignis: PopStateEvent) => {
      if (aufEigenemEintrag()) {
        nutzerVerlaesstEigenen = false;
        return;
      }
      let vomNutzer = nutzerVerlaesstEigenen;
      nutzerVerlaesstEigenen = false;
      if (!navigation && eintrag !== null) {
        const skript = skriptRueckweg > 0;
        if (skript) {
          skriptRueckweg -= 1;
        }
        vomNutzer = !skript && eintragRuht;
      }
      if (eintrag !== null && vomNutzer) {
        ereignis.stopImmediatePropagation();
        eintrag = null;
        schliessen.current();
        return;
      }
      if (eintrag === null && location.href === seitenHref) {
        return;
      }
      fremdOderDrain(ereignis);
    };
    const beiEintragWechsel = (event: Event) => {
      if (legtGerade) {
        return;
      }
      const art = (event as Event & { navigationType?: string }).navigationType;
      if (art === 'push' || art === 'replace') {
        return;
      }
      const vomNutzer = nutzerVerlaesstEigenen;
      nutzerVerlaesstEigenen = false;
      if (aufEigenemEintrag()) {
        return;
      }
      if (eintrag !== null && vomNutzer) {
        eintrag = null;
        schliessen.current();
        return;
      }
      if (eintrag === null && location.href === seitenHref) {
        return;
      }
      fremdOderDrain();
    };
    window.addEventListener('popstate', beiPop, true);
    if (navigation) {
      navigation.addEventListener('navigate', beiNavigate);
      navigation.addEventListener('currententrychange', beiEintragWechsel);
    }
    const abbruch = nachRuhigemVerlauf(() => {
      if (weg || eintrag !== null) {
        return;
      }
      eintrag = `s${(szeneLauf += 1)}`;
      legeEintrag();
    });
    const beiTaste = (ereignis: KeyboardEvent) => {
      if (ereignis.key !== 'Escape') {
        return;
      }
      const fenster = fensterRef.current;
      if (!fenster) {
        return;
      }
      const alle = document.querySelectorAll('[role="dialog"], [role="alertdialog"]');
      if (alle.length === 0 || alle[alle.length - 1] !== fenster) {
        return;
      }
      ereignis.preventDefault();
      schliessen.current();
    };
    const vorherUeberlauf = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const loeseStill = halteSeiteStill();
    window.addEventListener('keydown', beiTaste);
    return () => {
      weg = true;
      abbruch();
      document.body.style.overflow = vorherUeberlauf;
      loeseStill();
      window.removeEventListener('keydown', beiTaste);
      window.removeEventListener('popstate', beiPop, true);
      if (navigation) {
        navigation.removeEventListener('navigate', beiNavigate);
        navigation.removeEventListener('currententrychange', beiEintragWechsel);
      }
      history.back = urBack;
      history.go = urGo;
      window.clearTimeout(ruheTimer);
      if (eintrag !== null) {
        const zustand = history.state as { abschlussSzene?: unknown } | null;
        if (zustand?.abschlussSzene === eintrag) {
          verlaufEintragZurueck();
        }
      }
    };
  }, [aktiv, fensterRef]);
}

function abschlussXp(belohnung: Belohnung): number {
  return belohnung.boni.find((bonus) => bonus.quelle === 'abschluss')?.xp ?? 0;
}

function szeneTitel(belohnung: Belohnung): string {
  const name = belohnung.projekt?.name;
  if (name) {
    return tx('{name} ist abgeschlossen', { name });
  }
  return tx('Projekt abgeschlossen');
}

export function ProjektAbschlussSzene({
  belohnung,
  bewegt,
  onSchliessen,
}: {
  belohnung: Belohnung | null;
  bewegt: boolean;
  onSchliessen: () => void;
}) {
  const fensterRef = useRef<HTMLDivElement>(null);
  const aktiv = belohnung !== null;
  useAbschlussVerlauf(aktiv, onSchliessen, fensterRef);
  useFokusKreis(aktiv, fensterRef);

  if (!belohnung) {
    return null;
  }

  const titel = szeneTitel(belohnung);
  return createPortal(
    <div
      className="dialog-scrim fixed inset-0 z-[70] flex items-center justify-center p-6"
      data-projekt-abschluss=""
      onClick={onSchliessen}
    >
      <div
        ref={fensterRef}
        role="dialog"
        aria-modal="true"
        aria-label={titel}
        tabIndex={-1}
        className="w-full max-w-sm rounded-[12px] border border-rand bg-flaeche p-8 text-center shadow-2xl"
        onClick={(ereignis) => ereignis.stopPropagation()}
      >
        <div
          data-abschluss-gegenstand=""
          className={`mx-auto flex size-32 items-center justify-center rounded-full text-xp ${bewegt ? 'abschluss-gegenstand' : ''}`}
          style={{
            background:
              'radial-gradient(circle, color-mix(in srgb, var(--xp) 35%, transparent) 0%, transparent 70%)',
          }}
        >
          <CircleCheck className="size-16" aria-hidden="true" />
        </div>
        <h2 className="mt-4 text-3xl font-bold break-words">
          {titel}
        </h2>
        <p className="mt-6 text-sm text-leise">{tx('Einmaliger Abschlussbonus')}</p>
        <p className="zahl mt-1 text-4xl font-bold text-xp" data-abschluss-xp="">
          +{zahl(abschlussXp(belohnung))} XP
        </p>
        <Knopf variante="primaer" className="mt-8 w-full" autoFocus onClick={onSchliessen}>
          {tx('Weiter')}
        </Knopf>
      </div>
    </div>,
    document.body,
  );
}
