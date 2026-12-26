// The window where someone buys a bump, seller contacts, or early access
import React, { useEffect, useRef, useState } from 'react';
import API, { errorText } from '../services/api';
import { useSite, kwacha } from '../context/SiteContext';
import Icon from './Icon';

const COPY = {
  bump: ['Bump this ad', 'Your ad moves to the top of its searches and carries a Featured label until the time runs out.'],
  contact_reveal: ['See seller contacts', 'See the phone number and email of every seller, on every ad. Messaging sellers on Gulisani is always free.'],
  early_access: ['Get early access', 'See new ads before everyone else.'],
};
const NAMES = { weekly: '1 week', biweekly: '2 weeks', monthly: '30 days' };

const Plans = ({ feature, listingId, onClose }) => {
  const { prices, paymentsEnabled } = useSite();
  const [plan, setPlan] = useState('weekly');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const ref = useRef();
  useEffect(() => { ref.current.showModal(); }, []);

  const pay = async () => {
    setBusy(true); setError('');
    try {
      const { data } = await API.post('/payments/checkout', { feature, plan, listingId });
      window.location.href = data.link;
    } catch (err) { setError(errorText(err)); setBusy(false); }
  };
  return (
    <dialog ref={ref} onClose={onClose} className="dialog">
      <button className="icon-btn dialog-x" onClick={onClose} aria-label="Close"><Icon name="close" /></button>
      <h2>{COPY[feature][0]}</h2>
      <p>{COPY[feature][1]}</p>
      <div className="plans">
        {prices && Object.entries(prices[feature]).map(([k, price]) => (
          <label key={k} className={plan === k ? 'on' : ''}>
            <input type="radio" name="plan" checked={plan === k} onChange={() => setPlan(k)} />{NAMES[k]}<b>{kwacha(price)}</b>
          </label>
        ))}
      </div>
      {error && <p className="error" role="alert">{error}</p>}
      {paymentsEnabled
        ? <><button className="btn blue full" onClick={pay} disabled={busy}>{busy ? 'Opening payment…' : `Pay ${kwacha(prices[feature][plan])}`}</button>
          <p className="hint">Pay by mobile money or card. It does not renew by itself.</p></>
        : <p className="notice">Payments are coming soon.</p>}
    </dialog>
  );
};
export default Plans;
