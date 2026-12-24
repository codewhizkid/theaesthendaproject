'use client';

import {useState} from 'react';
import Link from 'next/link';
import {filters, matchesVisit} from '@/lib/appointments/agenda';
import type {Appointment} from '@/lib/appointments/input';
import styles from './appointment-list.module.css';

type Visit = Pick<Appointment, 'id' | 'clientName' | 'serviceName' | 'status' | 'endAt'> & {time: string};
type Day = {date: string; label: string; visits: Visit[]};

export function AppointmentList({start, asOf, days}: {start: string; asOf: string; days: Day[]}) {
  const [filter, setFilter] = useState<keyof typeof filters>('all');
  const [search, setSearch] = useState('');
  const groups = days.map(day => ({
    ...day, visits: day.visits.filter(visit => matchesVisit(visit, filter, search, asOf)),
  })).filter(day => day.visits.length);
  const count = groups.reduce((sum, day) => sum + day.visits.length, 0);
  const filtered = filter !== 'all' || !!search.trim();
  return <>
    <div className={styles.tools}>
      <label>Client or service
        <input type="search" placeholder="Search appointments" value={search} onChange={e => setSearch(e.target.value)}/>
      </label>
      <form action="/appointments" className={styles.jump}>
        <label>Starting on
          <input key={start} type="date" name="fromDate" defaultValue={start} min="2000-01-01" max="2100-12-31" required/>
        </label>
        <button className="aw-secondary">Go</button>
      </form>
    </div>
    <div role="group" aria-label="Filter appointments" className={styles.filters}>
      {(Object.keys(filters) as (keyof typeof filters)[]).map(key =>
        <button type="button" key={key} aria-pressed={filter === key} onClick={() => setFilter(key)}>{filters[key]}</button>
      )}
    </div>
    <div className={styles.summary}>
      <span role="status">{count} {count === 1 ? 'appointment' : 'appointments'} in this range</span>
      {filtered && <button className="underline" onClick={() => {setSearch(''); setFilter('all');}}>Clear filters</button>}
    </div>
    {!count && <div className={styles.empty}>
      <h2>{filtered ? 'No matching appointments' : 'No appointments for these dates'}</h2>
      <p>{filtered ? 'Try another name, service or status.' : 'Choose another week or start a new appointment.'}</p>
    </div>}
    {groups.map(day => <section key={day.date}>
      <h2 className={styles.date}>{day.label}</h2>
      <ul>{day.visits.map(visit => <li key={visit.id}>
        <Link prefetch={false} href={'/appointments/' + visit.id + '?fromDate=' + start} className={styles.row}>
          <span>{visit.time}</span>
          <span><strong>{visit.clientName}</strong><br/>{visit.serviceName}</span>
          <span className={styles.badge} data-status={visit.status}>
            {Object.hasOwn(filters, visit.status) ? filters[visit.status as keyof typeof filters] : visit.status}
          </span>
          <span aria-hidden="true">→</span>
        </Link>
      </li>)}</ul>
    </section>)}
  </>;
}
