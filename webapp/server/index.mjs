import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const WEBAPP_DIR = path.resolve(__dirname, '..');
const ARR_DIR = path.resolve(WEBAPP_DIR, '..');
const DIST_DIR = path.join(WEBAPP_DIR, 'dist');

// Parse CLI args
const args = process.argv.slice(2);
let HOST = process.env.HOST || '127.0.0.1';
let PORT = Number(process.env.PORT || 5275);
for (let i = 0; i < args.length; i++) {
  if (args[i] === '--host' && args[i + 1]) HOST = args[++i];
  if (args[i] === '--port' && args[i + 1]) PORT = Number(args[++i]);
}

const PUBLIC_HOST = process.env.PUBLIC_HOST || 'localhost';
const MEDIA_DISK_PATH = process.env.MEDIA_ROOT || (fs.existsSync('/data') ? '/data' : '/');
const SERVICES = {
  jellyfin:   { name: 'Jellyfin',   local: process.env.JELLYFIN_URL    || 'http://127.0.0.1:8096', external: `http://${PUBLIC_HOST}:8096`, role: 'Media Server' },
  jellyseerr: { name: 'Jellyseerr', local: process.env.JELLYSEERR_URL  || 'http://127.0.0.1:5055', external: `http://${PUBLIC_HOST}:5055`, role: 'Requests' },
  sonarr:     { name: 'Sonarr',     local: process.env.SONARR_URL      || 'http://127.0.0.1:8989', external: `http://${PUBLIC_HOST}:8989`, role: 'Series' },
  radarr:     { name: 'Radarr',     local: process.env.RADARR_URL      || 'http://127.0.0.1:7878', external: `http://${PUBLIC_HOST}:7878`, role: 'Movies' },
  prowlarr:   { name: 'Prowlarr',   local: process.env.PROWLARR_URL    || 'http://127.0.0.1:9696', external: `http://${PUBLIC_HOST}:9696`, role: 'Indexers' },
  qbittorrent:{ name: 'qBittorrent',local: process.env.QBITTORRENT_URL || 'http://127.0.0.1:8087', external: `http://${PUBLIC_HOST}:8087`, role: 'Downloads' },
};

// Dynamic secrets & API keys
function readXmlApiKey(service) {
  const candidates = [
    `/arr-configs/${service}.xml`,
    path.join(ARR_DIR, service, 'config.xml'),
  ];
  for (const file of candidates) {
    try {
      const xml = fs.readFileSync(file, 'utf8');
      const m = xml.match(/<ApiKey>([^<]+)<\/ApiKey>/);
      if (m) return m[1].trim();
    } catch {}
  }
  return '';
}

function getCreds() {
  return {
    user: process.env.ARR_WEBAPP_USER || 'admin',
    pass: process.env.ARR_WEBAPP_PASSWORD || '',
  };
}

const API_KEYS = {
  sonarr: () => process.env.SONARR_API_KEY || readXmlApiKey('sonarr'),
  radarr: () => process.env.RADARR_API_KEY || readXmlApiKey('radarr'),
  prowlarr: () => process.env.PROWLARR_API_KEY || readXmlApiKey('prowlarr'),
};

// Session caches
const JELLYFIN_AUTH_HEADER = 'MediaBrowser Client="ArrStackWebapp", Device="WebPWA", DeviceId="arr-stack-webapp-1", Version="1.0.0"';
let jellyfinSession = null; // { token, userId }
let seerrCookie = '';
let qbitCookie = '';

async function getJellyfinSession(force = false) {
  if (jellyfinSession && !force) return jellyfinSession;
  const { user, pass } = getCreds();
  const res = await fetch(`${SERVICES.jellyfin.local}/Users/AuthenticateByName`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: JELLYFIN_AUTH_HEADER },
    body: JSON.stringify({ Username: user, Pw: pass }),
    signal: AbortSignal.timeout(10000),
  });
  if (!res.ok) throw new Error(`Jellyfin auth failed: ${res.status}`);
  const data = await res.json();
  jellyfinSession = { token: data.AccessToken, userId: data.User.Id };
  return jellyfinSession;
}

async function jfFetch(subPath, opts = {}, retry = true) {
  const s = await getJellyfinSession();
  const headers = {
    Authorization: `${JELLYFIN_AUTH_HEADER}, Token="${s.token}"`,
    ...(opts.headers || {}),
  };
  const res = await fetch(`${SERVICES.jellyfin.local}${subPath}`, {
    ...opts,
    headers,
    signal: AbortSignal.timeout(opts.timeout || 15000),
  });
  if ((res.status === 401 || res.status === 403) && retry) {
    await getJellyfinSession(true);
    return jfFetch(subPath, opts, false);
  }
  return res;
}

async function getSeerrCookie(force = false) {
  if (seerrCookie && !force) return seerrCookie;
  const { user, pass } = getCreds();
  const res = await fetch(`${SERVICES.jellyseerr.local}/api/v1/auth/jellyfin`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username: user, password: pass }),
    signal: AbortSignal.timeout(10000),
  });
  if (!res.ok) throw new Error(`Jellyseerr auth failed: ${res.status}`);
  const setCookies = res.headers.getSetCookie ? res.headers.getSetCookie() : [res.headers.get('set-cookie')].filter(Boolean);
  seerrCookie = setCookies.map((c) => c.split(';')[0]).join('; ');
  return seerrCookie;
}

async function seerrFetch(subPath, opts = {}, retry = true) {
  const cookie = await getSeerrCookie();
  const res = await fetch(`${SERVICES.jellyseerr.local}${subPath}`, {
    ...opts,
    headers: {
      Cookie: cookie,
      Accept: 'application/json',
      ...(opts.headers || {}),
    },
    signal: AbortSignal.timeout(opts.timeout || 15000),
  });
  if ((res.status === 401 || res.status === 403) && retry) {
    await getSeerrCookie(true);
    return seerrFetch(subPath, opts, false);
  }
  return res;
}

async function getQbitCookie(force = false) {
  if (qbitCookie && !force) return qbitCookie;
  const { user, pass } = getCreds();
  const body = new URLSearchParams({ username: user, password: pass }).toString();
  const res = await fetch(`${SERVICES.qbittorrent.local}/api/v2/auth/login`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/x-www-form-urlencoded',
      Origin: SERVICES.qbittorrent.local,
      Referer: `${SERVICES.qbittorrent.local}/`,
    },
    body,
    signal: AbortSignal.timeout(10000),
  });
  if (res.status !== 200 && res.status !== 204) throw new Error(`qBittorrent auth failed: ${res.status}`);
  const setCookies = res.headers.getSetCookie ? res.headers.getSetCookie() : [res.headers.get('set-cookie')].filter(Boolean);
  qbitCookie = setCookies.map((c) => c.split(';')[0]).join('; ');
  return qbitCookie;
}

async function qbitFetch(subPath, opts = {}, retry = true) {
  const cookie = await getQbitCookie();
  const res = await fetch(`${SERVICES.qbittorrent.local}${subPath}`, {
    ...opts,
    headers: {
      Cookie: cookie,
      Origin: SERVICES.qbittorrent.local,
      Referer: `${SERVICES.qbittorrent.local}/`,
      ...(opts.headers || {}),
    },
    signal: AbortSignal.timeout(opts.timeout || 15000),
  });
  if ((res.status === 401 || res.status === 403) && retry) {
    await getQbitCookie(true);
    return qbitFetch(subPath, opts, false);
  }
  return res;
}

async function arrFetch(service, subPath, opts = {}) {
  const key = API_KEYS[service]();
  const res = await fetch(`${SERVICES[service].local}${subPath}`, {
    ...opts,
    headers: {
      'X-Api-Key': key,
      Accept: 'application/json',
      ...(opts.headers || {}),
    },
    signal: AbortSignal.timeout(opts.timeout || 15000),
  });
  return res;
}

function getDiskUsage(targetPath) {
  try {
    const out = execFileSync('df', ['-k', targetPath], { encoding: 'utf8', timeout: 3000 });
    const lines = out.trim().split('\n');
    if (lines.length < 2) return null;
    const parts = lines[1].trim().split(/\s+/);
    const totalKb = Number(parts[1]);
    const usedKb = Number(parts[2]);
    const availKb = Number(parts[3]);
    return {
      path: targetPath,
      totalBytes: totalKb * 1024,
      usedBytes: usedKb * 1024,
      availBytes: availKb * 1024,
      usedPercent: totalKb > 0 ? Math.round((usedKb / totalKb) * 100) : 0,
    };
  } catch {
    return null;
  }
}

function sendJson(res, status, data) {
  const body = JSON.stringify(data);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
  });
  res.end(body);
}

async function readBody(req) {
  const chunks = [];
  for await (const chunk of req) chunks.push(chunk);
  const raw = Buffer.concat(chunks).toString('utf8');
  return raw ? JSON.parse(raw) : {};
}

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
};

function serveStatic(req, res, pathname) {
  const safePath = path.normalize(pathname).replace(/^(\.\.(\/|\\|$))+/, '');
  let filePath = path.join(DIST_DIR, safePath === '/' ? 'index.html' : safePath);
  if (!fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
    filePath = path.join(DIST_DIR, 'index.html');
  }
  if (!fs.existsSync(filePath)) {
    res.writeHead(404, { 'Content-Type': 'text/plain' });
    res.end('Frontend not built yet. Run npm run build.');
    return;
  }
  const ext = path.extname(filePath).toLowerCase();
  const cache = ext === '.html' || path.basename(filePath) === 'sw.js'
    ? 'no-cache'
    : 'public, max-age=31536000, immutable';
  res.writeHead(200, {
    'Content-Type': MIME_TYPES[ext] || 'application/octet-stream',
    'Cache-Control': cache,
  });
  fs.createReadStream(filePath).pipe(res);
}

function mapJellyfinItem(item) {
  return {
    id: item.Id,
    name: item.Name,
    type: item.Type,
    year: item.ProductionYear || null,
    overview: item.Overview || '',
    rating: item.CommunityRating ? Number(item.CommunityRating.toFixed(1)) : null,
    officialRating: item.OfficialRating || null,
    genres: item.Genres || [],
    runtimeMinutes: item.RunTimeTicks ? Math.round(item.RunTimeTicks / 600000000) : null,
    seriesId: item.SeriesId || null,
    seriesName: item.SeriesName || null,
    seasonNumber: item.ParentIndexNumber ?? null,
    episodeNumber: item.IndexNumber ?? null,
    hasPrimary: Boolean(item.ImageTags?.Primary),
    hasBackdrop: Boolean(item.BackdropImageTags?.length),
    played: Boolean(item.UserData?.Played),
    isFavorite: Boolean(item.UserData?.IsFavorite),
    playedPercentage: item.UserData?.PlayedPercentage ? Math.round(item.UserData.PlayedPercentage) : 0,
    unplayedCount: item.UserData?.UnplayedItemCount ?? null,
    playbackPositionTicks: item.UserData?.PlaybackPositionTicks || 0,
  };
}

async function handleApi(req, res, url) {
  const { pathname, searchParams } = url;

  // 1. Health & System
  if (req.method === 'GET' && pathname === '/api/health') {
    const checks = await Promise.all(
      Object.entries(SERVICES).map(async ([id, svc]) => {
        const t0 = Date.now();
        try {
          const r = await fetch(svc.local, { redirect: 'manual', signal: AbortSignal.timeout(4000) });
          return { id, name: svc.name, role: svc.role, external: svc.external, ok: r.status < 500, status: r.status, latencyMs: Date.now() - t0 };
        } catch {
          return { id, name: svc.name, role: svc.role, external: svc.external, ok: false, status: 0, latencyMs: Date.now() - t0 };
        }
      })
    );
    const externalSsd = getDiskUsage(MEDIA_DISK_PATH);
    const internalSsd = getDiskUsage('/');
    return sendJson(res, 200, {
      ok: checks.every((c) => c.ok),
      services: checks,
      disks: { external: externalSsd, internal: internalSsd },
      publicHost: PUBLIC_HOST,
    });
  }

  // 2. Jellyfin Library overview
  if (req.method === 'GET' && pathname === '/api/library') {
    const s = await getJellyfinSession();
    const fields = 'Overview,Genres,CommunityRating,OfficialRating,ProductionYear,RunTimeTicks,UserData,BackdropImageTags,ImageTags';
    const [resumeRes, latestRes, allRes, favRes] = await Promise.all([
      jfFetch(`/Users/${s.userId}/Items/Resume?Limit=12&Recursive=true&Fields=${fields}&MediaTypes=Video`),
      jfFetch(`/Users/${s.userId}/Items/Latest?Limit=16&Fields=${fields}&IncludeItemTypes=Movie,Series`),
      jfFetch(`/Users/${s.userId}/Items?Recursive=true&IncludeItemTypes=Movie,Series&SortBy=DateCreated,SortName&SortOrder=Descending&Limit=100&Fields=${fields}`),
      jfFetch(`/Users/${s.userId}/Items?Recursive=true&Filters=IsFavorite&IncludeItemTypes=Movie,Series,Episode&SortBy=SortName&Limit=50&Fields=${fields}`),
    ]);
    const resumeData = resumeRes.ok ? await resumeRes.json() : { Items: [] };
    const latestData = latestRes.ok ? await latestRes.json() : [];
    const allData = allRes.ok ? await allRes.json() : { Items: [] };
    const favData = favRes.ok ? await favRes.json() : { Items: [] };
    return sendJson(res, 200, {
      resume: (resumeData.Items || []).map(mapJellyfinItem),
      favorites: (favData.Items || []).map(mapJellyfinItem),
      latest: (Array.isArray(latestData) ? latestData : []).map(mapJellyfinItem),
      items: (allData.Items || []).map(mapJellyfinItem),
      jellyfinExternalUrl: SERVICES.jellyfin.external,
    });
  }

  // 3. Jellyfin Item details + episodes for Series
  const itemMatch = pathname.match(/^\/api\/library\/item\/([a-zA-Z0-9-]+)$/);
  if (req.method === 'GET' && itemMatch) {
    const itemId = itemMatch[1];
    const s = await getJellyfinSession();
    const r = await jfFetch(`/Users/${s.userId}/Items/${itemId}`);
    if (!r.ok) return sendJson(res, r.status, { error: 'Item not found' });
    const raw = await r.json();
    const item = mapJellyfinItem(raw);
    let seasons = [];
    if (raw.Type === 'Series') {
      const epRes = await jfFetch(
        `/Shows/${itemId}/Episodes?UserId=${s.userId}&Fields=Overview,RunTimeTicks,UserData,ImageTags`
      );
      if (epRes.ok) {
        const epData = await epRes.json();
        const bySeason = new Map();
        for (const ep of epData.Items || []) {
          const sNum = ep.ParentIndexNumber ?? 0;
          if (!bySeason.has(sNum)) bySeason.set(sNum, []);
          bySeason.get(sNum).push(mapJellyfinItem(ep));
        }
        seasons = [...bySeason.entries()]
          .sort((a, b) => a[0] - b[0])
          .map(([seasonNumber, episodes]) => ({ seasonNumber, episodes }));
      }
    }
    return sendJson(res, 200, {
      item,
      seasons,
      jellyfinExternalUrl: `${SERVICES.jellyfin.external}/web/index.html#!/details?id=${itemId}`,
    });
  }

  // 4. Jellyfin Image Proxy
  const imgMatch = pathname.match(/^\/api\/jellyfin\/img\/([a-zA-Z0-9-]+)\/(Primary|Backdrop)$/);
  if (req.method === 'GET' && imgMatch) {
    const [, itemId, imgType] = imgMatch;
    const maxWidth = searchParams.get('w') || (imgType === 'Backdrop' ? '1280' : '480');
    const r = await jfFetch(`/Items/${itemId}/Images/${imgType}?maxWidth=${maxWidth}&quality=88`);
    if (!r.ok) {
      res.writeHead(404);
      res.end();
      return;
    }
    res.writeHead(200, {
      'Content-Type': r.headers.get('content-type') || 'image/jpeg',
      'Cache-Control': 'public, max-age=86400',
    });
    const buf = Buffer.from(await r.arrayBuffer());
    res.end(buf);
    return;
  }

  // 5. Jellyfin HLS Proxy (Native iOS/iPadOS AVPlayer + Mac Safari + hls.js)
  const hlsMatch = pathname.match(/^\/api\/jellyfin\/hls\/([a-zA-Z0-9-]+)\/(.+)$/);
  if (req.method === 'GET' && hlsMatch) {
    const [, itemId, rest] = hlsMatch;
    const s = await getJellyfinSession();
    const qs = new URLSearchParams(searchParams);
    if (rest === 'master.m3u8') {
      // Request clean iOS-compatible H.264/HEVC + AAC HLS stream from Jellyfin
      if (!qs.has('MediaSourceId')) qs.set('MediaSourceId', itemId);
      if (!qs.has('DeviceId')) qs.set('DeviceId', 'arr-stack-webapp-1');
      if (!qs.has('VideoCodec')) qs.set('VideoCodec', 'h264');
      if (!qs.has('AudioCodec')) qs.set('AudioCodec', 'aac');
      if (!qs.has('TranscodingMaxAudioChannels')) qs.set('TranscodingMaxAudioChannels', '2');
      if (!qs.has('SegmentContainer')) qs.set('SegmentContainer', 'ts');
      if (!qs.has('MinSegments')) qs.set('MinSegments', '2');
      if (!qs.has('BreakOnNonKeyFrames')) qs.set('BreakOnNonKeyFrames', 'true');
      if (!qs.has('VideoBitrate')) qs.set('VideoBitrate', '8000000');
      if (!qs.has('AudioBitrate')) qs.set('AudioBitrate', '192000');
      if (!qs.has('SubtitleMethod')) qs.set('SubtitleMethod', 'Hls');
    }
    qs.set('api_key', s.token);
    const upstreamUrl = `${SERVICES.jellyfin.local}/Videos/${itemId}/${rest}?${qs.toString()}`;
    const r = await fetch(upstreamUrl, {
      headers: { Authorization: `${JELLYFIN_AUTH_HEADER}, Token="${s.token}"` },
      signal: AbortSignal.timeout(30000),
    });
    if (!r.ok) {
      res.writeHead(r.status);
      res.end(await r.text());
      return;
    }
    const contentType = r.headers.get('content-type') || 'application/octet-stream';
    if (rest.endsWith('.m3u8')) {
      let text = await r.text();
      // Rewrite absolute /Videos/ or relative links so they stay inside our HTTPS proxy
      text = text.replace(/\/Videos\/([a-zA-Z0-9-]+)\//g, '/api/jellyfin/hls/$1/');
      res.writeHead(200, {
        'Content-Type': 'application/vnd.apple.mpegurl',
        'Cache-Control': 'no-cache',
      });
      res.end(text);
      return;
    }
    res.writeHead(200, {
      'Content-Type': contentType,
      'Cache-Control': 'private, max-age=3600',
    });
    const buf = Buffer.from(await r.arrayBuffer());
    res.end(buf);
    return;
  }

  // 6. Report Jellyfin playback progress
  if (req.method === 'POST' && pathname === '/api/jellyfin/progress') {
    const body = await readBody(req);
    const { itemId, positionSeconds = 0, isPaused = false } = body;
    if (!itemId) return sendJson(res, 400, { error: 'itemId required' });
    await jfFetch('/Sessions/Playing/Progress', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        ItemId: itemId,
        MediaSourceId: itemId,
        PositionTicks: Math.floor(positionSeconds * 10000000),
        IsPaused: isPaused,
        PlayMethod: 'Transcode',
      }),
    }).catch(() => {});
    return sendJson(res, 200, { ok: true });
  }

  // 6b. Jellyfin Cast Targets (Smart TVs, Google TV, Apple TV, Jellyfin apps)
  if (req.method === 'GET' && pathname === '/api/jellyfin/sessions') {
    const r = await jfFetch('/Sessions');
    if (!r.ok) return sendJson(res, 200, { sessions: [] });
    const raw = await r.json();
    const sessions = (raw || [])
      .filter((s) => s.SupportsRemoteControl && s.DeviceId !== 'arr-stack-webapp-1')
      .map((s) => ({
        id: s.Id,
        deviceName: s.DeviceName || s.Client || 'Dispositivo Jellyfin',
        client: s.Client || '',
        userName: s.UserName || '',
        nowPlaying: s.NowPlayingItem?.Name || null,
      }));
    return sendJson(res, 200, { sessions });
  }

  // 6c. Cast item to a Jellyfin remote session
  if (req.method === 'POST' && pathname === '/api/jellyfin/cast') {
    const body = await readBody(req);
    const { sessionId, itemId, startPositionTicks = 0 } = body;
    if (!sessionId || !itemId) return sendJson(res, 400, { error: 'sessionId and itemId required' });
    const qs = new URLSearchParams({
      PlayCommand: 'PlayNow',
      ItemIds: itemId,
      ...(startPositionTicks > 0 ? { StartPositionTicks: String(Math.floor(startPositionTicks)) } : {}),
    });
    const r = await jfFetch(`/Sessions/${encodeURIComponent(sessionId)}/Playing?${qs.toString()}`, {
      method: 'POST',
    });
    if (!r.ok) return sendJson(res, r.status, { error: `Falha ao enviar Cast (${r.status})` });
    return sendJson(res, 200, { ok: true });
  }

  // 6d. Toggle Jellyfin Favorite (2-way sync with Jellyfin)
  if (req.method === 'POST' && pathname === '/api/jellyfin/favorite') {
    const body = await readBody(req);
    const { itemId, favorite } = body;
    if (!itemId || typeof favorite !== 'boolean') {
      return sendJson(res, 400, { error: 'itemId and boolean favorite required' });
    }
    const s = await getJellyfinSession();
    const r = await jfFetch(`/Users/${s.userId}/FavoriteItems/${encodeURIComponent(itemId)}`, {
      method: favorite ? 'POST' : 'DELETE',
    });
    if (!r.ok) return sendJson(res, r.status, { error: `Falha ao atualizar favorito (${r.status})` });
    return sendJson(res, 200, { ok: true, isFavorite: favorite });
  }

  // 7. Discover (Jellyseerr Trending, Popular, Requests)
  if (req.method === 'GET' && pathname === '/api/discover') {
    const [trendRes, movRes, tvRes, reqRes] = await Promise.all([
      seerrFetch('/api/v1/discover/trending?page=1'),
      seerrFetch('/api/v1/discover/movies?page=1'),
      seerrFetch('/api/v1/discover/tv?page=1'),
      seerrFetch('/api/v1/request?take=12&sort=added'),
    ]);
    const trending = trendRes.ok ? (await trendRes.json()).results || [] : [];
    const movies = movRes.ok ? (await movRes.json()).results || [] : [];
    const tv = tvRes.ok ? (await tvRes.json()).results || [] : [];
    const requests = reqRes.ok ? (await reqRes.json()).results || [] : [];
    return sendJson(res, 200, { trending, movies, tv, requests });
  }

  // 8. Discover Search
  if (req.method === 'GET' && pathname === '/api/discover/search') {
    const q = (searchParams.get('q') || '').trim();
    if (!q) return sendJson(res, 200, { results: [] });
    const r = await seerrFetch(`/api/v1/search?query=${encodeURIComponent(q)}&page=1`);
    const data = r.ok ? await r.json() : { results: [] };
    return sendJson(res, 200, { results: (data.results || []).filter((x) => x.mediaType === 'movie' || x.mediaType === 'tv') });
  }

  // 9. Discover Media Details (Movie or TV with Seasons)
  const detailMatch = pathname.match(/^\/api\/discover\/details\/(movie|tv)\/(\d+)$/);
  if (req.method === 'GET' && detailMatch) {
    const [, mediaType, tmdbId] = detailMatch;
    const r = await seerrFetch(`/api/v1/${mediaType}/${tmdbId}`);
    if (!r.ok) return sendJson(res, r.status, { error: 'Not found' });
    return sendJson(res, 200, await r.json());
  }

  // 10. Request Movie or TV Series (defaults to HD - 720p/1080p = profileId 6!)
  if (req.method === 'POST' && pathname === '/api/discover/request') {
    const body = await readBody(req);
    const { mediaType, mediaId, seasons, profileId = 6 } = body;
    if (!mediaType || !mediaId) return sendJson(res, 400, { error: 'mediaType and mediaId required' });
    const payload = {
      mediaType,
      mediaId: Number(mediaId),
      profileId: Number(profileId),
      ...(mediaType === 'tv' ? { seasons: seasons === 'all' ? 'all' : (Array.isArray(seasons) ? seasons.map(Number) : 'all') } : {}),
    };
    const r = await seerrFetch('/api/v1/request', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const data = await r.json().catch(() => ({}));
    if (!r.ok) return sendJson(res, r.status, { error: data.message || 'Request failed', details: data });
    return sendJson(res, 200, { ok: true, request: data });
  }

  // 11. Downloads (qBittorrent + Sonarr/Radarr queue)
  if (req.method === 'GET' && pathname === '/api/downloads') {
    const [torRes, xferRes, sQueueRes, rQueueRes] = await Promise.all([
      qbitFetch('/api/v2/torrents/info?sort=added_on&reverse=true'),
      qbitFetch('/api/v2/transfer/info'),
      arrFetch('sonarr', '/api/v3/queue?pageSize=20').catch(() => null),
      arrFetch('radarr', '/api/v3/queue?pageSize=20').catch(() => null),
    ]);
    const torrents = torRes.ok ? await torRes.json() : [];
    const transfer = xferRes.ok ? await xferRes.json() : {};
    const sonarrQueue = sQueueRes?.ok ? (await sQueueRes.json()).totalRecords || 0 : 0;
    const radarrQueue = rQueueRes?.ok ? (await rQueueRes.json()).totalRecords || 0 : 0;
    return sendJson(res, 200, {
      transfer: {
        dlSpeed: transfer.dl_info_speed || 0,
        upSpeed: transfer.up_info_speed || 0,
        dlSession: transfer.dl_info_data || 0,
        upSession: transfer.up_info_data || 0,
      },
      torrents: torrents.map((t) => ({
        hash: t.hash,
        name: t.name,
        state: t.state,
        progress: t.progress,
        size: t.size,
        downloaded: t.downloaded,
        dlSpeed: t.dlspeed,
        upSpeed: t.upspeed,
        eta: t.eta,
        seeds: t.num_seeds,
        leechs: t.num_leechs,
        category: t.category,
        priority: t.priority,
        ratio: Number((t.ratio || 0).toFixed(2)),
      })),
      arrQueues: { sonarr: sonarrQueue, radarr: radarrQueue },
    });
  }

  // 12. qBittorrent Actions (stop, start, topPrio, delete)
  if (req.method === 'POST' && pathname === '/api/downloads/action') {
    const body = await readBody(req);
    const { action, hashes, deleteFiles = false } = body;
    const allowed = new Set(['stop', 'start', 'topPrio', 'delete']);
    if (!allowed.has(action) || !hashes) return sendJson(res, 400, { error: 'Invalid action or hashes' });
    const params = new URLSearchParams({ hashes: Array.isArray(hashes) ? hashes.join('|') : String(hashes) });
    if (action === 'delete') params.set('deleteFiles', deleteFiles ? 'true' : 'false');
    const r = await qbitFetch(`/api/v2/torrents/${action}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: params.toString(),
    });
    if (!r.ok) return sendJson(res, r.status, { error: `qBittorrent action ${action} failed` });
    return sendJson(res, 200, { ok: true });
  }

  // 13. Maintenance Actions
  if (req.method === 'POST' && pathname === '/api/actions/refresh-jellyfin') {
    await jfFetch('/Library/Refresh', { method: 'POST' });
    return sendJson(res, 200, { ok: true });
  }
  if (req.method === 'POST' && pathname === '/api/actions/refresh-imports') {
    await Promise.all([
      arrFetch('sonarr', '/api/v3/command', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: 'RefreshMonitoredDownloads' }),
      }),
      arrFetch('radarr', '/api/v3/command', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: 'RefreshMonitoredDownloads' }),
      }),
    ]);
    return sendJson(res, 200, { ok: true });
  }

  return sendJson(res, 404, { error: 'API route not found' });
}

const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
    if (url.pathname.startsWith('/api/')) {
      await handleApi(req, res, url);
    } else {
      serveStatic(req, res, url.pathname);
    }
  } catch (err) {
    console.error('Server error:', err);
    if (!res.headersSent) {
      sendJson(res, 500, { error: err.message || 'Internal server error' });
    }
  }
});

server.listen(PORT, HOST, () => {
  console.log(`Arr Stack PWA listening on http://${HOST}:${PORT}`);
});
