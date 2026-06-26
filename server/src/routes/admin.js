const router = require('express').Router();
const bcrypt = require('bcryptjs');
const db = require('../db');
const { auth } = require('../middleware/auth');

const adminOnly = auth(['admin']);

// Dashboard stats
router.get('/dashboard', adminOnly, (req, res) => {
  const totalRides = db.prepare("SELECT COUNT(*) as c FROM rides").get().c;
  const totalRevenue = db.prepare("SELECT COALESCE(SUM(fare),0) as s FROM rides WHERE status='completed'").get().s;
  const activeRides = db.prepare("SELECT COUNT(*) as c FROM rides WHERE status IN ('accepted','otp_pending','in_progress')").get().c;
  const onlineDrivers = db.prepare("SELECT COUNT(*) as c FROM driver_profiles WHERE status IN ('online','on_ride')").get().c;
  const completedRides = db.prepare("SELECT COUNT(*) as c FROM rides WHERE status='completed'").get().c;
  const baseFare = db.prepare("SELECT value FROM settings WHERE key='base_fare'").get().value;

  res.json({
    totalRides, totalRevenue, activeRides, onlineDrivers,
    completionRate: totalRides ? Math.round((completedRides / totalRides) * 100) : 0,
    baseFare: Number(baseFare)
  });
});

// List all drivers
router.get('/drivers', adminOnly, (req, res) => {
  const drivers = db.prepare(`
    SELECT u.id, u.name, u.email, u.phone, u.created_at,
           dp.id as driver_profile_id, dp.license_number, dp.status, dp.rating, dp.total_rides,
           v.registration_number, v.vehicle_type, v.base_zone
    FROM users u
    JOIN driver_profiles dp ON dp.user_id = u.id
    LEFT JOIN vehicles v ON v.driver_id = dp.id AND v.is_active=1
    WHERE u.role='driver'
    ORDER BY u.created_at DESC
  `).all();
  res.json(drivers);
});

// Add driver
router.post('/drivers', adminOnly, (req, res) => {
  const { name, email, phone, license_number, registration_number, vehicle_type, base_zone } = req.body;
  if (!name || !email || !license_number || !registration_number || !vehicle_type) {
    return res.status(400).json({ error: 'All required fields must be provided' });
  }
  if (db.prepare("SELECT id FROM users WHERE email=?").get(email)) {
    return res.status(409).json({ error: 'Email already registered' });
  }
  const addDriver = db.transaction(() => {
    const u = db.prepare("INSERT INTO users (name, phone, email, role) VALUES (?,?,?,?)").run(name, phone || null, email, 'driver');
    const dp = db.prepare("INSERT INTO driver_profiles (user_id, license_number) VALUES (?,?)").run(u.lastInsertRowid, license_number);
    db.prepare("INSERT INTO vehicles (driver_id, registration_number, vehicle_type, base_zone) VALUES (?,?,?,?)")
      .run(dp.lastInsertRowid, registration_number, vehicle_type, base_zone || 'Mumbai Central');
    return db.prepare(`
      SELECT u.id, u.name, u.email, u.phone, dp.license_number, dp.status, v.registration_number, v.vehicle_type
      FROM users u JOIN driver_profiles dp ON dp.user_id=u.id JOIN vehicles v ON v.driver_id=dp.id
      WHERE u.id=?
    `).get(u.lastInsertRowid);
  });
  res.status(201).json(addDriver());
});

// Update driver
router.patch('/drivers/:id', adminOnly, (req, res) => {
  const { name, license_number, is_active } = req.body;
  if (name) db.prepare("UPDATE users SET name=? WHERE id=?").run(name, req.params.id);
  if (license_number) db.prepare("UPDATE driver_profiles SET license_number=? WHERE user_id=?").run(license_number, req.params.id);
  res.json({ success: true });
});

// Deactivate driver
router.delete('/drivers/:id', adminOnly, (req, res) => {
  db.prepare("UPDATE driver_profiles SET status='offline' WHERE user_id=?").run(req.params.id);
  res.json({ success: true });
});

// All ride logs
router.get('/rides', adminOnly, (req, res) => {
  const rides = db.prepare(`
    SELECT r.*,
           p.name as passenger_name, p.phone as passenger_phone,
           du.name as driver_name, du.phone as driver_phone,
           v.registration_number, v.vehicle_type
    FROM rides r
    LEFT JOIN users p ON p.id=r.passenger_id
    LEFT JOIN driver_profiles dp ON dp.id=r.driver_id
    LEFT JOIN users du ON du.id=dp.user_id
    LEFT JOIN vehicles v ON v.id=r.vehicle_id
    ORDER BY r.created_at DESC
    LIMIT 200
  `).all();
  res.json(rides);
});

// Active rides for live map
router.get('/live', adminOnly, (req, res) => {
  const rides = db.prepare(`
    SELECT r.id, r.pickup_lat, r.pickup_lng, r.drop_lat, r.drop_lng,
           r.pickup_address, r.drop_address, r.status,
           p.name as passenger_name,
           du.name as driver_name,
           dp.current_lat as driver_lat, dp.current_lng as driver_lng,
           v.registration_number
    FROM rides r
    LEFT JOIN users p ON p.id=r.passenger_id
    LEFT JOIN driver_profiles dp ON dp.id=r.driver_id
    LEFT JOIN users du ON du.id=dp.user_id
    LEFT JOIN vehicles v ON v.id=r.vehicle_id
    WHERE r.status IN ('accepted','otp_pending','in_progress')
  `).all();
  res.json(rides);
});

// Fare settings
router.get('/fare', adminOnly, (req, res) => {
  const v = db.prepare("SELECT value FROM settings WHERE key='base_fare'").get();
  res.json({ baseFare: Number(v.value) });
});

router.put('/fare', adminOnly, (req, res) => {
  const { baseFare } = req.body;
  if (!baseFare || baseFare < 1) return res.status(400).json({ error: 'Invalid fare' });
  db.prepare("UPDATE settings SET value=? WHERE key='base_fare'").run(String(baseFare));
  res.json({ baseFare: Number(baseFare) });
});

module.exports = router;
