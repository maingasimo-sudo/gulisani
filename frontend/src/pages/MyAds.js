import React, { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import API, { errorText } from '../services/api';
import { day } from '../helpers';
import Icon from '../components/Icon';
import SoldDialog from '../components/SoldDialog';
import Plans from '../components/Plans';
import { Photo, Price } from '../components/ListingCard';
import { Empty, ErrorNote, Loading } from '../components/Common';

const STATUS = { active: 'Live', sold: 'Sold', pending: 'Waiting for approval', rejected: 'Not approved' };

const MyAds = () => {
  const [params] = useSearchParams();
  const [ads, setAds] = useState(null);
  const [error, setError] = useState('');
  const [bump, setBump] = useState(null);
  const [selling, setSelling] = useState(null);
  const posted = params.get('posted');
  const load = () => API.get('/listings/user/my-listings').then((r) => setAds(r.data.listings)).catch((e) => setError(errorText(e)));
  useEffect(() => { load(); }, []);

  const act = async (fn) => { setError(''); try { await fn(); await load(); } catch (e) { setError(errorText(e)); } };
  const remove = (ad) => window.confirm(`Delete "${ad.title}"? This cannot be undone.`) && act(() => API.delete(`/listings/${ad.id}`));

  if (!ads) return error ? <div className="wrap"><p className="error">{error}</p></div> : <Loading />;
  return (
    <div className="wrap">
      <div className="head"><h1>My ads</h1><Link to="/post" className="btn amber"><Icon name="plus" size={18} />Post an ad</Link></div>
      {posted && <p className="notice">{posted === 'pending' ? 'Thank you. Our team will check your property and it will go live once approved.' : 'Your ad is live.'}</p>}
      <ErrorNote>{error}</ErrorNote>
      {!ads.length ? <Empty title="You have no ads yet" text="Posting is free and takes a couple of minutes." to="/post" action="Post an ad" /> : ads.map((ad) => (
        <article key={ad.id} className="my-ad panel">
          <Link to={`/listing/${ad.id}`} className="my-photo"><Photo src={ad.image_url} /></Link>
          <div>
            <h2><Link to={`/listing/${ad.id}`}>{ad.title}</Link></h2><Price item={ad} />
            <p className="card-meta"><span className={`state ${ad.status}`}>{ad.status === 'sold' && ad.category === 'jobs' ? 'Filled' : STATUS[ad.status] || ad.status}</span><span>{ad.views} {ad.views === 1 ? 'view' : 'views'}</span>{ad.variants && <span>{ad.variants.reduce((n, v) => n + v.qty, 0)} in stock</span>}{ad.bumpExpiry && <span>Featured until {day(ad.bumpExpiry)}</span>}</p>
            {ad.review_note && <p className="error">{ad.review_note} Edit the ad to send it again.</p>}
          </div>
          <div className="actions">
            {ad.status === 'active' && <button className="btn amber" onClick={() => setBump(ad.id)}><Icon name="up" size={18} />Bump</button>}
            {ad.status !== 'suspended' && <Link className="btn plain" to={`/edit/${ad.id}`}>Edit</Link>}
            {ad.status === 'active' && <button className="btn plain" onClick={() => (ad.category === 'jobs' ? act(() => API.patch(`/listings/${ad.id}/status`, { status: 'sold' })) : setSelling(ad))}>{{ jobs: 'Mark as filled', services: 'Mark as done' }[ad.category] || 'Mark as sold'}</button>}
            {ad.status === 'sold' && <button className="btn plain" onClick={() => act(() => API.patch(`/listings/${ad.id}/status`, { status: 'active' }))}>Make live again</button>}
            <button className="btn plain danger" onClick={() => remove(ad)}>Delete</button>
          </div>
        </article>
      ))}
      {selling && <SoldDialog ad={selling} onClose={() => setSelling(null)} onDone={load} />}
      {bump && <Plans feature="bump" listingId={bump} onClose={() => setBump(null)} />}
    </div>
  );
};
export default MyAds;
