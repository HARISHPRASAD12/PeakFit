import React, { useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { api } from '../services/api.js';
export default function AccountForm({ register, onLogin }) {

  const location = useLocation();
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  async function submit(e) {
    e.preventDefault();
    const data = Object.fromEntries(new FormData(e.currentTarget));
    setBusy(true); setError('');
    try { onLogin(await api(register ? 'auth/register' : 'auth/login', data)); }
    catch (err) { setError(err.message); }
    finally { setBusy(false); }
  }
  return <div className="welcome"><section className="cover">
    <span className="eyebrow">Fitness journal</span>
    <h1>Your daily<br/>training log.</h1>
    <p>Keep meals, workouts, water and weight together in one private journal.</p>
    <div className="ridge" aria-hidden="true"/>
  </section><form onSubmit={submit} className="sheet account">
    <h2>{register ? 'Create your account' : 'Welcome back'}</h2>
    {register && <label>Name<input name="name" autoComplete="name" required maxLength="120"/></label>}
    <label>Email<input type="email" name="email" autoComplete="email" required maxLength="254"/></label>
    <label>Password<input type="password" name="password" autoComplete={register ? 'new-password' : 'current-password'} minLength={register ? 10 : 1} maxLength="256" required/>{register && <small>Use at least 10 characters.</small>}</label>
    {location.state?.reset && <p role="status">Password updated. Sign in with your new password.</p>}
    {!register && <Link className="recovery-link" to="/forgot-password">Forgot password?</Link>}
    {error && <p role="alert">{error}</p>}
    <button disabled={busy}>{busy ? 'Please wait…' : register ? 'Create account' : 'Sign in'}</button>
    <Link className="switch" to={register ? '/login' : '/signup'}>{register ? 'Already registered? Sign in' : 'New to PeakFit? Create an account'}</Link>
  </form></div>;
}


