import React, { useRef, useState } from 'react';
import { Link, NavLink } from 'react-router-dom';
import { Activity, LogOut, Menu, Mountain, X } from 'lucide-react';
import { workspacePages } from '../navigation.js';

const groups = [
  ['Workspace', ['/dashboard','/journal','/progress','/coach','/recipes']],
  ['Tracking', ['/workouts','/nutrition','/water','/sleep','/weight','/assessment']],
  ['Account', ['/profile','/settings']],
];
const labels = {
  '/coach':'AI coach', '/recipes':'Recipes', '/progress':'Progress',
  '/nutrition':'Nutrition', '/water':'Hydration', '/sleep':'Sleep', '/weight':'Weight',
  '/assessment':'Assessment', '/profile':'Profile',
};

export default function WorkspaceNav({ user, search, path, signOut }) {
  const [open, setOpen] = useState(false);
  const toggle = useRef(null);
  const initials = user.name.trim().split(/\s+/u).slice(0,2).map(part => [...part][0]).join('');
  return <aside className="fitness-nav" onKeyDown={event => {
    if (event.key === 'Escape' && open) { setOpen(false); toggle.current?.focus(); }
  }}>
    <div className="rail-top"><Link className="rail-brand" to="/dashboard" aria-label="PeakFit overview">
      <span className="brand-mark"><Mountain size={23} strokeWidth={2.6}/></span>PeakFit</Link>
      <button type="button" className="rail-toggle" ref={toggle} aria-expanded={open} aria-controls="fitness-navigation" aria-label={open ? 'Close navigation' : 'Open navigation'} onClick={() => setOpen(!open)}>{open ? <X/> : <Menu/>}</button>
    </div>
    <div className={'rail-body' + (open ? ' is-open' : '')} id="fitness-navigation">
      <nav aria-label="Fitness workspace">{groups.map(([label, paths]) => <div className="rail-group" key={label}>
        <h2>{label}</h2>{paths.map(to => {
          const {title,icon:Icon} = workspacePages.find(page => page.path === to);
          return <NavLink key={to} to={to+search} aria-label={title} onClick={() => setOpen(false)}>
            <Icon size={18} aria-hidden="true"/><span>{labels[to] || title}</span>{to === path && <i aria-hidden="true"/>}
          </NavLink>;
        })}
      </div>)}
      <Link to="/status" className="rail-status"><Activity size={16}/>API status</Link></nav>
      <div className="rail-account"><Link to={'/profile'+search} onClick={() => setOpen(false)}>
        <span className="user-initials" aria-hidden="true">{initials}</span><span>{user.name}</span></Link>
        <button type="button" className="rail-signout" aria-label="Sign out" title="Sign out" onClick={signOut}><LogOut size={18}/></button>
      </div>
    </div>
  </aside>;
}
