'use strict';
// Derek's Game Lab — hub for Derek's 4 games: Play links + tester feedback + Derek's results summary.
// Plain Node, ZERO external dependencies (same convention as Derek's other projects: no build step).
const http = require('http');
const fs = require('fs');
const path = require('path');

const PORT = process.env.PORT || 3000;
const PUBLIC = path.join(__dirname, 'public');
const DATA_DIR = path.join(__dirname, 'data');
const FEEDBACK_PATH = path.join(DATA_DIR, 'feedback.json');
const PLAYS_PATH = path.join(DATA_DIR, 'plays.json');

const GAMES = [
  { id: 'nallystake', name: 'Nallystake Online', url: 'https://nallystake-online.onrender.com', description: 'Big open-world medieval dueling game — walk around, train skills, stake duels.' },
  { id: 'duelgame', name: 'Duelgame Online', url: 'https://duelgame-online.onrender.com', description: 'Fast arena duels — Attack / Strength / Defence, win gold, buy armour & pets.' },
  { id: 'duel-mix', name: 'Duel Mix Online', url: 'https://duel-mix-online.onrender.com', description: 'A mix of duelgame + nallystake fighting, with Deflects and a gear shop.' },
  { id: 'duel-me', name: 'Duel Me', url: 'https://duel-me-online.onrender.com', description: 'Open world you walk around in, real-player duels with duelgame mechanics.' },
];
const GAME_IDS = new Set(GAMES.map(g => g.id));
const VERDICTS = new Set(['more', 'maybe', 'not']);

// ---------- storage ----------
function ensureData() {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  if (!fs.existsSync(FEEDBACK_PATH)) fs.writeFileSync(FEEDBACK_PATH, '[]\n');
  if (!fs.existsSync(PLAYS_PATH)) fs.writeFileSync(PLAYS_PATH, '{}\n');
}
function readFeedback() {
  try { const v = JSON.parse(fs.readFileSync(FEEDBACK_PATH, 'utf8')); return Array.isArray(v) ? v : []; }
  catch { return []; }
}
function readPlays() {
  try { const v = JSON.parse(fs.readFileSync(PLAYS_PATH, 'utf8')); return v && typeof v === 'object' ? v : {}; }
  catch { return {}; }
}
function writeJson(file, value) {
  const tmp = file + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(value, null, 2) + '\n');
  fs.renameSync(tmp, file);
}

// ---------- helpers ----------
function cleanText(v, max) {
  if (typeof v !== 'string') return '';
  return v.replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, max);
}
function validRating(v) { return Number.isInteger(v) && v >= 1 && v <= 5; }

const STOPWORDS = new Set(('the a an and or but is was were are be been it its this that i you he she we they me my to of in on at for with as by from so very really just like liked game games play playing played fun good great nice cool easy hard too much more most when then there here have has had do does did don not no yes get got one all also can could would should im ive dont didnt cant wasnt isnt about into out up down over after before because while what when where which who how why').split(' '));

function themes(texts, limit = 8) {
  const counts = new Map();
  const bump = k => counts.set(k, (counts.get(k) || 0) + 1);
  for (const t of texts) {
    const words = String(t || '').toLowerCase().replace(/[^a-z0-9' ]+/g, ' ').split(/\s+/).filter(w => w && !STOPWORDS.has(w) && w.length > 2);
    words.forEach(bump);
    for (let i = 0; i + 1 < words.length; i++) bump(words[i] + ' ' + words[i + 1]);
  }
  return [...counts.entries()].map(([theme, count]) => ({ theme, count }))
    .sort((a, b) => b.count - a.count || a.theme.localeCompare(b.theme)).slice(0, limit);
}

function avg(nums) { return nums.length ? Math.round((nums.reduce((a, b) => a + b, 0) / nums.length) * 100) / 100 : 0; }

function summarise() {
  const all = readFeedback();
  const plays = readPlays();
  const perGame = {};
  for (const g of GAMES) {
    const list = all.filter(f => f.gameId === g.id).sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));
    const verdicts = { more: 0, maybe: 0, not: 0 };
    list.forEach(f => { if (verdicts[f.verdict] !== undefined) verdicts[f.verdict]++; });
    perGame[g.id] = {
      id: g.id, name: g.name, url: g.url,
      plays: Number(plays[g.id] || 0),
      count: list.length,
      avg: {
        fun: avg(list.map(f => f.ratings.fun)), easy: avg(list.map(f => f.ratings.easy)),
        looks: avg(list.map(f => f.ratings.looks)), again: avg(list.map(f => f.ratings.again)),
      },
      verdicts,
      pctMore: list.length ? Math.round((verdicts.more / list.length) * 100) : 0,
      likedThemes: themes(list.map(f => f.liked)),
      dislikedThemes: themes(list.map(f => f.disliked)),
      recent: list.slice(0, 200),
    };
  }
  const recent = [...all].sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt))).slice(0, 200);
  return {
    games: perGame,
    overall: {
      totalFeedback: all.length,
      totalPlays: GAMES.reduce((s, g) => s + Number(plays[g.id] || 0), 0),
      likedThemes: themes(all.map(f => f.liked)),
      dislikedThemes: themes(all.map(f => f.disliked)),
      recent,
    },
  };
}

function sendJson(res, status, obj) {
  const body = JSON.stringify(obj);
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Content-Length': Buffer.byteLength(body) });
  res.end(body);
}
function readBody(req, cb) {
  let size = 0; const chunks = [];
  req.on('data', c => { size += c.length; if (size > 16384) { req.destroy(); } else chunks.push(c); });
  req.on('end', () => { try { cb(null, JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}')); } catch (e) { cb(e); } });
  req.on('error', () => cb(new Error('bad body')));
}

const MIME = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript', '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.ico': 'image/x-icon' };
function serveStatic(req, res, pathname) {
  let rel = pathname === '/' ? 'index.html' : pathname.replace(/^\/+/, '');
  if (rel === 'results') rel = 'results.html';
  const file = path.normalize(path.join(PUBLIC, rel));
  if (!file.startsWith(PUBLIC) || !fs.existsSync(file) || !fs.statSync(file).isFile()) {
    res.writeHead(404, { 'Content-Type': 'text/plain' }); return res.end('Not found');
  }
  res.writeHead(200, { 'Content-Type': MIME[path.extname(file)] || 'application/octet-stream' });
  fs.createReadStream(file).pipe(res);
}

ensureData();

const server = http.createServer((req, res) => {
  const url = new URL(req.url, 'http://localhost');
  const p = url.pathname;

  if (p === '/api/feedback' && req.method === 'POST') {
    return readBody(req, (err, body) => {
      if (err || !body || typeof body !== 'object') return sendJson(res, 400, { ok: false, error: 'Invalid JSON' });
      if (!GAME_IDS.has(body.gameId)) return sendJson(res, 400, { ok: false, error: 'Unknown gameId' });
      const r = body.ratings || {};
      const ratings = { fun: r.fun, easy: r.easy, looks: r.looks, again: r.again };
      if (!Object.values(ratings).every(validRating)) return sendJson(res, 400, { ok: false, error: 'Ratings must be integers 1-5' });
      if (!VERDICTS.has(body.verdict)) return sendJson(res, 400, { ok: false, error: 'Verdict must be more, maybe or not' });
      const entry = {
        gameId: body.gameId,
        testerName: cleanText(body.testerName, 60),
        ratings, verdict: body.verdict,
        liked: cleanText(body.liked, 1000),
        disliked: cleanText(body.disliked, 1000),
        idea: cleanText(body.idea, 1000),
        createdAt: new Date().toISOString(),
      };
      const all = readFeedback(); all.push(entry); writeJson(FEEDBACK_PATH, all);
      return sendJson(res, 200, { ok: true, entry });
    });
  }
  if (p === '/api/summary' && req.method === 'GET') return sendJson(res, 200, summarise());
  if (p === '/api/plays' && req.method === 'GET') {
    const plays = readPlays();
    const out = {}; GAMES.forEach(g => out[g.id] = Number(plays[g.id] || 0));
    return sendJson(res, 200, { plays: out, total: Object.values(out).reduce((a, b) => a + b, 0) });
  }
  if (p === '/api/play' && req.method === 'POST') {
    return readBody(req, (err, body) => {
      if (err || !body || !GAME_IDS.has(body.gameId)) return sendJson(res, 400, { ok: false, error: 'Unknown gameId' });
      const plays = readPlays(); plays[body.gameId] = Number(plays[body.gameId] || 0) + 1; writeJson(PLAYS_PATH, plays);
      return sendJson(res, 200, { ok: true, gameId: body.gameId, plays: plays[body.gameId] });
    });
  }
  if (p.startsWith('/api/')) return sendJson(res, 404, { ok: false, error: 'Not found' });
  if (req.method !== 'GET') { res.writeHead(405); return res.end('Method not allowed'); }
  return serveStatic(req, res, p);
});

server.listen(PORT, () => console.log(`Derek's Game Lab listening on http://localhost:${PORT}`));
