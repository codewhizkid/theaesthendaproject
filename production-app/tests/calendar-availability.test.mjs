import test from 'node:test';import assert from 'node:assert/strict';
import {shadePeriods,calendarMinute,parsePreferredMinute,parseProcessingWindow,fitsProcessingWindow} from '../lib/calendar/availability.ts';
const split={source:'custom',timezone:'America/New_York',windows:[{startMinute:540,endMinute:720},{startMinute:780,endMinute:1020}]};
test('shading follows effective hours, gaps, closed dates and unset hours',()=>{assert.deepEqual(shadePeriods(split),[{start:0,end:540,kind:'closed'},{start:720,end:780,kind:'break'},{start:1020,end:1440,kind:'closed'}]);assert.deepEqual(shadePeriods({...split,source:'closed',windows:[]}),[{start:0,end:1440,kind:'closed'}]);assert.deepEqual(shadePeriods({...split,timezone:null,windows:[]}),[{start:0,end:1440,kind:'unknown'}]);assert.deepEqual(shadePeriods({...split,windows:[{startMinute:0,endMinute:1440}]}),[]);});
test('empty calendar preferences use quarter hours without authorizing booking or blocking closed-time actions',()=>{assert.equal(calendarMinute(550),540);assert.equal(calendarMinute(719.9),705);assert.equal(calendarMinute(720),720);assert.equal(calendarMinute(1439),1425);assert.equal(calendarMinute(-20),0);assert.equal(calendarMinute(NaN),540);assert.equal(parsePreferredMinute('0'),0);assert.equal(parsePreferredMinute('1439'),1439);for(const v of ['1440','-1','2.5','bad','',undefined,['540']])assert.equal(parsePreferredMinute(v),null);});

test('processing windows retain exact starts and only offer visits fully inside the gap',()=>{
 const window=parseProcessingWindow('747','780');
 assert.deepEqual(window,{start:747,end:780});
 assert.equal(fitsProcessingWindow(747,33,window),true);
 assert.equal(fitsProcessingWindow(750,30,window),true);
 assert.equal(fitsProcessingWindow(746,30,window),false);
 assert.equal(fitsProcessingWindow(751,30,window),false);
 assert.deepEqual(parseProcessingWindow('1410','1440'),{start:1410,end:1440});
 for(const [start,end] of [['747','747'],['747','746'],['1410','1441'],['x','780'],['747',null]]) {
  assert.equal(parseProcessingWindow(start,end),undefined);
 }
});
