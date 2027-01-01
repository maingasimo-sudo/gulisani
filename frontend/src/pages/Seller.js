import React, { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import API, { errorText } from '../services/api';
import { month } from '../helpers';
import { Score } from '../components/Rating';
import ListingCard from '../components/ListingCard';
import { Empty, Loading } from '../components/Common';

const Seller = () => {
  const { id } = useParams();
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  useEffect(() => {
    Promise.all([API.get(`/users/${id}/public`), API.get('/listings', { params: { seller: id, sort: 'newest' } })])
      .then(([u, l]) => setData({ ...u.data.seller, ads: l.data.listings })).catch((e) => setError(errorText(e)));
  }, [id]);
  if (error) return <Empty title="Seller not found" text={error} to="/browse" action="Browse ads" />;
  if (!data) return <Loading />;
  return (
    <div className="wrap">
      <div className="panel seller"><span className="avatar">{data.username[0].toUpperCase()}</span><div><h1>{data.username}</h1><p><Score rating={data.rating} /></p><p>On Gulisani since {month(data.createdAt)}</p></div></div>
      {data.praise.length > 0 && <div className="panel"><h2>What people say</h2><ul className="praise">{data.praise.map((p) => <li key={p.tag}>{p.tag} <b>{p.count}</b></li>)}</ul></div>}
      {data.ads.length ? <div className="grid">{data.ads.map((l) => <ListingCard key={l.id} listing={l} />)}</div> : <Empty title="No live ads" />}
    </div>
  );
};
export default Seller;
