import test from 'node:test';
import assert from 'node:assert/strict';
import {agendaDates, matchesVisit} from '../lib/appointments/agenda.ts';

const now = '2026-12-31T14:00:00Z';
const visit = {clientName:'Maya Ellis', serviceName:'Gloss & finish', status:'confirmed', endAt:'2026-12-31T15:00:00Z'};

test('agenda covers seven salon dates across year boundaries and respects the scheduling limit', () => {
  assert.deepEqual(agendaDates('2026-12-31'), ['2026-12-31','2027-01-01','2027-01-02','2027-01-03','2027-01-04','2027-01-05','2027-01-06']);
  assert.deepEqual(agendaDates('2100-12-30'), ['2100-12-30','2100-12-31']);
  assert.throws(() => agendaDates('2026-02-29'));
});

test('client and service search work together with status filters', () => {
  assert.ok(matchesVisit(visit, 'confirmed', '  ELLIS ', now));
  assert.ok(matchesVisit(visit, 'all', 'gloss', now));
  assert.equal(matchesVisit(visit, 'pending', 'Maya', now), false);
  assert.equal(matchesVisit(visit, 'all', 'unknown', now), false);
});

test('upcoming keeps active visits until they end and excludes closed visits', () => {
  assert.ok(matchesVisit(visit, 'upcoming', '', now));
  assert.ok(matchesVisit({...visit, status:'pending'}, 'upcoming', '', now));
  assert.equal(matchesVisit(visit, 'upcoming', '', visit.endAt), false);
  for (const status of ['cancelled','no_show','completed']) {
    assert.equal(matchesVisit({...visit,status}, 'upcoming', '', now), false);
    assert.ok(matchesVisit({...visit,status}, status, '', now));
  }
});
