import {validDate, type Appointment} from './input.ts';
import {shiftDate} from '../calendar/display.ts';

export const filters = {
  all: 'All', upcoming: 'Upcoming', pending: 'Pending', confirmed: 'Confirmed',
  completed: 'Completed', cancelled: 'Cancelled', no_show: 'No-show',
};

export function agendaDates(start: string) {
  if (!validDate(start)) throw new Error('Invalid appointment range');
  return Array.from({length: 7}, (_, index) => shiftDate(start, index)).filter(validDate);
}

export function matchesVisit(
  visit: Pick<Appointment, 'clientName' | 'serviceName' | 'status' | 'endAt'>,
  filter: keyof typeof filters, search: string, asOf: string,
) {
  const query = search.trim().toLowerCase();
  if (query && ![visit.clientName, visit.serviceName].some(name => name.toLowerCase().includes(query))) return false;
  if (filter === 'upcoming') {
    return ['pending', 'confirmed'].includes(visit.status) && Date.parse(visit.endAt) > Date.parse(asOf);
  }
  return filter === 'all' || visit.status === filter;
}
