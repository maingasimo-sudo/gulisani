// Contact details live in src/catalog.json under "contact".
// Change "name" there to "Gulisani Limited" once the company is incorporated (not before: Companies Act 2017, s. 364).
import React from 'react';
import { catalog } from '../helpers';

const ContactDetails = () => {
  const c = catalog.contact;
  return (
    <address>
      <b>{c.name}</b><br />{c.street}<br />{c.area}, {c.city}, {c.country}<br />
      <a href={`mailto:${c.email}`}>{c.email}</a><br /><a href={`tel:${c.phone}`}>{c.phoneText}</a>
    </address>
  );
};
export default ContactDetails;
