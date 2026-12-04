import React,{useState} from 'react';
import {Link} from 'react-router-dom';
import {useQuery} from '@tanstack/react-query';
import {api} from '../services/api.js';
import {recipes} from '../recipes.js';
import {profileQuery} from './ProfilePage.jsx';

function RecipeLibrary({diet}) {
  const [search,setSearch]=useState('');
  const [meal,setMeal]=useState('All meals');
  const visible=recipes.filter(r=>(meal==='All meals'||meal===r.meal) &&
    (diet==='vegan'?r.diet==='vegan':['vegetarian','eggetarian'].includes(diet)?r.diet!=='non_vegetarian':true) &&
    (r.name+' '+r.ingredients).toLowerCase().includes(search.toLowerCase()));
  return <section className="sheet"><h2>Indian recipe collection</h2>
    <div className="fields"><label>Find a dish or ingredient<input type="search" value={search} onChange={e=>setSearch(e.target.value)}/></label>
    <label>Meal time<select value={meal} onChange={e=>setMeal(e.target.value)}>{['All meals',...new Set(recipes.map(r=>r.meal))].map(v=><option key={v}>{v}</option>)}</select></label></div>
    <p className="hint">Per-serving nutrition is approximate. Check ingredients against your allergies.</p>
    {!visible.length && <p>No matching dishes.</p>}
    {visible.map(r=><details key={r.name}><summary>{r.name} · {r.time} min</summary><p>{r.meal} · {r.diet.replace('_',' ')}</p><p><b>Ingredients</b> · {r.ingredients}</p><p>{r.steps}</p>
    <small>{r.nutrients[0]} kcal · {r.nutrients[1]} g protein · {r.nutrients[2]} g carbs · {r.nutrients[3]} g fat</small></details>)}</section>;
}

export function AdvicePage({user,recipe=false}) {
  const profile=useQuery(profileQuery(user.id));
  const [question,setQuestion]=useState('');
  const [answer,setAnswer]=useState('');
  const [error,setError]=useState('');
  const [busy,setBusy]=useState(false);
  async function submit(e){
    e.preventDefault();setError('');setBusy(true);
    try {const result=await api('wellness/advice',{mode:recipe?'recipes':'coach',question});setAnswer(result.answer);}
    catch(err){setError(err.message);}finally{setBusy(false);}
  }
  return <div className="feature-stack"><form className="sheet" onSubmit={submit}><h2>{recipe?'Plan a meal':'Ask your coach'}</h2>
    <label>{recipe?'Ingredients, meal time or preferences':'Your fitness question'}<textarea required maxLength={1000} rows={3} value={question} onChange={e=>setQuestion(e.target.value)} placeholder={recipe?'I have rice and chickpeas. What can I make for lunch?':'How can I build a consistent workout routine?'}/></label>
    {!profile.data?.aiConsent && <p>Enable AI personalization in <Link to="/settings">Settings</Link> to use your fitness profile.</p>}
    {profile.data && !profile.data.aiAvailable && <p role="status">AI is offline until the server has an OpenAI API key.</p>}
    {profile.isError && <p role="alert">{profile.error.message}</p>}
    <button disabled={busy || !profile.data?.aiAvailable || !profile.data?.aiConsent}>{busy?'Preparing answer…':recipe?'Suggest a recipe':'Ask coach'}</button><p role="alert">{error}</p>
    {answer && <div className="answer" role="status">{answer}</div>}</form>
    {recipe?<RecipeLibrary diet={profile.data?.profile.diet}/>:<section className="sheet"><h2>Your coaching profile</h2><dl className="facts">
      <dt>Goal</dt><dd>{profile.data?.profile.goal?.replaceAll('_',' ') || 'Not set'}</dd>
      <dt>Experience</dt><dd>{profile.data?.profile.experience || 'Not set'}</dd></dl><Link to="/assessment">Update fitness assessment</Link></section>}
    </div>;
}
