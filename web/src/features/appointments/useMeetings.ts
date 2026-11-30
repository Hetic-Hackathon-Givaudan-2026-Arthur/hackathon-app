import { useEffect, useState } from 'react';
import type { CrmClient } from '../../types/client';
import { meetingSource } from './meetingSource';
import type { MeetingSource } from './meetingSource';

type MeetingState =
  | { status: 'loading' | 'error'; meetings: CrmClient[] }
  | { status: 'ready'; meetings: CrmClient[] };

export function useMeetings(
  date: string,
  source: MeetingSource = meetingSource,
) {
  const [revision, setRevision] = useState(0);
  const [result, setResult] = useState<
    MeetingState & { date: string; revision: number }
  >({
    date,
    revision,
    status: 'loading',
    meetings: [],
  });
  useEffect(() => {
    const controller = new AbortController();
    void Promise.resolve()
      .then(() => source.listByDate(date, controller.signal))
      .then(
        (meetings) => {
          if (!controller.signal.aborted)
            setResult({ date, revision, status: 'ready', meetings });
        },
        () => {
          if (!controller.signal.aborted)
            setResult({ date, revision, status: 'error', meetings: [] });
        },
      );
    return () => controller.abort();
  }, [date, revision, source]);
  const current =
    result.date === date && result.revision === revision
      ? result
      : { status: 'loading' as const, meetings: [] };
  return {
    ...current,
    sourceLabel: source.label,
    reload: () => setRevision((n) => n + 1),
  };
}
