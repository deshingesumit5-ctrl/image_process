import React, { createContext, useContext, useEffect, useRef, useState } from 'react';
import { api, clearSession, loadToken, loadUser, restoreApiUrl, saveSession } from './api';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [token, setToken] = useState(null);
  const [user, setUser] = useState(null);
  const [bootstrapping, setBootstrapping] = useState(true);
  const sessionVersionRef = useRef(0);

  useEffect(() => {
    let active = true;
    const version = sessionVersionRef.current;

    (async () => {
      const [, stored, cachedUser] = await Promise.all([
        restoreApiUrl(),
        loadToken(),
        loadUser(),
      ]);

      if (!active || sessionVersionRef.current !== version) return;

      if (stored) {
        setToken(stored);
        if (cachedUser) {
          setUser(cachedUser);
        }
      }
      setBootstrapping(false);

      if (stored) {
        try {
          const data = await api.me(stored);
          if (!active || sessionVersionRef.current !== version) return;
          if (data?.user) {
            setUser(data.user);
            saveSession(stored, data.user).catch(() => {});
          }
        } catch (error) {
          if (!active || sessionVersionRef.current !== version) return;
          if (error?.status === 401 || error?.status === 403) {
            await clearSession();
            setToken(null);
            setUser(null);
          }
        }
      }
    })();

    return () => {
      active = false;
    };
  }, []);

  const login = async (email, password) => {
    sessionVersionRef.current += 1;
    const normalizedEmail = String(email || '').trim().toLowerCase();
    const data = await api.login(normalizedEmail, password);
    await saveSession(data.token, data.user);
    setToken(data.token);
    setUser(data.user);
    return data.user;
  };

  const updateUserSession = async (nextUser, nextToken = null) => {
    const activeToken = nextToken || token || (await loadToken());
    if (activeToken && nextUser) {
      await saveSession(activeToken, nextUser);
    }
    if (nextToken) {
      setToken(nextToken);
    }
    if (nextUser) {
      setUser(nextUser);
    }
    return nextUser;
  };

  const logout = async () => {
    const currentToken = token;
    sessionVersionRef.current += 1;
    await clearSession();
    setToken(null);
    setUser(null);
    if (currentToken) {
      api.logout(currentToken).catch(() => {});
    }
  };

  return (
    <AuthContext.Provider
      value={{ token, user, login, logout, updateUserSession, bootstrapping }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}
