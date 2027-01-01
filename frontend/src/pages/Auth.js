import React, { useState } from 'react';
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router-dom';
import API, { errorText } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { useSite } from '../context/SiteContext';
import { ErrorNote, Field } from '../components/Common';

const useNext = () => {
  const [params] = useSearchParams();
  const next = params.get('next') || '/';
  return /^\/(?![/\\])/.test(next) ? next : '/'; // only ever stay on this site
};

const useSubmit = (action) => {
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const submit = async (e) => {
    e.preventDefault(); setError(''); setBusy(true);
    try { await action(Object.fromEntries(new FormData(e.target))); } catch (err) { setError(errorText(err)); }
    setBusy(false);
  };
  return { error, busy, submit };
};

export const Login = () => {
  const { user, loginUser } = useAuth();
  const { emailEnabled } = useSite();
  const next = useNext();
  const { error, busy, submit } = useSubmit(async (f) => { const { data } = await API.post('/auth/login', f); loginUser(data.user, data.token); });
  if (user) return <Navigate to={next} replace />;
  return (
    <div className="wrap tiny"><form className="panel form" onSubmit={submit}>
      <h1>Log in</h1>
      <Field label="Email"><input type="email" name="email" required autoComplete="email" /></Field>
      <Field label="Password"><input type="password" name="password" required autoComplete="current-password" /></Field>
      <ErrorNote>{error}</ErrorNote>
      <button className="btn blue full" disabled={busy}>Log in</button>
      {emailEnabled && <p><Link to="/forgot-password">Forgot your password?</Link></p>}
      <p>New here? <Link to={`/signup?next=${encodeURIComponent(next)}`}>Create an account</Link></p>
    </form></div>
  );
};

export const Signup = () => {
  const { user, loginUser } = useAuth();
  const next = useNext();
  const { error, busy, submit } = useSubmit(async (f) => { const { data } = await API.post('/auth/signup', f); loginUser(data.user, data.token); });
  if (user) return <Navigate to={next} replace />;
  return (
    <div className="wrap tiny"><form className="panel form" onSubmit={submit}>
      <h1>Create an account</h1>
      <Field label="Name buyers see"><input name="username" required minLength="2" maxLength="50" autoComplete="nickname" /></Field>
      <Field label="Email"><input type="email" name="email" required autoComplete="email" /></Field>
      <Field label="Phone number (optional)" hint="Hidden unless a buyer has contact access."><input type="tel" name="phoneNumber" autoComplete="tel" placeholder="e.g. 0977 123 456" /></Field>
      <Field label="Password" hint="At least 8 characters."><input type="password" name="password" required minLength="8" maxLength="72" autoComplete="new-password" /></Field>
      <ErrorNote>{error}</ErrorNote>
      <button className="btn blue full" disabled={busy}>Create account</button>
      <p className="hint">By creating an account you agree to the <Link to="/terms">terms</Link> and <Link to="/privacy">privacy notice</Link>.</p>
      <p>Already have an account? <Link to={`/login?next=${encodeURIComponent(next)}`}>Log in</Link></p>
    </form></div>
  );
};

export const Forgot = () => {
  const [sentTo, setSentTo] = useState('');
  const { supportEmail } = useSite();
  const { error, busy, submit } = useSubmit(async (f) => { await API.post('/auth/forgot', f); setSentTo(f.email); });
  return (
    <div className="wrap tiny"><form className="panel form" onSubmit={submit}><h1>Reset your password</h1>
      {sentTo ? <>
        <p className="notice">If <b>{sentTo}</b> has a Gulisani account, a reset link is on its way.</p>
        <div className="prose"><h2>Nothing after a few minutes?</h2>
          <ul><li>Look in your spam or junk folder for an email from support@gulisani.com.</li><li>Check the address above for spelling mistakes.</li><li>You may have signed up with a different email. Try that one.</li></ul>
          {supportEmail && <p>Still stuck? Email <a href={`mailto:${supportEmail}`}>{supportEmail}</a> and we will help.</p>}</div>
        <button type="button" className="btn plain full" onClick={() => setSentTo('')}>Try again</button>
      </> : <><Field label="Email" hint="The one you signed up with."><input type="email" name="email" required autoComplete="email" /></Field><ErrorNote>{error}</ErrorNote><button className="btn blue full" disabled={busy}>Send reset link</button></>}
    </form></div>
  );
};

export const Reset = () => {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const { error, busy, submit } = useSubmit(async (f) => { await API.post('/auth/reset', { ...f, token: params.get('token') }); navigate('/login'); });
  return (
    <div className="wrap tiny"><form className="panel form" onSubmit={submit}><h1>Choose a new password</h1>
      <Field label="New password" hint="At least 8 characters."><input type="password" name="password" required minLength="8" maxLength="72" autoComplete="new-password" /></Field>
      <ErrorNote>{error}</ErrorNote>{error.includes('expired') && <p><Link to="/forgot-password">Send me a new link</Link></p>}<button className="btn blue full" disabled={busy}>Save password</button></form></div>
  );
};
