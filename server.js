const express    = require('express');
const cors       = require('cors');
const { spawn }  = require('child_process');
const path       = require('path');
const fs         = require('fs');
const { v4: uuidv4 } = require('uuid');

const app  = express();
const PORT = process.env.PORT || 3000;
const IS_PROD = process.env.NODE_ENV === 'production';

// ── ffmpeg path: production = system PATH, local = winget install
const FFMPEG_PATH = process.env.FFMPEG_PATH || (
  IS_PROD
    ? 'ffmpeg'
    : 'C:\\Users\\Asus\\AppData\\Local\\Microsoft\\WinGet\\Packages\\Gyan.FFmpeg_Microsoft.Winget.Source_8wekyb3d8bbwe\\ffmpeg-8.1-full_build\\bin\\ffmpeg.exe'
);

// ── Cookies file setup ─────────────────────────────────────
// Set YOUTUBE_COOKIES env var on Render with base64-encoded cookies.txt
// This is the most reliable fix for YouTube's bot detection on server IPs.
const COOKIES_PATH = path.join(__dirname, 'downloads', 'yt_cookies.txt');
function setupCookies() {
  const b64 = process.env.YOUTUBE_COOKIES;
  if (!b64) return;
  try {
    const decoded = Buffer.from(b64, 'base64').toString('utf8');
    if (!fs.existsSync(path.dirname(COOKIES_PATH))) {
      fs.mkdirSync(path.dirname(COOKIES_PATH), { recursive: true });
    }
    fs.writeFileSync(COOKIES_PATH, decoded, 'utf8');
    console.log('✅ YouTube cookies loaded from env variable.');
  } catch (e) {
    console.warn('⚠️  Failed to write cookies file:', e.message);
  }
}
setupCookies();

// ── CORS ───────────────────────────────────────────────────
const allowedOrigins = process.env.ALLOWED_ORIGINS
  ? process.env.ALLOWED_ORIGINS.split(',')
  : ['http://localhost:3000', 'http://127.0.0.1:3000'];

app.use(cors({
  origin: IS_PROD
    ? (origin, cb) => {
        // In prod also allow same-origin requests (no origin header)
        if (!origin || allowedOrigins.some(o => origin.startsWith(o))) {
          cb(null, true);
        } else {
          cb(new Error('Not allowed by CORS'));
        }
      }
    : true,
}));

app.use(express.json({ limit: '10kb' }));

// ── Serve static frontend ──────────────────────────────────
app.use(express.static(path.join(__dirname, 'public')));

// ── Downloads folder ───────────────────────────────────────
const DOWNLOADS_DIR = path.join(__dirname, 'downloads');
if (!fs.existsSync(DOWNLOADS_DIR)) fs.mkdirSync(DOWNLOADS_DIR, { recursive: true });

// ── Rate limiting (simple in-memory, no extra deps) ────────
const rateLimitMap = new Map();
const RATE_LIMIT   = 10;   // requests
const RATE_WINDOW  = 60_000; // per minute (ms)

function rateLimit(req, res, next) {
  const ip  = req.ip || req.connection?.remoteAddress || 'unknown';
  const now = Date.now();
  const rec = rateLimitMap.get(ip) || { count: 0, start: now };

  if (now - rec.start > RATE_WINDOW) {
    rec.count = 1; rec.start = now;
  } else {
    rec.count++;
  }

  rateLimitMap.set(ip, rec);

  if (rec.count > RATE_LIMIT) {
    return res.status(429).json({ error: 'Too many requests. Please wait a minute and try again.' });
  }
  next();
}

// ── URL validation ─────────────────────────────────────────
const BLOCKED_DOMAINS = []; // add domains to block if needed
function validateURL(url) {
  try {
    const u = new URL(url);
    if (!['http:', 'https:'].includes(u.protocol)) return false;
    if (BLOCKED_DOMAINS.some(d => u.hostname.includes(d))) return false;
    return true;
  } catch {
    return false;
  }
}

// ── Platform detect ────────────────────────────────────────
function detectPlatform(url) {
  if (/youtube\.com|youtu\.be/.test(url))       return 'youtube';
  if (/instagram\.com/.test(url))               return 'instagram';
  if (/tiktok\.com/.test(url))                  return 'tiktok';
  if (/twitter\.com|x\.com/.test(url))          return 'twitter';
  if (/facebook\.com|fb\.watch/.test(url))      return 'facebook';
  return 'unknown';
}

// ── Bot bypass + cookies for YouTube ──────────────────────
// Cookies = most reliable fix for "Sign in to confirm" on server IPs
// Android client = fallback when no cookies available
function getBotBypassArgs(url) {
  const isYT = /youtube\.com|youtu\.be/.test(url);
  if (!isYT) return [];

  const args = [
    '--extractor-args', 'youtube:player_client=android,tv_embedded',
    '--add-headers', 'User-Agent:Mozilla/5.0 (Linux; Android 12; Pixel 6) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/112.0.0.0 Mobile Safari/537.36',
  ];

  // If cookies file exists (from YOUTUBE_COOKIES env var), use it
  if (fs.existsSync(COOKIES_PATH)) {
    args.push('--cookies', COOKIES_PATH);
  }

  return args;
}

// ── Cleanup old downloads ──────────────────────────────────
function cleanupOldFiles() {
  try {
    const files = fs.readdirSync(DOWNLOADS_DIR);
    const now   = Date.now();
    for (const file of files) {
      const fp   = path.join(DOWNLOADS_DIR, file);
      const stat = fs.statSync(fp);
      if (now - stat.mtimeMs > 10 * 60 * 1000) fs.unlinkSync(fp);
    }
  } catch (e) { /* ignore */ }
}
setInterval(cleanupOldFiles, 5 * 60 * 1000);

// ═══════════════════════════════════════════════
//  API: /api/info   POST { url }
// ═══════════════════════════════════════════════
app.post('/api/info', rateLimit, (req, res) => {
  const { url } = req.body;
  if (!url)            return res.status(400).json({ error: 'URL is required.' });
  if (!validateURL(url)) return res.status(400).json({ error: 'Invalid URL.' });

  const platform = detectPlatform(url);

  const args = [
    '--no-playlist',
    '--print', '%(title)s|||%(duration)s|||%(thumbnail)s|||%(uploader)s|||%(view_count)s',
    '--no-warnings',
    '--ffmpeg-location', FFMPEG_PATH,
    ...getBotBypassArgs(url),
    url,
  ];

  const proc = spawn('yt-dlp', args);
  let stdout = '', stderr = '';

  proc.stdout.on('data', d => { stdout += d.toString(); });
  proc.stderr.on('data', d => { stderr += d.toString(); });

  proc.on('close', code => {
    if (code !== 0) {
      const detail = stderr.trim().split('\n').slice(-3).join(' | '); // last 3 lines
      return res.status(500).json({
        error: 'Could not fetch video info. Make sure the URL is valid and public.',
        details: detail || 'No further details.'
      });
    }

    const parts = stdout.trim().split('|||');
    res.json({
      title:    parts[0] || 'Unknown Title',
      duration: parseInt(parts[1]) || 0,
      thumbnail: parts[2] || '',
      uploader: parts[3] || '',
      views:    parseInt(parts[4]) || 0,
      platform,
    });
  });

  proc.on('error', err => {
    res.status(500).json({ error: 'yt-dlp not found on server.', details: err.message });
  });
});

// ═══════════════════════════════════════════════
//  API: /api/download   POST { url, format, quality }
// ═══════════════════════════════════════════════
app.post('/api/download', rateLimit, (req, res) => {
  const { url, format, quality } = req.body;

  if (!url || !format)   return res.status(400).json({ error: 'URL and format are required.' });
  if (!validateURL(url)) return res.status(400).json({ error: 'Invalid URL.' });
  if (!['mp3','mp4'].includes(format)) return res.status(400).json({ error: 'Format must be mp3 or mp4.' });

  const jobId = uuidv4();

  let args = [
    '--no-playlist',
    '--no-warnings',
    '--restrict-filenames',
    '--ffmpeg-location', FFMPEG_PATH,
    ...getBotBypassArgs(url),
    '-o', path.join(DOWNLOADS_DIR, `${jobId}.%(ext)s`),
  ];

  if (format === 'mp3') {
    args.push('-x', '--audio-format', 'mp3', '--audio-quality', '0');
  } else {
    let fmt = 'bestvideo[ext=mp4]+bestaudio[ext=m4a]/best[ext=mp4]/best';
    if (quality === '720') fmt = 'bestvideo[height<=720][ext=mp4]+bestaudio[ext=m4a]/best[height<=720]';
    if (quality === '480') fmt = 'bestvideo[height<=480][ext=mp4]+bestaudio[ext=m4a]/best[height<=480]';
    if (quality === '360') fmt = 'bestvideo[height<=360][ext=mp4]+bestaudio[ext=m4a]/best[height<=360]';
    args.push('-f', fmt, '--merge-output-format', 'mp4');
  }

  args.push(url);

  const proc = spawn('yt-dlp', args);
  let stderr = '';
  proc.stderr.on('data', d => { stderr += d.toString(); });

  proc.on('error', err => {
    res.status(500).json({ error: 'yt-dlp not available on server.', details: err.message });
  });

  proc.on('close', code => {
    if (code !== 0) {
      const detail = stderr.trim().split('\n').slice(-3).join(' | ');
      return res.status(500).json({
        error: 'Download failed. The video may be private, age-restricted, or geo-blocked.',
        details: detail || 'No further details.'
      });
    }

    const files = fs.readdirSync(DOWNLOADS_DIR).filter(f => f.startsWith(jobId));
    if (!files.length) return res.status(500).json({ error: 'Downloaded file not found on server.' });

    const filePath = path.join(DOWNLOADS_DIR, files[0]);
    const ext      = path.extname(files[0]).slice(1);
    const mimeType = ext === 'mp3' ? 'audio/mpeg' : 'video/mp4';
    const dlName   = `clipd-download.${ext}`;

    res.setHeader('Content-Disposition', `attachment; filename="${dlName}"`);
    res.setHeader('Content-Type', mimeType);
    res.setHeader('Content-Length', fs.statSync(filePath).size);

    const stream = fs.createReadStream(filePath);
    stream.pipe(res);
    stream.on('end', () => {
      setTimeout(() => { try { fs.unlinkSync(filePath); } catch {} }, 3000);
    });
  });
});

// ── Health check endpoint (for Railway/Render uptime) ────
app.get('/health', (req, res) => res.json({ status: 'ok', uptime: process.uptime() }));

// ── 404 fallback ─────────────────────────────────────────
app.use((req, res) => {
  res.status(404).sendFile(path.join(__dirname, 'public', 'index.html'));
});

// ── Start ─────────────────────────────────────────────────
app.listen(PORT, () => {
  console.log(`\n🚀 Clipd server running at http://localhost:${PORT}`);
  console.log(`   ENV: ${IS_PROD ? 'production' : 'development'}`);
  console.log(`   ffmpeg: ${FFMPEG_PATH}\n`);
});
