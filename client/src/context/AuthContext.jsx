import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { apiRequest } from '../lib/api';
import { getSocket } from '../lib/socket';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [branches, setBranches] = useState([]);
  const [activeBranchId, setActiveBranchId] = useState('nidadavole');
  const [settings, setSettings] = useState(null);
  const [loading, setLoading] = useState(true);

  const refreshSession = useCallback(async () => {
    const token = localStorage.getItem('gg_token');
    if (!token) {
      setLoading(false);
      return;
    }
    try {
      const data = await apiRequest('/auth/me');
      setUser(data.user);
      setBranches(data.branches || []);
      setSettings(data.settings || null);
      if (data.user.role === 'superadmin') {
        const saved = localStorage.getItem('gg_branch');
        setActiveBranchId(saved || 'all');
      } else {
        setActiveBranchId(data.user.branchId || 'nidadavole');
      }
    } catch {
      localStorage.removeItem('gg_token');
      setUser(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refreshSession();
  }, [refreshSession]);

  useEffect(() => {
    const socket = getSocket();
    const handler = () => {
      if (localStorage.getItem('gg_token')) {
        refreshSession();
      }
    };
    socket.on('studio:branch_status', handler);
    return () => socket.off('studio:branch_status', handler);
  }, [refreshSession]);

  const login = async (email, password) => {
    const data = await apiRequest('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    });
    localStorage.setItem('gg_token', data.token);
    setUser(data.user);
    setBranches(data.branches || []);
    setSettings(data.settings || null);
    const defaultBranch = data.user.role === 'superadmin' ? 'all' : data.user.branchId;
    setActiveBranchId(defaultBranch);
    localStorage.setItem('gg_branch', defaultBranch);
    return data;
  };

  const logout = () => {
    localStorage.removeItem('gg_token');
    localStorage.removeItem('gg_branch');
    setUser(null);
    setBranches([]);
  };

  const switchBranch = (branchId) => {
    if (user?.role !== 'superadmin') return;
    setActiveBranchId(branchId);
    localStorage.setItem('gg_branch', branchId);
  };

  const toggleBranchStatus = async (branchId, nextIsActive) => {
    const updated = await apiRequest(`/admin/branches/${branchId}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ isActive: nextIsActive }),
    });
    setBranches((prev) => prev.map((b) => (b.id === branchId ? { ...b, ...updated } : b)));
    return updated;
  };

  const writableBranchId = activeBranchId === 'all'
    ? (branches.find((b) => b.isActive !== false)?.id || branches[0]?.id || 'nidadavole')
    : activeBranchId;

  const activeBranchObj = branches.find((b) => b.id === writableBranchId) || branches[0] || null;

  return (
    <AuthContext.Provider
      value={{
        user,
        branches,
        activeBranchId,
        writableBranchId,
        activeBranchObj,
        settings,
        setSettings,
        loading,
        login,
        logout,
        switchBranch,
        toggleBranchStatus,
        refreshSession,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}
