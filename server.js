const fs = require('fs');
const path = require('path');
const os = require('os');
const crypto = require('crypto');
const { spawn, exec } = require('child_process');
const scdl = require('soundcloud-downloader').default;
const axios = require('axios');
const cheerio = require('cheerio');
const ytSearch = require('yt-search');
const ytdl = require('@distube/ytdl-core');
const stringSimilarity = require('string-similarity');
const express = require('express');
const cors = require('cors');
const mm = require('music-metadata'); 
const NodeID3 = require('node-id3');

const HISTORY_FILE = path.join(__dirname, 'search_history.json');
const CONFIG_FILE = path.join(__dirname, 'config.json');
let config = { downloadDir: 'downloads', audioQuality: '320k', fileFormat: 'mp3', failSafeEnabled: true, filterSamples: true, filterMixes: true, maxThreads: 0 };

const getDownloadDir = () => path.isAbsolute(config.downloadDir) ? config.downloadDir : path.join(__dirname, config.downloadDir);
const ensureDir = () => { const d=getDownloadDir(); if(!fs.existsSync(d)) fs.mkdirSync(d, {recursive:true}); };
try { if(fs.existsSync(CONFIG_FILE)) config = JSON.parse(fs.readFileSync(CONFIG_FILE,'utf8')); } catch(e){}

// --- THREAD MANAGER ---
const getConcurrencyLimit = () => {
    if (config.maxThreads > 0) return config.maxThreads;
    const cpus = os.cpus().length;
    return Math.max(1, cpus - 1); 
};

const getFileHash = (filePath) => {
    try {
        const fileBuffer = fs.readFileSync(filePath);
        const hashSum = crypto.createHash('sha256');
        hashSum.update(fileBuffer);
        return hashSum.digest('hex');
    } catch(e) { return null; }
};

const cleanFileName = (name) => {
    if (!name || typeof name !== 'string') return 'Unknown Track';
    return name.replace(/\[.*?\]/g, '').replace(/\(.*?\)/g, '').replace(/^\d+\s*-\s*/, '').replace(/_/g, ' ').replace(/\s+/g, ' ').trim();
};

// --- LIBRARY FUNCTIONS ---
const scanLibrary = async () => {
    ensureDir();
    const dir = getDownloadDir();
    try {
        const files = fs.readdirSync(dir).filter(f => f.endsWith('.mp3'));
        const library = [];
        const hashes = {};

        for (const f of files) {
            const fpath = path.join(dir, f);
            try {
                const stats = fs.statSync(fpath);
                if(stats.size < 1024) { fs.unlinkSync(fpath); continue; } // Corrupt
                
                // SAFE PARSING
                let metadata = {};
                try { metadata = await mm.parseFile(fpath, { duration: true }); } catch(err) { metadata = { common: {}, format: {} }; }

                // Duration Check (1:30 - 15:00)
                const dur = metadata.format.duration;
                if(dur && (dur < 90 || dur > 900)) { fs.unlinkSync(fpath); continue; }

                // De-Duplication (Quality based)
                const hash = getFileHash(fpath);
                if (hashes[hash]) {
                    const existing = hashes[hash];
                    if (stats.size > existing.size) {
                        fs.unlinkSync(existing.path);
                        hashes[hash] = { path: fpath, size: stats.size };
                    } else {
                        fs.unlinkSync(fpath);
                        continue;
                    }
                } else {
                    hashes[hash] = { path: fpath, size: stats.size };
                }

                const tags = await NodeID3.read(fpath);
                let energy = null;
                if(tags.userDefinedText) {
                    const t = tags.userDefinedText.find(x => x.description === "EnergyLevel");
                    if(t) energy = t.value;
                }

                library.push({
                    filename: f,
                    title: tags.title || f,
                    artist: tags.artist || 'Unknown',
                    meta: { 
                        bpm: tags.bpm || metadata.common.bpm, 
                        key: tags.initialKey || metadata.common.key, 
                        energy: energy,
                        duration: metadata.format.duration,
                        comment: tags.comment && tags.comment.text ? tags.comment.text : ''
                    }
                });
            } catch(e) { library.push({ filename: f, error: true }); }
        }
        return library;
    } catch(e) { return []; }
};

const analyzeAndTag = async (fpath, title, artist) => {
    return new Promise((resolve) => {
        const ffmpeg = spawn('ffmpeg', ['-i', fpath, '-af', 'volumedetect', '-vn', '-sn', '-dn', '-f', 'null', '/dev/null']);
        let stderr = '';
        ffmpeg.stderr.on('data', d => stderr += d.toString());
        ffmpeg.on('close', async () => {
            let energy = 5;
            const meanVolumeMatch = stderr.match(/mean_volume: ([\-\d\.]+) dB/);
            if (meanVolumeMatch) {
                const vol = parseFloat(meanVolumeMatch[1]);
                // Scale -50dB to -10dB -> 1 to 9
                energy = Math.max(1, Math.min(9, Math.round((vol + 50) / 4.4))); 
            }
            
            try {
                let meta = {};
                try { meta = await mm.parseFile(fpath); } catch(e) {}
                
                const duration = meta.format && meta.format.duration ? `${Math.floor(meta.format.duration/60)}:${Math.floor(meta.format.duration%60).toString().padStart(2,'0')}` : '??:??';
                const bpm = meta.common && meta.common.bpm ? meta.common.bpm : 120; 
                const key = meta.common && meta.common.key ? meta.common.key : '5A'; 
                const stats = fs.statSync(fpath);
                const sizeMB = (stats.size / (1024*1024)).toFixed(1);

                // AI DESCRIPTION (5 WORDS)
                let char = "Balanced Audio Profile";
                if (energy >= 8) char = "Fast, Aggressive, Peak Time";
                else if (energy <= 3) char = "Deep, Minimal, Atmospheric Flow";
                else if (bpm > 135) char = "Driving, Intense, High Tempo";
                else if (bpm < 110) char = "Downtempo, Groovy, Laidback Vibe";

                const fullComment = `${artist} | ${title} | ${bpm} BPM | Key: ${key} | Energy: ${energy}/9 | ${duration} | ${sizeMB}MB | ${char}`;

                const tags = {
                    title: title,
                    artist: artist,
                    bpm: bpm.toString(),
                    initialKey: key,
                    comment: { language: "eng", text: fullComment },
                    genre: `Electronic [Energy: ${energy}]`,
                    userDefinedText: [{ description: "EnergyLevel", value: energy.toString() }]
                };

                NodeID3.write(tags, fpath);
                resolve(tags);
            } catch(e) { resolve(null); }
        });
    });
};

const performDownload = async (track) => {
    ensureDir();
    const cleanTitle = cleanFileName(track.title || 'Unknown');
    const cleanArtist = cleanFileName(track.artist || 'Unknown');
    const ext = config.fileFormat || 'mp3';
    const fname = `${cleanTitle} - ${cleanArtist}.${ext}`;
    const fpath = path.join(getDownloadDir(), fname);
    
    let stream;
    if(track.source === 'SoundCloud') stream = await scdl.download(track.url); 
    else stream = ytdl(track.url, { filter:'audioonly', quality:'highestaudio' });
    
    return new Promise((resolve, reject) => {
        const ffmpeg = spawn('ffmpeg', ['-y','-hide_banner','-loglevel','error','-i','pipe:0','-vn','-acodec','libmp3lame','-ab','320k','-f', ext, fpath]);
        stream.pipe(ffmpeg.stdin);
        ffmpeg.on('close', async (c) => { 
            if(c===0) {
                await analyzeAndTag(fpath, cleanTitle, cleanArtist);
                resolve(fname);
            } else reject(new Error('FFmpeg error'));
        });
        stream.on('error', e => { ffmpeg.kill(); reject(e); });
    });
};

// --- FILTERING ---
const MIN_DURATION = 90000;
const MAX_DURATION = 900000;
const filterResults = (results, query) => {
    const lowerQ = query.toLowerCase();
    const wantsMix = ['mix', 'set', 'live', 'podcast', 'hour', 'session', 'extended'].some(w => lowerQ.includes(w));
    return results.filter(t => {
        if (t.source === 'Beatport' || t.source === 'SC-Album') return true;
        const dur = t.duration || 0;
        if (dur === 0) return true; 
        if (config.filterSamples && dur < MIN_DURATION) return false; // Strict sample filter
        if (config.filterMixes && !wantsMix && dur > MAX_DURATION) return false; // Strict mix filter
        return true;
    });
};

const performSearch = async (q, mode='standard') => {
    const [sc, yt, bp] = await Promise.all([
        scdl.search({ query: q, resourceType: 'tracks', limit: 20 }).then(r => r.collection.map(t => ({ source:'SoundCloud', title:t.title, artist:t.user.username, duration:t.duration, url:t.permalink_url, id:String(t.id) }))).catch(()=>[]),
        ytSearch(q).then(r => r.videos.slice(0,20).map(v => ({ source:'YouTube', title:v.title, artist:v.author.name, duration:v.seconds*1000, url:v.url, id:v.videoId }))).catch(()=>[]),
        axios.get(`https://www.beatport.com/search?q=${encodeURIComponent(q)}`, {headers:{'User-Agent':'Mozilla/5.0'}}).then(r => {
            const $ = cheerio.load(r.data);
            const t=[];
            $('.tracks-table-row').slice(0,5).each((i,el) => {
                const playUrl = $(el).find('.play-button').attr('data-preview-url');
                t.push({ source:'Beatport', title:$(el).find('.buk-track-primary-title').text().trim(), artist:$(el).find('.row-artists a').first().text().trim(), duration:0, url:'https://www.beatport.com'+$(el).find('.row-title a').attr('href'), id:$(el).find('.row-title a').attr('href'), preview: playUrl });
            });
            return t;
        }).catch(()=>[])
    ]);
    const raw = [];
    for(let i=0; i<20; i++) { if(bp[i]) raw.push(bp[i]); if(sc[i]) raw.push(sc[i]); if(yt[i]) raw.push(yt[i]); }
    return filterResults(raw, q);
};

const performAlbumSearch = async (q) => {
    try {
        const res = await scdl.search({ query: q, resourceType: 'playlists', limit: 20 });
        return res.collection.map(pl => ({
            source: 'SC-Album', title: pl.title, artist: pl.user.username,
            track_count: pl.track_count, url: pl.permalink_url, id: String(pl.id)
        }));
    } catch(e) { return []; }
};

let cachedClientId = null;
const getSoundCloudClientId = async () => {
    if (cachedClientId) return cachedClientId;
    try {
        const { data } = await axios.get('https://soundcloud.com');
        const $ = cheerio.load(data);
        const scriptSrcs = $('script[src]').map((i, el) => $(el).attr('src')).get();
        const appScriptUrl = scriptSrcs.find(s => s.includes('a-v2/app'));
        if (!appScriptUrl) return null;
        const { data: scriptData } = await axios.get(appScriptUrl);
        const match = scriptData.match(/client_id:"([a-zA-Z0-9]{32})"/);
        if (match && match[1]) { cachedClientId = match[1]; return cachedClientId; }
    } catch (e) { }
    return null;
};

const performFailSafe = async (originalTrack) => {
    console.log(`[FailSafe] Searching replacement for: ${originalTrack.title}`);
    const query = `${originalTrack.title} ${originalTrack.artist}`;
    const [sc, yt] = await Promise.all([
        scdl.search({ query: query, resourceType: 'tracks', limit: 5 }).then(r=>r.collection).catch(()=>[]),
        ytSearch(query).then(r=>r.videos.slice(0,5)).catch(()=>[])
    ]);
    let best = null;
    let bestScore = 0;
    for(const t of sc) {
        if(t.duration > MIN_DURATION && t.duration < MAX_DURATION) {
            const trackObj = { source:'SoundCloud', title:t.title, artist:t.user.username, duration:t.duration, url:t.permalink_url, id:String(t.id) };
            const score = calculateScore(originalTrack, trackObj);
            if(score > bestScore) { bestScore=score; best=trackObj; }
        }
    }
    for(const t of yt) {
        const dur = t.seconds * 1000;
        if(dur > MIN_DURATION && dur < MAX_DURATION) {
            const trackObj = { source:'YouTube', title:t.title, artist:t.author.name, duration:dur, url:t.url, id:t.videoId };
            const score = calculateScore(originalTrack, trackObj);
            if(score > bestScore) { bestScore=score; best=trackObj; }
        }
    }
    if(best && bestScore > 0.4) {
        console.log(`[FailSafe] Found better version: ${best.title}`);
        return performDownload(best, true); 
    }
    throw new Error("No suitable replacement found.");
};

// --- EXPRESS SERVER ---
const app = express();
app.use(cors());
app.use(express.json());
app.use(express.static(__dirname));
app.get('/', (req, res) => res.sendFile(path.join(__dirname, 'index.html')));

app.get('/api/search', async (req, res) => { const q = cleanSearchQuery(req.query.q); addToHistory(req.query.q); res.json(await performSearch(q)); });
app.get('/api/search-albums', async (req, res) => { const q = cleanSearchQuery(req.query.q); addToHistory(req.query.q); const r = await scdl.search({ query: q, resourceType: 'playlists', limit: 20 }); res.json(r.collection.map(pl => ({ source: 'SC-Album', title: pl.title, artist: pl.user.username, track_count: pl.track_count, url: pl.permalink_url, id: String(pl.id) }))); });
app.get('/api/library/scan', async (req, res) => { res.json(await scanLibrary()); });
app.get('/api/library/stream', (req, res) => { const fpath = path.join(getDownloadDir(), req.query.file); if (fs.existsSync(fpath)) res.sendFile(fpath); else res.status(404).send('File not found'); });
app.post('/api/library/analyze', async (req, res) => { 
    const lib = await scanLibrary();
    for(const f of lib) {
        if(f.error) continue;
        const fpath = path.join(getDownloadDir(), f.filename);
        const parts = f.filename.replace('.mp3','').split(' - ');
        await analyzeAndTag(fpath, parts[0]||'Unknown', parts[1]||'Unknown');
    }
    res.json({success:true}); 
});
app.post('/api/download', async (req, res) => { try { const f = await performDownload(req.body); res.json({ success: true, filename: f }); } catch(e) { res.status(500).json({ error: e.message }); } });
app.post('/api/download-album', async (req, res) => { 
    const album = req.body; res.json({ success: true }); 
    try { 
        const setInfo = await scdl.getSetInfo(album.url);
        const concurrency = getConcurrencyLimit();
        console.log(`[GUI] Starting batch with ${concurrency} threads.`);
        let index = 0;
        const workers = new Array(concurrency).fill(null).map(async () => {
            while (index < setInfo.tracks.length) {
                const t = setInfo.tracks[index++];
                try { await performDownload({ source:'SoundCloud', title:t.title, artist:t.user.username, duration:t.duration, url:t.permalink_url, id:t.id }); } catch(e) {}
            }
        });
        await Promise.all(workers);
    } catch(e) {} 
});
app.get('/api/stream', async (req, res) => {
    const { url, source, preview } = req.query;
    try {
        if (source === 'YouTube') { const info = await ytdl.getInfo(url); const format = ytdl.chooseFormat(info.formats, { filter: 'audioonly' }); res.redirect(format.url); }
        else if (source === 'SoundCloud') { const clientId = await getSoundCloudClientId(); const stream = await scdl.download(url, clientId); res.setHeader('Content-Type', 'audio/mpeg'); stream.pipe(res); }
    } catch(e) { res.status(500).send('Stream Error'); }
});
app.get('/api/album-details', async (req, res) => { try { const info = await scdl.getSetInfo(req.query.url); res.json({ title: info.title, tracks: info.tracks.map(t => ({ source:'SoundCloud', title:t.title, artist:t.user.username, duration:t.duration, url:t.permalink_url, id:String(t.id) })), url: info.permalink_url }); } catch(e) { res.status(500).json({ error: e.message }); } });

// Update Endpoint
app.post('/api/update', async (req, res) => {
    res.json({ success: true });
    console.log("Update triggered. Killing process (Code 2).");
    process.exit(2); // Trigger launch.sh git pull loop
});

if (process.argv.includes('--gui')) {
    app.listen(3000, '0.0.0.0', () => { console.log(`GUI Server running.`); if(process.env.HOST_IP) console.log(`Access at: http://${process.env.HOST_IP}:3000`); });
} else {
    const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
    const ask = q => new Promise(r => rl.question(`\x1b[36m${q}\x1b[0m`, r));
    (async () => {
        console.clear(); console.log("\x1b[32m--- CLI MODE ---\x1b[0m");
        while(true) {
            const q = await ask("\n🔍 Search: ");
            if(!q) continue;
            const res = await performSearch(cleanSearchQuery(q));
            res.forEach((t,i) => console.log(`${i+1}. [${t.source}] ${t.title} (${(t.duration/1000).toFixed(0)}s)`));
            const sel = await ask("Download # (or 'exit'): ");
            if (sel === 'exit') process.exit(0);
            const idx = parseInt(sel)-1;
            if(res[idx]) { console.log("Downloading..."); try { await performDownload(res[idx]); console.log("\x1b[32mDone!\x1b[0m"); } catch(e) { console.log("\x1b[31mError\x1b[0m"); } }
        }
    })();
}
