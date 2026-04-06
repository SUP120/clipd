/* ==============================
   Clipd — App Logic
   ============================== */

// Use relative URL so it works both locally and in production
const API = '/api';

let currentFormat = 'mp4';
let currentVideoInfo = null;

// DOM refs
const urlInput      = document.getElementById('urlInput');
const fetchBtn      = document.getElementById('fetchBtn');
const pasteBtn      = document.getElementById('pasteBtn');
const platformIcon  = document.getElementById('platformIcon');
const errorCard     = document.getElementById('errorCard');
const errorMsg      = document.getElementById('errorMsg');
const resultSection = document.getElementById('resultSection');
const progressCard  = document.getElementById('progressCard');
const downloadBtn   = document.getElementById('downloadBtn');
const downloadBtnText = document.getElementById('downloadBtnText');
const qualitySection  = document.getElementById('qualitySection');

/* ── Format Tabs ─────────────────────────── */
document.querySelectorAll('.fmt-btn').forEach(btn => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('.fmt-btn').forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
    currentFormat = btn.dataset.format;

    qualitySection.style.display = currentFormat === 'mp4' ? '' : 'none';
    if (currentVideoInfo) updateDownloadBtnLabel();
  });
});

/* ── Paste Button ────────────────────────── */
pasteBtn.addEventListener('click', async () => {
  try {
    const text = await navigator.clipboard.readText();
    urlInput.value = text;
    urlInput.dispatchEvent(new Event('input'));
  } catch {
    urlInput.focus();
  }
});

/* ── URL input live platform icon ───────── */
urlInput.addEventListener('input', () => {
  updatePlatformIcon(urlInput.value.trim());
  hideResult();
  hideError();
});

urlInput.addEventListener('keydown', e => {
  if (e.key === 'Enter') fetchBtn.click();
});

fetchBtn.addEventListener('click', analyzeURL);
downloadBtn.addEventListener('click', startDownload);

/* ── Platform icon swap ─────────────────── */
function updatePlatformIcon(url) {
  const map = {
    youtube:   { color: '#E03131', path: 'M19.6 2.2C19.4 1.5 18.8.9 18.1.7 16.5.3 10 .3 10 .3S3.5.3 1.9.7C1.2.9.6 1.5.4 2.2.1 3.9.1 7 .1 7s0 3.1.3 4.8c.2.7.8 1.3 1.5 1.5 1.6.4 8.1.4 8.1.4s6.5 0 8.1-.4c.7-.2 1.3-.8 1.5-1.5.3-1.7.3-4.8.3-4.8s0-3.1-.3-4.8zM8 10V4l5.4 3L8 10z', vb: '0 0 20 14' },
    instagram: { color: '#E1306C', path: 'M12 2.163c3.204 0 3.584.012 4.85.07 3.252.148 4.771 1.691 4.919 4.919.058 1.265.069 1.645.069 4.849 0 3.205-.012 3.584-.069 4.849-.149 3.225-1.664 4.771-4.919 4.919-1.266.058-1.644.07-4.85.07-3.204 0-3.584-.012-4.849-.07-3.26-.149-4.771-1.699-4.919-4.92-.058-1.265-.07-1.644-.07-4.849 0-3.204.013-3.583.07-4.849.149-3.227 1.664-4.771 4.919-4.919 1.266-.057 1.645-.069 4.849-.069zM12 0C8.741 0 8.333.014 7.053.072 2.695.272.273 2.69.073 7.052.014 8.333 0 8.741 0 12c0 3.259.014 3.668.072 4.948.2 4.358 2.618 6.78 6.98 6.98C8.333 23.986 8.741 24 12 24c3.259 0 3.668-.014 4.948-.072 4.354-.2 6.782-2.618 6.979-6.98.059-1.28.073-1.689.073-4.948 0-3.259-.014-3.667-.072-4.947-.196-4.354-2.617-6.78-6.979-6.98C15.668.014 15.259 0 12 0zm0 5.838a6.162 6.162 0 100 12.324 6.162 6.162 0 000-12.324zM12 16a4 4 0 110-8 4 4 0 010 8zm6.406-11.845a1.44 1.44 0 100 2.881 1.44 1.44 0 000-2.881z', vb: '0 0 24 24' },
    tiktok:    { color: '#010101', path: 'M19.59 6.69a4.83 4.83 0 01-3.77-4.25V2h-3.45v13.67a2.89 2.89 0 01-2.88 2.5 2.89 2.89 0 01-2.89-2.89 2.89 2.89 0 012.89-2.89c.28 0 .54.04.79.1V9.01a6.33 6.33 0 00-.79-.05 6.34 6.34 0 00-6.34 6.34 6.34 6.34 0 006.34 6.34 6.34 6.34 0 006.33-6.34V8.69a8.19 8.19 0 004.79 1.54V6.79a4.85 4.85 0 01-1.02-.1z', vb: '0 0 24 24' },
    twitter:   { color: '#555', path: 'M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z', vb: '0 0 24 24' },
    facebook:  { color: '#1877F2', path: 'M24 12.073c0-6.627-5.373-12-12-12s-12 5.373-12 12c0 5.99 4.388 10.954 10.125 11.854v-8.385H7.078v-3.47h3.047V9.43c0-3.007 1.792-4.669 4.533-4.669 1.312 0 2.686.235 2.686.235v2.953H15.83c-1.491 0-1.956.925-1.956 1.874v2.25h3.328l-.532 3.47h-2.796v8.385C19.612 23.027 24 18.062 24 12.073z', vb: '0 0 24 24' },
  };

  let key = null;
  if (/youtube\.com|youtu\.be/.test(url))      key = 'youtube';
  else if (/instagram\.com/.test(url))          key = 'instagram';
  else if (/tiktok\.com/.test(url))             key = 'tiktok';
  else if (/twitter\.com|x\.com/.test(url))     key = 'twitter';
  else if (/facebook\.com|fb\.watch/.test(url)) key = 'facebook';

  if (key) {
    const { color, path, vb } = map[key];
    platformIcon.innerHTML = `<svg viewBox="${vb}" fill="${color}" width="18" height="18" opacity="1"><path d="${path}"/></svg>`;
  } else {
    platformIcon.innerHTML = `<svg viewBox="0 0 24 24" fill="currentColor" width="18" height="18" opacity="0.3"><path d="M11.99 2C6.47 2 2 6.48 2 12s4.47 10 9.99 10C17.52 22 22 17.52 22 12S17.52 2 11.99 2zm6.93 6h-2.95c-.32-1.25-.78-2.45-1.38-3.56 1.84.63 3.37 1.91 4.33 3.56zM12 4.04c.83 1.2 1.48 2.53 1.91 3.96h-3.82c.43-1.43 1.08-2.76 1.91-3.96zM4.26 14C4.1 13.36 4 12.69 4 12s.1-1.36.26-2h3.38c-.08.66-.14 1.32-.14 2s.06 1.34.14 2H4.26zm.82 2h2.95c.32 1.25.78 2.45 1.38 3.56-1.84-.63-3.37-1.9-4.33-3.56zm2.95-8H5.08c.96-1.66 2.49-2.93 4.33-3.56C8.81 5.55 8.35 6.75 8.03 8zM12 19.96c-.83-1.2-1.48-2.53-1.91-3.96h3.82c-.43 1.43-1.08 2.76-1.91 3.96zM14.34 14H9.66c-.09-.66-.16-1.32-.16-2s.07-1.35.16-2h4.68c.09.65.16 1.32.16 2s-.07 1.34-.16 2zm.25 5.56c.6-1.11 1.06-2.31 1.38-3.56h2.95c-.96 1.65-2.49 2.93-4.33 3.56zM16.36 14c.08-.66.14-1.32.14-2s-.06-1.34-.14-2h3.38c.16.64.26 1.31.26 2s-.1 1.36-.26 2h-3.38z"/></svg>`;
  }
}

/* ── Helpers ─────────────────────────────── */
function formatDuration(s) {
  if (!s || s <= 0) return '';
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), sec = s % 60;
  return h > 0 ? `${h}:${String(m).padStart(2,'0')}:${String(sec).padStart(2,'0')}` : `${m}:${String(sec).padStart(2,'0')}`;
}

function formatViews(n) {
  if (!n || n <= 0) return '';
  if (n >= 1e9) return (n/1e9).toFixed(1)+'B views';
  if (n >= 1e6) return (n/1e6).toFixed(1)+'M views';
  if (n >= 1e3) return (n/1e3).toFixed(1)+'K views';
  return n+' views';
}

function isValidURL(str) {
  try { new URL(str); return true; } catch { return false; }
}

/* ── Analyze URL ─────────────────────────── */
async function analyzeURL() {
  const url = urlInput.value.trim();
  if (!url)          { showError('Please paste a video URL first.'); return; }
  if (!isValidURL(url)) { showError("That doesn't look like a valid link. Try copying directly from the address bar."); return; }

  setFetchLoading(true);
  hideResult();
  hideError();

  try {
    const res  = await fetch(`${API}/info`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ url })
    });
    const data = await res.json();

    if (!res.ok || data.error) {
      const detail = data.details ? `\n\n${data.details.slice(0, 220)}` : '';
      throw new Error((data.error || 'Failed to fetch video info') + detail);
    }

    currentVideoInfo = { ...data, url };
    showResult(data);

  } catch (err) {
    showError(err.message || 'Something went wrong. Make sure the video is public.');
  } finally {
    setFetchLoading(false);
  }
}

/* ── Show Result ─────────────────────────── */
function showResult(data) {
  resultSection.style.display = '';

  const thumb = document.getElementById('infoThumb');
  thumb.src = data.thumbnail || '';
  thumb.onerror = () => { thumb.style.display = 'none'; };

  document.getElementById('infoTitle').textContent    = data.title || 'Unknown Title';
  document.getElementById('uploaderName').textContent = data.uploader || '';
  document.getElementById('viewsCount').textContent   = formatViews(data.views);

  const dur   = formatDuration(data.duration);
  const durEl = document.getElementById('infoDuration');
  durEl.textContent    = dur;
  durEl.style.display  = dur ? '' : 'none';

  const platEl = document.getElementById('infoPlatform');
  platEl.textContent   = data.platform ? data.platform.charAt(0).toUpperCase() + data.platform.slice(1) : '';
  platEl.style.display = data.platform ? '' : 'none';

  updateDownloadBtnLabel();

  // Smooth scroll to result
  setTimeout(() => resultSection.scrollIntoView({ behavior: 'smooth', block: 'nearest' }), 80);
}

function hideResult() {
  resultSection.style.display = 'none';
  currentVideoInfo = null;
  hideProgress();
}

function updateDownloadBtnLabel() {
  downloadBtnText.textContent = currentFormat === 'mp3' ? 'Download MP3' : 'Download MP4';
}

/* ── Download ────────────────────────────── */
async function startDownload() {
  if (!currentVideoInfo) return;

  const quality = document.getElementById('qualityDropdown')?.value || 'best';

  downloadBtn.disabled = true;
  showProgress('Starting download…');

  let fake = 0;
  const ticker = setInterval(() => {
    fake = Math.min(fake + Math.random() * 7, 82);
    setProgress(fake, 'Downloading…');
  }, 450);

  try {
    const res = await fetch(`${API}/download`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ url: currentVideoInfo.url, format: currentFormat, quality })
    });

    clearInterval(ticker);

    if (!res.ok) {
      const err = await res.json();
      const detail = err.details ? `\n\n${err.details.slice(0, 220)}` : '';
      throw new Error((err.error || 'Download failed') + detail);
    }

    setProgress(95, 'Preparing file…');
    const blob = await res.blob();
    setProgress(100, 'Done! ✓');

    // Filename from header
    const cd = res.headers.get('Content-Disposition') || '';
    const match = cd.match(/filename="?([^"]+)"?/);
    const filename = match ? match[1] : `clipd-download.${currentFormat}`;

    const a = document.createElement('a');
    a.href     = URL.createObjectURL(blob);
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(a.href);

    setTimeout(hideProgress, 2800);

  } catch (err) {
    clearInterval(ticker);
    hideProgress();
    showError(err.message || 'Download failed. Please try again.');
  } finally {
    downloadBtn.disabled = false;
  }
}

/* ── Progress ────────────────────────────── */
function showProgress(status) {
  progressCard.style.display = '';
  setProgress(0, status);
}

function hideProgress() {
  progressCard.style.display = 'none';
}

function setProgress(pct, status) {
  document.getElementById('progressFill').style.width   = `${Math.round(pct)}%`;
  document.getElementById('progressPercent').textContent = pct >= 100 ? '100%' : `${Math.round(pct)}%`;
  document.getElementById('progressStatus').textContent  = status;
}

/* ── Error ───────────────────────────────── */
function showError(msg) {
  errorCard.style.display = 'flex';
  errorMsg.textContent    = msg;
}

function hideError() {
  errorCard.style.display = 'none';
}

/* ── Fetch button state ──────────────────── */
function setFetchLoading(on) {
  fetchBtn.disabled = on;
  fetchBtn.querySelector('.btn-text').style.display    = on ? 'none' : 'flex';
  fetchBtn.querySelector('.btn-loading').style.display = on ? 'flex' : 'none';
}

/* ── Init ────────────────────────────────── */
(function init() {
  const u = new URLSearchParams(location.search).get('url');
  if (u) { urlInput.value = u; updatePlatformIcon(u); setTimeout(() => fetchBtn.click(), 400); }
})();
