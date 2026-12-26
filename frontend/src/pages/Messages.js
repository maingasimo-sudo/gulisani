import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Link, NavLink, useParams } from 'react-router-dom';
import API, { errorText } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { ago } from '../helpers';
import Icon from '../components/Icon';
import { Photo } from '../components/ListingCard';
import { Empty, ErrorNote, Loading } from '../components/Common';

const Thread = ({ id, onChange }) => {
  const { user } = useAuth();
  const [data, setData] = useState(null);
  const [body, setBody] = useState('');
  const [error, setError] = useState('');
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
  return (
    <section className="thread">
      <div className="thread-head"><Link to="/messages" className="icon-btn narrow-only" aria-label="All messages"><Icon name="left" /></Link>
        <span className="mini"><Photo src={c.image_url} /></span><div><b>{c.otherName}</b><Link to={`/listing/${c.listingId}`}>{c.title}</Link></div></div>
      <div className="bubbles" aria-live="polite">
        <p className="hint">Keep the chat here, meet in public, and never send money before you see the item.</p>
        {data.messages.map((m) => <div key={m.id} className={m.sender_id === user.id ? 'bubble me' : 'bubble'}><p>{m.body}</p><small>{ago(m.created_at)}</small></div>)}
        <span ref={end} />
      </div>
      <ErrorNote>{error}</ErrorNote>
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
            <div><b>{c.otherName}</b><span>{c.title}</span><small>{c.lastMessage}</small></div>{Number(c.unread) > 0 && <b className="count">{c.unread}</b>}</NavLink>
        ))}</nav>
      {id ? <Thread key={id} id={id} onChange={load} /> : <p className="pick">Choose a conversation.</p>}
    </div>
  );
};
export default Messages;
