import type { EintragVorbelegung } from '../../../../shared/api/eintraege.ts';
import { taetigkeitPasst } from '../../../../shared/spiel/taetigkeit.ts';

interface VorlageKurz {
  id: number;
  archiviert: boolean;
  projektId: number | null;
}

export interface AnfangsEingabe {
  standardVorlageId: number | null;
  vorlagen: readonly VorlageKurz[];
  projektId: number | null;
  /** Gesetzte Zahl oder null gewinnt. undefined übernimmt die letzte Dauer. */
  stundenVorgabe: number | null | undefined;
  faehigkeitVorgabe: number | null;
  faehigkeitenAn: boolean;
  aktiveFaehigkeiten: readonly number[];
  vorbelegung: EintragVorbelegung | null;
}

export interface AnfangsStand {
  vorlageId: number | null;
  stunden: number | null;
  faehigkeitId: number | null;
  hinweis: boolean;
}

function letztePasst(eingabe: AnfangsEingabe): EintragVorbelegung | null {
  const letzte = eingabe.vorbelegung;
  if (letzte === null) {
    return null;
  }
  const vorlage = eingabe.vorlagen.find((eintrag) => eintrag.id === letzte.vorlageId);
  if (!vorlage || vorlage.archiviert || !taetigkeitPasst(vorlage.projektId, eingabe.projektId)) {
    return null;
  }
  return letzte;
}

/** Tätigkeit und Dauer vom letzten Mal. Eine gesetzte Vorgabe bleibt davor. */
export function anfangsstand(eingabe: AnfangsEingabe): AnfangsStand {
  const letzte = letztePasst(eingabe);
  const stundenFest = eingabe.stundenVorgabe !== undefined;
  const faehigkeitAusLetztem =
    letzte !== null &&
    eingabe.faehigkeitenAn &&
    letzte.faehigkeitId !== null &&
    eingabe.aktiveFaehigkeiten.includes(letzte.faehigkeitId);
  return {
    vorlageId: letzte?.vorlageId ?? eingabe.standardVorlageId,
    stunden: stundenFest ? eingabe.stundenVorgabe ?? null : (letzte?.stunden ?? null),
    faehigkeitId: eingabe.faehigkeitVorgabe ?? (faehigkeitAusLetztem ? letzte.faehigkeitId : null),
    hinweis: letzte !== null && !stundenFest,
  };
}
