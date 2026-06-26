import React, { useEffect, useState } from 'react';
import axios from 'axios';
import { Sidebar } from './DashboardPage';

export default function AdminFare() {
  const [fare, setFare] = useState('');
  const [loading, setLoading] = useState(false);
  const [success, setSuccess] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    axios.get('/api/admin/fare').then(({ data }) => setFare(String(data.baseFare)));
  }, []);

  const handleSave = async () => {
    setError(''); setSuccess('');
    if (!fare || Number(fare) < 1) { setError('Enter a valid fare amount'); return; }
    setLoading(true);
    try {
      await axios.put('/api/admin/fare', { baseFare: Number(fare) });
      setSuccess(`Base fare updated to ₹${fare} successfully`);
    } catch (e) {
      setError(e.response?.data?.error || 'Failed to update fare');
    } finally { setLoading(false); }
  };

  return (
    <div className="admin-layout">
      <Sidebar active="/admin/fare" />
      <div className="admin-content">
        <h1 style={{ fontSize: 24, fontWeight: 800, marginBottom: 24 }}>Fare Settings</h1>
        <div className="card" style={{ maxWidth: 440 }}>
          <h2 style={{ fontSize: 18, fontWeight: 700, marginBottom: 8 }}>Base Fare (Flat Rate)</h2>
          <p style={{ color: '#6b7280', fontSize: 14, marginBottom: 24 }}>
            This flat rate applies to all rides regardless of distance (V1). A distance-based fare can be configured in future phases.
          </p>
          {success && <div className="alert alert-success">{success}</div>}
          {error && <div className="alert alert-error">{error}</div>}
          <div className="form-group">
            <label className="label">Base Fare (₹)</label>
            <div style={{ display: 'flex', gap: 12, alignItems: 'center' }}>
              <span style={{ fontSize: 24, fontWeight: 700, color: '#6b7280' }}>₹</span>
              <input className="input" type="number" min="1" value={fare} onChange={e => setFare(e.target.value)} style={{ fontSize: 24, fontWeight: 700 }} />
            </div>
          </div>
          <button className="btn btn-primary btn-block" onClick={handleSave} disabled={loading}>
            {loading ? <div className="spinner"/> : 'Save Fare'}
          </button>
        </div>
        <div className="card" style={{ maxWidth: 440, marginTop: 16 }}>
          <h3 style={{ fontWeight: 600, marginBottom: 8 }}>Quick Presets</h3>
          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
            {[50, 75, 100, 150, 200].map(p => (
              <button key={p} className={`btn ${fare == p ? 'btn-primary' : 'btn-secondary'}`} onClick={() => setFare(String(p))}>₹{p}</button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
