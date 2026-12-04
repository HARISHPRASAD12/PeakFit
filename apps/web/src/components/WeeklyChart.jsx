import React, { useState } from 'react';
import { useQueries } from '@tanstack/react-query';
import { Bar, BarChart, CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { categories, dailyValue, weekEnding } from '../journal.js';
import { journalQuery } from '../services/api.js';

export default function WeeklyChart({ date, userId }) {
  const [kind, setKind] = useState('workout');
  const days = weekEnding(date);
  const results = useQueries({ queries: days.map(day => journalQuery(userId, day)) });
  const metric = categories[kind];
  const data = days.map((day, index) => ({
    day,
    label: new Date(day).toLocaleDateString('en-IN', { weekday: 'short', timeZone: 'UTC' }),
    value: results[index].isSuccess ? dailyValue(results[index].data, kind) : null,
  }));
  const Chart = kind === 'weight' ? LineChart : BarChart;
  const errors = results.filter(result => result.isError);
  return <section className="sheet chart-panel">
    <div className="panel-heading"><div><h2>Seven-day trend</h2><small>Week ending {date} · IST</small></div>
      <select aria-label="Trend metric" value={kind} onChange={e => setKind(e.target.value)}>
        {Object.entries(categories).map(([id, item]) => <option key={id} value={id}>{item.title} ({item.unit})</option>)}
      </select></div>
    {errors.length ? <p role="alert">Some journal days could not load. <button onClick={() => errors.forEach(result => result.refetch())}>Retry</button></p> :
      results.some(result => result.isPending) ? <p role="status">Loading this week…</p> :
      <>{data.some(point => point.value !== null) ? <div className="plot">
        <ResponsiveContainer width="100%" height="100%">
          <Chart data={data} margin={{ top: 12, right: 16, bottom: 0, left: 0 }}>
            <CartesianGrid vertical={false} stroke="var(--line)" strokeDasharray="3 5"/>
            <XAxis dataKey="label" tickLine={false} axisLine={false} tick={{fill:'var(--muted)', fontSize:12}}/>
            <YAxis width={50} tickLine={false} axisLine={false} tick={{fill:'var(--muted)', fontSize:12}}/>
            <Tooltip formatter={value => [value + ' ' + metric.unit, metric.title]} labelFormatter={(_, points) => points?.[0]?.payload.day} contentStyle={{background:'var(--panel)',borderColor:'var(--line)',borderRadius:10}}/>
            {kind === 'weight' ? <Line dataKey="value" stroke="var(--chart)" strokeWidth={3} dot={{r:5}} isAnimationActive={false}/> :
              <Bar dataKey="value" fill="var(--chart)" maxBarSize={44} radius={[6,6,0,0]} isAnimationActive={false}/>}
          </Chart>
        </ResponsiveContainer></div> : <p className="empty">No {metric.title.toLowerCase()} entries this week.</p>}
        <details><summary>View daily values</summary><table><thead><tr><th>Date</th><th>{metric.title} ({metric.unit})</th></tr></thead>
        <tbody>{data.map(point => <tr key={point.day}><td>{point.day}</td><td>{point.value ?? 'No entry'}</td></tr>)}</tbody></table></details>
      </>}
  </section>;
}
