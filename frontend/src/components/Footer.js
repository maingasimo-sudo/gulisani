import React from 'react';
import { Link } from 'react-router-dom';
import { useSite } from '../context/SiteContext';

const Footer = () => {
  const { updated, supportEmail } = useSite();
  return (
    <footer className="footer"><div className="wrap">
      <nav aria-label="Help">
        <Link to="/safety">Stay safe</Link><Link to="/terms">Terms</Link><Link to="/privacy">Privacy</Link>
        {supportEmail && <a href={`mailto:${supportEmail}`}>Contact us</a>}
      </nav>
      <p>© {new Date().getFullYear()} Gulisani. Gulisani means “you sell” in Nyanja.</p>
      {updated && <p>Converted prices are estimates. <a href="https://www.exchangerate-api.com" target="_blank" rel="noopener noreferrer">Rates By Exchange Rate API</a></p>}
    </div></footer>
  );
};
export default Footer;
