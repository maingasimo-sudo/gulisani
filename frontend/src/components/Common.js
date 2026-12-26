import React from 'react';
import { Link, Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

export const NeedLogin = ({ children }) => {
  const { user } = useAuth();
  const { pathname, search } = useLocation();
  return user ? children : <Navigate to={`/login?next=${encodeURIComponent(pathname + search)}`} replace />;
};
export const Empty = ({ title, text, to, action }) => (
  <div className="empty"><h2>{title}</h2>{text && <p>{text}</p>}{to && <Link to={to} className="btn blue">{action}</Link>}</div>
);
export const Loading = () => <p className="loading" role="status">Loading…</p>;
export const Field = ({ label, hint, children }) => (
  <label className="field"><span>{label}</span>{hint && <small>{hint}</small>}{children}</label>
);
export const ErrorNote = ({ children }) => (children ? <p className="error" role="alert">{children}</p> : null);
