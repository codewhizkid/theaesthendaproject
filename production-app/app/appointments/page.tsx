import Link from 'next/link';
import {redirect} from 'next/navigation';
import {AppointmentBookingWorkspace} from '@/components/appointments/booking-workspace';
import {AppointmentList} from '@/components/appointments/appointment-list';
import {WorkspacePage} from '@/components/layout/workspace-page';
import {agendaDates} from '@/lib/appointments/agenda';
import {appointmentTime, validDate} from '@/lib/appointments/input';
import {readAppointments, readCalendar} from '@/lib/appointments/persistence';
import {readBusinessSetup} from '@/lib/business/persistence';
import {dateLabel, shiftDate} from '@/lib/calendar/display';
import type {AppointmentSearch} from '@/lib/calendar/navigation';
import {requireUser} from '@/lib/supabase/require-user';

type Search = AppointmentSearch & {new?: string};

export default async function AppointmentsPage({searchParams}: {searchParams: Promise<Search>}) {
  const params = await searchParams;
  // Preserve the dashboard, calendar and client profile booking shortcuts.
  if (params.new === '1' || params.client || params.date || params.service || params.minute || params.q) {
    return <AppointmentBookingWorkspace searchParams={searchParams}/>;
  }

  const user = await requireUser();
  const business = await readBusinessSetup(user.id);
  if (!business) redirect('/business');
  const today = await readAppointments(user.id);
  const start = typeof params.fromDate === 'string' && validDate(params.fromDate) ? params.fromDate : today.date;
  const dates = agendaDates(start);
  const {days} = await readCalendar(user.id, dates);
  const previous = shiftDate(start, -7);
  const next = shiftDate(start, 7);
  const end = dates[dates.length - 1];
  const range = dateLabel(start) + ' – ' + dateLabel(end) + ', ' + end.slice(0, 4);

  return <WorkspacePage title="Appointments" businessName={business.businessName}
    description={today.timezone?.replaceAll('_', ' ')}
    action={<Link className="aw-primary" href={start > today.date ? '/appointments?date=' + start : '/appointments?new=1'}>+ New appointment</Link>}>
    <div className="aw-panel">
      <div className="aw-panel-body space-y-5">
        <nav aria-label="Appointment dates" className="flex flex-wrap items-center gap-2">
          {start > '2000-01-01' && <Link className="aw-secondary" aria-label="Previous seven days"
            href={'/appointments?fromDate=' + (validDate(previous) ? previous : '2000-01-01')}>←</Link>}
          <Link className="aw-secondary" href="/appointments">Today</Link>
          {validDate(next) && <Link className="aw-secondary" aria-label="Next seven days" href={'/appointments?fromDate=' + next}>→</Link>}
          <h2 className="text-lg font-semibold">{range}</h2>
        </nav>
        <AppointmentList start={start} asOf={days[0].asOf} days={days.map(day => ({
          date: day.date, label: dateLabel(day.date, true),
          visits: day.appointments.map(visit => ({
            id: visit.id, clientName: visit.clientName, serviceName: visit.serviceName,
            status: visit.status, endAt: visit.endAt, time: appointmentTime(visit),
          })),
        }))}/>
      </div>
    </div>
  </WorkspacePage>;
}
