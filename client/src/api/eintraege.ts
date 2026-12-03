import type {
  ChronikSeite,
  EintragDaten,
  EintragErgebnis,
  EintragFilter,
  EintragVorbelegung,
} from '../../../shared/api/eintraege.ts';
import { abfrageText, anfrage } from './kern.ts';

export const eintraegeApi = {
  eintraege: (filter: EintragFilter, cursor?: string) =>
    anfrage<ChronikSeite>(`/eintraege${abfrageText({ ...filter, cursor })}`),
  eintragVorbelegung: async (projektId: number | null) => {
    const antwort = await anfrage<{ eintrag: EintragVorbelegung | null }>(
      `/eintraege/zuletzt${projektId === null ? '' : abfrageText({ projektId })}`,
    );
    return antwort.eintrag;
  },
  erstelleEintrag: (daten: EintragDaten) => anfrage<EintragErgebnis>('/eintraege', 'POST', daten),
  loescheEintrag: (id: number) => anfrage<void>(`/eintraege/${id}`, 'DELETE'),
};

export const eintraegeSchluessel = {
  eintraege: (filter: EintragFilter) => ['eintraege', filter] as const,
  eintragVorbelegung: (projektId: number | null) => ['eintrag-vorbelegung', projektId] as const,
};
