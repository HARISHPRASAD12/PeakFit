import React,{useState} from 'react';
import {useQuery,useQueryClient} from '@tanstack/react-query';
import {api} from '../services/api.js';

export function SchedulePage({user,sleep=false}) {
  const key=sleep?'sleep':'plans';
  const endpoint='wellness/'+key;
  const cache=useQueryClient();
  const query=useQuery({queryKey:[key,user.id],queryFn:()=>api(endpoint)});
  const [error,setError]=useState('');
  const [busy,setBusy]=useState(false);
  async function write(path,body,form){
    setBusy(true);setError('');
    try {await api(path,body);form?.reset();await cache.invalidateQueries({queryKey:[key,user.id]});}
    catch(e){setError(e.message);}finally{setBusy(false);}
  }
  function submit(e){
    e.preventDefault();
    const body=Object.fromEntries(new FormData(e.currentTarget));
    if(sleep){body.startedAt=new Date(body.startedAt).toISOString();body.endedAt=new Date(body.endedAt).toISOString();}
    else {body.durationMinutes=Number(body.durationMinutes);body.scheduledAt=new Date(body.scheduledAt).toISOString();}
    write(endpoint,body,e.currentTarget);
  }
  return <div className="feature-grid"><form className="sheet" onSubmit={submit}><h2>{sleep?'Log sleep':'Schedule a workout'}</h2>
    {sleep?<><label>Fell asleep<input type="datetime-local" name="startedAt" required/></label><label>Woke up<input type="datetime-local" name="endedAt" required/></label>
    <label>Sleep quality<select name="quality"><option>good</option><option>fair</option><option>poor</option></select></label></>:
    <><label>Workout name<input name="title" maxLength={100} required placeholder="e.g. Lower-body strength"/></label><label>Scheduled time<input type="datetime-local" name="scheduledAt" required/></label>
    <label>Duration (minutes)<input type="number" name="durationMinutes" min={1} max={1440} required/></label></>}
    <button disabled={busy}>{sleep?'Save sleep record':'Add workout'}</button><p role="alert">{error}</p></form>
    <section className="sheet"><h2>{sleep?'Recent sleep':'Training schedule'}</h2>{query.isError?<p role="alert">{query.error.message}</p>:query.isPending?<p>Loading…</p>:!query.data.length?<p className="empty">{sleep?'No sleep recorded yet.':'No workouts scheduled yet.'}</p>:
    <ul>{query.data.map(row=><li key={row._id}><div><b>{sleep?Math.floor(row.timeAsleepMinutes/60)+'h '+row.timeAsleepMinutes%60+'m · '+row.quality:row.title}</b>
    <small>{new Date(sleep?row.endedAt:row.scheduledAt).toLocaleString()} {!sleep && ' · '+row.durationMinutes+' min'}</small></div>
    {!sleep && <button disabled={busy} aria-pressed={row.completed} onClick={()=>write(endpoint+'/'+row._id,{completed:!row.completed})}>{row.completed?'Completed':'Mark complete'}</button>}</li>)}</ul>}</section></div>;
}
