import React, { useEffect, useState } from 'react';
import axios from 'axios';
import { Sidebar } from './DashboardPage';

const STATUS_COLORS = {
  completed: 'badge-success', cancelled: 'badge-danger', in_progress: 'badge-info',
  accepted: 'badge-info', requested: 'badge-warning', otp_pending: 'badge-warning',
};

export default function AdminRideLogs() {
  const [rides, setRides] = useState([]);
  const [filter, setFilter] = useState('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    axios.get('/api/admin/rides').then(({ data }) => setRides(data)).finally(() => setLoading(false));
  }, []);

  const filtered = rides.filter(r =>
    !filter || r.passenger_name?.toLowerCase().includes(filter.toLowerCase()) ||
    r.driver_name?.toLowerCase().includes(filter.toLowerCase()) ||
    r.status?.includes(filter)
  );

  return (
    <div className="admin-layout">
      <Sidebar active="/admin/rides" />
      <div className="admin-content">
        <h1 style={{ fontSize: 24, fontWeight: 800, marginBottom: 24 }}>Ride Logs</h1>
        <div style={{ marginBottom: 16 }}>
          <input className="input" placeholder="Search by passenger, driver, or status..." value={filter} onChange={e => setFilter(e.target.value)} style={{ maxWidth: 400 }} />
        </div>
        <div className="card" style={{ padding: 0, overflow: 'hidden' }}>
          {loading && <div style={{ display: 'flex', justifyContent: 'center', padding: 40 }}><div className="spinner" /></div>}
          <div style={{ overflowX: 'auto' }}>
            <table>
              <thead>
                <tr>
                  <th>#</th>
                  <th>Passenger</th>
                  <th>Driver</th>
                  <th>Vehicle</th>
                  <th>Fare</th>
                  <th>Status</th>
                  <th>OTP</th>
                  <th>Booked At</th>
                </tr>
              </thead>
              <tbody>
                {filtered.length === 0 && !loading && (
                  <tr><td colSpan={8} style={{ textAlign: 'center', padding: 40, color: '#6b7280' }}>No rides found</td></tr>
                )}
                {filtered.map(ride => (
                  <tr key={ride.id}>
                    <td style={{ color: '#6b7280' }}>#{ride.id}</td>
                    <td>
                      <div style={{ fontWeight: 500 }}>{ride.passenger_name}</div>
                      <div style={{ fontSize: 12, color: '#6b7280' }}>{ride.passenger_phone}</div>
                    </td>
                    <td>
                      <div style={{ fontWeight: 500 }}>{ride.driver_name || '—'}</div>
                      <div style={{ fontSize: 12, color: '#6b7280' }}>{ride.driver_phone || ''}</div>
                    </td>
                    <td style={{ fontSize: 13 }}>{ride.registration_number || '—'}</td>
                    <td style={{ fontWeight: 700, color: '#f97316' }}>₹{ride.fare}</td>
                    <td><span className={`badge ${STATUS_COLORS[ride.status] || 'badge-gray'}`}>{ride.status}</span></td>
                    <td style={{ fontFamily: 'monospace', fontWeight: 700, letterSpacing: 4 }}>{ride.start_otp || '—'}</td>
                    <td style={{ fontSize: 12, color: '#6b7280', whiteSpace: 'nowrap' }}>
                      {new Date(ride.created_at).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
        <p style={{ marginTop: 12, fontSize: 13, color: '#9ca3af' }}>Showing last 200 rides</p>
      </div>
    </div>
  );
}
