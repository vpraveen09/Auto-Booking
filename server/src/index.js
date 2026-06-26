require('dotenv').config();
const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const cors = require('cors');
const db = require('./db');

const app = express();
const server = http.createServer(app);
const io = new Server(server, { cors: { origin: '*' } });

app.use(cors());
app.use(express.json());

// Routes
app.use('/api/auth', require('./routes/auth'));
app.use('/api/admin', require('./routes/admin'));
app.use('/api/rides', require('./routes/rides'));
app.use('/api/drivers', require('./routes/drivers'));

// Shared state
const connectedUsers = new Map(); // userId (string) -> socketId
app.set('io', io);
app.set('connectedUsers', connectedUsers);

io.on('connection', (socket) => {
  socket.on('auth', ({ userId, role }) => {
    socket.userId = String(userId);
    socket.role = role;
    connectedUsers.set(String(userId), socket.id);

    if (role === 'admin') socket.join('admin');
    if (role === 'driver') socket.join('drivers');
  });

  // Driver sends location update
  socket.on('driver:location', ({ lat, lng, rideId }) => {
    if (!socket.userId) return;
    // Update DB
    db.prepare("UPDATE driver_profiles SET current_lat=?, current_lng=? WHERE user_id=?")
      .run(lat, lng, socket.userId);

    if (rideId) {
      db.prepare("INSERT INTO location_pings (ride_id, driver_id, lat, lng) SELECT ?,id,?,? FROM driver_profiles WHERE user_id=?")
        .run(rideId, lat, lng, socket.userId);

      const ride = db.prepare("SELECT passenger_id FROM rides WHERE id=?").get(rideId);
      if (ride) {
        const passengerSocketId = connectedUsers.get(String(ride.passenger_id));
        if (passengerSocketId) {
          io.to(passengerSocketId).emit('driver:location', { lat, lng, rideId });
        }
      }
      io.to('admin').emit('driver:location', { lat, lng, rideId, driverUserId: socket.userId });
    }
  });

  socket.on('disconnect', () => {
    if (socket.userId) {
      connectedUsers.delete(socket.userId);
      if (socket.role === 'driver') {
        // Only go offline if not on active ride
        const dp = db.prepare("SELECT id, status FROM driver_profiles WHERE user_id=?").get(socket.userId);
        if (dp && dp.status === 'online') {
          db.prepare("UPDATE driver_profiles SET status='offline' WHERE user_id=?").run(socket.userId);
        }
      }
    }
  });
});

const PORT = process.env.PORT || 3001;
server.listen(PORT, () => console.log(`AutoBook server running on port ${PORT}`));
