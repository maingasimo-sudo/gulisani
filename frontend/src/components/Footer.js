import React from 'react';
import { Link } from 'react-router-dom';
import { useSite } from '../context/SiteContext';
import ContactDetails from './ContactDetails';

const Footer = () => {
  const { updated } = useSite();
  return (
    <footer className="footer"><div className="wrap">
      <nav aria-label="Help">
        <Link to="/safety">Stay safe</Link><Link to="/terms">Terms</Link><Link to="/privacy">Privacy</Link>
        <Link to="/contact">Contact us</Link>
      </nav>
      <ContactDetails />
      <p>© {new Date().getFullYear()} Gulisani. Gulisani means “you sell” in Nyanja.</p>
      {updated && <p>Converted prices are estimates. <a href="https://www.exchangerate-api.com" target="_blank" rel="noopener noreferrer">Rates By Exchange Rate API</a></p>}
    </div></footer>
  );
};
export default Footer;
