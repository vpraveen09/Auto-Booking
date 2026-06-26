const router = require('express').Router();
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const db = require('../db');
const { sendOtpEmail } = require('../utils/mailer');
const { JWT_SECRET } = require('../middleware/auth');

const sign = (user) => jwt.sign(
  { id: user.id, name: user.name, phone: user.phone, email: user.email, role: user.role },
  JWT_SECRET,
  { expiresIn: '7d' }
);

// Request OTP (passenger registration/login)
router.post('/request-otp', async (req, res) => {
  const { phone, email, role } = req.body;
  // Prefer email-based login for passengers/drivers
  const identifier = email || phone;
  if (!identifier) return res.status(400).json({ error: 'Email or phone required' });

  if (email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return res.status(400).json({ error: 'Valid email required' });

  if (role === 'driver' && email) {
    const user = db.prepare("SELECT * FROM users WHERE email=?").get(email);
    if (!user || user.role !== 'driver') {
      return res.status(404).json({ error: 'Driver account not found for this email' });
    }
  }

  const otp = String(Math.floor(1000 + Math.random() * 9000));
  const expires = Date.now() + 5 * 60 * 1000;
  // store under the identifier column (column named phone in DB)
  db.prepare("INSERT OR REPLACE INTO otp_codes (phone, otp, expires_at) VALUES (?,?,?)").run(identifier, otp, expires);

  console.log(`[OTP] ${identifier} → ${otp}`);
  // Send email if email provided. In development we await and return preview URL.
  let previewUrl = null;
  if (email) {
    const subject = 'Your AutoBook OTP';
    const text = `Your OTP is ${otp}. It expires in 5 minutes.`;
    const html = `<p>Your OTP is <b>${otp}</b>. It expires in 5 minutes.</p>`;
    try {
      const result = await sendOtpEmail(email, subject, text, html);
      previewUrl = result?.previewUrl || null;
    } catch (e) {
      console.error('sendOtpEmail error', e);
    }
  }

  const showOtp = process.env.SHOW_OTP === 'true';
  res.json({ success: true, ...(showOtp ? { otp } : {}), ...(previewUrl ? { previewUrl } : {}) });
});

// Verify OTP
router.post('/verify-otp', (req, res) => {
  const { phone, email, otp, name, role } = req.body;
  const identifier = email || phone;
  if (!identifier) return res.status(400).json({ error: 'Email or phone required' });

  const record = db.prepare("SELECT * FROM otp_codes WHERE phone=?").get(identifier);
  if (!record || record.otp !== otp || Date.now() > record.expires_at) {
    return res.status(400).json({ error: 'Invalid or expired OTP' });
  }
  db.prepare("DELETE FROM otp_codes WHERE phone=?").run(identifier);

  let user;
  if (email) {
    user = db.prepare("SELECT * FROM users WHERE email=?").get(email);
    if (!user) {
      if (role === 'driver') {
        return res.status(404).json({ error: 'Driver account not found for this email' });
      }
      const r = db.prepare("INSERT INTO users (name, email, phone, role) VALUES (?,?,?,?)").run(name || 'Passenger', email, phone || null, 'passenger');
      user = db.prepare("SELECT * FROM users WHERE id=?").get(r.lastInsertRowid);
    } else if (phone && !user.phone) {
      db.prepare("UPDATE users SET phone=? WHERE id=?").run(phone, user.id);
      user.phone = phone;
    }
  } else {
    user = db.prepare("SELECT * FROM users WHERE phone=?").get(phone);
    if (!user) {
      if (role === 'driver') {
        return res.status(404).json({ error: 'Driver account not found for this phone' });
      }
      const r = db.prepare("INSERT INTO users (name, phone, role) VALUES (?,?,?)").run(name || 'Passenger', phone, 'passenger');
      user = db.prepare("SELECT * FROM users WHERE id=?").get(r.lastInsertRowid);
    }
  }

  if (role === 'driver' && user.role !== 'driver') {
    return res.status(403).json({ error: 'Role mismatch for this account' });
  }

  if (user.role === 'driver') {
    const dp = db.prepare("SELECT * FROM driver_profiles WHERE user_id=?").get(user.id);
    if (!dp) return res.status(403).json({ error: 'Driver account not set up' });
  }

  res.json({ token: sign(user), user: { id: user.id, name: user.name, phone: user.phone, email: user.email, role: user.role } });
});

// Admin login
router.post('/admin/login', (req, res) => {
  const { email, password } = req.body;
  const user = db.prepare("SELECT * FROM users WHERE email=? AND role='admin'").get(email);
  if (!user || !bcrypt.compareSync(password, user.password_hash)) {
    return res.status(401).json({ error: 'Invalid credentials' });
  }
  res.json({ token: sign(user), user: { id: user.id, name: user.name, email: user.email, role: user.role } });
});

module.exports = router;
