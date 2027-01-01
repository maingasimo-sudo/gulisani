import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import API, { errorText } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { useSite, CURRENCIES } from '../context/SiteContext';
import { Score } from '../components/Rating';
import Icon from '../components/Icon';
import { ErrorNote, Field, Loading } from '../components/Common';

const Account = () => {
  const { user, loginUser, logoutUser } = useAuth();
  const { rates, currency, chooseCurrency } = useSite();
  const navigate = useNavigate();
  const [form, setForm] = useState(null);
  const [note, setNote] = useState('');
  const [rating, setRating] = useState(null);
  const [error, setError] = useState('');
  const [closing, setClosing] = useState(false);
  const [password, setPassword] = useState('');

  useEffect(() => {
    API.get('/users/profile/me').then(({ data: { user: u } }) => {
      setRating(u.rating);
      setForm({ username: u.username, phoneNumber: u.phoneNumber || '' });
      loginUser({ id: u.id, username: u.username, email: u.email, isAdmin: u.isAdmin });
    }).catch((e) => setError(errorText(e)));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  if (!form) return error ? <div className="wrap"><p className="error">{error}</p></div> : <Loading />;

  const save = async (e) => {
    e.preventDefault(); setNote(''); setError('');
    try { await API.put('/users/profile/update', form); loginUser({ ...user, username: form.username }); setNote('Changes saved'); } catch (err) { setError(errorText(err)); }
  };
  const close = async (e) => {
    e.preventDefault(); setError('');
    try { await API.post('/users/profile/delete', { password }); logoutUser(); navigate('/'); } catch (err) { setError(errorText(err)); }
  };
  return (
    <div className="wrap narrow">
      <h1>Your account</h1>
      <p className="my-score">Your rating: <Score rating={rating} /> <Link to={`/seller/${user.id}`}>See your public page</Link></p>
      <nav className="menu panel" aria-label="Account">
        {user.isAdmin && <Link to="/admin"><Icon name="shield" />Admin<Icon name="right" size={18} /></Link>}
        <Link to="/my-ads"><Icon name="list" />My ads<Icon name="right" size={18} /></Link>
        <Link to="/saved"><Icon name="heart" />Saved ads<Icon name="right" size={18} /></Link>
        <Link to="/messages"><Icon name="chat" />Messages<Icon name="right" size={18} /></Link>
      </nav>
      <form className="panel form" onSubmit={save}>
        <h2>Your details</h2>
        <Field label="Name buyers see"><input required minLength="2" maxLength="50" value={form.username} onChange={(e) => setForm({ ...form, username: e.target.value })} /></Field>
        <Field label="Phone number" hint="Only buyers with contact access can see this."><input type="tel" value={form.phoneNumber} onChange={(e) => setForm({ ...form, phoneNumber: e.target.value })} placeholder="e.g. 0977 123 456" /></Field>
        <Field label="Email"><input value={user.email} disabled /></Field>
        {Object.keys(rates).length > 0 && <Field label="Also show prices in"><select value={currency} onChange={(e) => chooseCurrency(e.target.value)}>
          <option value="ZMW">Kwacha only</option>{Object.keys(rates).map((c) => <option key={c} value={c}>{CURRENCIES[c][0]}</option>)}</select></Field>}
        {note && <p className="notice" role="status">{note}</p>}
        {!closing && <ErrorNote>{error}</ErrorNote>}
        <button className="btn blue">Save changes</button>
      </form>
      <button className="btn plain full" onClick={() => { logoutUser(); navigate('/'); }}>Log out</button>
      {closing ? (
        <form className="panel form" onSubmit={close}><h2>Close your account</h2><p>Your ads, photos and documents are deleted and your details are removed. This cannot be undone.</p>
          <Field label="Your password"><input type="password" required autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} /></Field>
          <ErrorNote>{error}</ErrorNote>
          <button className="btn plain danger">Close my account</button> <button type="button" className="btn plain" onClick={() => setClosing(false)}>Keep my account</button></form>
      ) : <button className="link" onClick={() => { setError(''); setClosing(true); }}>Close my account</button>}
    </div>
  );
};
export default Account;
