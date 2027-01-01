// The seller's "Mark as sold" window, used in the chat and on the My ads page
import React, { useEffect, useRef, useState } from 'react';
import API, { errorText } from '../services/api';
import Icon from './Icon';
import { ErrorNote, Field } from './Common';

// ad: { id, title, category, variants }. buyer: { conversationId, name } when opened from a chat.
const SoldDialog = ({ ad, buyer, onClose, onDone }) => {
  const ref = useRef();
  const rows = ad.variants || [];
  const [row, setRow] = useState(rows.length === 1 ? 0 : '');
  const [qty, setQty] = useState(1);
  const [people, setPeople] = useState(null);
  const [who, setWho] = useState(buyer ? String(buyer.conversationId) : '');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => { ref.current.showModal(); }, []);
  useEffect(() => {
    if (buyer) return;
    API.get('/messages').then((r) => {
      const mine = r.data.conversations.filter((c) => c.selling && c.listing_id === ad.id);
      setPeople(mine);
      if (!mine.length) setWho('other');
    }).catch((e) => setError(errorText(e)));
  }, [ad.id, buyer]);

  const picked = rows[row];
  const submit = async (e) => {
    e.preventDefault(); setBusy(true); setError('');
    try {
      const { data } = await API.post('/sales', { listingId: ad.id, conversationId: who === 'other' ? null : Number(who), size: picked?.size, colour: picked?.colour, qty });
      await onDone(data); onClose();
    } catch (err) { setError(errorText(err)); setBusy(false); }
  };
  const service = ad.category === 'services';
  return (
    <dialog ref={ref} onClose={onClose} className="dialog">
      <button type="button" className="icon-btn dialog-x" onClick={onClose} aria-label="Close"><Icon name="close" /></button>
      <h2>{service ? 'Mark as done' : 'Mark as sold'}</h2>
      <form className="form" onSubmit={submit}>
        <p>{ad.title}{buyer && <>, {service ? 'for' : 'to'} <b>{buyer.name}</b></>}</p>
        {!buyer && people?.length > 0 && <Field label="Who bought it?"><select required value={who} onChange={(e) => setWho(e.target.value)}><option value="" disabled>Choose a buyer</option>
          {people.map((c) => <option key={c.id} value={c.id}>{c.otherName}</option>)}<option value="other">Someone not on Gulisani</option></select></Field>}
        {rows.length > 1 && <Field label="Which one?"><select required value={row} onChange={(e) => { setRow(Number(e.target.value)); setQty(1); }}><option value="" disabled>Choose one</option>
          {rows.map((r, i) => <option key={`${r.size}${r.colour}`} value={i}>{[r.size, r.colour].filter(Boolean).join(', ') || 'Any colour'} ({r.qty} left)</option>)}</select></Field>}
        {picked?.qty > 1 && <Field label="How many?" hint={`You have ${picked.qty}.`}><input type="number" min="1" max={picked.qty} step="1" required inputMode="numeric" value={qty} onChange={(e) => setQty(e.target.value === '' ? '' : Number(e.target.value))} /></Field>}
        <p className="hint">{service ? 'Your ad stays live.' : rows.length ? 'We take these off your stock. The ad stays live until you have none left.' : 'The ad comes off the site. You can make it live again in My ads.'}{who && who !== 'other' && ' You can then rate each other.'}</p>
        <ErrorNote>{error}</ErrorNote>
        <button className="btn blue full" disabled={busy}>{service ? 'Mark as done' : 'Mark as sold'}</button>
      </form>
    </dialog>
  );
};
export default SoldDialog;
