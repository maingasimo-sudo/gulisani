import React, { useEffect, lazy, Suspense } from 'react';
import { BrowserRouter, Routes, Route, useLocation } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext';
import { SiteProvider } from './context/SiteContext';
import Header from './components/Header';
import Footer from './components/Footer';
import { NeedLogin, Empty, Loading } from './components/Common';
import Home from './pages/Home';
import Browse from './pages/Browse';
import ListingDetail from './pages/ListingDetail';
import PostAd from './pages/PostAd';
import MyAds from './pages/MyAds';
import Saved from './pages/Saved';
import Messages from './pages/Messages';
import Account from './pages/Account';
import Payment from './pages/Payment';
import Seller from './pages/Seller';
import { Login, Signup, Forgot, Reset } from './pages/Auth';
import { Safety, Terms, Privacy, Contact } from './pages/Info';

const Admin = lazy(() => import('./pages/Admin'));
const locked = (page) => <NeedLogin>{page}</NeedLogin>;

const ScrollUp = () => {
  const { pathname } = useLocation();
  useEffect(() => { window.scrollTo(0, 0); if (!/^\/(listing|browse)/.test(pathname)) document.title = 'Gulisani | Buy and sell in Zambia'; }, [pathname]);
  return null;
};

const App = () => (
  <AuthProvider><SiteProvider><BrowserRouter>
    <ScrollUp />
    <Header />
    <main>
      <Suspense fallback={<Loading />}>
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/browse" element={<Browse />} />
          <Route path="/listing/:id" element={<ListingDetail />} />
          <Route path="/seller/:id" element={<Seller />} />
          <Route path="/post" element={locked(<PostAd key="new" />)} />
          <Route path="/edit/:id" element={locked(<PostAd key="edit" />)} />
          <Route path="/my-ads" element={locked(<MyAds />)} />
          <Route path="/saved" element={locked(<Saved />)} />
          <Route path="/messages/:id?" element={locked(<Messages />)} />
          <Route path="/account" element={locked(<Account />)} />
          <Route path="/payment" element={locked(<Payment />)} />
          <Route path="/admin/:tab?" element={locked(<Admin />)} />
          <Route path="/login" element={<Login />} />
          <Route path="/signup" element={<Signup />} />
          <Route path="/forgot-password" element={<Forgot />} />
          <Route path="/reset-password" element={<Reset />} />
          <Route path="/safety" element={<Safety />} />
          <Route path="/contact" element={<Contact />} />
          <Route path="/terms" element={<Terms />} />
          <Route path="/privacy" element={<Privacy />} />
          <Route path="*" element={<Empty title="Page not found" text="The link may be old or mistyped." to="/" action="Go to the home page" />} />
        </Routes>
      </Suspense>
    </main>
    <Footer />
  </BrowserRouter></SiteProvider></AuthProvider>
);
export default App;
