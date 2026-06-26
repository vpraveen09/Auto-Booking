const router = require('express').Router();
const db = require('../db');
const { auth } = require('../middleware/auth');

const genOTP = () => String(Math.floor(1000 + Math.random() * 9000));

// Book a ride (passenger)
router.post('/', auth(['passenger']), async (req, res) => {
  const { pickup_lat, pickup_lng, drop_lat, drop_lng, pickup_address, drop_address } = req.body;
  if (!pickup_lat || !drop_lat) return res.status(400).json({ error: 'Pickup and drop required' });

  const existing = db.prepare(
    "SELECT id FROM rides WHERE passenger_id=? AND status NOT IN ('completed','cancelled')"
  ).get(req.user.id);
  if (existing) return res.status(409).json({ error: 'You already have an active ride', rideId: existing.id });

  const fare = Number(db.prepare("SELECT value FROM settings WHERE key='base_fare'").get().value);
  const otp = genOTP();

  const r = db.prepare(`
    INSERT INTO rides (passenger_id, pickup_lat, pickup_lng, drop_lat, drop_lng, pickup_address, drop_address, fare, start_otp)
    VALUES (?,?,?,?,?,?,?,?,?)
  `).run(req.user.id, pickup_lat, pickup_lng, drop_lat, drop_lng, pickup_address || '', drop_address || '', fare, otp);

  const io = req.app.get('io');
  io.to('drivers').emit('ride:new_request', {
    rideId: r.lastInsertRowid,
    pickup_lat, pickup_lng, drop_lat, drop_lng,
    pickup_address, drop_address, fare
  });

  // Send start OTP to passenger email if available. In dev capture preview URL.
  let previewUrl = null;
  try {
    const user = db.prepare("SELECT email, name FROM users WHERE id=?").get(req.user.id);
    if (user?.email) {
      const { sendOtpEmail } = require('../utils/mailer');
      const subject = 'Your AutoBook Ride OTP';
      const text = `Your ride OTP is ${otp}. Share this with the driver to start the ride.`;
      const html = `<p>Hi ${user.name || ''},</p><p>Your ride OTP is <b>${otp}</b>. Share this with the driver to start the ride.</p>`;
      try {
        const result = await sendOtpEmail(user.email, subject, text, html);
        previewUrl = result?.previewUrl || null;
      } catch (e) {
        console.error('sendOtpEmail error', e);
      }
    }
  } catch (e) {
    console.error('Error sending ride OTP email', e);
  }

  const showOtp = process.env.SHOW_OTP === 'true';
  res.status(201).json({ rideId: r.lastInsertRowid, fare, ...(showOtp ? { otp } : {}), ...(previewUrl ? { previewUrl } : {}) });
});

// Get nearby drivers (passenger)
router.get('/nearby', auth(['passenger']), (req, res) => {
  const drivers = db.prepare(`
    SELECT u.name, dp.current_lat, dp.current_lng, dp.rating, dp.total_rides,
           v.registration_number, v.vehicle_type
    FROM driver_profiles dp
    JOIN users u ON u.id=dp.user_id
    JOIN vehicles v ON v.driver_id=dp.id AND v.is_active=1
    WHERE dp.status='online'
    LIMIT 10
  `).all();
  res.json(drivers);
});

// Current active ride
router.get('/current', auth(['passenger','driver','admin']), (req, res) => {
  let ride;
  if (req.user.role === 'passenger') {
    ride = db.prepare(`
      SELECT r.*, u.name as driver_name, u.phone as driver_phone,
             dp.current_lat as driver_lat, dp.current_lng as driver_lng, dp.rating as driver_rating,
             v.registration_number, v.vehicle_type
      FROM rides r
      LEFT JOIN driver_profiles dp ON dp.id=r.driver_id
      LEFT JOIN users u ON u.id=dp.user_id
      LEFT JOIN vehicles v ON v.id=r.vehicle_id
      WHERE r.passenger_id=? AND r.status NOT IN ('completed','cancelled')
      ORDER BY r.created_at DESC LIMIT 1
    `).get(req.user.id);
  } else if (req.user.role === 'driver') {
    const dp = db.prepare("SELECT id FROM driver_profiles WHERE user_id=?").get(req.user.id);
    if (!dp) return res.json(null);
    ride = db.prepare(`
      SELECT r.*, u.name as passenger_name, u.phone as passenger_phone
      FROM rides r
      JOIN users u ON u.id=r.passenger_id
      WHERE r.driver_id=? AND r.status NOT IN ('completed','cancelled')
      ORDER BY r.created_at DESC LIMIT 1
    `).get(dp.id);
  }
  res.json(ride || null);
});

// Driver accepts ride
router.patch('/:id/accept', auth(['driver']), (req, res) => {
  const dp = db.prepare("SELECT id FROM driver_profiles WHERE user_id=?").get(req.user.id);
  if (!dp) return res.status(404).json({ error: 'Driver profile not found' });

  const ride = db.prepare("SELECT * FROM rides WHERE id=? AND status='requested'").get(req.params.id);
  if (!ride) return res.status(404).json({ error: 'Ride not available' });

  const vehicle = db.prepare("SELECT id FROM vehicles WHERE driver_id=? AND is_active=1 LIMIT 1").get(dp.id);

  db.prepare(`
    UPDATE rides SET driver_id=?, vehicle_id=?, status='accepted', accepted_at=CURRENT_TIMESTAMP
    WHERE id=? AND status='requested'
  `).run(dp.id, vehicle?.id, req.params.id);

  db.prepare("UPDATE driver_profiles SET status='on_ride' WHERE id=?").run(dp.id);

  const updatedRide = db.prepare(`
    SELECT r.*, u.name as driver_name, u.phone as driver_phone,
           dp2.current_lat as driver_lat, dp2.current_lng as driver_lng,
           v.registration_number, v.vehicle_type
    FROM rides r
    LEFT JOIN driver_profiles dp2 ON dp2.id=r.driver_id
    LEFT JOIN users u ON u.id=dp2.user_id
    LEFT JOIN vehicles v ON v.id=r.vehicle_id
    WHERE r.id=?
  `).get(req.params.id);

  const io = req.app.get('io');
  const connectedUsers = req.app.get('connectedUsers');
  const passengerSocketId = connectedUsers.get(String(ride.passenger_id));
  if (passengerSocketId) {
    io.to(passengerSocketId).emit('ride:accepted', updatedRide);
  }
  io.to('admin').emit('ride:update', updatedRide);

  res.json(updatedRide);
});

// Driver declines ride
router.patch('/:id/decline', auth(['driver']), (req, res) => {
  res.json({ success: true });
});

// Passenger cancels ride
router.patch('/:id/cancel', auth(['passenger']), (req, res) => {
  const ride = db.prepare("SELECT * FROM rides WHERE id=? AND passenger_id=?").get(req.params.id, req.user.id);
  if (!ride) return res.status(404).json({ error: 'Ride not found' });
  db.prepare("UPDATE rides SET status='cancelled' WHERE id=?").run(req.params.id);
  if (ride.driver_id) {
    db.prepare("UPDATE driver_profiles SET status='online' WHERE id=?").run(ride.driver_id);
  }
  const io = req.app.get('io');
  const connectedUsers = req.app.get('connectedUsers');
  if (ride.driver_id) {
    const dp = db.prepare("SELECT user_id FROM driver_profiles WHERE id=?").get(ride.driver_id);
    const driverSocketId = dp && connectedUsers.get(String(dp.user_id));
    if (driverSocketId) io.to(driverSocketId).emit('ride:cancelled', { rideId: req.params.id });
  }
  res.json({ success: true });
});

// Verify OTP and start ride (driver)
router.patch('/:id/verify-otp', auth(['driver']), (req, res) => {
  const { otp } = req.body;
  const dp = db.prepare("SELECT id FROM driver_profiles WHERE user_id=?").get(req.user.id);
  const ride = db.prepare("SELECT * FROM rides WHERE id=? AND driver_id=?").get(req.params.id, dp?.id);
  if (!ride) return res.status(404).json({ error: 'Ride not found' });
  if (ride.start_otp !== otp) return res.status(400).json({ error: 'Incorrect OTP' });

  db.prepare("UPDATE rides SET status='in_progress', started_at=CURRENT_TIMESTAMP WHERE id=?").run(req.params.id);

  const io = req.app.get('io');
  const connectedUsers = req.app.get('connectedUsers');
  const passengerSocketId = connectedUsers.get(String(ride.passenger_id));
  if (passengerSocketId) io.to(passengerSocketId).emit('ride:started', { rideId: req.params.id });

  res.json({ success: true });
});

// Complete ride (driver)
router.patch('/:id/complete', auth(['driver']), (req, res) => {
  const dp = db.prepare("SELECT id FROM driver_profiles WHERE user_id=?").get(req.user.id);
  const ride = db.prepare("SELECT * FROM rides WHERE id=? AND driver_id=? AND status='in_progress'").get(req.params.id, dp?.id);
  if (!ride) return res.status(404).json({ error: 'Ride not found' });

  db.prepare("UPDATE rides SET status='completed', completed_at=CURRENT_TIMESTAMP WHERE id=?").run(req.params.id);
  db.prepare("UPDATE driver_profiles SET status='online', total_rides=total_rides+1 WHERE id=?").run(dp.id);

  const io = req.app.get('io');
  const connectedUsers = req.app.get('connectedUsers');
  const passengerSocketId = connectedUsers.get(String(ride.passenger_id));
  if (passengerSocketId) io.to(passengerSocketId).emit('ride:completed', { rideId: ride.id, fare: ride.fare });

  res.json({ success: true, fare: ride.fare });
});

// Rate ride (passenger)
router.patch('/:id/rate', auth(['passenger']), (req, res) => {
  const { rating } = req.body;
  const ride = db.prepare("SELECT * FROM rides WHERE id=? AND passenger_id=? AND status='completed'").get(req.params.id, req.user.id);
  if (!ride) return res.status(404).json({ error: 'Ride not found' });
  db.prepare("UPDATE rides SET rating=? WHERE id=?").run(rating, req.params.id);
  if (ride.driver_id) {
    const stats = db.prepare("SELECT AVG(rating) as avg FROM rides WHERE driver_id=? AND rating IS NOT NULL").get(ride.driver_id);
    db.prepare("UPDATE driver_profiles SET rating=? WHERE id=?").run(Math.round(stats.avg * 10) / 10, ride.driver_id);
  }
  res.json({ success: true });
});

// Ride history (passenger)
router.get('/history', auth(['passenger']), (req, res) => {
  const rides = db.prepare(`
    SELECT r.*, u.name as driver_name, v.registration_number, v.vehicle_type
    FROM rides r
    LEFT JOIN driver_profiles dp ON dp.id=r.driver_id
    LEFT JOIN users u ON u.id=dp.user_id
    LEFT JOIN vehicles v ON v.id=r.vehicle_id
    WHERE r.passenger_id=? AND r.status IN ('completed','cancelled')
    ORDER BY r.created_at DESC LIMIT 20
  `).all(req.user.id);
  res.json(rides);
});

module.exports = router;
