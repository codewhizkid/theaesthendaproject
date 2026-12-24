import test from 'node:test';import assert from 'node:assert/strict';
import {bookingHref,bookingSelections,calendarHref,readCalendarContext,calendarActionContext,calendarPanel} from '../lib/calendar/navigation.ts';
test('calendar popups retain background view/date while changing booking date',()=>{const context={date:'2031-01-06',view:'week'};const href=calendarHref(context,'book',{date:'2031-01-08',minute:'615',q:'Name & another'});const u=new URL(href,'http://localhost');assert.equal(u.pathname,'/calendar');assert.equal(u.searchParams.get('calendarDate'),'2031-01-06');assert.equal(u.searchParams.get('date'),'2031-01-08');assert.equal(u.searchParams.get('view'),'week');assert.equal(u.searchParams.get('q'),'Name & another');assert.equal(calendarHref(context),'/calendar?view=week&date=2031-01-06');});
test('popup selection and post-save return destinations are local and validated',()=>{assert.equal(readCalendarContext('2031-02-30','day'),undefined);assert.equal(readCalendarContext('https://evil.test','day'),undefined);assert.equal(readCalendarContext('2031-01-06','other'),undefined);assert.equal(calendarPanel({panel:'appointment',id:'foreign'}),null);assert.equal(calendarPanel({panel:'reschedule',id:crypto.randomUUID()}),'reschedule');assert.equal(calendarPanel({panel:'book'}),'book');assert.equal(calendarPanel({panel:'https://evil.test'}),null);const f=new FormData();f.set('calendarDate','2031-01-06');f.set('calendarView','day');f.set('returnTo','https://evil.test');assert.deepEqual(calendarActionContext(f),{date:'2031-01-06',view:'day'});const href=calendarHref(calendarActionContext(f),'appointment',{id:crypto.randomUUID(),returnTo:'https://evil.test'});assert.ok(href.startsWith('/calendar?'));assert.ok(!href.includes('evil'));});

test('profile, client creation and history retain calendar context without external navigation',()=>{const c={date:'2031-01-06',view:'week'};const id=crypto.randomUUID();assert.equal(calendarPanel({panel:'client',id}),'client');assert.equal(calendarPanel({panel:'client',id:'wrong'}),null);assert.equal(calendarPanel({panel:'newclient'}),'newclient');const href=calendarHref(c,'client',{id,returnAppointment:id});assert.ok(href.includes('returnAppointment='+id));assert.ok(href.includes('calendarDate=2031-01-06'));const history=calendarHref(c,'appointment',{id,section:'previous',page:'2'});assert.ok(history.includes('section=previous'));assert.ok(history.includes('page=2'));});

test('booking and new-client panels carry the processing window without moving the background calendar',()=>{
 const context={date:'2031-01-06',view:'week'};
 for(const panel of ['book','newclient']){
  const url=new URL(calendarHref(context,panel,{date:'2031-01-08',minute:'747',gapEnd:'780'}),'http://localhost');
  assert.equal(url.searchParams.get('calendarDate'),context.date);
  assert.equal(url.searchParams.get('date'),'2031-01-08');
  assert.equal(url.searchParams.get('minute'),'747');
  assert.equal(url.searchParams.get('gapEnd'),'780');
 }
});

test('adding a client keeps the draft for cancel, new profile and duplicate selection', () => {
 const original = {client:crypto.randomUUID(),service:crypto.randomUUID(),date:'2031-01-06',minute:'615'};
 const add = new URL(bookingHref({...original,q:'private search'},true),'http://localhost');
 assert.equal(add.pathname,'/clients');
 assert.equal(add.searchParams.get('booking'),'1');
 assert.equal(add.searchParams.has('q'),false);
 const draft = bookingSelections(Object.fromEntries(add.searchParams));
 assert.deepEqual(draft,original);
 for (const client of [original.client,crypto.randomUUID(),crypto.randomUUID()]) {
  const back = new URL(bookingHref({...draft,client}),'http://localhost');
  assert.equal(back.pathname,'/appointments');
  assert.deepEqual(Object.fromEntries(back.searchParams),{new:'1',...original,client});
 }
});

test('empty or malformed selections stay local and midnight is a valid slot', () => {
 assert.equal(bookingHref({date:'2031-02-29',minute:'1440',service:'unknown',client:'https://example.org',returnTo:'//example.org'}),'/appointments?new=1');
 assert.deepEqual(bookingSelections({minute:'0'}),{minute:'0'});
 assert.deepEqual(bookingSelections({minute:['20','30'],date:['2031-01-01']}),{});
});
