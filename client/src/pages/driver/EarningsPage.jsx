import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import axios from 'axios';

export default function DriverEarnings() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    axios.get('/api/drivers/earnings').then(({ data }) => setData(data)).finally(() => setLoading(false));
  }, []);

  if (loading) return <div style={{ display: 'flex', justifyContent: 'center', padding: 60 }}><div className="spinner" /></div>;

  return (
    <div className="page">
      <div className="header">
        <span className="header-logo">Auto<span>Book</span> 🛺</span>
        <Link to="/driver" className="btn btn-secondary btn-sm">← Back</Link>
      </div>
      <div className="container">
        <h2 style={{ fontSize: 20, fontWeight: 700, margin: '16px 0' }}>My Earnings</h2>
        <div className="grid-3" style={{ marginBottom: 20 }}>
          {[['Today', data?.today], ['This Week', data?.week], ['All Time', data?.total]].map(([label, val]) => (
            <div key={label} className="stat-card" style={{ textAlign: 'center' }}>
              <p className="stat-label">{label}</p>
              <p className="stat-value" style={{ fontSize: 22 }}>₹{val || 0}</p>
            </div>
          ))}
        </div>
        <h3 style={{ fontWeight: 600, marginBottom: 12 }}>Recent Rides</h3>
        {data?.rides?.length === 0 && <div className="card" style={{ textAlign: 'center', padding: 32, color: '#6b7280' }}>No completed rides yet</div>}
        {data?.rides?.map(ride => (
          <div key={ride.id} className="card" style={{ marginBottom: 10 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <div>
                <p style={{ fontWeight: 600 }}>{ride.passenger_name}</p>
                <p style={{ fontSize: 13, color: '#6b7280' }}>
                  {ride.pickup_address} → {ride.drop_address}
                </p>
                <p style={{ fontSize: 12, color: '#9ca3af' }}>
                  {new Date(ride.completed_at).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}
                </p>
              </div>
              <p style={{ fontSize: 20, fontWeight: 800, color: '#f97316' }}>₹{ride.fare}</p>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
