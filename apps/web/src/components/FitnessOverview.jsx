import React, { lazy, Suspense, useState } from 'react';
import { useQueries } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { Check, Droplets, Dumbbell, Flame, Plus, Scale } from 'lucide-react';
import { categories, dailyValue, today, weekEnding } from '../journal.js';
import { journalQuery } from '../services/api.js';

const WeeklyChart = lazy(() => import('./WeeklyChart.jsx'));
const metrics = [
  { key:'workout', label:'Training time', icon:Dumbbell },
  { key:'meal', label:'Energy intake', icon:Flame },
  { key:'water', label:'Hydration', icon:Droplets },
  { key:'weight', label:'Body weight', icon:Scale },
];
const number = new Intl.NumberFormat('en-IN', { maximumFractionDigits: 1 });

function WeekCard({ days, queries, selected, onSelect }) {
  const ready = queries.every(q => q.isSuccess);
  const count = queries.filter(q => q.data?.length).length;
  return <section className="dash-card consistency"><h2>Weekly consistency</h2>
    <p className="card-caption">Days with a journal entry</p>
    <div className="week-ring" style={{'--completion':(ready ? count / 7 * 100 : 0)+'%'}} role="img" aria-label={ready ? count+' of 7 days logged' : 'Weekly total unavailable'}>
      <div><strong>{ready ? count : '—'}<span> / 7</span></strong><small>days logged</small></div>
    </div>
    <div className="day-strip">{days.map((day,i) => {
      const logged = !!queries[i].data?.length;
      const weekday = new Date(day).toLocaleDateString('en-IN', {weekday:'short',timeZone:'UTC'});
      return <button key={day} type="button" className={logged ? 'is-logged' : ''} aria-pressed={day===selected}
        aria-label={day + (queries[i].isSuccess ? logged ? ', entry logged' : ', no entry' : ', data unavailable')} onClick={() => onSelect(day)}>
        <span>{weekday}</span><i>{logged ? <Check size={13}/> : <span/>}</i>
      </button>;
    })}</div>
  </section>;
}

export default function FitnessOverview({ user, date, overview, onDate }) {
  const [kind, setKind] = useState('workout');
  const days = weekEnding(date);
  const queries = useQueries({ queries: days.map(day => journalQuery(user.id,day)) });
  const selected = queries[6];
  const total = selected.data?.length;
  const isToday = date === today();
  const firstName = user.name.trim().split(/\s+/u)[0];
  return <div className="overview-grid">
    {overview && <section className="welcome-banner">
      <div className="banner-copy"><p className="banner-date">{new Date(date).toLocaleDateString('en-IN',{weekday:'long',day:'numeric',month:'long',timeZone:'UTC'})}</p>
        <h2>{isToday ? 'Welcome back,' : 'Your journal,'} <span>{firstName}.</span></h2>
        <p>{selected.isError ? 'Journal entries could not be loaded.' : total === undefined ? 'Opening your journal…' : total === 0 ? (isToday ? 'Your daily journal is ready for its first entry.' : 'No entries were logged on this date.') : total+' journal '+(total===1?'entry':'entries')+(isToday?' today.':' on this date.')}</p>
        <Link className="hero-log" to={'/journal?date='+today()}><Plus size={17}/>Log {isToday ? 'an entry' : 'today’s entry'}</Link>
      </div>
    </section>}
    <div className="metric-deck" aria-label="Daily metrics">{metrics.map(({ key,label,icon:Icon }) => {
      const amount = selected.isSuccess ? dailyValue(selected.data,key) : null;
      const points = queries.map(q => q.isSuccess ? dailyValue(q.data,key) : null);
      const peak = Math.max(1,...points.filter(v=>v!==null));
      return <button key={key} type="button" className={'stat-tile stat-'+key} aria-pressed={key===kind} aria-label={'Show '+label.toLowerCase()+' trend'} onClick={() => setKind(key)}>
        <span className="stat-heading"><i><Icon size={18}/></i>{label}</span>
        <span className="stat-value">{amount===null ? '—' : number.format(amount)} <small>{categories[key].unit}</small></span>
        <span className="stat-bottom"><span>{selected.isError ? 'Unavailable' : selected.isPending ? 'Loading…' : amount===null ? 'No entry' : key==='weight'?'Latest entry':'Daily total'}</span>
          <span className="mini-bars" aria-hidden="true">{points.map((v,i)=><i key={days[i]} className={v===null?'missing':''} style={{height:v===null?3:Math.max(3,22*v/peak)}}/>)}</span>
        </span>
      </button>;
    })}</div>
    <div className="trend-grid"><Suspense fallback={<section className="dash-card"><p role="status">Opening chart…</p></section>}>
      <WeeklyChart days={days} queries={queries} kind={kind} onKind={setKind}/>
    </Suspense><WeekCard days={days} queries={queries} selected={date} onSelect={onDate}/></div>
  </div>;
}
