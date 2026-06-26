import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import axios from 'axios';
import { useAuth } from '../../contexts/AuthContext';
import { useSocket } from '../../contexts/SocketContext';

function Sidebar({ active }) {
  const { logout } = useAuth();
  const nav = useNavigate();
  const items = [
    { icon: '📊', label: 'Dashboard', path: '/admin' },
    { icon: '🗺️', label: 'Live Map', path: '/admin/live' },
    { icon: '🛺', label: 'Drivers', path: '/admin/drivers' },
    { icon: '📋', label: 'Ride Logs', path: '/admin/rides' },
    { icon: '💰', label: 'Fare Settings', path: '/admin/fare' },
  ];
  return (
    <div className="sidebar">
      <div className="sidebar-logo">🛺 AutoBook</div>
      <nav className="sidebar-nav">
        {items.map(item => (
          <Link key={item.path} to={item.path} className={`sidebar-item ${active === item.path ? 'active' : ''}`}>
            {item.icon} {item.label}
          </Link>
        ))}
        <button className="sidebar-item" style={{ marginTop: 'auto' }} onClick={logout}>🚪 Logout</button>
      </nav>
    </div>
  );
}

export { Sidebar };

export default function AdminDashboard() {
  const [stats, setStats] = useState(null);
  const { socket } = useSocket();

  const fetchStats = () => {
    axios.get('/api/admin/dashboard').then(({ data }) => setStats(data));
  };

  useEffect(() => {
    fetchStats();
    const iv = setInterval(fetchStats, 10000);
    return () => clearInterval(iv);
  }, []);

  const statItems = stats ? [
    { icon: '🛺', label: 'Total Rides', value: stats.totalRides, color: '#3b82f6' },
    { icon: '💰', label: 'Total Revenue', value: `₹${stats.totalRevenue}`, color: '#22c55e' },
    { icon: '🔴', label: 'Active Rides', value: stats.activeRides, color: '#ef4444' },
    { icon: '🟢', label: 'Online Drivers', value: stats.onlineDrivers, color: '#22c55e' },
    { icon: '✅', label: 'Completion Rate', value: `${stats.completionRate}%`, color: '#f97316' },
    { icon: '💵', label: 'Base Fare', value: `₹${stats.baseFare}`, color: '#8b5cf6' },
  ] : [];

  return (
    <div className="admin-layout">
      <Sidebar active="/admin" />
      <div className="admin-content">
        <h1 style={{ fontSize: 24, fontWeight: 800, marginBottom: 24 }}>Dashboard</h1>
        {!stats && <div style={{ display: 'flex', justifyContent: 'center', padding: 40 }}><div className="spinner" /></div>}
        <div className="grid-3" style={{ marginBottom: 32 }}>
          {statItems.map(s => (
            <div key={s.label} className="stat-card">
              <div className="stat-icon">{s.icon}</div>
              <div className="stat-value" style={{ color: s.color }}>{s.value}</div>
              <div className="stat-label">{s.label}</div>
            </div>
          ))}
        </div>
        <div className="card">
          <h3 style={{ fontWeight: 600, marginBottom: 8 }}>Quick Actions</h3>
          <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', marginTop: 16 }}>
            <Link to="/admin/drivers" className="btn btn-primary">+ Add Driver</Link>
            <Link to="/admin/live" className="btn btn-outline">🗺 Live Map</Link>
            <Link to="/admin/rides" className="btn btn-secondary">📋 Ride Logs</Link>
          </div>
        </div>
        <p style={{ marginTop: 16, fontSize: 13, color: '#9ca3af' }}>Auto-refreshes every 10 seconds</p>
      </div>
    </div>
  );
}
