import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import API, { errorText } from '../services/api';
import { catalog } from '../helpers';
import Icon from '../components/Icon';
import SearchBar from '../components/SearchBar';
import ListingCard from '../components/ListingCard';
import { Empty, Loading } from '../components/Common';

const Home = () => {
  const [listings, setListings] = useState(null);
  const [error, setError] = useState('');
  useEffect(() => { API.get('/listings').then((r) => setListings(r.data.listings)).catch((e) => setError(errorText(e))); }, []);
  return (
    <>
      <section className="hero"><div className="wrap">
        <h1>Buy and sell anything, anywhere in Zambia</h1>
        <SearchBar />
      </div></section>
      <div className="wrap">
        <nav className="cat-grid" aria-label="Browse by category">
          {catalog.categories.map((c) => <Link key={c.key} to={`/browse?category=${c.key}`}><Icon name={c.icon} size={30} />{c.name}</Link>)}
        </nav>
        <div className="head"><h2>Latest ads</h2><Link to="/browse">See all ads</Link></div>
        {error ? <p className="error">{error}</p> : !listings ? <Loading />
          : listings.length ? <div className="grid">{listings.map((l) => <ListingCard key={l.id} listing={l} />)}</div>
            : <Empty title="No ads yet" text="Be the first to sell something." to="/post" action="Post an ad" />}
        <section className="sell">
          <div><h2>Got something you no longer need?</h2><p>Posting an ad is free. Add photos, set your price in kwacha and chat with buyers here.</p></div>
          <Link to="/post" className="btn amber">Post an ad</Link>
        </section>
      </div>
    </>
  );
};
export default Home;
