import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import axios from 'axios';
import { useAuth } from '../contexts/AuthContext';

export default function LoginPage() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const [mode, setMode] = useState('passenger'); // passenger | driver | admin
  const [step, setStep] = useState(1);
  const [phone, setPhone] = useState('');
  const [passengerPhone, setPassengerPhone] = useState('');
  const [otp, setOtp] = useState('');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [otpHint, setOtpHint] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const requestOtp = async () => {
    setError('');
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(phone)) { setError('Enter a valid email address'); return; }
    if (mode === 'passenger' && !/^[0-9]{10}$/.test(passengerPhone)) {
      setError('Enter a valid 10-digit phone number');
      return;
    }
    setLoading(true);
    try {
      const { data } = await axios.post('/api/auth/request-otp', { email: phone, role: mode });
      setOtpHint(data.otp); // demo: show OTP (only in non-production or when SHOW_OTP=true)
      setStep(2);
    } catch (e) {
      setError(e.response?.data?.error || 'Failed to send OTP');
    } finally { setLoading(false); }
  };

  const verifyOtp = async () => {
    setError('');
    setLoading(true);
    try {
      const { data } = await axios.post('/api/auth/verify-otp', { email: phone, phone: passengerPhone, otp, name, role: mode });
      if (mode === 'driver' && data.user.role !== 'driver') {
        throw new Error('Driver login failed for this account');
      }
      login(data.user, data.token);
      navigate(mode === 'driver' ? '/driver' : '/passenger');
    } catch (e) {
      setError(e.response?.data?.error || e.message || 'Invalid OTP');
    } finally { setLoading(false); }
  };

  const adminLogin = async () => {
    setError('');
    setLoading(true);
    try {
      const { data } = await axios.post('/api/auth/admin/login', { email, password });
      login(data.user, data.token);
      navigate('/admin');
    } catch (e) {
      setError(e.response?.data?.error || 'Invalid credentials');
    } finally { setLoading(false); }
  };

  return (
    <div style={{ minHeight: '100vh', background: 'linear-gradient(135deg, #fff7ed 0%, #fed7aa 100%)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 20 }}>
      <div style={{ width: '100%', maxWidth: 400 }}>
        <div style={{ textAlign: 'center', marginBottom: 32 }}>
          <div style={{ fontSize: 48, marginBottom: 8 }}>🛺</div>
          <h1 style={{ fontSize: 32, fontWeight: 900, color: '#f97316' }}>AutoBook</h1>
          <p style={{ color: '#6b7280', fontSize: 15 }}>Auto-Rickshaw Booking Platform</p>
        </div>

        <div className="card">
          {/* Mode toggle */}
          <div style={{ display: 'flex', background: '#f3f4f6', borderRadius: 8, padding: 4, marginBottom: 24, gap: 4 }}>
            {['passenger','driver','admin'].map(m => (
              <button key={m} onClick={() => { setMode(m); setStep(1); setError(''); }}
                style={{ flex: 1, padding: '8px 0', border: 'none', borderRadius: 6, fontWeight: 600, fontSize: 13, cursor: 'pointer',
                  background: mode === m ? '#fff' : 'transparent',
                  color: mode === m ? '#f97316' : '#6b7280',
                  boxShadow: mode === m ? '0 1px 3px rgba(0,0,0,0.1)' : 'none',
                  transition: 'all 0.15s', fontFamily: 'inherit' }}>
                {m.charAt(0).toUpperCase() + m.slice(1)}
              </button>
            ))}
          </div>

          {error && <div className="alert alert-error">{error}</div>}

          {/* Admin login */}
          {mode === 'admin' && (
            <div>
              <div className="form-group">
                <label className="label">Email</label>
                <input className="input" type="email" placeholder="admin@autobook.com" value={email} onChange={e => setEmail(e.target.value)} />
              </div>
              <div className="form-group">
                <label className="label">Password</label>
                <input className="input" type="password" placeholder="••••••••" value={password} onChange={e => setPassword(e.target.value)}
                  onKeyDown={e => e.key === 'Enter' && adminLogin()} />
              </div>
              <p style={{ fontSize: 12, color: '#6b7280', marginBottom: 16 }}>Demo: admin@autobook.com / admin123</p>
              <button className="btn btn-primary btn-block btn-lg" onClick={adminLogin} disabled={loading}>
                {loading ? <div className="spinner"/> : 'Login as Admin'}
              </button>
            </div>
          )}

          {/* Passenger / Driver OTP login */}
          {mode !== 'admin' && step === 1 && (
            <div>
              {mode === 'passenger' && (
                <>
                  <div className="form-group">
                    <label className="label">Your Name</label>
                    <input className="input" placeholder="Enter your name" value={name} onChange={e => setName(e.target.value)} />
                  </div>
                  <div className="form-group">
                    <label className="label">Phone</label>
                    <input className="input" type="tel" placeholder="10-digit phone number" value={passengerPhone} onChange={e => setPassengerPhone(e.target.value)} />
                  </div>
                </>
              )}
              <div className="form-group">
                <label className="label">Email</label>
                <input className="input" type="email" placeholder="you@example.com" value={phone} onChange={e => setPhone(e.target.value)}
                  onKeyDown={e => e.key === 'Enter' && requestOtp()} />
              </div>
              {mode === 'driver' && <p style={{ fontSize: 13, color: '#6b7280', marginBottom: 16 }}>Provide your registered driver email</p>}
              <button className="btn btn-primary btn-block btn-lg" onClick={requestOtp} disabled={loading}>
                {loading ? <div className="spinner"/> : 'Get OTP'}
              </button>
            </div>
          )}

          {mode !== 'admin' && step === 2 && (
            <div>
              <div style={{ marginBottom: 20, padding: 12, background: '#f0fdf4', borderRadius: 8, border: '1px solid #86efac' }}>
                <p style={{ fontSize: 13, color: '#15803d', fontWeight: 500 }}>OTP sent to {phone}</p>
                {otpHint && <p style={{ fontSize: 20, fontWeight: 800, color: '#15803d', letterSpacing: 8, marginTop: 4 }}>{otpHint}</p>}
              </div>
              <div className="form-group">
                <label className="label">Enter OTP</label>
                <input className="input" type="tel" placeholder="4-digit OTP" value={otp} onChange={e => setOtp(e.target.value)} maxLength={4}
                  style={{ textAlign: 'center', fontSize: 24, letterSpacing: 12, fontWeight: 800 }}
                  onKeyDown={e => e.key === 'Enter' && verifyOtp()} />
              </div>
              <button className="btn btn-primary btn-block btn-lg" onClick={verifyOtp} disabled={loading || otp.length < 4}>
                {loading ? <div className="spinner"/> : 'Verify & Login'}
              </button>
              <button className="btn btn-secondary btn-block" style={{ marginTop: 10 }} onClick={() => { setStep(1); setOtp(''); setOtpHint(''); }}>
                Change Email
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
