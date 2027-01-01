import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Link, NavLink, useParams } from 'react-router-dom';
import API, { errorText } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { ago } from '../helpers';
import Icon from '../components/Icon';
import { RateBox, Score } from '../components/Rating';
import SoldDialog from '../components/SoldDialog';
import { Photo } from '../components/ListingCard';
import { Empty, ErrorNote, Loading } from '../components/Common';

// A sale, shown in the chat where it happened, with the rating for it
const SaleCard = ({ sale, chat, onChange }) => {
  const [error, setError] = useState('');
  const cancel = async () => {
    if (!window.confirm(chat.selling ? 'Undo this sale? The item goes back on sale.' : 'Tell the seller this sale did not happen?')) return;
    try { await API.post(`/sales/${sale.id}/cancel`); await onChange(); } catch (e) { setError(errorText(e)); }
  };
  const report = async () => {
    const note = window.prompt(`What is unfair about the rating ${chat.otherName} gave you?`);
    if (!note?.trim()) return;
    try { await API.post(`/sales/${sale.id}/report-rating`, { note }); await onChange(); } catch (e) { setError(errorText(e)); }
  };
  const what = [sale.qty > 1 ? `${sale.qty} x` : '', [sale.size, sale.colour].filter(Boolean).join(', ')].filter(Boolean).join(' ');
  if (sale.status !== 'done') return <div className="sale"><p>{chat.category === 'services' ? 'Job' : 'Sale'} cancelled{what && ` (${what})`}</p></div>;
  return (
    <div className="sale">
      <p><b>{chat.category === 'services' ? 'Job done' : chat.selling ? `Sold to ${chat.otherName}` : `Bought from ${chat.otherName}`}</b>{what && `: ${what}`}</p>
      {sale.myStars ? <p>You gave {chat.otherName} {sale.myStars} out of 5. {sale.myRemoved && 'Our team removed this rating. '}{sale.theirRemoved ? 'Our team removed the rating they gave you.' : sale.theirStars ? `They gave you ${sale.theirStars} out of 5.` : 'It shows once they rate you too, or after 14 days.'}</p>
        : <>{sale.theyRated && <p>{chat.otherName} has rated you. Rate them to see it.</p>}<RateBox sale={sale} name={chat.otherName} rating={chat.selling ? 'buyer' : 'seller'} onDone={onChange} /></>}
      {sale.theirStars && !sale.theirRemoved && (sale.theirReported ? <p className="hint">You reported this rating. Our team will look at it.</p> : <button type="button" className="link" onClick={report}>Report an unfair rating</button>)}
      {sale.canCancel && <button type="button" className="link" onClick={cancel}>{chat.selling ? 'Undo this sale' : 'This is wrong'}</button>}
      <ErrorNote>{error}</ErrorNote>
    </div>
  );
};

const Thread = ({ id, onChange }) => {
  const { user } = useAuth();
  const [data, setData] = useState(null);
  const [body, setBody] = useState('');
  const [error, setError] = useState('');
  const [selling, setSelling] = useState(false);
  const end = useRef();
  const load = useCallback(() => API.get(`/messages/${id}`).then((r) => { setData(r.data); setError(''); }).catch((e) => setError(errorText(e))), [id]);
  useEffect(() => {
    setData(null);
    load().then(() => { onChange(); window.dispatchEvent(new Event('messages-read')); });
    const timer = setInterval(() => { if (!document.hidden) load(); }, 8000);
    return () => clearInterval(timer);
  }, [load, onChange]);
  const count = data?.messages.length;
  useEffect(() => { end.current?.scrollIntoView({ block: 'nearest' }); }, [count]);
  const send = async (e) => {
    e.preventDefault();
    if (!body.trim()) return;
    try { await API.post(`/messages/${id}`, { body }); setBody(''); await load(); onChange(); } catch (err) { setError(errorText(err)); }
  };
  if (!data) return error ? <p className="error">{error}</p> : <Loading />;
  const c = data.conversation;
  const refresh = async () => { await load(); onChange(); };
  const fill = async () => { try { await API.patch(`/listings/${c.listingId}/status`, { status: 'sold' }); await refresh(); } catch (err) { setError(errorText(err)); } };
  return (
    <section className="thread">
      <div className="thread-head"><Link to="/messages" className="icon-btn narrow-only" aria-label="All messages"><Icon name="left" /></Link>
        <span className="mini"><Photo src={c.image_url} /></span><div><span className="who"><Link to={`/seller/${c.otherId}`}><b>{c.otherName}</b></Link><Score rating={c.rating} /></span><Link to={`/listing/${c.listingId}`}>{c.title}</Link></div></div>
      <div className="bubbles" aria-live="polite">
        <p className="hint">Keep the chat here, meet in public, and never send money before you see the item.</p>
        {data.messages.map((m) => {
          const sale = m.sale_id && data.sales.find((s) => s.id === m.sale_id);
          return sale ? <SaleCard key={m.id} sale={sale} chat={c} onChange={refresh} />
            : <div key={m.id} className={m.sender_id === user.id ? 'bubble me' : 'bubble'}><p>{m.body}</p><small>{ago(m.created_at)}</small></div>;
        })}
        <span ref={end} />
      </div>
      <ErrorNote>{error}</ErrorNote>
      {c.selling && c.status === 'active' && <div className="sell-bar">{c.category === 'jobs'
        ? <button type="button" className="btn plain" onClick={fill}>Mark job as filled</button>
        : <button type="button" className="btn amber" onClick={() => setSelling(true)}>{c.category === 'services' ? 'Mark as done' : 'Mark as sold'}</button>}</div>}
      {selling && <SoldDialog ad={{ id: c.listingId, title: c.title, category: c.category, variants: c.variants }} buyer={{ conversationId: c.id, name: c.otherName }} onClose={() => setSelling(false)} onDone={refresh} />}
      <form className="compose" onSubmit={send}><input aria-label="Your message" placeholder="Write a message" value={body} maxLength="2000" onChange={(e) => setBody(e.target.value)} /><button className="btn blue">Send</button></form>
    </section>
  );
};

const Messages = () => {
  const { id } = useParams();
  const [list, setList] = useState(null);
  const [error, setError] = useState('');
  const load = useCallback(() => API.get('/messages').then((r) => setList(r.data.conversations)).catch((e) => setError(errorText(e))), []);
  useEffect(() => { load(); }, [load]);
  if (!list) return error ? <div className="wrap"><p className="error">{error}</p></div> : <Loading />;
  if (!list.length && !id) return <Empty title="No messages yet" text="When you message a seller, or a buyer messages you, the chat appears here." to="/browse" action="Browse ads" />;
  return (
    <div className={`wrap chat ${id ? 'has-thread' : ''}`}>
      <nav className="chat-list" aria-label="Conversations"><h1>Messages</h1>
        {list.map((c) => (
          <NavLink key={c.id} to={`/messages/${c.id}`}><span className="mini"><Photo src={c.image_url} /></span>
            <div><span className="who"><b>{c.otherName}</b><Score rating={c.rating} /></span><span>{c.title}</span><small>{c.lastMessage}</small></div>{Number(c.unread) > 0 && <b className="count">{c.unread}</b>}</NavLink>
        ))}</nav>
      {id ? <Thread key={id} id={id} onChange={load} /> : <p className="pick">Choose a conversation.</p>}
    </div>
  );
};
export default Messages;
