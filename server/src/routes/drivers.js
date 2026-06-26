const router = require('express').Router();
const db = require('../db');
const { auth } = require('../middleware/auth');

// Driver profile
router.get('/profile', auth(['driver']), (req, res) => {
  const profile = db.prepare(`
    SELECT u.name, u.phone, dp.license_number, dp.status, dp.rating, dp.total_rides,
           v.registration_number, v.vehicle_type, v.base_zone
    FROM users u
    JOIN driver_profiles dp ON dp.user_id=u.id
    LEFT JOIN vehicles v ON v.driver_id=dp.id AND v.is_active=1
    WHERE u.id=?
  `).get(req.user.id);
  res.json(profile);
});

// Toggle online/offline status
router.patch('/status', auth(['driver']), (req, res) => {
  const { status } = req.body;
  if (!['online','offline'].includes(status)) return res.status(400).json({ error: 'Invalid status' });

  const dp = db.prepare("SELECT id, status FROM driver_profiles WHERE user_id=?").get(req.user.id);
  if (!dp) return res.status(404).json({ error: 'Driver profile not found' });

  // Don't allow offline if on an active ride
  if (status === 'offline' && dp.status === 'on_ride') {
    return res.status(409).json({ error: 'Cannot go offline during an active ride' });
  }

  db.prepare("UPDATE driver_profiles SET status=? WHERE user_id=?").run(status, req.user.id);

  const io = req.app.get('io');
  const socket = req.app.get('io');
  io.to('admin').emit('driver:status_change', { userId: req.user.id, status });

  res.json({ status });
});

// Driver earnings
router.get('/earnings', auth(['driver']), (req, res) => {
  const dp = db.prepare("SELECT id FROM driver_profiles WHERE user_id=?").get(req.user.id);
  if (!dp) return res.json({ today: 0, week: 0, total: 0, rides: [] });

  const today = db.prepare(`
    SELECT COALESCE(SUM(fare),0) as amount, COUNT(*) as count
    FROM rides WHERE driver_id=? AND status='completed' AND date(completed_at)=date('now')
  `).get(dp.id);

  const week = db.prepare(`
    SELECT COALESCE(SUM(fare),0) as amount, COUNT(*) as count
    FROM rides WHERE driver_id=? AND status='completed' AND completed_at >= datetime('now','-7 days')
  `).get(dp.id);

  const total = db.prepare(`
    SELECT COALESCE(SUM(fare),0) as amount, COUNT(*) as count
    FROM rides WHERE driver_id=? AND status='completed'
  `).get(dp.id);

  const recentRides = db.prepare(`
    SELECT r.id, r.fare, r.pickup_address, r.drop_address, r.completed_at,
           u.name as passenger_name
    FROM rides r JOIN users u ON u.id=r.passenger_id
    WHERE r.driver_id=? AND r.status='completed'
    ORDER BY r.completed_at DESC LIMIT 10
  `).all(dp.id);

  res.json({ today: today.amount, week: week.amount, total: total.amount, rides: recentRides });
});

module.exports = router;
