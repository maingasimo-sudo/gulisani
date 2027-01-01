// Star ratings: the small score beside a name, and the one-tap form after a sale
import React, { useEffect, useRef, useState } from 'react';
import API, { errorText } from '../services/api';
import { catalog } from '../helpers';
import { ErrorNote } from './Common';

const WORDS = ['', 'Bad', 'Poor', 'Okay', 'Good', 'Excellent'];

export const Score = ({ rating }) => (rating
  ? <span className="score" role="img" aria-label={`Rated ${rating.stars} out of 5 by ${rating.count} ${rating.count === 1 ? 'person' : 'people'}`}><i>★</i>{rating.stars.toFixed(1)} <small>({rating.count})</small></span>
  : <span className="score new">No ratings yet</span>);

export const RateBox = ({ sale, name, rating, onDone }) => { // rating: who is being rated, "seller" or "buyer"
  const [stars, setStars] = useState(0);
  const [tags, setTags] = useState([]);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const button = useRef();
  useEffect(() => { button.current?.scrollIntoView({ block: 'nearest' }); }, [stars]);
  const send = async () => {
    setBusy(true); setError('');
    try { await API.post(`/sales/${sale.id}/rate`, { stars, tags: stars >= 4 ? tags : [] }); await onDone(); } catch (e) { setError(errorText(e)); }
    setBusy(false);
  };
  return (
    <div className="rate">
      <b>How was {name}?</b>
      <div className="stars" role="group" aria-label="Stars">{[1, 2, 3, 4, 5].map((n) => (
        <button type="button" key={n} className={n <= stars ? 'on' : ''} aria-label={`${n} out of 5, ${WORDS[n]}`} aria-pressed={n === stars} onClick={() => setStars(n)}>★</button>))}
        <span>{WORDS[stars]}</span></div>
      {stars >= 4 && <><small>What went well? Tap any that fit.</small><div className="chips">{catalog.ratings[rating].map((t) => (
        <button type="button" key={t} className={tags.includes(t) ? 'chip on' : 'chip'} aria-pressed={tags.includes(t)} onClick={() => setTags(tags.includes(t) ? tags.filter((x) => x !== t) : [...tags, t])}>{t}</button>))}</div></>}
      <ErrorNote>{error}</ErrorNote>
      {stars > 0 && <button ref={button} type="button" className="btn blue" disabled={busy} onClick={send}>Send rating</button>}
    </div>
  );
};
