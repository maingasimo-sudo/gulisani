import React from 'react';
import { catalog } from '../helpers';

const LocationSelect = ({ value, onChange, provinces, empty, label, ...rest }) => (
  <select aria-label={label} value={value} onChange={(e) => onChange(e.target.value)} {...rest}>
    <option value="">{empty}</option>
    {catalog.provinces.map((p) => (
      <optgroup key={p.name} label={p.name}>
        {provinces && <option value={p.name}>All {p.name.endsWith('Province') || p.name === 'Copperbelt' ? p.name : `${p.name} Province`}</option>}
        {p.towns.map((t) => <option key={t} value={t}>{t}</option>)}
      </optgroup>
    ))}
  </select>
);
export default LocationSelect;
