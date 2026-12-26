import React, { createContext, useState, useContext, useEffect, useCallback } from 'react';

const AuthContext = createContext();

const saved = () => {
  try { return localStorage.getItem('token') ? JSON.parse(localStorage.getItem('user')) : null; } catch { return null; }
};

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(saved);

  const loginUser = (userData, token) => {
    if (token) localStorage.setItem('token', token);
    localStorage.setItem('user', JSON.stringify(userData));
    setUser(userData);
  };

  const logoutUser = useCallback(() => {
    localStorage.removeItem('token');
    localStorage.removeItem('user');
    setUser(null);
  }, []);

  useEffect(() => {
    window.addEventListener('session-ended', logoutUser);
    return () => window.removeEventListener('session-ended', logoutUser);
  }, [logoutUser]);

  return <AuthContext.Provider value={{ user, loginUser, logoutUser }}>{children}</AuthContext.Provider>;
};

export const useAuth = () => useContext(AuthContext);
