import React, { useState, useEffect } from 'react';
import { Link, Route, Routes, useLocation } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Activity, Mountain, Moon, Sun } from 'lucide-react';
import { MotionConfig } from 'framer-motion';
import { Landing, ForgotPassword } from './pages/PublicPages.jsx';
import { workspacePages } from './navigation.js';
import Dashboard from './pages/Dashboard.jsx';
import { loadHealth } from './services/api.js';
import './dashboard.css';

function ConnectionStatus() {
  const health = useQuery({ queryKey:['health'], queryFn:loadHealth, retry:false });
  return <section className="sheet status-page"><h1>API status</h1>
    <p role="status">{health.isFetching ? 'Checking connection…' : health.isError ? 'The API could not be reached.' : 'Connected to the PeakFit API.'}</p>
    <button disabled={health.isFetching} onClick={() => health.refetch()}>Check connection</button></section>;
}

export default function App() {
  const { pathname } = useLocation();
  const [dark, setDark] = useState(() => {
    try { return localStorage.getItem('peakfit-theme') === 'dark'; } catch { return false; }
  });
  useEffect(() => {
    document.documentElement.dataset.theme = dark ? 'dark' : 'light';
    try { localStorage.setItem('peakfit-theme', dark ? 'dark' : 'light'); } catch { /* Storage is optional. */ }
  }, [dark]);
  const ThemeIcon = dark ? Sun : Moon;
  const workspace = workspacePages.some(page => page.path === pathname);
  return <MotionConfig reducedMotion="user"><div className={workspace ? 'fitness-shell' : 'shell'}>
    {!workspace && <header className="masthead"><Link className="brand" to="/"><Mountain aria-hidden="true"/>PeakFit</Link>
      <nav aria-label="Site controls"><Link to="/status"><Activity size={16}/> API status</Link>
      <button className="theme" aria-label="Dark mode" aria-pressed={dark} title={dark ? 'Use light mode' : 'Use dark mode'} onClick={() => setDark(!dark)}><ThemeIcon size={18}/></button></nav></header>}
    <main><Routes>
      <Route path="/" element={<Landing/>}/>
      <Route path="/forgot-password" element={<ForgotPassword/>}/>
      {["/login","/signup",...workspacePages.map(page=>page.path)].map(path =>
        <Route key={path} path={path} element={<Dashboard path={pathname} dark={dark} setDark={setDark}/>}/>)}
      <Route path="/status" element={<ConnectionStatus/>}/>
      <Route path="*" element={<section className="sheet"><h1>Page not found</h1><Link to="/">Back to PeakFit</Link></section>}/>
    </Routes></main></div></MotionConfig>;
}
