import React, { useEffect, useState } from 'react';
import axios from 'axios';
import MapView from '../../components/MapView';
import { Sidebar } from './DashboardPage';
import { useSocket } from '../../contexts/SocketContext';

export default function AdminLiveMap() {
  const { socket } = useSocket();
  const [rides, setRides] = useState([]);
  const [driverLocs, setDriverLocs] = useState({}); // driverUserId -> {lat,lng}

  const fetchLive = () => {
    axios.get('/api/admin/live').then(({ data }) => setRides(data));
  };

  useEffect(() => {
    fetchLive();
    const iv = setInterval(fetchLive, 5000);
    return () => clearInterval(iv);
  }, []);

  useEffect(() => {
    if (!socket) return;
    socket.on('driver:location', ({ lat, lng, driverUserId }) => {
      if (driverUserId) setDriverLocs(prev => ({ ...prev, [driverUserId]: { lat, lng } }));
    });
    return () => socket.off('driver:location');
  }, [socket]);

  return (
    <div className="admin-layout">
      <Sidebar active="/admin/live" />
      <div className="admin-content" style={{ padding: 0 }}>
        <div style={{ padding: '16px 24px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderBottom: '1px solid #e5e7eb', background: '#fff' }}>
          <h1 style={{ fontSize: 22, fontWeight: 800 }}>Live Map</h1>
          <span className="badge badge-success pulse">● {rides.length} Active Rides</span>
        </div>
        <div style={{ height: 'calc(100vh - 61px)', position: 'relative' }}>
          <MapView
            center={[19.076, 72.877]}
            zoom={13}
            drivers={rides.map((ride) => ({
              id: ride.id,
              lat: (driverLocs[ride.driver_user_id] || { lat: ride.driver_lat }).lat,
              lng: (driverLocs[ride.driver_user_id] || { lng: ride.driver_lng }).lng,
              name: ride.driver_name,
              registration_number: ride.registration_number,
              passenger_name: ride.passenger_name,
              status: ride.status,
            }))}
          />
        </div>
        {rides.length === 0 && (
          <div style={{ position: 'absolute', bottom: 80, left: '50%', transform: 'translateX(-50%)', background: '#fff', padding: '12px 24px', borderRadius: 10, boxShadow: '0 4px 12px rgba(0,0,0,0.15)', fontSize: 14, color: '#6b7280' }}>
            No active rides right now
          </div>
        )}
      </div>
    </div>
  );
}
