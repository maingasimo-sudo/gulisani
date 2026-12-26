import React, { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import API from '../services/api';
import { Empty } from '../components/Common';

const Payment = () => {
  const [params] = useSearchParams();
  const [result, setResult] = useState(null);
  const txRef = params.get('tx_ref');
  useEffect(() => {
    let live = true; let timer;
    // Mobile money can take a minute, so keep asking for a while.
    const check = async (tries) => {
      let r = { status: 'pending' };
      try { r = (await API.post('/payments/confirm', { txRef })).data; } catch (e) { if (e.response?.status === 404) r = { status: 'failed' }; }
      if (!live) return;
      if (r.status === 'pending' && tries < 20 && params.get('status') !== 'cancelled') timer = setTimeout(() => check(tries + 1), 5000);
      else setResult(r);
    };
    check(0);
    return () => { live = false; clearTimeout(timer); };
  }, [txRef, params]);
  if (!result) return <Empty title="Checking your payment…" text="This can take a minute with mobile money. Please keep this page open." />;
  if (result.status === 'completed') {
    if (result.feature === 'bump') return <Empty title="Your ad is now featured" text="Payment received." to="/my-ads" action="Go to my ads" />;
    if (result.feature === 'early_access') return <Empty title="You now see new ads first" text="Payment received." to="/browse?sort=newest" action="See the newest ads" />;
    return <Empty title="You can now see seller contacts" text="Payment received." to={result.listingId ? `/listing/${result.listingId}` : '/browse'} action={result.listingId ? 'Back to the ad' : 'Browse ads'} />;
  }
  return <Empty title={result.status === 'failed' ? 'The payment did not go through' : 'We have not received the payment yet'}
    text={result.status === 'failed' ? 'You have not been charged by Gulisani.' : 'If you approved it on your phone, reload this page in a few minutes.'} to="/" action="Go to the home page" />;
};
export default Payment;
