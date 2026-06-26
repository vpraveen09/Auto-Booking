import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import axios from 'axios';

const statusColors = { completed: 'badge-success', cancelled: 'badge-danger' };

export default function PassengerHistory() {
  const [rides, setRides] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    axios.get('/api/rides/history').then(({ data }) => setRides(data)).finally(() => setLoading(false));
  }, []);

  return (
    <div className="page">
      <div className="header">
        <span className="header-logo">Auto<span>Book</span> 🛺</span>
        <Link to="/passenger" className="btn btn-secondary btn-sm">← Back</Link>
      </div>
      <div className="container">
        <h2 style={{ fontSize: 20, fontWeight: 700, margin: '16px 0' }}>Ride History</h2>
        {loading && <div style={{ display: 'flex', justifyContent: 'center', padding: 40 }}><div className="spinner" /></div>}
        {!loading && rides.length === 0 && (
          <div className="card" style={{ textAlign: 'center', padding: 40 }}>
            <p style={{ fontSize: 40 }}>🛺</p>
            <p style={{ color: '#6b7280', marginTop: 8 }}>No rides yet</p>
          </div>
        )}
        {rides.map(ride => (
          <div key={ride.id} className="card" style={{ marginBottom: 12 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
              <div>
                <span className={`badge ${statusColors[ride.status] || 'badge-gray'}`}>{ride.status}</span>
                <p style={{ fontWeight: 600, marginTop: 8 }}>{ride.driver_name || 'Unknown driver'}</p>
                <p style={{ fontSize: 13, color: '#6b7280' }}>{ride.registration_number} • {ride.vehicle_type}</p>
                <p style={{ fontSize: 12, color: '#9ca3af', marginTop: 4 }}>
                  {new Date(ride.created_at).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })}
                </p>
              </div>
              <div style={{ textAlign: 'right' }}>
                <p style={{ fontSize: 20, fontWeight: 800, color: '#f97316' }}>₹{ride.fare}</p>
                {ride.rating && <p style={{ fontSize: 13, color: '#f59e0b' }}>{'⭐'.repeat(ride.rating)}</p>}
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
