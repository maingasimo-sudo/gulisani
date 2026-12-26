import React, { useEffect, useState } from 'react';
import API, { errorText } from '../services/api';
import ListingCard from '../components/ListingCard';
import { Empty, Loading } from '../components/Common';

const Saved = () => {
  const [ads, setAds] = useState(null);
  const [error, setError] = useState('');
  useEffect(() => { API.get('/listings/user/favourites').then((r) => setAds(r.data.listings)).catch((e) => setError(errorText(e))); }, []);
  return (
    <div className="wrap"><h1>Saved ads</h1>
      {error ? <p className="error">{error}</p> : !ads ? <Loading /> : ads.length ? <div className="grid">{ads.map((l) => <ListingCard key={l.id} listing={l} />)}</div>
        : <Empty title="Nothing saved yet" text="Tap Save on any ad to keep it here." to="/browse" action="Browse ads" />}
    </div>
  );
};
export default Saved;
