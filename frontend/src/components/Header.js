import React, { useEffect, useState } from 'react';
import { Link, NavLink, useLocation } from 'react-router-dom';
import API from '../services/api';
import { useAuth } from '../context/AuthContext';
import { useSite, CURRENCIES } from '../context/SiteContext';
import { catalog } from '../helpers';
import Icon from './Icon';
import SearchBar from './SearchBar';

const Header = () => {
  const { user } = useAuth();
  const { currency, chooseCurrency, rates } = useSite();
  const { pathname } = useLocation();
  const [unread, setUnread] = useState(0);

  useEffect(() => {
    if (!user) { setUnread(0); return undefined; }
    const check = () => { if (!document.hidden) API.get('/messages/unread').then((r) => setUnread(Number(r.data.unread))).catch(() => {}); };
    check();
    const timer = setInterval(check, 60000);
    window.addEventListener('messages-read', check);
    return () => { clearInterval(timer); window.removeEventListener('messages-read', check); };
  }, [user, pathname]);

  return (
    <header>
      <div className="bar">
        <div className="wrap bar-row">
          <Link to="/" className="logo"><img src="/logo.svg?v=3" alt="Gulisani" width="197" height="40" /></Link>
          <nav className="bar-nav" aria-label="Your account">
            {Object.keys(rates).length > 0 && (
              <select aria-label="Show prices in" className="currency" value={currency} onChange={(e) => chooseCurrency(e.target.value)}>
                <option value="ZMW">Kwacha</option>
                {Object.keys(rates).map((c) => <option key={c} value={c}>+ {CURRENCIES[c][0]}</option>)}
              </select>
            )}
            <NavLink to="/saved" className="wide-only"><Icon name="heart" />Saved</NavLink>
            <NavLink to="/messages" className="wide-only"><Icon name="chat" />Messages{unread > 0 && <b className="count">{unread}</b>}</NavLink>
            {user ? <NavLink to="/account" className="wide-only"><Icon name="user" />Account</NavLink>
              : <NavLink to="/login"><Icon name="user" />Log in</NavLink>}
            <Link to="/post" className="btn amber wide-only"><Icon name="plus" size={18} />Post an ad</Link>
          </nav>
        </div>
        {pathname !== '/' && pathname !== '/post' && <div className="wrap bar-search"><SearchBar /></div>}
      </div>
      {pathname !== '/' && <nav className="cats" aria-label="Categories"><div className="wrap">
        {catalog.categories.map((c) => <Link key={c.key} to={`/browse?category=${c.key}`}>{c.name}</Link>)}
      </div></nav>}
      <nav className="tabs" aria-label="Main">
        <NavLink to="/" end><Icon name="search" />Browse</NavLink>
        <NavLink to="/saved"><Icon name="heart" />Saved</NavLink>
        <NavLink to="/post" className="tab-post"><span><Icon name="plus" /></span>Post an ad</NavLink>
        <NavLink to="/messages"><Icon name="chat" />Messages{unread > 0 && <b className="count">{unread}</b>}</NavLink>
        <NavLink to="/account"><Icon name="user" />Account</NavLink>
      </nav>
    </header>
  );
};
export default Header;
