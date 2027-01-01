// Details that suit the item: brand and storage for a phone, seats for a sofa, and so on. The lists are in catalog.json.
import React from 'react';
import { catalog } from '../helpers';
import { Field } from './Common';

export const SpecFields = ({ subcategory, specs, onChange }) => {
  const fields = catalog.specs[subcategory];
  if (!fields) return null;
  const set = (key, value) => onChange({ ...specs, [key]: value });
  const single = fields.filter((f) => !f.many);
  return (
    <fieldset className="stock"><legend>About the item</legend><small>{fields.some((f) => f.required) ? 'Only “Does it work?” is needed. ' : 'All optional. '}The more you fill in, the fewer questions you get.</small>
      <div className="two">{single.map((f) => (
        <Field key={f.key} label={f.label}>{f.options
          ? <select required={f.required} value={specs[f.key] || ''} onChange={(e) => set(f.key, e.target.value)}><option value="" disabled={f.required}>{f.required ? 'Choose one' : 'Not given'}</option>{f.options.map((o) => <option key={o}>{o}</option>)}</select>
          : <input maxLength="60" placeholder={f.placeholder} value={specs[f.key] || ''} onChange={(e) => set(f.key, e.target.value)} />}</Field>))}</div>
      {fields.filter((f) => f.many).map((f) => { const on = specs[f.key] || []; return (
        <div key={f.key} role="group" aria-label={f.label}><b>{f.label}</b><div className="chips">{f.options.map((o) => (
          <button type="button" key={o} className={on.includes(o) ? 'chip on' : 'chip'} aria-pressed={on.includes(o)} onClick={() => set(f.key, on.includes(o) ? on.filter((x) => x !== o) : [...on, o])}>{o}</button>))}</div></div>); })}
    </fieldset>
  );
};

export const SpecList = ({ subcategory, specs }) => (catalog.specs[subcategory] || []).filter((f) => specs?.[f.key]).map((f) => (
  <React.Fragment key={f.key}><dt>{f.label === 'Does it work?' ? 'Working order' : f.label === 'What is it?' ? 'Item' : f.label}</dt><dd>{[].concat(specs[f.key]).join(', ')}</dd></React.Fragment>));
