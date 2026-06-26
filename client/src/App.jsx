import React from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider, useAuth } from './contexts/AuthContext';
import { SocketProvider } from './contexts/SocketContext';

import LoginPage from './pages/LoginPage';
import PassengerHome from './pages/passenger/HomePage';
import PassengerHistory from './pages/passenger/HistoryPage';
import DriverHome from './pages/driver/HomePage';
import DriverEarnings from './pages/driver/EarningsPage';
import AdminDashboard from './pages/admin/DashboardPage';
import AdminDrivers from './pages/admin/DriversPage';
import AdminRideLogs from './pages/admin/RideLogsPage';
import AdminFare from './pages/admin/FareSettingsPage';
import AdminLiveMap from './pages/admin/LiveMapPage';

function ProtectedRoute({ children, roles }) {
  const { user, loading } = useAuth();
  if (loading) return <div style={{display:'flex',justifyContent:'center',alignItems:'center',height:'100vh'}}><div className="spinner"/></div>;
  if (!user) return <Navigate to="/login" replace />;
  if (roles && !roles.includes(user.role)) return <Navigate to="/login" replace />;
  return children;
}

function RoleRedirect() {
  const { user } = useAuth();
  if (!user) return <Navigate to="/login" replace />;
  if (user.role === 'passenger') return <Navigate to="/passenger" replace />;
  if (user.role === 'driver') return <Navigate to="/driver" replace />;
  if (user.role === 'admin') return <Navigate to="/admin" replace />;
  return <Navigate to="/login" replace />;
}

export default function App() {
  return (
    <AuthProvider>
      <SocketProvider>
        <BrowserRouter>
          <Routes>
            <Route path="/login" element={<LoginPage />} />
            <Route path="/" element={<RoleRedirect />} />

            {/* Passenger */}
            <Route path="/passenger" element={<ProtectedRoute roles={['passenger']}><PassengerHome /></ProtectedRoute>} />
            <Route path="/passenger/history" element={<ProtectedRoute roles={['passenger']}><PassengerHistory /></ProtectedRoute>} />

            {/* Driver */}
            <Route path="/driver" element={<ProtectedRoute roles={['driver']}><DriverHome /></ProtectedRoute>} />
            <Route path="/driver/earnings" element={<ProtectedRoute roles={['driver']}><DriverEarnings /></ProtectedRoute>} />

            {/* Admin */}
            <Route path="/admin" element={<ProtectedRoute roles={['admin']}><AdminDashboard /></ProtectedRoute>} />
            <Route path="/admin/drivers" element={<ProtectedRoute roles={['admin']}><AdminDrivers /></ProtectedRoute>} />
            <Route path="/admin/rides" element={<ProtectedRoute roles={['admin']}><AdminRideLogs /></ProtectedRoute>} />
            <Route path="/admin/fare" element={<ProtectedRoute roles={['admin']}><AdminFare /></ProtectedRoute>} />
            <Route path="/admin/live" element={<ProtectedRoute roles={['admin']}><AdminLiveMap /></ProtectedRoute>} />
          </Routes>
        </BrowserRouter>
      </SocketProvider>
    </AuthProvider>
  );
}
