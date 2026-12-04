import React, {useState} from 'react';
import {useQuery,useQueryClient} from '@tanstack/react-query';
import {Link} from 'react-router-dom';
import {api} from '../services/api.js';

const options={
  goal:['maintenance','weight_loss','weight_gain','muscle_gain','general_fitness'],
  activityLevel:['sedentary','light','moderate','high','very_high'],
  experience:['beginner','intermediate','advanced'],
  diet:['vegetarian','vegan','eggetarian','non_vegetarian'],
  calculationSex:['unspecified','female','male'],
};
const labels={goal:'Fitness goal',activityLevel:'Daily activity',experience:'Training experience',diet:'Dietary preference',calculationSex:'Sex for calorie estimate (optional)'};
const quantities=[['age','Age (years)',1,120],['heightCm','Height (cm)',20,300],['weightKg','Current weight (kg)',1,800],['targetWeightKg','Target weight (kg)',1,800]];

export function profileQuery(id) {
  return {queryKey:['profile',id],queryFn:()=>api('wellness/profile'),retry:false};
}

function AssessmentResult({p}) {
  if (!p.heightCm || !p.weightKg || !p.age) return null;
  const bmi=p.weightKg/(p.heightCm/100)**2;
  const offset={female:-161,male:5}[p.calculationSex];
  const multiplier={sedentary:1.2,light:1.375,moderate:1.55,high:1.725,very_high:1.9}[p.activityLevel];
  const bmr=offset===undefined || p.age<20 ? null : 10*p.weightKg+6.25*p.heightCm-5*p.age+offset;
  return <section className="sheet"><h2>Your assessment</h2><dl className="facts"><dt>BMI</dt><dd>{bmi.toFixed(1)} kg/m²</dd>
    {bmr>0 && <><dt>Estimated resting energy</dt><dd>{Math.round(bmr)} kcal/day</dd>{multiplier && <><dt>Estimated maintenance energy</dt><dd>{Math.round(bmr*multiplier)} kcal/day</dd></>}</>}</dl>
    <small>BMI is a screening measure. It cannot distinguish muscle from fat or assess health on its own.</small></section>;
}

export function ProfilePage({user,assessment,settings,dark,setDark}) {
  const cache=useQueryClient();
  const query=useQuery(profileQuery(user.id));
  const [message,setMessage]=useState('');
  const [busy,setBusy]=useState(false);
  if (!query.isSuccess) return <p role="status">{query.isError?query.error.message:'Loading profile…'}</p>;
  const saved=query.data, p=saved.profile;
  async function submit(event) {
    event.preventDefault();
    const data=Object.fromEntries(new FormData(event.currentTarget));
    if (settings) data.aiConsent=data.aiConsent==='on';
    for(const [key] of quantities) if(key in data && data[key] !== '') data[key]=Number(data[key]);
    for (const key of [...Object.keys(options),...quantities.map(([k])=>k)]) if (data[key] === '') delete data[key];
    setBusy(true);setMessage('');
    try {await api('wellness/profile',data);await cache.invalidateQueries({queryKey:['profile',user.id]});
      if(data.name) cache.setQueryData(['account'],{...user,name:data.name});
      setMessage('Changes saved.');
    } catch(error){setMessage(error.message);}finally{setBusy(false);}
  }
  return <div className="feature-grid"><form className="sheet" onSubmit={submit}>
    <h2>{settings?'Preferences':assessment?'Your measurements and goals':'Personal details'}</h2>
    {settings?<><label>Appearance<select value={dark?'dark':'light'} onChange={e=>setDark(e.target.value==='dark')}><option value="light">Light</option><option value="dark">Dark</option></select></label>
      <label className="check"><input name="aiConsent" type="checkbox" defaultChecked={saved.aiConsent}/>Allow AI personalization</label>
      <small>When you request an answer, PeakFit sends your question, fitness profile, latest weight and weekly journal totals to OpenAI.</small></>:
      <>{!assessment && <><label>Full name<input name="name" defaultValue={saved.name} required maxLength={120}/></label><p>Account email · {saved.email}</p></>}
      <div className="fields">{quantities.map(([key,label,min,max])=><label key={key}>{label}<input type="number" name={key} min={min} max={max} step={key==='age'?1:'0.1'} required={assessment} defaultValue={p[key]}/></label>)}
      {Object.entries(options).map(([key,values])=><label key={key}>{labels[key]}<select name={key} required={assessment} defaultValue={p[key] || (key==='calculationSex'?'unspecified':'')}><option value="" disabled>Select</option>{values.map(v=><option value={v} key={v}>{v.replaceAll('_',' ')}</option>)}</select></label>)}</div>
      {[['workoutPreference','Preferred workout'],['equipment','Available equipment'],['allergies','Food allergies']].map(([key,label])=><label key={key}>{label}<input name={key} defaultValue={p[key]} maxLength={key==='equipment'?200:key==='allergies'?500:100}/></label>)}</>}
    <div className="actions"><button disabled={busy}>Save {settings?'preferences':assessment?'assessment':'profile'}</button></div><p role="status">{message}</p></form>
    {assessment && <AssessmentResult p={p}/>}
    {settings && <section className="sheet"><h2>Account</h2><Link className="switch" to="/profile">Edit profile</Link><Link className="switch" to="/forgot-password">Reset password</Link></section>}</div>;
}
