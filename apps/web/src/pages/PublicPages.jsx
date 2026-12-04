import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Activity, ArrowUpRight, Dumbbell, Leaf, TrendingUp } from 'lucide-react';
import { api } from '../services/api.js';

export function Landing() {
  return <div className="landing"><section className="cover">
    <h1>Your fitness,<br/>day by day.</h1>
    <p>Plan a workout, find an Indian meal for your goals, and see how your training adds up over time.</p>
    <div className="actions"><Link className="button light" to="/signup">Create an account <ArrowUpRight size={16}/></Link><Link to="/login">Sign in</Link></div>
    <div className="ridge" aria-hidden="true"/></section>
    <div className="landing-links">{[[Dumbbell,'Plan your training','/workouts'],[Leaf,'Explore recipes','/recipes'],[TrendingUp,'Track your progress','/progress'],[Activity,'Open dashboard','/dashboard']].map(([Icon,label,to])=>
      <Link className="sheet" key={to} to={to}><Icon/><strong>{label}</strong><ArrowUpRight size={16}/></Link>)}</div></div>;
}

export function ForgotPassword() {
  const [token] = useState(()=>window.location.hash.slice(1));
  const [message,setMessage]=useState('');
  const [busy,setBusy]=useState(false);
  const navigate=useNavigate();
  async function submit(event) {
    event.preventDefault();
    const data=Object.fromEntries(new FormData(event.currentTarget));
    setBusy(true);
    try {
      if (token) {
        await api('auth/reset',{token,password:data.password});
        navigate('/login',{replace:true,state:{reset:true}});
      } else {
        await api('auth/forgot',{email:data.email});
        setMessage('If this email is registered, check your inbox for a reset link.');
      }
    } catch(error){setMessage(error.message);}
    finally {setBusy(false);}
  }
  return <section className="sheet standalone"><h1>{token?'Reset password':'Forgot password?'}</h1><form onSubmit={submit}>
    {token?<label>New password<input type="password" name="password" minLength={10} maxLength={256} autoComplete="new-password" required/></label>:
      <label>Account email<input type="email" name="email" autoComplete="email" required/></label>}
    <button disabled={busy}>{token?'Save new password':'Email reset link'}</button></form>
    <p role="status">{message}</p><Link className="switch" to="/login">Back to sign in</Link></section>;
}
