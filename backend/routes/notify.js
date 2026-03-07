/*
  Run this in your Supabase SQL editor before using this route:

  CREATE TABLE notifications (
    id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    name         text NOT NULL,
    email        text NOT NULL,
    phone        text,
    project_name text NOT NULL,
    address      text NOT NULL,
    created_at   timestamptz NOT NULL DEFAULT now()
  );

  -- Optional: index for lookups by email
  CREATE INDEX notifications_email_idx ON notifications (email);

  -- Enable Row Level Security (no public reads — server-side only)
  ALTER TABLE notifications ENABLE ROW LEVEL SECURITY;
*/

const express    = require('express');
const router     = express.Router();
const { createClient } = require('@supabase/supabase-js');

const supabase = createClient(
  process.env.SUPABASE_URL,
  process.env.SUPABASE_SERVICE_KEY,  // service key — never exposed to frontend
  { auth: { autoRefreshToken: false, persistSession: false } }
);

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// POST /api/notify
// Body: { name, email, phone?, project_name, address }
router.post('/', async (req, res) => {
  const { name, email, phone, project_name, address } = req.body;

  // --- Validation ---
  if (!name || !String(name).trim()) {
    return res.status(400).json({ error: 'Name is required.' });
  }
  if (!email || !EMAIL_RE.test(String(email).trim())) {
    return res.status(400).json({ error: 'A valid email address is required.' });
  }
  if (!project_name || !address) {
    return res.status(400).json({ error: 'Listing information is missing.' });
  }

  // --- Insert into Supabase ---
  const { error } = await supabase.from('notifications').insert({
    name:         String(name).trim(),
    email:        String(email).trim().toLowerCase(),
    phone:        phone ? String(phone).trim() : null,
    project_name: String(project_name).trim(),
    address:      String(address).trim(),
  });

  if (error) {
    console.error('[notify] supabase error:', {
      message: error.message,
      code:    error.code,
      details: error.details,
      hint:    error.hint,
    });
    return res.status(500).json({ error: 'Could not save your request. Please try again.' });
  }

  return res.json({ ok: true });
});

// GET /api/notify/:email
// Returns all notification signups for a given email address.
router.get('/:email', async (req, res) => {
  const email = String(req.params.email || '').trim().toLowerCase();

  if (!email || !EMAIL_RE.test(email)) {
    return res.status(400).json({ error: 'A valid email address is required.' });
  }

  const { data, error } = await supabase
    .from('notifications')
    .select('id, project_name, address, created_at')
    .eq('email', email)
    .order('created_at', { ascending: false });

  if (error) {
    console.error('[notify/get]', error.message);
    return res.status(500).json({ error: 'Could not retrieve notifications.' });
  }

  return res.json({ notifications: data });
});

module.exports = router;
