import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { usePrice } from '../context/SiteContext';
import { ago } from '../helpers';
import Icon from './Icon';

export const Photo = ({ src, alt = '' }) => {
  const [broken, setBroken] = useState(false);
  return src && !broken ? <img src={src} alt={alt} loading="lazy" onError={() => setBroken(true)} />
    : <span className="no-photo"><Icon name="camera" size={30} />No photo</span>;
};

export const Price = ({ item }) => {
  const p = usePrice()(item);
  return <span className="price">{p.main}{item.price_type === 'negotiable' && <em>or nearest offer</em>}{p.other && <em>{p.other}</em>}</span>;
};

const ListingCard = ({ listing: l, row }) => (
  <Link to={`/listing/${l.id}`} className={`card ${row ? 'row' : ''} ${l.isBumped ? 'featured' : ''}`}>
    <div className="card-photo">
      <Photo src={l.image_url} />
      {l.isBumped && <span className="tag amber">Featured</span>}
      {l.status === 'sold' && <span className="tag dark">Sold</span>}
      {l.imageCount > 1 && <span className="photos"><Icon name="camera" size={14} />{l.imageCount}</span>}
    </div>
    <div className="card-text">
      <h3>{l.title}</h3>
      {row && <p className="card-desc">{l.description}</p>}
      <Price item={l} />
      <p className="card-meta"><span>{l.area ? `${l.area}, ` : ''}{l.location}{l.distance > 0 && ` (${l.distance} km away)`}</span><span>{ago(l.created_at)}</span></p>
    </div>
  </Link>
);
export default ListingCard;
