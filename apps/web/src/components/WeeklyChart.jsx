import React, { useId } from 'react';
import { useReducedMotion } from 'framer-motion';
import { Bar, BarChart, CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { ChevronDown } from 'lucide-react';
import { categories, dailyValue } from '../journal.js';

export default function WeeklyChart({ days, queries, kind, onKind }) {
  const gradientId = useId().replace(/:/g,'');
  const reducedMotion = useReducedMotion();
  const metric = categories[kind];
  const data = days.map((day,i) => ({
    day, label:new Date(day).toLocaleDateString('en-IN',{weekday:'short',timeZone:'UTC'}),
    value:queries[i].isSuccess ? dailyValue(queries[i].data,kind) : null,
  }));
  const hasData = data.some(point => point.value !== null);
  const errors = queries.filter(q => q.isError);
  const loading = queries.some(q => q.isPending);
  const Chart = kind === 'weight' ? LineChart : BarChart;
  const ticks = { fill:'var(--muted)',fontSize:12 };
  const shortDate = day => new Date(day).toLocaleDateString('en-IN',{day:'numeric',month:'short',timeZone:'UTC'});
  return <section className={'dash-card trend-panel stat-'+kind}>
    <div className="panel-heading"><div><h2>Activity trend</h2><p className="card-caption">{shortDate(days[0])} – {shortDate(days[6])} · IST</p></div>
      <label className="trend-select"><select aria-label="Trend metric" value={kind} onChange={event=>onKind(event.target.value)}>
        {Object.entries(categories).map(([key,item])=><option key={key} value={key}>{item.title} ({item.unit})</option>)}
      </select><ChevronDown size={15} aria-hidden="true"/></label>
    </div>
    {errors.length ? <p role="alert">Some journal days could not load. <button onClick={()=>errors.forEach(q=>q.refetch())}>Retry</button></p>
      : loading ? <p className="trend-wait" role="status">Loading this week…</p> : <>
        <div className="trend-plot">
          <ResponsiveContainer width="100%" height="100%" minWidth={0}>
            <Chart data={data} accessibilityLayer margin={{top:12,right:12,bottom:0,left:0}}>
              <defs><linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="var(--metric-color)"/><stop offset="100%" stopColor="var(--metric-color)" stopOpacity={0.58}/></linearGradient></defs>
              <CartesianGrid vertical={false} stroke="var(--line)" strokeDasharray="3 5"/>
              <XAxis dataKey="label" tick={ticks} tickLine={false} axisLine={false} tickMargin={9}/>
              <YAxis tick={ticks} tickLine={false} axisLine={false} width={42} tickMargin={8} tickCount={4} hide={!hasData}/>
              {hasData && <Tooltip cursor={{fill:'var(--soft)',fillOpacity:0.5}} contentStyle={{background:'var(--panel)',color:'var(--ink)',border:'1px solid var(--line)',borderRadius:12}} itemStyle={{color:'var(--ink)'}} formatter={value=>[Number(value).toLocaleString('en-IN')+' '+metric.unit,metric.title]} labelFormatter={(_,items)=>items?.[0]?.payload.day}/>}
              {kind==='weight' ? <Line dataKey="value" type="linear" stroke="var(--metric-color)" strokeWidth={3} dot={{r:4}} connectNulls={false} isAnimationActive={!reducedMotion} animationDuration={350}/> :
                <Bar dataKey="value" fill={'url(#'+gradientId+')'} maxBarSize={32} radius={[6,6,2,2]} isAnimationActive={!reducedMotion} animationDuration={350}/>}
            </Chart>
          </ResponsiveContainer>
          {!hasData && <p className="plot-empty">No {metric.title.toLowerCase()} entries this week.</p>}
        </div>
        <details><summary>View daily values</summary><table><thead><tr><th>Date</th><th>{metric.title} ({metric.unit})</th></tr></thead>
          <tbody>{data.map(point=><tr key={point.day}><td>{point.day}</td><td>{point.value ?? 'No entry'}</td></tr>)}</tbody></table></details>
      </>}
  </section>;
}
