import React, { useState } from 'react';
import { api } from '../services/api.js';
import { categories } from '../journal.js';
export default function EntryForm({ onSave, fixedKind }) {
  const [kind, setKind] = useState(fixedKind || 'water');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const category = categories[kind];
  async function save(e) {
    e.preventDefault();
    const form = e.currentTarget;
    const data = Object.fromEntries(new FormData(form));
    for (const key of ['value', 'grams', 'carbs', 'fat', 'protein']) if (key in data) data[key] = Number(data[key]);
    setBusy(true); setMessage('');
    try {
      await api('journal', { ...data, kind });
      form.reset(); onSave(); setMessage('Entry saved.');
    } catch (err) { setMessage(err.message); }
    finally { setBusy(false); }
  }
  return <section className="sheet"><h2>Log an entry</h2>
    {!fixedKind && <label>Category<select value={kind} disabled={busy} onChange={e => { setKind(e.target.value); setMessage(''); }}>{Object.entries(categories).map(([k,v]) => <option value={k} key={k}>{v.title}</option>)}</select></label>}
    <form key={kind} onSubmit={save}>
      {['meal','workout'].includes(kind) && <label>{kind === 'meal' ? 'Food name' : 'Workout name'}<input required name="label" maxLength={kind === 'meal' ? 120 : 80}/></label>}
      {kind === 'meal' && <label>Meal<select name="meal">{['breakfast','lunch','dinner','snack'].map(m => <option key={m}>{m}</option>)}</select></label>}
      <label>{category.title} ({category.unit})<input name="value" type="number" required min={category.min} max={category.max} step={['water','workout'].includes(kind) ? 1 : 'any'}/></label>
      {kind === 'meal' && [['grams','Serving weight'],['protein','Protein'],['carbs','Carbohydrates'],['fat','Fat']].map(([key,label]) => <label key={key}>{label} (g)<input name={key} type="number" min={key === 'grams' ? 0.1 : 0} max="10000" step="any" required/></label>)}
      <button disabled={busy}>{busy ? 'Saving…' : 'Save to today’s log'}</button><p role="status">{message}</p>
    </form></section>;
}


