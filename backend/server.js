if (process.env.NODE_ENV !== 'production') {
  require('dotenv').config({ path: __dirname + '/.env' });
}

const express = require('express');
const cors    = require('cors');
const path    = require('path');

const { searchLimiter } = require('./middleware/rateLimit');
const searchRoutes      = require('./routes/search');
const notifyRoutes      = require('./routes/notify');
const authRoutes        = require('./routes/auth');

const app  = express();
const PORT = process.env.PORT || 3000;

app.use(cors());
app.use(express.json());

// Serve frontend static files so localhost:3000/index.html etc. work
app.use(express.static(path.join(__dirname, '../frontend')));

// Routes
app.use('/api/auth',   authRoutes);
app.use('/api/search', searchLimiter, searchRoutes);
app.use('/api/notify', notifyRoutes);

// Health check
app.get('/health', (req, res) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

const server = app.listen(PORT);

server.on('listening', () => {
  console.log(`Server running on http://localhost:${PORT}`);
});

server.on('error', (err) => {
  if (err.code === 'EADDRINUSE') {
    console.error(`Error: Port ${PORT} is already in use. Stop the existing process and try again:\n  lsof -ti :${PORT} | xargs kill -9`);
  } else {
    console.error('Server failed to start:', err.message);
  }
  process.exit(1);
});

module.exports = app;

process.stdin.resume();
