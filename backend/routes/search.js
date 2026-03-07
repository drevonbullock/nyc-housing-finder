const express = require('express');
const router = express.Router();

const NYC_OPEN_DATA_URL = 'https://data.cityofnewyork.us/resource/hg8x-zxpr.json';

// In-memory cache: key → { data, timestamp }
const cache = new Map();
const CACHE_TTL_MS = 5 * 60 * 1000; // 5 minutes

function getFromCache(key) {
  const entry = cache.get(key);
  if (!entry) return null;
  if (Date.now() - entry.timestamp > CACHE_TTL_MS) {
    cache.delete(key);
    return null;
  }
  return entry;
}

function setCache(key, data) {
  cache.set(key, { data, timestamp: Date.now() });
}

// Borough names in the dataset are title case. Normalise whatever the client sends.
function normalizeBorough(raw) {
  const map = {
    manhattan:       'Manhattan',
    bronx:           'Bronx',
    'the bronx':     'Bronx',
    brooklyn:        'Brooklyn',
    queens:          'Queens',
    'staten island': 'Staten Island',
    si:              'Staten Island',
  };
  return map[raw.toLowerCase().trim()] || null;
}

// Income tier → API column. No rent dollar amounts exist in this dataset;
// affordability is expressed as AMI (Area Median Income) tiers.
const INCOME_FIELD_MAP = {
  extremely_low: 'extremely_low_income_units', // 0–30% AMI
  very_low:      'very_low_income_units',       // 31–50% AMI
  low:           'low_income_units',            // 51–80% AMI
  moderate:      'moderate_income_units',       // 81–120% AMI
};

// Bedroom selection → API column
const BEDROOM_FIELD_MAP = {
  studio: 'studio_units',
  '0':    'studio_units',
  '1':    '_1_br_units',
  '2':    '_2_br_units',
};

// Reshape a raw API record into the clean shape sent to the frontend.
// Also derives an income_tiers array so the UI can display badge labels
// without doing any field-name logic itself.
function formatListing(raw) {
  const tiers = [];
  if (parseInt(raw.extremely_low_income_units, 10) > 0) tiers.push('Extremely Low');
  if (parseInt(raw.very_low_income_units,      10) > 0) tiers.push('Very Low');
  if (parseInt(raw.low_income_units,           10) > 0) tiers.push('Low');
  if (parseInt(raw.moderate_income_units,      10) > 0) tiers.push('Moderate');

  return {
    project_name:              raw.project_name,
    house_number:              raw.house_number,
    street_name:               raw.street_name,
    borough:                   raw.borough,
    postcode:                  raw.postcode,
    reporting_construction_type: raw.reporting_construction_type,
    total_units:               parseInt(raw.total_units,            10) || 0,
    counted_rental_units:      parseInt(raw.counted_rental_units,   10) || 0,
    studio_units:              parseInt(raw.studio_units,           10) || 0,
    _1_br_units:               parseInt(raw._1_br_units,            10) || 0,
    _2_br_units:               parseInt(raw._2_br_units,            10) || 0,
    latitude:                  parseFloat(raw.latitude)                 || null,
    longitude:                 parseFloat(raw.longitude)                || null,
    income_tiers:              tiers,
  };
}

// GET /api/search
// Query params:
//   borough       — manhattan | bronx | brooklyn | queens | staten island
//   postcode      — 5-digit zip code string  e.g. "10459"
//   bedrooms      — studio | 0 | 1 | 2
//   income_level  — extremely_low | very_low | low | moderate
//   limit         — default 20, max 100
//   offset        — default 0 (pagination)
router.get('/', async (req, res) => {
  const {
    borough,
    postcode,
    bedrooms,
    income_level,
    limit:  rawLimit  = '20',
    offset: rawOffset = '0',
  } = req.query;

  const limit  = Math.min(parseInt(rawLimit,  10) || 20, 100);
  const offset = Math.max(parseInt(rawOffset, 10) || 0,  0);

  // --- Validate and build SoQL WHERE clauses ---
  const where = [];

  if (borough) {
    const normalized = normalizeBorough(borough);
    if (!normalized) {
      return res.status(400).json({
        error: `Invalid borough "${borough}". Valid values: manhattan, bronx, brooklyn, queens, staten island`,
      });
    }
    where.push(`borough='${normalized}'`);
  }

  if (postcode) {
    if (!/^\d{5}$/.test(postcode)) {
      return res.status(400).json({
        error: 'postcode must be a 5-digit zip code (e.g. "10459")',
      });
    }
    where.push(`postcode='${postcode}'`);
  }

  if (bedrooms !== undefined) {
    const field = BEDROOM_FIELD_MAP[bedrooms];
    if (!field) {
      return res.status(400).json({
        error: `Invalid bedrooms "${bedrooms}". Valid values: studio, 0, 1, 2`,
      });
    }
    where.push(`${field}>0`);
  }

  if (income_level) {
    const field = INCOME_FIELD_MAP[income_level];
    if (!field) {
      return res.status(400).json({
        error: `Invalid income_level "${income_level}". Valid values: extremely_low, very_low, low, moderate`,
      });
    }
    where.push(`${field}>0`);
  }

  // --- Assemble query string ---
  const params = new URLSearchParams({
    $limit:  limit,
    $offset: offset,
    $order:  'project_start_date DESC',
  });
  if (where.length) params.set('$where', where.join(' AND '));

  const cacheKey = params.toString();
  const cached   = getFromCache(cacheKey);

  if (cached) {
    return res.json({
      source:    'cache',
      cached_at: new Date(cached.timestamp).toISOString(),
      count:     cached.data.length,
      results:   cached.data,
    });
  }

  // --- Fetch from NYC Open Data ---
  const headers = { Accept: 'application/json' };
  if (process.env.NYC_OPEN_DATA_TOKEN) {
    headers['X-App-Token'] = process.env.NYC_OPEN_DATA_TOKEN;
  }

  try {
    const response = await fetch(`${NYC_OPEN_DATA_URL}?${params}`, { headers });

    if (!response.ok) {
      throw new Error(`NYC Open Data responded with ${response.status}`);
    }

    const raw = await response.json();

    // Deduplicate by building_id then reshape to clean frontend shape
    const seen = new Set();
    const results = raw
      .filter(item => {
        if (seen.has(item.building_id)) return false;
        seen.add(item.building_id);
        return true;
      })
      .map(formatListing);

    setCache(cacheKey, results);

    return res.json({ source: 'api', count: results.length, results });

  } catch (err) {
    console.error('[search] fetch error:', err.message);

    // Serve stale cache rather than a broken page (per PRD edge case)
    const stale = cache.get(cacheKey);
    if (stale) {
      return res.json({
        source:    'stale_cache',
        cached_at: new Date(stale.timestamp).toISOString(),
        warning:   'NYC Open Data API is unavailable. Showing cached results.',
        count:     stale.data.length,
        results:   stale.data,
      });
    }

    return res.status(502).json({
      error: 'Unable to reach NYC Open Data API. Please try again shortly.',
    });
  }
});

module.exports = router;
