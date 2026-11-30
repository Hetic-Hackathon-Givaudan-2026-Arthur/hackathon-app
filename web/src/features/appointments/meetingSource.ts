import type { CrmClient } from '../../types/client.ts';
import { MOCK_MEETINGS } from './mockMeetings.ts';

/** Date locale YYYY-MM-DD : évite le décalage UTC de toISOString(). */
export function localDateKey(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

/** Adaptateur de lecture : une future API CRM doit respecter ce contrat. */
export interface MeetingSource {
  readonly label: string;
  listByDate(date: string, signal?: AbortSignal): Promise<CrmClient[]>;
}

export const mockMeetingSource: MeetingSource = {
  label: 'Rendez-vous fictifs',
  async listByDate(date, signal) {
    signal?.throwIfAborted();
    return date === localDateKey(new Date())
      ? MOCK_MEETINGS.map((meeting) => ({ ...meeting }))
      : [];
  },
};

// Point de composition unique : remplacer par un adaptateur HTTP lorsque le CRM existe.
export const meetingSource: MeetingSource = mockMeetingSource;
