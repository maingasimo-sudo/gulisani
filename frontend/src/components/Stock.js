// Sizes, colours and quantities for clothing: the seller's form and the buyer's choices
import React, { useState } from 'react';
import { catalog } from '../helpers';
import { kwacha } from '../context/SiteContext';

export const EMPTY_STOCK = { sizes: [], colours: [], qty: {} };
const key = (size, colour) => `${size || ''}|${colour || ''}`;
const unique = (list) => [...new Set(list.filter(Boolean))];
const combos = ({ sizes, colours }) => (sizes.length ? sizes : [null]).flatMap((size) => (colours.length ? colours : [null]).map((colour) => ({ size, colour })));
const name = ({ size, colour }) => [size, colour].filter(Boolean).join(', ') || 'Quantity';

export const fromVariants = (rows) => ({
  sizes: unique((rows || []).map((r) => r.size)), colours: unique((rows || []).map((r) => r.colour)),
  // A pair missing from a saved ad was out of stock, not "one left".
  qty: Object.fromEntries(combos({ sizes: unique((rows || []).map((r) => r.size)), colours: unique((rows || []).map((r) => r.colour)) })
    .map((c) => [key(c.size, c.colour), (rows || []).find((r) => r.size === c.size && r.colour === c.colour)?.qty ?? 0])),
});
export const toVariants = (stock) => combos(stock).map((c) => ({ ...c, qty: Number(stock.qty[key(c.size, c.colour)] ?? 1) }));

const Swatch = ({ colour }) => (catalog.colours[colour] ? <i className="swatch" style={{ background: catalog.colours[colour] }} /> : null);

const Chips = ({ label, options, chosen, onToggle, other }) => {
  const [text, setText] = useState('');
  const add = () => { const v = text.trim(); if (v && !chosen.includes(v)) onToggle(v); setText(''); };
  return (
    <div role="group" aria-label={label}>
      <b>{label}</b>
      <div className="chips">
        {unique([...options, ...chosen]).map((o) => <button type="button" key={o} className={chosen.includes(o) ? 'chip on' : 'chip'} aria-pressed={chosen.includes(o)} onClick={() => onToggle(o)}><Swatch colour={o} />{o}</button>)}
      </div>
      <div className="add-other"><input aria-label={other} placeholder={other} maxLength="20" value={text} onChange={(e) => setText(e.target.value)}
        onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); add(); } }} /><button type="button" className="btn plain" onClick={add} disabled={!text.trim()}>Add</button></div>
    </div>
  );
};

export const StockEditor = ({ subcategory, stock, onChange, needColour }) => {
  const sizes = catalog.sizes[subcategory];
  const toggle = (field) => (v) => onChange({ ...stock, [field]: stock[field].includes(v) ? stock[field].filter((x) => x !== v) : [...stock[field], v] });
  const ready = (!sizes || stock.sizes.length > 0) && (!needColour || stock.colours.length > 0);
  const rows = combos(stock);
  const colours = <Chips label={needColour ? 'Colours you have' : 'Colours'} options={Object.keys(catalog.colours)} chosen={stock.colours} onToggle={toggle('colours')} other="Another colour" />;
  return (
    <fieldset className="stock"><legend>{sizes ? 'Sizes, colours and quantity' : 'Colours and quantity'}</legend>
      {sizes && <Chips label="Sizes you have" options={sizes} chosen={stock.sizes} onToggle={toggle('sizes')} other="Another size, e.g. Waist 32" />}
      {needColour ? colours : <details open={stock.colours.length > 0}><summary>Add colours (optional)</summary>{colours}</details>}
      {ready && <div><b>{rows.length > 1 ? 'How many of each?' : 'How many do you have?'}</b>{rows.length > 1 && <small>Put 0 if you do not have that one.</small>}
        <div className="stock-rows">{rows.map((c) => { const k = key(c.size, c.colour); return (
          <label key={k}><span><Swatch colour={c.colour} />{name(c)}</span><input type="number" min="0" max="9999" step="1" required inputMode="numeric" value={stock.qty[k] ?? 1} onChange={(e) => onChange({ ...stock, qty: { ...stock.qty, [k]: e.target.value } })} /></label>); })}</div></div>}
    </fieldset>
  );
};

// What the buyer has picked so far, and whether it is complete
export const useChoice = (listing) => {
  // A single item with nothing to choose needs no picker.
  const all = listing.variants || [];
  const rows = all.length === 1 && all[0].qty === 1 && !all[0].size ? [] : all;
  const sizes = unique(rows.map((r) => r.size));
  const colours = unique(rows.map((r) => r.colour));
  const [choice, setChoice] = useState({ size: sizes.length === 1 ? sizes[0] : null, colour: colours.length === 1 ? colours[0] : null, qty: 1 });
  const match = rows.find((r) => r.size === choice.size && r.colour === choice.colour);
  const missing = !rows.length ? null : sizes.length && !choice.size ? 'Please choose a size' : colours.length && !choice.colour ? 'Please choose a colour' : !match ? 'That size and colour are not available together' : null;
  const priced = ['fixed', 'negotiable'].includes(listing.price_type);
  const line = !rows.length || missing ? '' : `I would like ${choice.qty}${choice.size ? ` in size ${choice.size}` : ''}${choice.colour ? `${choice.size ? ',' : ' in'} ${choice.colour}` : ''}${priced ? ` (${kwacha(listing.price * choice.qty)} in total)` : ''}.`;
  return { rows, sizes, colours, choice, setChoice, match, missing, line, total: priced && match ? kwacha(listing.price * choice.qty) : null };
};

export const ChoicePicker = ({ state }) => {
  const { rows, sizes, colours, choice, setChoice, match, total } = state;
  const inStock = (size, colour) => rows.some((r) => (!size || r.size === size) && (!colour || r.colour === colour));
  const pick = (field, other) => (v) => {
    const next = { ...choice, [field]: v, qty: 1 };
    if (next[other] && !rows.some((r) => r[field] === v && r[other] === next[other])) next[other] = null;
    setChoice(next);
  };
  const row = (label, options, field, other, clash) => options.length > 0 && (
    <div role="group" aria-label={label}><b>{label}{choice[field] && <span>: {choice[field]}</span>}</b>
      <div className="chips">{options.map((o) => <button type="button" key={o} className={`chip${choice[field] === o ? ' on' : ''}${clash(o) ? ' off' : ''}`} aria-pressed={choice[field] === o} onClick={() => pick(field, other)(o)}>{field === 'colour' && <Swatch colour={o} />}{o}</button>)}</div></div>
  );
  return (
    <div className="stock">
      {row('Size', sizes, 'size', 'colour', (o) => choice.colour && !inStock(o, choice.colour))}
      {row('Colour', colours, 'colour', 'size', (o) => choice.size && !inStock(choice.size, o))}
      {match && <div className="qty"><b>Quantity</b>
        <div><button type="button" className="btn plain" aria-label="One less" disabled={choice.qty <= 1} onClick={() => setChoice({ ...choice, qty: choice.qty - 1 })}>−</button>
          <output aria-live="polite">{choice.qty}</output>
          <button type="button" className="btn plain" aria-label="One more" disabled={choice.qty >= match.qty} onClick={() => setChoice({ ...choice, qty: choice.qty + 1 })}>+</button></div>
        <span>{match.qty} available</span></div>}
      {total && <p className="total">Total <b>{total}</b></p>}
    </div>
  );
};

export const stockSummary = (rows) => ({ sizes: unique(rows.map((r) => r.size)).join(', '), colours: unique(rows.map((r) => r.colour)).join(', '), total: rows.reduce((n, r) => n + r.qty, 0) });
