const express = require('express');
const fetch = require('node-fetch');
const path = require('path');

const app = express();
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

const CLIENT_ID = '68e7ac294ce4de3c89db56b5';
const CLIENT_SECRET = 'kAy5*0Y&Pd';
const AUTH_URL = 'https://api.maplink.global/oauth/client_credential/accesstoken';

// ── Token cache ──────────────────────────────────────────────────────────────
let cachedToken = null;
let tokenExpiry = 0;

async function getToken() {
  if (cachedToken && Date.now() < tokenExpiry) return cachedToken;
  const params = new URLSearchParams();
  params.append('grant_type', 'client_credentials');
  params.append('client_id', CLIENT_ID);
  params.append('client_secret', CLIENT_SECRET);
  const res = await fetch(AUTH_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: params.toString()
  });
  if (!res.ok) {
    const body = await res.text();
    throw new Error(`Auth falhou (${res.status}): ${body}`);
  }
  const data = await res.json();
  cachedToken = data.access_token;
  tokenExpiry = Date.now() + 3300000;
  console.log('✓ Token Maplink obtido');
  return cachedToken;
}

// ── Helper ───────────────────────────────────────────────────────────────────
function apiHeaders(token) {
  return { 'Authorization': 'Bearer ' + token, 'Content-Type': 'application/json' };
}

// ── Geocode ──────────────────────────────────────────────────────────────────
app.post('/api/geocode', async (req, res) => {
  try {
    const token = await getToken();
    const { address } = req.body;
    console.log(`→ Geocode: "${address}"`);
    const r = await fetch('https://api.maplink.global/geocode/v1/geocode', {
      method: 'POST',
      headers: apiHeaders(token),
      body: JSON.stringify({ label: address })
    });
    const data = await r.json();
    if (!r.ok) return res.status(r.status).json({ error: 'Geocode falhou', detail: data });
    const main = data.results?.[0]?.main;
    if (!main) return res.status(404).json({ error: `Endereço não encontrado: ${address}` });
    console.log(`  ✓ ${main.label || address} → (${main.lat}, ${main.lon})`);
    res.json({ lat: main.lat, lon: main.lon, label: main.label || address });
  } catch (e) {
    console.error('Geocode error:', e.message);
    res.status(500).json({ error: e.message });
  }
});

// ── Trip ─────────────────────────────────────────────────────────────────────
app.post('/api/trip', async (req, res) => {
  try {
    const token = await getToken();
    const { points } = req.body;
    console.log(`→ Trip: ${points.length} pontos`);
    const payload = {
      points: points.map((p, i) => ({ siteId: 'pt_' + i, latitude: p.lat, longitude: p.lon }))
    };
    const postRes = await fetch('https://api.maplink.global/trip/v1/problems', {
      method: 'POST',
      headers: apiHeaders(token),
      body: JSON.stringify(payload)
    });
    if (!postRes.ok) {
      const body = await postRes.text();
      return res.status(postRes.status).json({ error: `Trip POST falhou (${postRes.status})`, detail: body });
    }
    const { id } = await postRes.json();
    console.log(`  Trip problem id: ${id} — aguardando solução...`);

    // Poll for solution
    await new Promise(r => setTimeout(r, 2000));
    for (let i = 0; i < 10; i++) {
      const solRes = await fetch(`https://api.maplink.global/trip/v1/solutions/${id}`, {
        headers: { 'Authorization': 'Bearer ' + token }
      });
      if (solRes.ok) {
        const sol = await solRes.json();
        if (sol.legs || sol.status === 'SOLVED') {
          console.log(`  ✓ Trip solução recebida`);
          return res.json(sol);
        }
      }
      await new Promise(r => setTimeout(r, 1500));
    }
    res.status(504).json({ error: 'Trip API timeout — tente novamente' });
  } catch (e) {
    console.error('Trip error:', e.message);
    res.status(500).json({ error: e.message });
  }
});

// ── Toll ─────────────────────────────────────────────────────────────────────
app.post('/api/toll', async (req, res) => {
  try {
    const token = await getToken();
    const { points, vehicleType } = req.body;
    console.log(`→ Toll: ${points.length} pontos, veículo: ${vehicleType}`);
    const legs = [];
    for (let i = 0; i < points.length - 1; i++) {
      legs.push({
        points: [
          { latitude: points[i].lat, longitude: points[i].lon },
          { latitude: points[i+1].lat, longitude: points[i+1].lon }
        ],
        vehicleType: vehicleType
      });
    }
    const r = await fetch('https://api.maplink.global/toll/v1/calculations', {
      method: 'POST',
      headers: apiHeaders(token),
      body: JSON.stringify({ legs })
    });
    const data = await r.json();
    if (!r.ok) return res.status(r.status).json({ error: 'Toll falhou', detail: data });
    console.log(`  ✓ Toll calculado`);
    res.json(data);
  } catch (e) {
    console.error('Toll error:', e.message);
    res.status(500).json({ error: e.message });
  }
});

// ── Start ─────────────────────────────────────────────────────────────────────
const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
  console.log(`\n🗺  Maplink Location Reasoning Demo`);
  console.log(`   Abra no browser: http://localhost:${PORT}\n`);
});
