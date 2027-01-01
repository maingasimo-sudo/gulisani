import React, { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import API, { errorText } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { ago, categoryName, month } from '../helpers';
import Icon from '../components/Icon';
import Plans from '../components/Plans';
import { Score } from '../components/Rating';
import { SpecList } from '../components/Specs';
import { ChoicePicker, stockSummary, useChoice } from '../components/Stock';
import Advert, { useAdvert } from '../components/Advert';
import ListingCard, { Photo, Price } from '../components/ListingCard';
import { Empty, ErrorNote, Loading } from '../components/Common';

const REASONS = ['It looks like a scam', 'The item is illegal or banned', 'Wrong category or duplicate', 'The details are false', 'It is offensive', 'Something else'];

// The last picture is the paid advert, when one is running.
const Gallery = ({ listing }) => {
  const [at, setAt] = useState(0);
  const advert = useAdvert('photos', listing.id);
  const slides = listing.images.length ? listing.images : [null];
  const total = slides.length + (advert ? 1 : 0);
  const showAdvert = at >= slides.length;
  const go = (d) => setAt((at + d + total) % total);
  return (
    <div className="gallery" onKeyDown={(e) => { if (e.key === 'ArrowLeft') go(-1); if (e.key === 'ArrowRight') go(1); }}>
      <div className="stage">
        {showAdvert ? <Advert advert={advert} className="in-stage" /> : <Photo key={at} src={slides[at]} alt={`${listing.title}, photo ${at + 1}`} />}
        {total > 1 && <>
          <button className="arrow prev" onClick={() => go(-1)} aria-label="Previous photo"><Icon name="left" /></button>
          <button className="arrow next" onClick={() => go(1)} aria-label="Next photo"><Icon name="right" /></button>
          <span className="photos">{showAdvert ? 'Advert' : `${at + 1} of ${slides.length}`}</span></>}
      </div>
      {slides.length > 1 && <div className="thumbs">{slides.map((s, i) => (
        <button key={s} className={i === at ? 'on' : ''} onClick={() => setAt(i)} aria-label={`Photo ${i + 1}`}><img src={s} alt="" loading="lazy" /></button>))}</div>}
    </div>
  );
};

const Contact = ({ l }) => {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [body, setBody] = useState(l.category === 'jobs' ? 'Hello, is this job still open?' : 'Hello, is this still available?');
  const [contact, setContact] = useState(null);
  const [buying, setBuying] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const next = `/login?next=/listing/${l.id}`;
  const picked = useChoice(l);
  useEffect(() => { setError(''); }, [picked.choice]);

  const send = async (e) => {
    e.preventDefault();
    if (!user) return navigate(next);
    if (picked.missing) return setError(picked.missing);
    setBusy(true); setError('');
    try {
      const { data } = await API.post(`/messages/listing/${l.id}`, { body: [picked.line, body].filter(Boolean).join('\n') });
      return navigate(`/messages/${data.conversationId}`);
    } catch (err) { setError(errorText(err)); setBusy(false); return undefined; }
  };
  const reveal = async () => {
    if (!user) return navigate(next);
    setError('');
    try { setContact((await API.get(`/contacts/listing/${l.id}/seller-contact`)).data.sellerContact); } catch (err) {
      if (err.response?.data?.requiresPurchase) setBuying(true); else setError(errorText(err));
    }
    return undefined;
  };
  const digits = contact?.phone?.replace(/\D/g, '').replace(/^0/, '260');
  return (
    <div className="panel">
      {picked.rows.length > 0 && <><h2>Choose what you want</h2><ChoicePicker state={picked} /></>}
      <h2>Message {l.sellerName}</h2>
      {picked.line && <p className="notice">{picked.line}</p>}
      <form onSubmit={send}>
        <textarea aria-label="Your message" rows="3" maxLength="2000" value={body} onChange={(e) => setBody(e.target.value)} required />
        <button className="btn blue full" disabled={busy}><Icon name="chat" size={20} />Send message</button>
      </form>
      <ErrorNote>{error}</ErrorNote>
      <p className="hint">Messaging is free.</p>
      {contact ? (
        <div className="contact">
          {contact.phone ? <><a className="btn plain full" href={`tel:+${digits}`}><Icon name="phone" size={20} />{contact.phone}</a>
            <a className="btn plain full" href={`https://wa.me/${digits}`} target="_blank" rel="noopener noreferrer">Open WhatsApp</a></> : <p>This seller has not added a phone number.</p>}
          <a className="btn plain full" href={`mailto:${contact.email}`}>{contact.email}</a>
        </div>
      ) : <button className="btn plain full" onClick={reveal}><Icon name="phone" size={20} />{l.sellerHasPhone ? 'See phone number and email' : 'See email address'}</button>}
      {buying && <Plans feature="contact_reveal" onClose={() => setBuying(false)} />}
    </div>
  );
};

const Report = ({ id }) => {
  const { user } = useAuth();
  const [state, setState] = useState('closed');
  const [error, setError] = useState('');
  const submit = async (e) => {
    e.preventDefault();
    const f = new FormData(e.target);
    try { await API.post(`/listings/${id}/report`, { reason: f.get('reason'), details: f.get('details') }); setState('sent'); } catch (err) { setError(errorText(err)); }
  };
  if (state === 'sent') return <p className="notice">Thank you. Our team will look at this ad.</p>;
  if (state === 'closed') return user ? <button className="link" onClick={() => setState('open')}><Icon name="flag" size={18} />Report this ad</button>
    : <Link className="link" to={`/login?next=/listing/${id}`}><Icon name="flag" size={18} />Report this ad</Link>;
  return (
    <form className="panel" onSubmit={submit}>
      <h2>Report this ad</h2>
      <select name="reason" aria-label="Reason" required defaultValue=""><option value="" disabled>Choose a reason</option>{REASONS.map((r) => <option key={r}>{r}</option>)}</select>
      <textarea name="details" aria-label="More detail" rows="3" placeholder="Anything else we should know?" maxLength="1000" />
      <ErrorNote>{error}</ErrorNote>
      <button className="btn blue">Send report</button> <button type="button" className="btn plain" onClick={() => setState('closed')}>Cancel</button>
    </form>
  );
};

const ListingDetail = () => {
  const { id } = useParams();
  const { user } = useAuth();
  const navigate = useNavigate();
  const [l, setListing] = useState(null);
  const [similar, setSimilar] = useState([]);
  const [error, setError] = useState('');
  const [shared, setShared] = useState(false);

  useEffect(() => {
    let live = true;
    setListing(null); setError(''); setSimilar([]);
    API.get(`/listings/${id}`).then((r) => {
      if (!live) return;
      setListing(r.data.listing);
      document.title = `${r.data.listing.title} | Gulisani`;
      API.get('/listings', { params: { category: r.data.listing.category } })
        .then((s) => { if (live) setSimilar(s.data.listings.filter((x) => x.id !== r.data.listing.id).slice(0, 4)); }).catch(() => {});
    }).catch((e) => { if (live) setError(e.response?.status === 404 ? 'gone' : errorText(e)); });
    return () => { live = false; };
  }, [id]);

  if (error === 'gone') return <Empty title="This ad is no longer here" text="It may have been sold or taken down." to="/browse" action="See other ads" />;
  if (error) return <div className="wrap"><p className="error">{error}</p></div>;
  if (!l) return <Loading />;

  const save = async () => {
    if (!user) return navigate(`/login?next=/listing/${id}`);
    const { data } = await API[l.isFavourite ? 'delete' : 'put'](`/listings/${id}/favourite`);
    return setListing({ ...l, isFavourite: data.isFavourite });
  };
  const share = async () => {
    try {
      if (navigator.share) await navigator.share({ title: l.title, url: window.location.href });
      else { await navigator.clipboard.writeText(window.location.href); setShared(true); }
    } catch { /* closed the share sheet */ }
  };
  const mine = user?.id === l.seller_id;
  return (
    <div className="wrap detail">
      <nav className="crumbs" aria-label="Where you are"><Link to={`/browse?category=${l.category}`}>{categoryName(l.category)}</Link>
        {l.subcategory && <> / <Link to={`/browse?category=${l.category}&subcategory=${encodeURIComponent(l.subcategory)}`}>{l.subcategory}</Link></>}</nav>
      {l.status === 'pending' && <p className="notice">This ad is waiting for our team to approve it. Only you can see it for now.</p>}
      {l.status === 'rejected' && <p className="error">This ad was not approved. {l.review_note}</p>}
      {l.status === 'sold' && <p className="notice">{l.category === 'jobs' ? 'This job has been filled.' : 'This item has been sold.'}</p>}
      <div className="detail-main">
        {(l.category !== 'jobs' || l.images.length > 0) && <Gallery listing={l} />}
        <div className="panel">
          <h1>{l.title}</h1>
          {l.employer && <p className="employer">{l.employer}</p>}
          <Price item={l} />
          <p className="facts"><span><Icon name="pin" size={18} />{l.area ? `${l.area}, ` : ''}{l.location}</span><span>Posted {ago(l.created_at).toLowerCase()}</span>{l.isBumped && <span className="tag amber">Featured</span>}</p>
          <div className="actions">
            <button className="btn plain" onClick={save} aria-pressed={l.isFavourite}><Icon name="heart" size={20} fill={l.isFavourite} />{l.isFavourite ? 'Saved' : 'Save'}</button>
            <button className="btn plain" onClick={share}><Icon name="share" size={20} />{shared ? 'Link copied' : 'Share'}</button>
          </div>
        </div>
        <div className="panel">
          <h2>Details</h2>
          <dl>
            {l.subcategory && <><dt>{l.category === 'jobs' ? 'Contract type' : 'Type'}</dt><dd>{l.subcategory}</dd></>}
            {l.item_condition && <><dt>Condition</dt><dd>{l.item_condition === 'new' ? 'Brand new' : 'Used'}</dd></>}
            {l.category === 'property' && l.status === 'active' && <><dt>Proof</dt><dd>Our team has seen a document for this property</dd></>}
            <SpecList subcategory={l.subcategory} specs={l.specs} />
            {l.variants?.length > 0 && <>{stockSummary(l.variants).sizes && <><dt>Sizes</dt><dd>{stockSummary(l.variants).sizes}</dd></>}
              {stockSummary(l.variants).colours && <><dt>Colours</dt><dd>{stockSummary(l.variants).colours}</dd></>}<dt>In stock</dt><dd>{stockSummary(l.variants).total}</dd></>}
            {l.work_mode && <><dt>Location</dt><dd>{l.work_mode}</dd></>}
            {l.address && <><dt>Address</dt><dd>{l.address}</dd></>}
            <dt>Ad number</dt><dd>{l.id}</dd>
          </dl>
          <p className="description">{l.description || 'No description was added.'}</p>
          {l.files.filter((f) => f.mime === 'application/pdf').map((f) => <a key={f.id} className="btn plain pdf-link" href={f.url} target="_blank" rel="noopener noreferrer"><Icon name="file" size={20} />{f.filename}</a>)}
        </div>
      </div>
      <aside>
        <div className="panel seller"><span className="avatar">{l.sellerName[0].toUpperCase()}</span>
          <div><Link to={`/seller/${l.seller_id}`}><b>{l.sellerName}</b></Link><p><Score rating={l.sellerRating} /></p><p>On Gulisani since {month(l.sellerSince)}</p><p>{l.sellerAds} live {l.sellerAds === 1 ? 'ad' : 'ads'}</p></div></div>
        {mine ? <div className="panel"><h2>This is your ad</h2><Link className="btn blue full" to={`/edit/${l.id}`}>Edit ad</Link><Link className="btn plain full" to="/my-ads">Manage my ads</Link></div>
          : l.status === 'active' && <Contact l={l} />}
        <div className="panel safe"><h2><Icon name="shield" size={22} />Stay safe</h2>
          <ul>{l.category === 'property'
            ? <><li>Visit the property before you pay anything.</li><li>Check the title at the Lands and Deeds Registry or ask a lawyer. Our check is not a guarantee of ownership.</li><li>Never pay a “viewing fee” by mobile money.</li></>
            : l.category === 'jobs' ? <><li>Never pay to apply for a job, for an interview or for training.</li><li>Check that the employer is real before you share your NRC or bank details.</li><li>Tell someone where your interview is.</li></>
            : l.subcategory === 'Phones' ? <><li>Meet in a busy public place, and test calls, camera and charging before you pay.</li><li>Dial *#06# and check that the number matches the box or receipt. Walk away if the seller refuses.</li><li>Make sure the seller has signed out of their Google or Apple account.</li></>
            : <><li>Meet in a busy public place.</li><li>Check the item before you pay.</li><li>Never send money in advance.</li></>}</ul>
          <Link to="/safety">More safety advice</Link></div>
        {!mine && <Report id={l.id} />}
      </aside>
      {similar.length > 0 && <section className="similar"><h2>Similar ads</h2><div className="grid">{similar.map((s) => <ListingCard key={s.id} listing={s} />)}</div></section>}
    </div>
  );
};
export default ListingDetail;
