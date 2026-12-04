import React, { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, Navigate, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { motion, useReducedMotion } from 'framer-motion';
import { BookOpen, CalendarDays, Droplets, Dumbbell, Utensils, Scale, Moon, Sun } from 'lucide-react';
import { workspacePages as pages } from '../navigation.js';
import { ProfilePage } from './ProfilePage.jsx';
import { SchedulePage } from './SchedulePage.jsx';
import { AdvicePage } from './AdvicePage.jsx';
import AccountForm from './AccountForm.jsx';
import EntryForm from '../components/EntryForm.jsx';
import ProgressPhotos from '../components/ProgressPhotos.jsx';
import WorkspaceNav from '../components/WorkspaceNav.jsx';
import FitnessOverview from '../components/FitnessOverview.jsx';

import { api, journalQuery } from '../services/api.js';
import { categories, today } from '../journal.js';

const icons = { water:Droplets, workout:Dumbbell, meal:Utensils, weight:Scale };


function EntryList({ entries, limit }) {
  if (entries.isError) return <p role="alert">{entries.error.message} <button onClick={() => entries.refetch()}>Retry</button></p>;
  if (entries.isPending) return <p role="status">Loading entries…</p>;
  if (!entries.data.length) return <p className="empty">No entries for this date.</p>;
  return <ul>{entries.data.slice(0, limit ?? entries.data.length).map(row => {
    const Icon = icons[row.kind];
    return <li key={row.id}><span className={'entry-icon '+row.kind}><Icon size={18}/></span><div><b>{row.label || categories[row.kind].title}</b>
      <small>{new Date(row.time).toLocaleTimeString('en-IN',{timeZone:'Asia/Kolkata',hour:'2-digit',minute:'2-digit'})} IST</small></div>
      <strong>{row.value} {categories[row.kind].unit}</strong></li>;
  })}</ul>;
}

function Workspace({ user, path, onLogout, dark, setDark }) {
  const cache = useQueryClient();
  const reduceMotion = useReducedMotion();
  const [params, setParams] = useSearchParams();
  const candidate = params.get('date') || '';
  const stamp = new Date(candidate + 'T00:00:00Z');
  const date = Number.isFinite(+stamp) && stamp.toISOString().slice(0,10) === candidate && candidate <= today() ? candidate : today();
  const search = '?date=' + date;
  const [error, setError] = useState('');
  const page = pages.find(item => item.path === path);
  const overview = path === '/dashboard';
  const usesDate = overview || !!page.kind || ['/journal','/progress'].includes(path);
  const entries = useQuery({...journalQuery(user.id,date),enabled:usesDate});
  const journal = path === '/journal';
  const progress = path === '/progress';
  async function signOut() {
    try { await api('auth/logout', {}); onLogout(); } catch (err) { setError(err.message); }
  }
  function saved() {
    setParams({date:today()});
    cache.invalidateQueries({queryKey:['journal',user.id]});
  }

  const ThemeIcon = dark ? Sun : Moon;
  return <div className="fitness-workspace"><WorkspaceNav user={user} path={path} search={search} signOut={signOut}/>
    <div className="fitness-content">{error && <p role="alert">{error}</p>}
      <header className="workspace-heading"><h1>{overview ? 'Daily overview' : page.title}</h1>
        <div className="heading-tools">{usesDate && <label className="journal-date" title="Select journal date (IST)"><CalendarDays size={16} aria-hidden="true"/><span aria-hidden="true">{new Date(date).toLocaleDateString('en-IN',{day:'numeric',month:'short',year:'numeric',timeZone:'UTC'})}</span><input aria-label="Journal date (IST)" type="date" max={today()} value={date} onChange={e => e.target.validity.valid && e.target.value && setParams({date:e.target.value})}/></label>}
        <button className="workspace-theme" aria-label="Dark mode" aria-pressed={dark} title={dark ? 'Use light mode' : 'Use dark mode'} onClick={() => setDark(!dark)}><ThemeIcon size={18}/></button></div></header>
      <motion.div key={path} initial={reduceMotion ? false : {opacity:0,y:5}} animate={{opacity:1,y:0}} transition={{duration:reduceMotion ? 0 : 0.2}}>
      {(overview || progress) && <FitnessOverview user={user} date={date} overview={overview} onDate={day => setParams({date:day})}/>}
      {(overview || journal) && <div className={journal ? 'journal-columns' : 'recent'}>{journal && <EntryForm onSave={saved}/>}
        <section className="sheet entry-panel"><div className="panel-heading"><h2><BookOpen size={19}/>{journal ? 'Daily entries' : 'Recent entries'}</h2>
          {overview && <Link className="text-link" to={'/journal'+search}>Open journal</Link>}</div>
          <EntryList entries={entries} limit={journal ? undefined : 3}/>
        </section></div>}
      {page.kind && <div className="feature-grid"><EntryForm key={page.kind} fixedKind={page.kind} onSave={saved}/><section className="sheet"><h2>{date} · {categories[page.kind].title}</h2>
        <EntryList entries={{...entries,data:entries.data?.filter(row=>row.kind===page.kind)}}/>
        {page.kind==='meal' && entries.isSuccess && <p className="hint">{['proteinG','carbsG','fatG'].map(key=>key.slice(0,-1)+' '+entries.data.reduce((sum,row)=>sum+(row.nutrients?.[key]||0),0).toFixed(1)+' g').join(' · ')}</p>}
        </section></div>}
      {['/profile','/assessment','/settings'].includes(path) && <ProfilePage key={path} user={user} assessment={path==='/assessment'} settings={path==='/settings'} dark={dark} setDark={setDark}/>}
      {['/workouts','/sleep'].includes(path) && <SchedulePage key={path} user={user} sleep={path==='/sleep'}/>}
      {['/coach','/recipes'].includes(path) && <AdvicePage key={path} user={user} recipe={path==='/recipes'}/>}
      {progress && <ProgressPhotos userId={user.id}/>}
      </motion.div></div></div>;
}

export default function Dashboard({ path, dark, setDark }) {
  const cache = useQueryClient();
  const navigate = useNavigate();
  const location = useLocation();
  const destination = pages.some(item => item.path === location.state?.returnTo) ? location.state.returnTo : '/dashboard';
  const account = useQuery({queryKey:['account'],queryFn:()=>api('auth/me'),retry:false});
  if (account.isPending) return <p role="status">Opening PeakFit…</p>;
  if (account.isError) return <div className="sheet"><p role="alert">{account.error.message}</p><button onClick={() => account.refetch()}>Retry connection</button></div>;
  if (account.data) {
    if (!pages.some(item => item.path === path)) return <Navigate to={path === '/signup' ? '/assessment' : destination} replace/>;
    return <Workspace key={account.data.id} user={account.data} path={path} dark={dark} setDark={setDark} onLogout={() => {
      cache.removeQueries({predicate:q=>['journal','profile','plans','sleep','photos'].includes(q.queryKey[0])}); cache.setQueryData(['account'],null); navigate('/login',{replace:true});
    }}/>;
  }
  if (pages.some(item => item.path === path)) return <Navigate to="/login" state={{returnTo:path}} replace/>;
  return <AccountForm key={path} register={path === '/signup'} onLogin={user => {
    cache.setQueryData(['account'],user);
  }}/>;
}
