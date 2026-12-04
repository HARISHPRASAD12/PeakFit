import React, { lazy, Suspense, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, NavLink, Navigate, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { motion } from 'framer-motion';
import { LayoutDashboard, BookOpen, ChartNoAxesColumn, LogOut, Droplets, Dumbbell, Utensils, Scale, Plus, ArrowUpRight } from 'lucide-react';
import { workspacePages as pages } from '../navigation.js';
import { ProfilePage } from './ProfilePage.jsx';
import { SchedulePage } from './SchedulePage.jsx';
import { AdvicePage } from './AdvicePage.jsx';
import AccountForm from './AccountForm.jsx';
import EntryForm from '../components/EntryForm.jsx';
import ProgressPhotos from '../components/ProgressPhotos.jsx';

import { api, journalQuery } from '../services/api.js';
import { categories, today, dailyValue } from '../journal.js';

const WeeklyChart = lazy(() => import('../components/WeeklyChart.jsx'));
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
  const navigate = useNavigate();
  const journal = path === '/journal';
  const progress = path === '/progress';
  async function signOut() {
    try { await api('auth/logout', {}); onLogout(); } catch (err) { setError(err.message); }
  }
  function saved() {
    setParams({date:today()});
    cache.invalidateQueries({queryKey:['journal',user.id]});
  }

  return <div className="workspace"><aside><label className="mobile-pages">Go to page<select value={path} onChange={e=>navigate(e.target.value+search)}>{pages.map(p=><option key={p.path} value={p.path}>{p.title}</option>)}</select></label><nav aria-label="Fitness workspace">{pages.map(({path:to,title,icon:Icon}) =>
    <NavLink key={to} to={to+search}><Icon size={18}/>{title}</NavLink>)}</nav>
    <button className="logout" onClick={signOut}><LogOut size={17}/>Sign out</button></aside>
    <div className="content">{error && <p role="alert">{error}</p>}
      <header className="heading"><div>{overview && <p>Welcome back, {user.name}</p>}
        <h1>{overview ? 'Daily overview' : page.title}</h1></div>
        {usesDate && <label className="date">Journal date (IST)<input type="date" max={today()} value={date} onChange={e => e.target.validity.valid && e.target.value && setParams({date:e.target.value})}/></label>}</header>
      <motion.div key={path} initial={{opacity:0}} animate={{opacity:1}} transition={{duration:0.18}}>
      {(overview || progress) && <div className="metrics">{Object.entries(categories).map(([kind,item]) => {
        const Icon = icons[kind];
        const amount = entries.isSuccess ? dailyValue(entries.data, kind) : null;
        return <article key={kind}><div className="metric-title"><span className={'entry-icon '+kind}><Icon size={18}/></span>{item.title}</div>
          <strong>{amount?.toLocaleString('en-IN') ?? '—'} <small>{item.unit}</small></strong></article>;
      })}</div>}
      {(overview || progress) && <Suspense fallback={<p role="status">Opening chart…</p>}><WeeklyChart userId={user.id} date={date}/></Suspense>}
      {(overview || journal) && <div className={journal ? 'journal-columns' : 'recent'}>{journal && <EntryForm onSave={saved}/>}
        <section className="sheet"><div className="panel-heading"><h2>{journal ? 'Daily entries' : 'Recent entries'}</h2>
          {(overview || progress) && <Link className="button" to={'/journal'+search}><Plus size={15}/>Log entry</Link>}</div>
          <EntryList entries={entries} limit={journal ? undefined : 3}/>
          {(overview || progress) && entries.data?.length > 3 && <Link className="switch" to={'/journal'+search}>View all entries <ArrowUpRight size={14}/></Link>}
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
