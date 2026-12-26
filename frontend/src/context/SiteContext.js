// Site-wide details: exchange rates, prices of paid features, and the currency the buyer chose.
import React, { createContext, useContext, useEffect, useState } from 'react';
import API from '../services/api';

const SiteContext = createContext();

export const CURRENCIES = {
  USD: ['US dollar', '$'], GBP: ['British pound', '£'], EUR: ['Euro', '€'], ZAR: ['South African rand', 'R'],
  CNY: ['Chinese yuan', '¥'], BWP: ['Botswana pula', 'P'], TZS: ['Tanzanian shilling', 'TSh'], MWK: ['Malawian kwacha', 'MK'],
  KES: ['Kenyan shilling', 'KSh'], NGN: ['Nigerian naira', '₦'],
};

const EMPTY = { rates: {}, paymentsEnabled: false, emailEnabled: false, prices: null, earlyAccess: { hours: 0 }, supportEmail: null };

export const SiteProvider = ({ children }) => {
  const [site, setSite] = useState(EMPTY);
  const [currency, setCurrency] = useState(() => localStorage.getItem('currency') || 'ZMW');
  const reload = () => API.get('/config').then((r) => setSite(r.data)).catch(() => {});
  useEffect(() => { reload(); }, []);
  const choose = (c) => { localStorage.setItem('currency', c); setCurrency(c); };
  return <SiteContext.Provider value={{ ...site, currency, chooseCurrency: choose, reload }}>{children}</SiteContext.Provider>;
};

export const useSite = () => useContext(SiteContext);

export const kwacha = (n) => `K${Number(n).toLocaleString('en-GB', { maximumFractionDigits: 2 })}`;

// "K9,800", "Free", "Contact for price", plus a converted amount when the buyer picked another currency
export const usePrice = () => {
  const { rates, currency } = useSite();
  return (item) => {
    if (item.price_type === 'free') return { main: 'Free' };
    if (item.price_type === 'contact') return { main: item.category === 'jobs' ? 'Pay not stated' : 'Contact for price' };
    const rate = rates[currency];
    const converted = rate && item.price * rate;
    return {
      main: kwacha(item.price) + (item.pay_period ? ` ${item.pay_period === 'hour' ? 'an' : 'a'} ${item.pay_period}` : ''),
      other: rate ? `about ${CURRENCIES[currency][1]}${converted.toLocaleString('en-GB', { maximumFractionDigits: converted < 100 ? 2 : 0 })}` : null,
    };
  };
};
