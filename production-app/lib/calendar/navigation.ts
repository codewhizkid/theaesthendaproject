import {validDate,uuid} from '../appointments/input.ts';
export type CalendarContext={date:string;view:'day'|'week'};
export type AppointmentSearch={fromDate?:string;date?:string;client?:string;service?:string;q?:string;minute?:string;gapEnd?:string;saved?:string;rescheduled?:string;serviceChanged?:string;section?:string;page?:string;returnAppointment?:string};
export type CalendarSearch=AppointmentSearch&{view?:string;calendarDate?:string;calendarView?:string;panel?:string;id?:string};
export function readCalendarContext(date:unknown,view:unknown):CalendarContext|undefined{
 return typeof date==='string'&&validDate(date)&&(view==='day'||view==='week')?{date,view}:undefined;
}
export function calendarHref(context:CalendarContext,panel?:'book'|'appointment'|'reschedule'|'change-service'|'client'|'newclient',fields:AppointmentSearch&{id?:string}={}){
 const params=new URLSearchParams({view:context.view});
 if(!panel){params.set('date',context.date);return `/calendar?${params}`;}
 params.set('calendarDate',context.date);params.set('panel',panel);
 for(const key of ['date','client','service','q','minute','gapEnd','saved','rescheduled','serviceChanged','section','page','returnAppointment','id'] as const){const value=fields[key];if(typeof value==='string')params.set(key,value);}
 return `/calendar?${params}`;
}
export function calendarActionContext(form:FormData){return readCalendarContext(form.get('calendarDate'),form.get('calendarView'));}
export function calendarPanel(params:CalendarSearch){return params.panel==='book'||params.panel==='newclient'?params.panel:(params.panel==='appointment'||params.panel==='reschedule'||params.panel==='change-service'||params.panel==='client')&&typeof params.id==='string'&&uuid(params.id)?params.panel:null;}

// Only carry booking selections. Client search terms and contact details stay out of URLs.
export function bookingSelections(fields: AppointmentSearch) {
 const selection: AppointmentSearch = {};
 if (typeof fields.date === 'string' && validDate(fields.date)) selection.date = fields.date;
 if (typeof fields.client === 'string' && uuid(fields.client)) selection.client = fields.client;
 if (typeof fields.service === 'string' && uuid(fields.service)) selection.service = fields.service;
 if (typeof fields.minute === 'string' && /^\d{1,4}$/.test(fields.minute) && Number(fields.minute) < 1440) selection.minute = fields.minute;
 return selection;
}

export function bookingHref(fields: AppointmentSearch, addingClient = false) {
 const destination = addingClient ? '/clients' : '/appointments';
 const params = new URLSearchParams({new: '1', ...bookingSelections(fields)});
 if (addingClient) params.set('booking', '1');
 return destination + '?' + params;
}
