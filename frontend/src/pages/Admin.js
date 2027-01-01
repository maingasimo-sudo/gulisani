import React, { useCallback, useEffect, useState } from 'react';
import { Link, NavLink, useParams } from 'react-router-dom';
import API, { errorText, shrinkPhoto } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { useSite, kwacha } from '../context/SiteContext';
import { ago, categoryName, day } from '../helpers';
import { Photo, Price } from '../components/ListingCard';
import { Empty, ErrorNote, Field, Loading } from '../components/Common';

const TABS = [['', 'Overview'], ['property', 'Property approvals'], ['reports', 'Reports'], ['ratings', 'Ratings'], ['ads', 'Ads'], ['users', 'People'], ['emails', 'Emails'], ['adverts', 'Adverts'], ['payments', 'Payments'], ['settings', 'Prices']];
const FEATURE = { bump: 'Bump', contact_reveal: 'Seller contacts', early_access: 'Early access' };
const PLAN = { weekly: '1 week', biweekly: '2 weeks', monthly: '30 days' };

const useData = (url) => {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const load = useCallback(() => API.get(url).then((r) => { setData(r.data); }).catch((e) => setError(errorText(e))), [url]);
  useEffect(() => { load(); }, [load]);
  const act = async (fn) => { setError(''); try { await fn(); await load(); return true; } catch (e) { setError(errorText(e)); return false; } };
  return { data, error, act };
};
const Table = ({ head, children }) => <div className="table"><table><thead><tr>{head.map((h) => <th key={h}>{h}</th>)}</tr></thead><tbody>{children}</tbody></table></div>;
const Search = ({ onSearch, label }) => <form className="admin-search" onSubmit={(e) => { e.preventDefault(); onSearch(new FormData(e.target).get('q')); }}><input name="q" type="search" aria-label={label} placeholder={label} /><button className="btn plain">Search</button></form>;

const Overview = () => {
  const { data, error } = useData('/admin/overview');
  if (!data) return error ? <p className="error">{error}</p> : <Loading />;
  const s = data.stats;
  return (<>
    <div className="todo">
      <Link to="/admin/property" className={s.pending ? 'panel due' : 'panel'}><b>{s.pending}</b>property {s.pending === 1 ? 'ad' : 'ads'} to approve</Link>
      <Link to="/admin/reports" className={s.reports ? 'panel due' : 'panel'}><b>{s.reports}</b>reported {s.reports === 1 ? 'ad' : 'ads'} to check</Link>
      <Link to="/admin/ratings" className={s.ratings ? 'panel due' : 'panel'}><b>{s.ratings}</b>reported {s.ratings === 1 ? 'rating' : 'ratings'} to check</Link>
    </div>
    <dl className="panel stats">
      <dt>Live ads</dt><dd>{s.ads}</dd><dt>Sales marked</dt><dd>{s.sales}</dd><dt>People</dt><dd>{s.users} ({s.newUsers} joined this week)</dd>
      <dt>Earned in the last 30 days</dt><dd>{kwacha(s.revenue30)}</dd><dt>Earned in total</dt><dd>{kwacha(s.revenue)}</dd>
    </dl>
    <h2>What the team has done</h2>
    {data.activity.length ? <Table head={['When', 'Who', 'What', 'On']}>{data.activity.map((a) => <tr key={a.id}><td>{ago(a.created_at)}</td><td>{a.admin}</td><td>{a.action}</td><td>{a.target}</td></tr>)}</Table> : <p>Nothing yet.</p>}
  </>);
};

const Property = () => {
  const { data, error, act } = useData('/admin/pending');
  const [rejecting, setRejecting] = useState(null);
  const [note, setNote] = useState('');
  const [openError, setOpenError] = useState('');
  const open = async (doc) => {
    const tab = window.open('', '_blank');
    try {
      const { data: blob } = await API.get(`/documents/${doc.id}`, { responseType: 'blob' });
      const url = URL.createObjectURL(blob);
      if (tab) tab.location = url;
      setTimeout(() => URL.revokeObjectURL(url), 60000);
    } catch { tab?.close(); setOpenError('We could not open that document.'); }
  };
  if (!data) return error ? <p className="error">{error}</p> : <Loading />;
  return (<>
    <ErrorNote>{error || openError}</ErrorNote>
    {!data.listings.length && <Empty title="Nothing waiting" text="New property ads appear here before they go live." />}
    {data.listings.map((l) => (
      <article key={l.id} className="panel review">
        <span className="my-photo"><Photo src={l.image_url} /></span>
        <div><h2><Link to={`/listing/${l.id}`}>{l.title}</Link></h2><Price item={l} />
          <p>{l.subcategory} in {l.area ? `${l.area}, ` : ''}{l.location}</p><p className="description">{l.description}</p>
          <p><b>Seller:</b> {l.seller}, {l.email}{l.phone && `, ${l.phone}`}. Joined {day(l.sellerSince)}.</p>
          <p><b>Proof:</b> {l.proof_type}</p>
          <div className="actions">{l.documents.map((d) => <button key={d.id} className="btn plain" onClick={() => open(d)}>Open {d.filename}</button>)}</div>
          {rejecting === l.id ? (
            <form onSubmit={async (e) => { e.preventDefault(); if (await act(() => API.post(`/admin/listings/${l.id}/reject`, { note }))) { setRejecting(null); setNote(''); } }}>
              <Field label="What should the seller fix?"><textarea required rows="2" maxLength="500" value={note} onChange={(e) => setNote(e.target.value)} /></Field>
              <button className="btn blue">Send back to seller</button> <button type="button" className="btn plain" onClick={() => setRejecting(null)}>Cancel</button></form>
          ) : <div className="actions"><button className="btn blue" onClick={() => act(() => API.post(`/admin/listings/${l.id}/approve`))}>Approve</button><button className="btn plain danger" onClick={() => setRejecting(l.id)}>Do not approve</button></div>}
        </div>
      </article>))}
  </>);
};

const Reports = () => {
  const { data, error, act } = useData('/admin/reports');
  if (!data) return error ? <p className="error">{error}</p> : <Loading />;
  return (<><ErrorNote>{error}</ErrorNote>
    {!data.reports.length ? <Empty title="No open reports" /> : data.reports.map((r) => (
      <article key={r.id} className="panel"><h2><Link to={`/listing/${r.listingId}`}>{r.title}</Link></h2>
        <p><b>{r.reason}</b>{r.details && `: ${r.details}`}</p><p className="hint">Sold by {r.seller}. Reported by {r.reporter}, {ago(r.created_at).toLowerCase()}.</p>
        <div className="actions"><button className="btn plain danger" onClick={() => act(() => API.post(`/admin/listings/${r.listingId}/remove`))}>Take the ad down</button><button className="btn plain" onClick={() => act(() => API.post(`/admin/listings/${r.listingId}/keep`))}>Keep the ad</button></div></article>))}</>);
};

const Ratings = () => {
  const [q, setQ] = useState('');
  const { data, error, act } = useData(`/admin/ratings?search=${encodeURIComponent(q)}`);
  const decide = (r, d, ask) => (!ask || window.confirm(ask)) && act(() => API.post(`/admin/ratings/${r.saleId}/${r.raterId}/${d}`));
  return (<><p>Remove a rating only if it is fake, abusive, or about a sale that never happened. A low score on its own is not a reason. Each decision is recorded on the Overview page.</p>
    <Search onSearch={setQ} label="Name of either person" /><ErrorNote>{error}</ErrorNote>
    {!data ? <Loading /> : !data.ratings.length ? <Empty title="No ratings yet" text="They appear here after sellers mark items as sold." /> : data.ratings.map((r) => (
      <article key={`${r.saleId}-${r.raterId}`} className={r.reportNote && !r.removedAt ? 'panel due' : 'panel'}>
        <h2>{r.rater} gave {r.rated} {r.stars} out of 5</h2>
        <p>{r.title}{r.tags.length > 0 && `. ${r.tags.join(', ')}`}</p>
        {r.reportNote && <p><b>{r.rated} says:</b> {r.reportNote}</p>}
        <p className="hint">{ago(r.created_at)}{r.removedAt && ', removed by the team'}</p>
        <div className="actions">{r.removedAt ? <button className="btn plain" onClick={() => decide(r, 'restore')}>Put it back</button>
          : <><button className="btn plain danger" onClick={() => decide(r, 'remove', `Remove this ${r.stars} star rating?`)}>Remove rating</button>{r.reportNote && <button className="btn plain" onClick={() => decide(r, 'keep')}>Keep rating</button>}</>}</div>
      </article>))}</>);
};

const Ads = () => {
  const [q, setQ] = useState('');
  const { data, error, act } = useData(`/admin/listings?search=${encodeURIComponent(q)}`);
  return (<><Search onSearch={setQ} label="Title, seller or email" /><ErrorNote>{error}</ErrorNote>
    {!data ? <Loading /> : <Table head={['Ad', 'Seller', 'Category', 'Price', 'Status', 'Views', '']}>{data.listings.map((l) => (
      <tr key={l.id}><td><Link to={`/listing/${l.id}`}>{l.title}</Link></td><td>{l.seller}</td><td>{categoryName(l.category)}</td><td><Price item={l} /></td><td>{l.status}</td><td>{l.views}</td>
        <td>{l.status !== 'removed' && <button className="link danger" onClick={() => window.confirm(`Take down "${l.title}"?`) && act(() => API.post(`/admin/listings/${l.id}/remove`))}>Take down</button>}</td></tr>))}</Table>}</>);
};

const People = ({ isOwner }) => {
  const [q, setQ] = useState('');
  const { data, error, act } = useData(`/admin/users?search=${encodeURIComponent(q)}`);
  return (<>{isOwner && <p>To add someone to your team, ask them to create an account, then choose “Make admin”. Admins can approve property, handle reports, suspend people and run adverts. Only you can change prices or choose admins.</p>}
    <Search onSearch={setQ} label="Name or email" /><ErrorNote>{error}</ErrorNote>
    {!data ? <Loading /> : <Table head={['Name', 'Email', 'Phone', 'Joined', 'Live ads', 'Role', '']}>{data.users.map((u) => (
      <tr key={u.id}><td>{u.username}</td><td>{u.email}</td><td>{u.phone}</td><td>{day(u.created_at)}</td><td>{u.ads}</td><td>{u.suspended_at ? 'suspended' : u.role}</td>
        <td>{!u.suspended_at && <button className="link" onClick={() => window.confirm(`Email ${u.username} a password reset link?`) && act(() => API.post(`/admin/users/${u.id}/reset`))}>Send password reset</button>}{u.role === 'user' && <button className="link danger" onClick={() => window.confirm(u.suspended_at ? `Restore ${u.username}?` : `Suspend ${u.username} and hide their ads?`) && act(() => API.post(`/admin/users/${u.id}/suspend`, { suspend: !u.suspended_at }))}>{u.suspended_at ? 'Restore' : 'Suspend'}</button>}
          {isOwner && u.role !== 'owner' && !u.suspended_at && <button className="link" onClick={() => window.confirm(u.role === 'admin' ? `Remove ${u.username} from your team?` : `Give ${u.username} access to this admin page?`) && act(() => API.post(`/admin/users/${u.id}/role`, { role: u.role === 'admin' ? 'user' : 'admin' }))}>{u.role === 'admin' ? 'Remove admin' : 'Make admin'}</button>}</td></tr>))}</Table>}</>);
};

const RESULT = { sent: 'Sent', failed: 'Failed', 'no account': 'No account with this email' };
const Emails = () => {
  const [q, setQ] = useState('');
  const { data, error } = useData(`/admin/emails?search=${encodeURIComponent(q)}`);
  return (<><p>Use this when someone says an email did not arrive. “Sent” means it left Gulisani, so ask them to check spam. “No account” means they signed up with a different email. Kept for 30 days.</p>
    <Search onSearch={setQ} label="Email address" /><ErrorNote>{error}</ErrorNote>
    {!data ? <Loading /> : !data.emails.length ? <Empty title="No emails found" /> : <Table head={['When', 'To', 'About', 'Result']}>{data.emails.map((m) => (
      <tr key={m.id}><td>{ago(m.created_at)}</td><td>{m.email}</td><td>{m.subject}</td><td>{RESULT[m.result]}{m.detail && <><br /><small>{m.detail}</small></>}</td></tr>))}</Table>}</>);
};

const Adverts = () => {
  const { data, error, act } = useData('/admin/adverts');
  const [formError, setFormError] = useState('');
  const add = async (e) => {
    e.preventDefault(); setFormError('');
    const form = e.target;
    const { picture, ...params } = Object.fromEntries(new FormData(form));
    try {
      const blob = await shrinkPhoto(picture);
      if (await act(() => API.post('/admin/adverts', blob, { params, headers: { 'Content-Type': 'image/jpeg' } }))) form.reset();
    } catch { setFormError('We could not open that picture. Please try a JPG or PNG.'); }
  };
  return (<>
    <p>A buyer sees at most one advert on a page: after the last photo of an ad, or once in the search results. Each is labelled “Advert”.</p>
    <form className="panel form" onSubmit={add}><h2>Add an advert</h2>
      <div className="two"><Field label="Advertiser"><input name="advertiser" required maxLength="100" /></Field><Field label="Headline"><input name="headline" required maxLength="80" /></Field></div>
      <Field label="Where it leads"><input name="link" type="url" required placeholder="https://" /></Field>
      <div className="two"><Field label="Where it shows"><select name="placement"><option value="photos">Last photo of ads</option><option value="results">Search results</option></select></Field>
        <Field label="Last day"><input name="endsAt" type="date" required /></Field></div>
      <div className="two"><Field label="Amount paid in kwacha"><input name="amountPaid" type="number" min="0" step="0.01" /></Field><Field label="Picture"><input name="picture" type="file" accept="image/*" required /></Field></div>
      <ErrorNote>{formError || error}</ErrorNote><button className="btn blue">Add advert</button></form>
    {!data ? <Loading /> : data.adverts.length > 0 && <Table head={['Advertiser', 'Headline', 'Shows in', 'Last day', 'Paid', 'Seen', 'Taps', '']}>{data.adverts.map((a) => (
      <tr key={a.id}><td>{a.advertiser}</td><td><a href={a.link} target="_blank" rel="noopener noreferrer">{a.headline}</a></td><td>{a.placement === 'photos' ? 'Ad photos' : 'Search results'}</td><td>{day(a.endsAt)}{!a.live && ' (ended)'}</td><td>{kwacha(a.amountPaid)}</td><td>{a.views}</td><td>{a.clicks}</td>
        <td><button className="link danger" onClick={() => window.confirm(`Delete the ${a.advertiser} advert?`) && act(() => API.delete(`/admin/adverts/${a.id}`))}>Delete</button></td></tr>))}</Table>}</>);
};

const Payments = () => {
  const { data, error } = useData('/admin/payments');
  if (!data) return error ? <p className="error">{error}</p> : <Loading />;
  return data.payments.length ? <Table head={['When', 'Who', 'For', 'Amount', 'Status', 'Reference']}>{data.payments.map((p) => (
    <tr key={p.id}><td>{ago(p.created_at)}</td><td>{p.username}</td><td>{FEATURE[p.feature]}, {PLAN[p.plan] || p.plan}</td><td>{kwacha(p.amount)}</td><td>{p.status}</td><td>{p.ref}</td></tr>))}</Table> : <Empty title="No payments yet" />;
};

const Settings = ({ isOwner }) => {
  const { reload, paymentsEnabled } = useSite();
  const { data, error, act } = useData('/admin/settings');
  const [form, setForm] = useState(null);
  const [saved, setSaved] = useState(false);
  useEffect(() => { if (data) setForm(structuredClone(data)); }, [data]);
  if (!form) return error ? <p className="error">{error}</p> : <Loading />;
  const change = (fn) => { const next = structuredClone(form); fn(next); setForm(next); setSaved(false); };
  return (
    <form className="panel form" onSubmit={async (e) => { e.preventDefault(); if (await act(() => API.put('/admin/settings', form))) { setSaved(true); reload(); } }}>
      {!paymentsEnabled && <p className="notice">Payments are not connected yet, so nobody can buy these and early access stays off.</p>}
      <fieldset disabled={!isOwner}>
        {Object.entries(form.prices).map(([f, plans]) => <div key={f}><h2>{FEATURE[f]}</h2><div className="three">{Object.entries(plans).map(([p, v]) => (
          <Field key={p} label={`${PLAN[p]} (K)`}><input type="number" min="1" step="0.01" required value={v} onChange={(e) => change((n) => { n.prices[f][p] = e.target.value; })} /></Field>))}</div></div>)}
        <h2>Keep new ads for early-access members</h2>
        <div className="two"><Field label="For how long"><select value={form.earlyAccess.hours} onChange={(e) => change((n) => { n.earlyAccess.hours = Number(e.target.value); })}><option value="0">Off: everyone sees new ads</option><option value="24">First 24 hours</option><option value="48">First 48 hours</option></select></Field>
          <Field label="Which ads"><select value={form.earlyAccess.scope} onChange={(e) => change((n) => { n.earlyAccess.scope = e.target.value; })}><option value="property">Property only</option><option value="all">All ads</option></select></Field></div>
        <p className="hint">Bumped ads are always open to everyone.</p>
      </fieldset>
      <ErrorNote>{error}</ErrorNote>{saved && <p className="notice" role="status">Prices saved</p>}
      {isOwner ? <button className="btn blue">Save prices</button> : <p>Only the owner can change these.</p>}
    </form>
  );
};

const Admin = () => {
  const { tab = '' } = useParams();
  const { user } = useAuth();
  const [isOwner, setIsOwner] = useState(false);
  const [allowed, setAllowed] = useState(null);
  useEffect(() => { API.get('/admin/overview').then((r) => { setIsOwner(r.data.isOwner); setAllowed(true); }).catch(() => setAllowed(false)); }, [user.id]);
  if (allowed === null) return <Loading />;
  if (!allowed) return <Empty title="This page is for the Gulisani team" to="/" action="Go to the home page" />;
  const Page = { '': Overview, property: Property, reports: Reports, ratings: Ratings, ads: Ads, users: People, emails: Emails, adverts: Adverts, payments: Payments, settings: Settings }[tab] || Overview;
  return (
    <div className="wrap admin"><h1>Admin</h1>
      <nav className="admin-tabs" aria-label="Admin">{TABS.map(([k, n]) => <NavLink key={k} end to={`/admin${k && `/${k}`}`}>{n}</NavLink>)}</nav>
      <Page isOwner={isOwner} />
    </div>
  );
};
export default Admin;
