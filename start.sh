#!/bin/bash
cd "$(dirname "$0")"

echo "=== AutoBook - Installing dependencies ==="
cd server && npm install --silent && cd ..
cd client && npm install --silent && cd ..

echo ""
echo "=== Starting AutoBook ==="
echo "  Backend  → http://localhost:3001"
echo "  Frontend → http://localhost:3000"
echo ""
echo "  Admin login: admin@autobook.com / admin123"
echo "  Demo drivers: 9000000001, 9000000002, 9000000003"
echo ""

# Start backend
cd server && node src/index.js &
BACKEND_PID=$!

# Wait for backend
sleep 2

# Start frontend
cd ../client && npm run dev -- --port 3000 &
FRONTEND_PID=$!

echo "Backend PID: $BACKEND_PID"
echo "Frontend PID: $FRONTEND_PID"

# Handle Ctrl+C
trap "kill $BACKEND_PID $FRONTEND_PID 2>/dev/null; exit" INT TERM
wait
