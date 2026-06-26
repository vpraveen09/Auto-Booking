import React, { useEffect, useState } from 'react';
import axios from 'axios';
import { Sidebar } from './DashboardPage';

const ZONES = ['Mumbai Central', 'Andheri', 'Borivali', 'Thane', 'Navi Mumbai', 'Dadar'];
const TYPES = ['CNG Auto', 'Electric Auto', 'Petrol Auto'];

export default function AdminDrivers() {
  const [drivers, setDrivers] = useState([]);
  const [showModal, setShowModal] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [form, setForm] = useState({ name: '', email: '', phone: '', license_number: '', registration_number: '', vehicle_type: 'CNG Auto', base_zone: 'Mumbai Central' });

  const fetchDrivers = () => axios.get('/api/admin/drivers').then(({ data }) => setDrivers(data));
  useEffect(() => { fetchDrivers(); }, []);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError(''); setSuccess('');
    setLoading(true);
    try {
      await axios.post('/api/admin/drivers', form);
      setSuccess('Driver added successfully! They can now login with their email.');
      setShowModal(false);
      setForm({ name: '', phone: '', license_number: '', registration_number: '', vehicle_type: 'CNG Auto', base_zone: 'Mumbai Central' });
      fetchDrivers();
    } catch (e) {
      setError(e.response?.data?.error || 'Failed to add driver');
    } finally { setLoading(false); }
  };

  const statusBadge = (s) => {
    if (s === 'online') return <span className="badge badge-success">● Online</span>;
    if (s === 'on_ride') return <span className="badge badge-info">🛺 On Ride</span>;
    return <span className="badge badge-gray">○ Offline</span>;
  };

  return (
    <div className="admin-layout">
      <Sidebar active="/admin/drivers" />
      <div className="admin-content">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 24 }}>
          <h1 style={{ fontSize: 24, fontWeight: 800 }}>Drivers & Vehicles</h1>
          <button className="btn btn-primary" onClick={() => setShowModal(true)}>+ Add Driver</button>
        </div>

        {success && <div className="alert alert-success">{success}</div>}

        <div className="card" style={{ padding: 0, overflow: 'hidden' }}>
          <table>
            <thead>
              <tr>
                <th>Driver</th>
                <th>Email</th>
                <th>License</th>
                <th>Vehicle</th>
                <th>Zone</th>
                <th>Status</th>
                <th>Rides</th>
                <th>Rating</th>
              </tr>
            </thead>
            <tbody>
              {drivers.length === 0 && (
                <tr><td colSpan={8} style={{ textAlign: 'center', padding: 40, color: '#6b7280' }}>No drivers yet. Add your first driver!</td></tr>
              )}
              {drivers.map(d => (
                <tr key={d.id}>
                  <td style={{ fontWeight: 600 }}>{d.name}</td>
                  <td>{d.email || d.phone}</td>
                  <td style={{ fontSize: 13, color: '#6b7280' }}>{d.license_number}</td>
                  <td>
                    <div style={{ fontWeight: 500 }}>{d.registration_number}</div>
                    <div style={{ fontSize: 12, color: '#6b7280' }}>{d.vehicle_type}</div>
                  </td>
                  <td style={{ fontSize: 13 }}>{d.base_zone}</td>
                  <td>{statusBadge(d.status)}</td>
                  <td>{d.total_rides}</td>
                  <td>⭐ {d.rating}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* Add Driver Modal */}
        {showModal && (
          <div className="modal-overlay" onClick={e => e.target === e.currentTarget && setShowModal(false)}>
            <div className="modal">
              <h2 className="modal-title">Add New Driver</h2>
              {error && <div className="alert alert-error">{error}</div>}
              <form onSubmit={handleSubmit}>
                <div className="grid-2">
                  <div className="form-group">
                    <label className="label">Driver Full Name *</label>
                    <input className="input" required value={form.name} onChange={e => setForm(f => ({...f, name: e.target.value}))} placeholder="Rajesh Kumar" />
                  </div>
                  <div className="form-group">
                    <label className="label">Email *</label>
                    <input className="input" required type="email" value={form.email} onChange={e => setForm(f => ({...f, email: e.target.value}))} placeholder="driver@example.com" />
                  </div>
                  <div className="form-group">
                    <label className="label">Contact Number</label>
                    <input className="input" type="tel" maxLength={10} value={form.phone} onChange={e => setForm(f => ({...f, phone: e.target.value}))} placeholder="Optional phone" />
                  </div>
                  <div className="form-group">
                    <label className="label">License Number *</label>
                    <input className="input" required value={form.license_number} onChange={e => setForm(f => ({...f, license_number: e.target.value}))} placeholder="MH1234567" />
                  </div>
                  <div className="form-group">
                    <label className="label">Vehicle Registration *</label>
                    <input className="input" required value={form.registration_number} onChange={e => setForm(f => ({...f, registration_number: e.target.value}))} placeholder="MH12AB1234" />
                  </div>
                  <div className="form-group">
                    <label className="label">Vehicle Type *</label>
                    <select className="input" value={form.vehicle_type} onChange={e => setForm(f => ({...f, vehicle_type: e.target.value}))}>
                      {TYPES.map(t => <option key={t}>{t}</option>)}
                    </select>
                  </div>
                  <div className="form-group">
                    <label className="label">Base Zone *</label>
                    <select className="input" value={form.base_zone} onChange={e => setForm(f => ({...f, base_zone: e.target.value}))}>
                      {ZONES.map(z => <option key={z}>{z}</option>)}
                    </select>
                  </div>
                </div>
                <div style={{ display: 'flex', gap: 12, marginTop: 8 }}>
                  <button type="button" className="btn btn-secondary" style={{ flex: 1 }} onClick={() => setShowModal(false)}>Cancel</button>
                  <button type="submit" className="btn btn-primary" style={{ flex: 2 }} disabled={loading}>
                    {loading ? <div className="spinner"/> : 'Add Driver'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
