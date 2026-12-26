import React, { useEffect, useState } from 'react';
import API from '../services/api';

// One paid advert, or nothing at all when none is running
export const useAdvert = (placement, key) => {
  const [advert, setAdvert] = useState(null);
  useEffect(() => {
    let live = true;
    API.get('/adverts', { params: { placement } }).then((r) => { if (live) setAdvert(r.data.advert); }).catch(() => {});
    return () => { live = false; };
  }, [placement, key]);
  return advert;
};

const Advert = ({ advert, className = '' }) => (
  <a className={`advert ${className}`} href={`/api/adverts/${advert.id}/go`} target="_blank" rel="noopener noreferrer sponsored">
    <img src={`/api/adverts/${advert.id}/image`} alt="" />
    <span className="advert-text"><small>Advert from {advert.advertiser}</small><b>{advert.headline}</b></span>
  </a>
);
export default Advert;
