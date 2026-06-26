import React, { useState, useEffect, useRef } from 'react';
import { Link } from 'react-router-dom';
import axios from 'axios';
import { useAuth } from '../../contexts/AuthContext';
import { useSocket } from '../../contexts/SocketContext';

export default function DriverHome() {
  const { user, logout } = useAuth();
  const { socket } = useSocket();
  const [profile, setProfile] = useState(null);
  const [online, setOnline] = useState(false);
  const [ride, setRide] = useState(null);
  const [request, setRequest] = useState(null);
  const [otpInput, setOtpInput] = useState('');
  const [otpError, setOtpError] = useState('');
  const [timer, setTimer] = useState(15);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const timerRef = useRef(null);
  const locationRef = useRef(null);

  useEffect(() => {
    axios.get('/api/drivers/profile').then(({ data }) => {
      setProfile(data);
      setOnline(data.status === 'online' || data.status === 'on_ride');
    });
    axios.get('/api/rides/current').then(({ data }) => {
      if (data) setRide(data);
    }).catch(() => {});
  }, []);

  // Socket events
  useEffect(() => {
    if (!socket) return;

    socket.on('ride:new_request', (req) => {
      if (!online) return;
      setRequest(req);
      setTimer(15);
      // Start countdown
      clearInterval(timerRef.current);
      timerRef.current = setInterval(() => {
        setTimer(t => {
          if (t <= 1) { clearInterval(timerRef.current); setRequest(null); return 0; }
          return t - 1;
        });
      }, 1000);
    });

    socket.on('ride:cancelled', () => {
      setRide(null);
      setRequest(null);
      setOtpInput('');
    });

    return () => {
      socket.off('ride:new_request');
      socket.off('ride:cancelled');
      clearInterval(timerRef.current);
    };
  }, [socket, online]);

  // Send GPS location every 3 seconds when online
  useEffect(() => {
    if (!online || !socket) { clearInterval(locationRef.current); return; }

    const sendLocation = () => {
      if (!navigator.geolocation) return;
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          const { latitude: lat, longitude: lng } = pos.coords;
          socket.emit('driver:location', { lat, lng, rideId: ride?.id });
          axios.patch('/api/drivers/status', { status: 'online' }).catch(() => {});
        },
        () => {
          // Simulate location near Mumbai if GPS not available
          const baseLat = 19.076 + (Math.random() - 0.5) * 0.01;
          const baseLng = 72.877 + (Math.random() - 0.5) * 0.01;
          socket.emit('driver:location', { lat: baseLat, lng: baseLng, rideId: ride?.id || null });
        }
      );
    };

    sendLocation();
    locationRef.current = setInterval(sendLocation, 3000);
    return () => clearInterval(locationRef.current);
  }, [online, socket, ride]);

  const toggleOnline = async () => {
    const newStatus = online ? 'offline' : 'online';
    try {
      await axios.patch('/api/drivers/status', { status: newStatus });
      setOnline(!online);
      setProfile(p => ({ ...p, status: newStatus }));
    } catch (e) {
      setError(e.response?.data?.error || 'Failed to update status');
    }
  };

  const acceptRide = async () => {
    clearInterval(timerRef.current);
    setLoading(true);
    try {
      const { data } = await axios.patch(`/api/rides/${request.rideId}/accept`);
      setRide(data);
      setRequest(null);
    } catch (e) {
      setError(e.response?.data?.error || 'Could not accept ride');
      setRequest(null);
    } finally { setLoading(false); }
  };

  const declineRide = () => {
    clearInterval(timerRef.current);
    setRequest(null);
  };

  const verifyOtp = async () => {
    setOtpError('');
    setLoading(true);
    try {
      await axios.patch(`/api/rides/${ride.id}/verify-otp`, { otp: otpInput });
      setRide(r => ({ ...r, status: 'in_progress' }));
      setOtpInput('');
    } catch (e) {
      setOtpError(e.response?.data?.error || 'Incorrect OTP');
    } finally { setLoading(false); }
  };

  const completeRide = async () => {
    setLoading(true);
    try {
      await axios.patch(`/api/rides/${ride.id}/complete`);
      setRide(null);
      setOnline(true);
    } catch (e) {
      setError(e.response?.data?.error || 'Failed to complete ride');
    } finally { setLoading(false); }
  };

  return (
    <div className="page">
      <div className="header">
        <span className="header-logo">Auto<span>Book</span> 🛺</span>
        <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
          <Link to="/driver/earnings" className="btn btn-secondary btn-sm">Earnings</Link>
          <button className="btn btn-secondary btn-sm" onClick={logout}>Logout</button>
        </div>
      </div>

      <div className="container" style={{ paddingTop: 16 }}>
        {error && <div className="alert alert-error" onClick={() => setError('')}>{error}</div>}

        {/* Profile card */}
        {profile && (
          <div className="card" style={{ marginBottom: 16 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <div>
                <h3 style={{ fontWeight: 700, fontSize: 18 }}>{profile.name}</h3>
                <p style={{ color: '#6b7280', fontSize: 14 }}>{profile.vehicle_type} • {profile.registration_number}</p>
                <p style={{ fontSize: 13, color: '#9ca3af' }}>📋 {profile.license_number}</p>
              </div>
              <div style={{ textAlign: 'right' }}>
                <p style={{ fontSize: 13, color: '#6b7280' }}>⭐ {profile.rating}</p>
                <p style={{ fontSize: 13, color: '#6b7280' }}>{profile.total_rides} rides</p>
              </div>
            </div>
          </div>
        )}

        {/* Online toggle */}
        {!ride && !request && (
          <div className="card" style={{ textAlign: 'center', marginBottom: 16, padding: 32 }}>
            <div style={{ fontSize: 64, marginBottom: 16 }}>{online ? '🟢' : '🔴'}</div>
            <h2 style={{ fontSize: 22, fontWeight: 800, marginBottom: 8 }}>
              You're {online ? 'Online' : 'Offline'}
            </h2>
            <p style={{ color: '#6b7280', marginBottom: 24 }}>
              {online ? 'Waiting for ride requests...' : 'Go online to receive ride requests'}
            </p>
            <button
              className={`btn btn-lg btn-block ${online ? 'btn-danger' : 'btn-success'}`}
              onClick={toggleOnline}
            >
              {online ? '● Go Offline' : '● Go Online'}
            </button>
          </div>
        )}

        {/* Incoming request */}
        {request && !ride && (
          <div className="card" style={{ border: '2px solid #f97316', padding: 24, marginBottom: 16 }}>
            <div style={{ textAlign: 'center', marginBottom: 20 }}>
              <div style={{ fontSize: 48 }}>📨</div>
              <h2 style={{ fontSize: 20, fontWeight: 800, marginTop: 8 }}>New Ride Request!</h2>
            </div>
            <div style={{ marginBottom: 16 }}>
              <p style={{ fontSize: 14, color: '#6b7280', marginBottom: 4 }}>Pickup</p>
              <p style={{ fontWeight: 600 }}>{request.pickup_address || `${Number(request.pickup_lat).toFixed(4)}, ${Number(request.pickup_lng).toFixed(4)}`}</p>
              <p style={{ fontSize: 14, color: '#6b7280', marginTop: 12, marginBottom: 4 }}>Drop</p>
              <p style={{ fontWeight: 600 }}>{request.drop_address || `${Number(request.drop_lat).toFixed(4)}, ${Number(request.drop_lng).toFixed(4)}`}</p>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
              <span style={{ fontSize: 24, fontWeight: 800, color: '#f97316' }}>₹{request.fare}</span>
              <span style={{ fontSize: 18, fontWeight: 700, color: timer <= 5 ? '#ef4444' : '#374151' }}>{timer}s</span>
            </div>
            <div className="timer-bar" style={{ marginBottom: 20 }}>
              <div className="timer-fill" style={{ width: `${(timer / 15) * 100}%`, background: timer <= 5 ? '#ef4444' : '#f97316' }} />
            </div>
            <div style={{ display: 'flex', gap: 12 }}>
              <button className="btn btn-danger" style={{ flex: 1 }} onClick={declineRide}>Decline</button>
              <button className="btn btn-success" style={{ flex: 2 }} onClick={acceptRide} disabled={loading}>
                {loading ? <div className="spinner"/> : '✓ Accept Ride'}
              </button>
            </div>
          </div>
        )}

        {/* Active ride */}
        {ride && (
          <div>
            <div className="card" style={{ marginBottom: 16 }}>
              <span className={`badge ${ride.status === 'in_progress' ? 'badge-success' : 'badge-info'}`} style={{ marginBottom: 12 }}>
                {ride.status === 'accepted' && '🚗 Head to pickup'}
                {ride.status === 'otp_pending' && '🔑 Waiting for OTP'}
                {ride.status === 'in_progress' && '🛺 Ride in progress'}
              </span>
              <h3 style={{ fontWeight: 700, fontSize: 18 }}>{ride.passenger_name}</h3>
              <p style={{ color: '#6b7280', fontSize: 14 }}>📞 {ride.passenger_phone}</p>
              <div className="divider" />
              <p style={{ fontSize: 13, color: '#6b7280' }}>Pickup</p>
              <p style={{ fontWeight: 600 }}>{ride.pickup_address || `${Number(ride.pickup_lat).toFixed(4)}, ${Number(ride.pickup_lng).toFixed(4)}`}</p>
              <p style={{ fontSize: 13, color: '#6b7280', marginTop: 8 }}>Drop</p>
              <p style={{ fontWeight: 600 }}>{ride.drop_address || `${Number(ride.drop_lat).toFixed(4)}, ${Number(ride.drop_lng).toFixed(4)}`}</p>
              <p style={{ fontSize: 22, fontWeight: 800, color: '#f97316', marginTop: 12 }}>₹{ride.fare}</p>
            </div>

            {/* OTP verification */}
            {ride.status !== 'in_progress' && (
              <div className="card" style={{ marginBottom: 16 }}>
                <h4 style={{ fontWeight: 600, marginBottom: 12 }}>🔑 Enter OTP from passenger</h4>
                {otpError && <div className="alert alert-error">{otpError}</div>}
                <input
                  className="input"
                  type="tel"
                  placeholder="4-digit OTP"
                  value={otpInput}
                  onChange={e => setOtpInput(e.target.value)}
                  maxLength={4}
                  style={{ textAlign: 'center', fontSize: 28, letterSpacing: 12, fontWeight: 800, marginBottom: 12 }}
                />
                <button className="btn btn-primary btn-block" onClick={verifyOtp} disabled={otpInput.length < 4 || loading}>
                  {loading ? <div className="spinner"/> : 'Verify OTP & Start Ride'}
                </button>
              </div>
            )}

            {ride.status === 'in_progress' && (
              <div className="card">
                <div style={{ textAlign: 'center', padding: '12px 0', marginBottom: 16 }}>
                  <div style={{ fontSize: 48 }}>🛺</div>
                  <p style={{ fontWeight: 600, marginTop: 8 }}>Ride is in progress</p>
                  <p style={{ color: '#6b7280', fontSize: 13 }}>Drive safely to the destination</p>
                </div>
                <button className="btn btn-danger btn-block btn-lg" onClick={completeRide} disabled={loading}>
                  {loading ? <div className="spinner"/> : '🏁 End Ride'}
                </button>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
