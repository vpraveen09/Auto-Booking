const Database = require('better-sqlite3');
const bcrypt = require('bcryptjs');
const path = require('path');

const db = new Database(path.join(__dirname, '../autobook.db'));
db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');

db.exec(`
  CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    phone TEXT UNIQUE,
    email TEXT UNIQUE,
    password_hash TEXT,
    role TEXT NOT NULL CHECK(role IN ('passenger','driver','admin')),
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
  );

  CREATE TABLE IF NOT EXISTS driver_profiles (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER UNIQUE REFERENCES users(id),
    license_number TEXT NOT NULL,
    photo_url TEXT,
    status TEXT DEFAULT 'offline' CHECK(status IN ('online','offline','on_ride')),
    current_lat REAL DEFAULT 19.0760,
    current_lng REAL DEFAULT 72.8777,
    rating REAL DEFAULT 5.0,
    total_rides INTEGER DEFAULT 0
  );

  CREATE TABLE IF NOT EXISTS vehicles (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    driver_id INTEGER REFERENCES driver_profiles(id),
    registration_number TEXT NOT NULL,
    vehicle_type TEXT NOT NULL,
    base_zone TEXT DEFAULT 'Mumbai Central',
    is_active INTEGER DEFAULT 1
  );

  CREATE TABLE IF NOT EXISTS rides (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    passenger_id INTEGER REFERENCES users(id),
    driver_id INTEGER REFERENCES driver_profiles(id),
    vehicle_id INTEGER REFERENCES vehicles(id),
    pickup_lat REAL NOT NULL,
    pickup_lng REAL NOT NULL,
    pickup_address TEXT,
    drop_lat REAL NOT NULL,
    drop_lng REAL NOT NULL,
    drop_address TEXT,
    fare REAL NOT NULL DEFAULT 100,
    status TEXT DEFAULT 'requested',
    start_otp TEXT,
    rating INTEGER,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    accepted_at DATETIME,
    started_at DATETIME,
    completed_at DATETIME
  );

  CREATE TABLE IF NOT EXISTS location_pings (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    ride_id INTEGER REFERENCES rides(id),
    driver_id INTEGER REFERENCES driver_profiles(id),
    lat REAL NOT NULL,
    lng REAL NOT NULL,
    timestamp DATETIME DEFAULT CURRENT_TIMESTAMP
  );

  CREATE TABLE IF NOT EXISTS settings (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS otp_codes (
    phone TEXT PRIMARY KEY,
    otp TEXT NOT NULL,
    expires_at INTEGER NOT NULL
  );

  INSERT OR IGNORE INTO settings (key, value) VALUES ('base_fare', '100');
`);

// Seed admin
const adminExists = db.prepare("SELECT id FROM users WHERE email='admin@autobook.com'").get();
if (!adminExists) {
  const hash = bcrypt.hashSync('admin123', 10);
  const adminUser = db.prepare(
    "INSERT INTO users (name, email, password_hash, role) VALUES (?,?,?,?)"
  ).run('Admin', 'admin@autobook.com', hash, 'admin');

  // Demo drivers
  const seedDriver = (name, phone, email, license, reg, type, lat, lng) => {
    const u = db.prepare("INSERT INTO users (name, phone, email, role) VALUES (?,?,?,?)").run(name, phone, email, 'driver');
    const dp = db.prepare("INSERT INTO driver_profiles (user_id, license_number, current_lat, current_lng) VALUES (?,?,?,?)").run(u.lastInsertRowid, license, lat, lng);
    db.prepare("INSERT INTO vehicles (driver_id, registration_number, vehicle_type) VALUES (?,?,?)").run(dp.lastInsertRowid, reg, type);
  };
  seedDriver('Rajesh Kumar', '9000000001', 'rajesh@example.com', 'MH1234567', 'MH12AB1234', 'CNG Auto', 19.0820, 72.8801);
  seedDriver('Suresh Patel', '9000000002', 'suresh@example.com', 'MH7654321', 'MH12CD5678', 'Electric Auto', 19.0750, 72.8750);
  seedDriver('Mohan Singh', '9000000003', 'mohan@example.com', 'MH1111111', 'MH12EF9012', 'Petrol Auto', 19.0700, 72.8820);
}

module.exports = db;
