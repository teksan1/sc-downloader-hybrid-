import express from 'express';
import cors from 'cors';
import path from 'path';
import { fileURLToPath } from 'url';
import scdlPkg from 'soundcloud-downloader';

const scdl = scdlPkg.default || scdlPkg;
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = 3001;

app.use(cors());
app.use(express.json());

app.get('/ping', (req, res) => res.status(200).send('pong'));

app.get('/search', async (req, res) => {
    const { query } = req.query;
    if (!query) return res.status(400).json({ error: 'Search query is required' });
    try {
        console.log(`[Search] Query: "${query}"`);
        const result = await scdl.search({ 
            query: String(query), 
            resourceType: 'tracks', 
            limit: 10 
        });
        const collection = result.collection || result;
        if (!collection) return res.json([]);
        res.json(collection);
    } catch (error) {
        console.error('[Search Error]', error);
        res.status(500).json({ error: 'Search failed', details: String(error) });
    }
});

app.get('/track-info', async (req, res) => {
    const { query: url } = req.query;
    try {
        if (!url || typeof url !== 'string' || !scdl.isValidUrl(url)) return res.status(400).json({ error: 'Invalid URL' });
        const trackInfo = await scdl.getInfo(url);
        res.json(trackInfo);
    } catch (error) {
        console.error('[Track Info Error]', error);
        res.status(500).json({ error: 'Failed to get track info', details: String(error) });
    }
});

app.get('/download', async (req, res) => {
    const { url } = req.query;
    try {
        if (!url || typeof url !== 'string' || !scdl.isValidUrl(url)) return res.status(400).json({ error: 'Invalid URL' });
        console.log(`[Download] Starting: ${url}`);
        const stream = await scdl.download(url);
        
        let filename = 'soundcloud_track.mp3';
        try {
            const info = await scdl.getInfo(url);
            if (info.title) filename = `${info.title.replace(/[^a-z0-9]/gi, '_')}.mp3`;
        } catch (e) {}

        res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
        res.setHeader('Content-Type', 'audio/mpeg');
        stream.pipe(res);
    } catch (error) {
        console.error('[Download Error]', error);
        res.status(500).json({ error: 'Download failed', details: String(error) });
    }
});

app.use(express.static(path.join(__dirname, 'dist')));
app.get('*', (req, res) => {
    res.sendFile(path.join(__dirname, 'dist', 'index.html'), (err) => {
        if (err) res.status(500).send("Run 'npm run build' first.");
    });
});

app.listen(PORT, () => {
    console.log(`\n\x1b[32mServer running on http://localhost:${PORT}\x1b[0m`);
});
