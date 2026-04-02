const express = require('express');
const path    = require('path');
const fs      = require('fs');
const axios   = require('axios');
const { log } = require('console');

const app = express();

function loadConfig() {
  const p = require.resolve('./config.js');
  delete require.cache[p];
  return require('./config.js');
}

fs.watch(path.join(__dirname, 'config.js'), (e) => {
  if (e === 'change') {
    try { loadConfig(); console.log('[config] Reloaded ✓'); }
    catch(err) { console.error('[config] Error:', err.message); }
  }
});

app.use(express.static(path.join(__dirname, 'public')));

// GET /api/config
app.get('/api/config', (req, res) => {
  const cfg = loadConfig();
  res.json({ site: cfg.site, maps: cfg.maps, comms: cfg.comms, discord: cfg.discord, refreshInterval: cfg.refreshInterval });
});

// GET /api/stats
app.get('/api/stats', async (req, res) => {
  const cfg = loadConfig();
  const ids = cfg.maps.map(m => m.universeId).filter(id => id && !id.startsWith('YOUR'));
  if (!ids.length) return res.json([]);

  try {
    const { data } = await axios.get(`https://games.roblox.com/v1/games?universeIds=${ids.join(',')}`, {
      headers: {
        'User-Agent': 'Mozilla/5.0',
      }
    });

    log(data)
    console.log('[stats] raw:', JSON.stringify(data.data?.[0], null, 2)); // debug ดู field จริง

    const byId = {};
    (data.data || []).forEach(g => { byId[String(g.id)] = g; });

    const result = cfg.maps.map(m => {
      const g = byId[String(m.universeId)] || {};
      return {
        universeId:     m.universeId,
        playerCount:    g.playing         || 0,
        visits:         g.visits          || 0,
        favoritedCount: g.favoritedCount  || 0, // ✅ แก้แล้ว
      };
    });

    console.log('[stats] result:', result);
    res.json(result);
  } catch(e) {
    console.error('[stats] error:', e.message);
    res.status(500).json({ error: e.message });
  }
});

// GET /api/thumbnails
app.get('/api/thumbnails', async (req, res) => {
  const cfg = loadConfig();
  const ids = cfg.maps.map(m => m.universeId).filter(id => id && !id.startsWith('YOUR'));
  if (!ids.length) return res.json({});

  try {
    const { data } = await axios.get(
      `https://thumbnails.roblox.com/v1/games/multiget/thumbnails?universeIds=${ids.join(',')}&size=768x432&format=Png&isCircular=false`,
      { headers: { 'User-Agent': 'RobloxSite/1.0' } }
    );
    const map = {};
    (data.data || []).forEach(entry => {
      const img = entry.thumbnails && entry.thumbnails[0];
      if (img && img.imageUrl) map[String(entry.universeId)] = img.imageUrl;
    });
    res.json(map);
  } catch(e) {
    console.error('[thumbnails] error:', e.message);
    res.status(500).json({});
  }
});

const cfg  = loadConfig();
const PORT = cfg.port || 3000;
app.listen(PORT, () => console.log(`\n🟢  http://localhost:${PORT}\n`));