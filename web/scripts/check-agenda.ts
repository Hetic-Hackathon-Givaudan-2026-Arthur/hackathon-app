import assert from 'node:assert/strict';
import {
  localDateKey,
  mockMeetingSource,
} from '../src/features/appointments/meetingSource.ts';
import { toClientDraft } from '../src/types/client.ts';

assert.equal(localDateKey(new Date(2026, 0, 2, 23, 59)), '2026-01-02');
const today = localDateKey(new Date());
const meetings = await mockMeetingSource.listByDate(today);
assert.ok(meetings.length > 0);
assert.ok(new Set(meetings.map((m) => m.id)).size === meetings.length);
assert.ok(meetings.some((m) => m.sector === 'parfum'));
const draft = toClientDraft(meetings[0]);
assert.equal(draft.crmId, meetings[0].id);
assert.equal(draft.consent, false);
meetings[0].company = 'mutation';
assert.notEqual(
  (await mockMeetingSource.listByDate(today))[0].company,
  'mutation',
);
assert.deepEqual(await mockMeetingSource.listByDate('1900-01-01'), []);
const controller = new AbortController();
controller.abort();
await assert.rejects(mockMeetingSource.listByDate(today, controller.signal), {
  name: 'AbortError',
});
console.log(
  'OK : source agenda, date locale, données isolées, consentement, annulation.',
);
