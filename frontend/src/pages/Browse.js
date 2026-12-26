import React, { useEffect, useState } from 'react';
import { useSearchParams, Link } from 'react-router-dom';
import API, { errorText } from '../services/api';
import { catalog, categoryName } from '../helpers';
import { useSite } from '../context/SiteContext';
import Icon from '../components/Icon';
import ListingCard from '../components/ListingCard';
import LocationSelect from '../components/LocationSelect';
import Advert, { useAdvert } from '../components/Advert';
import Plans from '../components/Plans';
import { Empty, Loading } from '../components/Common';
import { useAuth } from '../context/AuthContext';

const Browse = () => {
  const [params, setParams] = useSearchParams();
  const { user } = useAuth();
  const { earlyAccess } = useSite();
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [open, setOpen] = useState(false);
  const [buying, setBuying] = useState(false);
  const [locating, setLocating] = useState('');
  const query = params.toString();
  const advert = useAdvert('results', query);
  const get = (k) => params.get(k) || '';
  const [prices, setPrices] = useState({ min: get('minPrice'), max: get('maxPrice') });

  useEffect(() => {
    let live = true;
    setError('');
    API.get(`/listings?${query}`).then((r) => { if (live) setData(r.data); }).catch((e) => { if (live) setError(errorText(e)); });
    return () => { live = false; };
  }, [query]);

  const set = (changes) => {
    const next = new URLSearchParams(params);
    next.delete('page');
    Object.entries(changes).forEach(([k, v]) => (v ? next.set(k, v) : next.delete(k)));
    setParams(next);
  };
  const goTo = (page) => { const next = new URLSearchParams(params); next.set('page', page); setParams(next); window.scrollTo(0, 0); };

  const sort = (value) => {
    if (value !== 'nearest') { setLocating(''); return set({ sort: value, near: '' }); }
    if (!navigator.geolocation) { set({ sort: 'nearest', near: 'Lusaka' }); return undefined; }
    setLocating('Finding where you are…');
    navigator.geolocation.getCurrentPosition(
      // Two decimal places is about 1 km: enough to sort towns, without sending an exact position.
      (p) => { setLocating(''); set({ sort: 'nearest', near: `${p.coords.latitude.toFixed(2)},${p.coords.longitude.toFixed(2)}` }); },
      () => { setLocating('We could not find where you are, so choose your town below.'); set({ sort: 'nearest', near: catalog.coords[get('location')] ? get('location') : 'Lusaka' }); },
      { timeout: 10000, maximumAge: 600000 });
    return undefined;
  };

  const category = catalog.categories.find((c) => c.key === get('category'));
  const title = get('search') ? `“${get('search')}”` : get('subcategory') || (category ? category.name : 'All ads');
  useEffect(() => { document.title = `${title} in ${get('location') || 'Zambia'} | Gulisani`; });
  const filters = ['category', 'subcategory', 'location', 'condition', 'minPrice', 'maxPrice', 'photos'].filter((k) => get(k));

  return (
    <div className="wrap browse">
      <aside className={open ? 'filters open' : 'filters'}>
        <div className="head"><h2>Filters</h2><button className="icon-btn narrow-only" onClick={() => setOpen(false)} aria-label="Close filters"><Icon name="close" /></button></div>
        <h3>Category</h3>
        <ul>
          <li><button className={!category ? 'on' : ''} onClick={() => set({ category: '', subcategory: '' })}>All categories</button></li>
          {catalog.categories.map((c) => (
            <li key={c.key}><button className={c === category && !get('subcategory') ? 'on' : ''} onClick={() => set({ category: c.key, subcategory: '', condition: '' })}>{c.name}</button>
              {c === category && <ul>{c.subs.map((s) => <li key={s}><button className={get('subcategory') === s ? 'on' : ''} onClick={() => set({ subcategory: s })}>{s}</button></li>)}</ul>}
            </li>
          ))}
        </ul>
        <h3>Where</h3>
        <LocationSelect value={get('location')} onChange={(v) => set({ location: v })} provinces label="Where" empty="All of Zambia" />
        <h3>{get('category') === 'jobs' ? 'Pay in kwacha' : 'Price in kwacha'}</h3>
        <form className="price-range" onSubmit={(e) => { e.preventDefault(); set({ minPrice: prices.min, maxPrice: prices.max }); }}>
          <input type="number" min="0" inputMode="numeric" placeholder="Lowest" aria-label="Lowest price" value={prices.min} onChange={(e) => setPrices({ ...prices, min: e.target.value })} />
          <input type="number" min="0" inputMode="numeric" placeholder="Highest" aria-label="Highest price" value={prices.max} onChange={(e) => setPrices({ ...prices, max: e.target.value })} />
          <button className="btn plain">Apply</button>
        </form>
        {!['jobs', 'services', 'property'].includes(get('category')) && <><h3>Condition</h3>
        <select aria-label="Condition" value={get('condition')} onChange={(e) => set({ condition: e.target.value })}>
          <option value="">New or used</option><option value="new">Brand new</option><option value="used">Used</option>
        </select></>}
        <label className="check"><input type="checkbox" checked={get('photos') === '1'} onChange={(e) => set({ photos: e.target.checked ? '1' : '' })} />Only ads with photos</label>
        {filters.length > 0 && <button className="btn plain full" onClick={() => { setPrices({ min: '', max: '' }); set(Object.fromEntries(filters.map((k) => [k, '']))); }}>Clear filters</button>}
        <button className="btn blue full narrow-only" onClick={() => setOpen(false)}>Show {data ? data.total : ''} ads</button>
      </aside>

      <section>
        <div className="results-head">
          <div><h1>{title}{get('location') && ` in ${get('location')}`}</h1>{data && <p>{data.total.toLocaleString()} {data.total === 1 ? 'ad' : 'ads'}</p>}</div>
          <div className="tools">
            <button className="btn plain narrow-only" onClick={() => setOpen(true)}><Icon name="filter" size={18} />Filters{filters.length > 0 && ` (${filters.length})`}</button>
            <select aria-label="Sort by" value={get('sort')} onChange={(e) => sort(e.target.value)}>
              <option value="">Most relevant</option><option value="newest">Newest first</option><option value="nearest">Nearest first</option>
              <option value="price_asc">Lowest price</option><option value="price_desc">Highest price</option>
            </select>
          </div>
        </div>
        {get('sort') === 'nearest' && (
          <div className="near"><Icon name="pin" size={18} /><span>Nearest to</span>
            <LocationSelect value={catalog.coords[get('near')] ? get('near') : ''} onChange={(v) => v && set({ near: v })} label="Nearest to" empty="My location" /></div>
        )}
        {locating && <p className="hint">{locating}</p>}
        {data?.earlyHidden > 0 && (
          <div className="early"><p><b>{data.earlyHidden} new {data.earlyHidden === 1 ? 'ad' : 'ads'}</b> posted in the last {earlyAccess.hours} hours. Members see new ads first.</p>
            {user ? <button className="btn blue" onClick={() => setBuying(true)}>Get early access</button> : <Link className="btn blue" to="/login?next=/browse">Log in to see how</Link>}</div>
        )}
        {error ? <p className="error">{error}</p> : !data ? <Loading /> : data.listings.length === 0
          ? <Empty title={`No ads match${get('search') ? ` “${get('search')}”` : ''}`} text="Try fewer words, a wider area or clear the filters." to="/browse" action="See all ads" />
          : <div className="rows">{data.listings.map((l, i) => (
            <React.Fragment key={l.id}><ListingCard listing={l} row />{advert && i === Math.min(3, data.listings.length - 1) && <Advert advert={advert} className="in-rows" />}</React.Fragment>
          ))}</div>}
        {data?.pages > 1 && (
          <nav className="pages" aria-label="Pages">
            <button className="btn plain" disabled={data.page <= 1} onClick={() => goTo(data.page - 1)}>Previous</button>
            <span>Page {data.page} of {data.pages}</span>
            <button className="btn plain" disabled={data.page >= data.pages} onClick={() => goTo(data.page + 1)}>Next</button>
          </nav>
        )}
        {category && !get('search') && <p className="hint">{category.key === 'jobs' ? 'Hiring?' : category.key === 'services' ? 'Offering a service?' : `Selling something in ${categoryName(category.key)}?`} <Link to="/post">Post an ad for free</Link>.</p>}
      </section>
      {buying && <Plans feature="early_access" onClose={() => setBuying(false)} />}
    </div>
  );
};
export default Browse;
