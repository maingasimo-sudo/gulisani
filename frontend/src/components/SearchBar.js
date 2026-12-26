import React, { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import Icon from './Icon';
import LocationSelect from './LocationSelect';

const SearchBar = () => {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const [search, setSearch] = useState('');
  const [location, setLocation] = useState('');
  useEffect(() => { setSearch(params.get('search') || ''); setLocation(params.get('location') || ''); }, [params]);

  const submit = (e) => {
    e.preventDefault();
    const next = new URLSearchParams();
    if (search.trim()) next.set('search', search.trim());
    if (location) next.set('location', location);
    navigate(`/browse?${next}`);
  };
  return (
    <form className="searchbar" role="search" onSubmit={submit}>
      <input type="search" aria-label="What are you looking for?" placeholder="What are you looking for?" value={search} onChange={(e) => setSearch(e.target.value)} />
      <LocationSelect value={location} onChange={setLocation} provinces label="Where" empty="All of Zambia" />
      <button className="btn amber" type="submit"><Icon name="search" size={20} /><span>Search</span></button>
    </form>
  );
};
export default SearchBar;
