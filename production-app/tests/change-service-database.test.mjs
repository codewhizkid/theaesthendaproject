import test from 'node:test';
import assert from 'node:assert/strict';
import pg from 'pg';

const url = process.env.AESTHENDA_TEST_DATABASE_URL;

test('changing an appointment service checks availability and preserves the prior plan in the audit', {skip: !url}, async t => {
  const target = new URL(url);
  if (target.hostname !== '127.0.0.1' || target.pathname !== '/aesthenda_setup_test') {
    throw new Error('Requires a disposable local database.');
  }

  const admin = new pg.Client({connectionString: url});
  const db = new pg.Client({connectionString: url});
  await admin.connect();
  await db.connect();
  t.after(async () => {
    await db.end();
    await admin.end();
  });
  await db.query('set role aesthenda_runtime');
  const actor = crypto.randomUUID();
  await admin.query('insert into auth.users(id) values($1)', [actor]);

  const call = async (sql, args) => (await db.query(sql, args)).rows[0].result;
  await call('select aesthenda_private.create_business_account_v1($1,$2,$3,$4,$5) result',
    [actor, 'qa@test.invalid', crypto.randomUUID(), 'Change service test', 'Stylist']);
  const createClient = name => call("select aesthenda_private.save_client_v1($1,$2,null,0,$3,'','qa@example.invalid','','') result",
    [actor, crypto.randomUUID(), name]);
  const client = await createClient('Original client');
  const otherClient = await createClient('Other client');
  const createService = (name, minutes, price) => call("select aesthenda_private.create_service_v1($1,$2,$3,'',$4,$5) result",
    [actor, crypto.randomUUID(), name, minutes, price]);
  const originalService = await createService('Clean-up', 15, 2500);
  const replacement = await createService('Haircut', 30, 6500);
  const date = '2033-01-13';
  await db.query('select aesthenda_private.save_availability_v1($1,$2,0,$3,$4)',
    [actor, crypto.randomUUID(), 'America/New_York',
      JSON.stringify(Array.from({length:7}, (_, day) => ({day, startMinute:540, endMinute:1020})))]);

  const book = async (clientId, start) => {
    const slots = await call('select aesthenda_private.appointment_slots_v1($1,$2,$3) result', [actor, originalService, date]);
    return call('select aesthenda_private.create_appointment_v1($1,$2,$3,$4,$5,$6) result',
      [actor, crypto.randomUUID(), clientId, originalService, start, slots.service.token]);
  };
  const id = await book(client, date + 'T14:00Z');
  const appointment = async () => (await admin.query('select * from public.appointments where id=$1', [id])).rows[0];
  const segments = async () => (await admin.query(
    'select * from public.appointment_segments where appointment_id=$1 order by start_at', [id])).rows;
  const before = await appointment();
  const beforeSegments = await segments();
  const preview = await call('select aesthenda_private.service_change_slots_v1($1,$2,$3,$4) result',
    [actor, id, replacement, date]);
  const start = date + 'T14:00Z';
  assert.ok(preview.slots.some(slot => slot.minute === 540));
  assert.equal(preview.service.durationMinutes, 30);
  assert.equal(preview.service.priceCents, 6500);

  await book(otherClient, date + 'T14:15Z');
  const request = crypto.randomUUID();
  const change = proposedStart => call('select aesthenda_private.change_appointment_service_v1($1,$2,$3,$4,$5,$6,$7) result',
    [actor, request, id, preview.revision, replacement, proposedStart, preview.changeToken]);
  await assert.rejects(change(start), /SLOT_UNAVAILABLE/);
  assert.deepEqual(await appointment(), before);
  assert.deepEqual(await segments(), beforeSegments);

  const validStart = date + 'T14:30Z';
  assert.equal(await change(validStart), id);
  assert.equal(await change(validStart), id);
  const after = await appointment();
  assert.equal(after.client_id, before.client_id);
  assert.equal(after.service_id, replacement);
  assert.equal(after.revision, before.revision + 1);
  assert.equal(after.end_at - after.start_at, 30 * 60_000);
  assert.equal(after.service_snapshot.priceCents, 6500);
  const afterSegments = await segments();
  assert.equal(afterSegments.length, 1);
  assert.equal(afterSegments[0].service_segment_id, after.timing_plan[0].serviceSegmentId);
  assert.notEqual(afterSegments[0].service_segment_id, beforeSegments[0].service_segment_id);
  const audit = (await admin.query(
    "select metadata from public.audit_events where entity_id=$1 and action='changeAppointmentService'", [id])).rows;
  assert.equal(audit.length, 1);
  assert.deepEqual(audit[0].metadata.prior_timing_plan, before.timing_plan);
  assert.deepEqual(audit[0].metadata.timing_plan, after.timing_plan);
});
