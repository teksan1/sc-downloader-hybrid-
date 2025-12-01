#!/usr/bin/env python3
"""
# 1. Clean up old files and create directories
rm -rf components dist
mkdir -p components

# 2. Create package.json
cat > package.json << 'EOF'
{
  "name": "sc-downloader-hybrid",
  "version": "1.0.0",
  "description": "SoundCloud Downloader Hybrid App",
  "type": "module",
  "scripts": {
    "dev": "vite",
    "build": "tsc && vite build",
    "preview": "vite preview",
    "start": "node server.js"
  },
  "dependencies": {
    "cors": "^2.8.5",
    "express": "^4.19.2",
    "react": "^18.2.0",
    "react-dom": "^18.2.0",
    "soundcloud-downloader": "^1.0.0"
  },
  "devDependencies": {
    "@types/node": "^20.12.7",
    "@types/react": "^18.2.66",
    "@types/react-dom": "^18.2.22",
    "@vitejs/plugin-react": "^4.2.1",
    "autoprefixer": "^10.4.19",
    "postcss": "^8.4.38",
    "tailwindcss": "^3.4.3",
    "typescript": "^5.2.2",
    "vite": "^5.2.0"
  }
}
EOF

# 3. Create vite.config.js
cat > vite.config.js << 'EOF'
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  server: {
    proxy: {
      '/search': 'http://localhost:3001',
      '/track-info': 'http://localhost:3001',
      '/download': 'http://localhost:3001',
      '/ping': 'http://localhost:3001'
    }
  }
});
EOF

# 4. Create tsconfig.json
cat > tsconfig.json << 'EOF'
{
  "compilerOptions": {
    "target": "ES2020",
    "useDefineForClassFields": true,
    "lib": ["ES2020", "DOM", "DOM.Iterable"],
    "module": "ESNext",
    "skipLibCheck": true,
    "moduleResolution": "bundler",
    "allowImportingTsExtensions": true,
    "resolveJsonModule": true,
    "isolatedModules": true,
    "noEmit": true,
    "jsx": "react-jsx",
    "strict": true,
    "noUnusedLocals": true,
    "noUnusedParameters": true,
    "noFallthroughCasesInSwitch": true
  },
  "include": ["**/*.ts", "**/*.tsx"],
  "exclude": ["node_modules"]
}
EOF

# 5. Create index.html (Fixed: Removed conflicting importmaps)
cat > index.html << 'EOF'
<!DOCTYPE html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <link rel="icon" type="image/svg+xml" href="/vite.svg" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>SoundCloud Downloader</title>
    <script src="https://cdn.tailwindcss.com"></script>
  </head>
  <body class="bg-gray-900">
    <div id="root"></div>
    <script type="module" src="/index.tsx"></script>
  </body>
</html>
EOF

# 6. Create index.tsx
cat > index.tsx << 'EOF'
import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';

const rootElement = document.getElementById('root');
if (!rootElement) {
  throw new Error("Could not find root element to mount to");
}

const root = ReactDOM.createRoot(rootElement);
root.render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);
EOF

# 7. Create server.js
cat > server.js << 'EOF'
import express from 'express';
import cors from 'cors';
import path from 'path';
import { fileURLToPath } from 'url';
import scdlPkg from 'soundcloud-downloader';

// Handle default import for different module environments
const scdl = scdlPkg.default || scdlPkg;

// Recreate __dirname for ES Modules
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = 3001;

// --- MIDDLEWARE ---
app.use(cors());
app.use(express.json());

// --- API ROUTES ---

// Health check endpoint
app.get('/ping', (req, res) => res.status(200).send('pong'));

// Search for tracks
app.get('/search', async (req, res) => {
    const { query } = req.query;
    if (!query) {
        return res.status(400).json({ error: 'Search query is required' });
    }
    try {
        console.log(`[Search] Query: "${query}"`);
        const result = await scdl.search({ 
            query: String(query), 
            resourceType: 'tracks', 
            limit: 10 
        });
        
        const collection = result.collection || result;
        
        if (!collection) {
            console.log('[Search] No collection found');
            return res.json([]);
        }
        
        res.json(collection);
    } catch (error) {
        console.error('[Search Error]', error);
        res.status(500).json({ 
            error: 'Search failed', 
            details: error instanceof Error ? error.message : String(error)
        });
    }
});

// Get info for a single track
app.get('/track-info', async (req, res) => {
    const { query: url } = req.query;
    try {
        if (!url || typeof url !== 'string' || !scdl.isValidUrl(url)) {
            return res.status(400).json({ error: 'Invalid SoundCloud URL' });
        }
        const trackInfo = await scdl.getInfo(url);
        res.json(trackInfo);
    } catch (error) {
        console.error('[Track Info Error]', error);
        res.status(500).json({ 
            error: 'Failed to get track info', 
            details: error instanceof Error ? error.message : String(error) 
        });
    }
});

// Download a track
app.get('/download', async (req, res) => {
    const { url } = req.query;
    try {
        if (!url || typeof url !== 'string' || !scdl.isValidUrl(url)) {
            return res.status(400).json({ error: 'Invalid SoundCloud URL' });
        }

        console.log(`[Download] Starting: ${url}`);
        const stream = await scdl.download(url);
        
        let filename = 'soundcloud_track.mp3';
        try {
            const info = await scdl.getInfo(url);
            if (info.title) {
                filename = `${info.title.replace(/[^a-z0-9]/gi, '_')}.mp3`;
            }
        } catch (e) {
            // Ignore metadata errors
        }

        res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
        res.setHeader('Content-Type', 'audio/mpeg');
        
        stream.pipe(res);

    } catch (error) {
        console.error('[Download Error]', error);
        res.status(500).json({ 
            error: 'Download failed', 
            details: error instanceof Error ? error.message : String(error) 
        });
    }
});

// --- SERVE FRONTEND ---
app.use(express.static(path.join(__dirname, 'dist')));

app.get('*', (req, res) => {
    const indexPath = path.join(__dirname, 'dist', 'index.html');
    res.sendFile(indexPath, (err) => {
        if (err) {
            res.status(500).send("Application not built. Please run 'npm run build' first.");
        }
    });
});

app.listen(PORT, () => {
    console.log(`\n\x1b[32mSoundCloud Downloader server is running on http://localhost:${PORT}\x1b[0m`);
});
EOF

# 8. Create constants.ts
cat > constants.ts << 'EOF'
import type { Track } from './types';

export const BACKEND_URL = '';

export const MOCK_SEARCH_RESULTS: Track[] = [
    {
        id: 1,
        title: "Demo Track - Lofi Beats to Study To",
        user: { username: "Chillhop Music" },
        artwork_url: "https://picsum.photos/id/101/100/100",
        permalink_url: "https://soundcloud.com/demo/lofi-beats"
    }
];

export const SERVER_CODE = `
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
    if (!query) return res.status(400).json({ error: 'Query required' });
    try {
        const result = await scdl.search({ query: String(query), resourceType: 'tracks', limit: 10 });
        res.json(result.collection || result || []);
    } catch (error) {
        res.status(500).json({ error: 'Search failed', details: String(error) });
    }
});

app.get('/track-info', async (req, res) => {
    const { query: url } = req.query;
    try {
        if (!url || !scdl.isValidUrl(url)) return res.status(400).json({ error: 'Invalid URL' });
        const info = await scdl.getInfo(url);
        res.json(info);
    } catch (error) {
        res.status(500).json({ error: 'Info failed', details: String(error) });
    }
});

app.get('/download', async (req, res) => {
    const { url } = req.query;
    try {
        if (!url || !scdl.isValidUrl(url)) return res.status(400).json({ error: 'Invalid URL' });
        const stream = await scdl.download(url);
        res.setHeader('Content-Type', 'audio/mpeg');
        stream.pipe(res);
    } catch (error) {
        res.status(500).json({ error: 'Download failed', details: String(error) });
    }
});

app.use(express.static(path.join(__dirname, 'dist')));
app.get('*', (req, res) => res.sendFile(path.join(__dirname, 'dist', 'index.html')));

app.listen(PORT, () => console.log(\`Server running on port \${PORT}\`));
`;
EOF

# 9. Create types.ts
cat > types.ts << 'EOF'
export interface Track {
    id: number;
    title: string;
    user: {
        username: string;
    };
    artwork_url: string | null;
    permalink_url: string;
}

export interface QueuedTrack extends Track {
    progress: number;
    status: 'pending' | 'downloading' | 'completed' | 'error';
}
EOF

# 10. Create components/Icons.tsx
cat > components/Icons.tsx << 'EOF'
import React from 'react';

type IconProps = React.SVGProps<SVGSVGElement>;

export const SearchIcon: React.FC<IconProps> = (props) => (
    <svg xmlns="http://www.w3.org/2000/svg" className="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor" {...props}>
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
    </svg>
);

export const DownloadIcon: React.FC<IconProps> = (props) => (
    <svg xmlns="http://www.w3.org/2000/svg" className="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor" {...props}>
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4" />
    </svg>
);

export const PlusIcon: React.FC<IconProps> = (props) => (
    <svg xmlns="http://www.w3.org/2000/svg" className="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor" {...props}>
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
    </svg>
);

export const CheckIcon: React.FC<IconProps> = (props) => (
    <svg xmlns="http://www.w3.org/2000/svg" className="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor" {...props}>
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
    </svg>
);

export const TrashIcon: React.FC<IconProps> = (props) => (
    <svg xmlns="http://www.w3.org/2000/svg" className="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor" {...props}>
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
    </svg>
);

export const XIcon: React.FC<IconProps> = (props) => (
    <svg xmlns="http://www.w3.org/2000/svg" className="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor" {...props}>
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
    </svg>
);

export const ClipboardCopyIcon: React.FC<IconProps> = (props) => (
  <svg xmlns="http://www.w3.org/2000/svg" className="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2} {...props}>
    <path strokeLinecap="round" strokeLinejoin="round" d="M8 16H6a2 2 0 01-2-2V6a2 2 0 012-2h8a2 2 0 012 2v2m-6 12h8a2 2 0 002-2v-8a2 2 0 00-2-2h-8a2 2 0 00-2 2v8a2 2 0 002 2z" />
  </svg>
);

export const CheckCircleIcon: React.FC<IconProps> = (props) => (
    <svg xmlns="http://www.w3.org/2000/svg" className="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor" {...props}>
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
    </svg>
);

export const ExclamationCircleIcon: React.FC<IconProps> = (props) => (
    <svg xmlns="http://www.w3.org/2000/svg" className="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor" {...props}>
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
    </svg>
);
EOF

# 11. Create components/Header.tsx
cat > components/Header.tsx << 'EOF'
import React from 'react';

interface HeaderProps {
    isBackendConnected: boolean;
}

const Header: React.FC<HeaderProps> = ({ isBackendConnected }) => {
    return (
        <header className="flex flex-col sm:flex-row justify-between items-center pb-4 border-b border-gray-700">
            <h1 className="text-2xl sm:text-3xl font-bold text-cyan-400 tracking-wider mb-2 sm:mb-0">
                SC-DL &gt;<span className="animate-pulse">_</span>
            </h1>
            <div className="flex items-center space-x-4">
                <div className="flex items-center space-x-2 text-sm">
                    <span className={`w-3 h-3 rounded-full ${isBackendConnected ? 'bg-green-500 animate-pulse' : 'bg-red-500'}`}></span>
                    <span className="text-gray-400">Backend:</span>
                    <span className={isBackendConnected ? 'text-green-400' : 'text-red-400'}>
                        {isBackendConnected ? 'Connected' : 'Offline'}
                    </span>
                </div>
            </div>
        </header>
    );
};

export default Header;
EOF

# 12. Create components/ServerInfoBanner.tsx
cat > components/ServerInfoBanner.tsx << 'EOF'
import React, { useState } from 'react';
import { SERVER_CODE } from '../constants';
import { DownloadIcon, ClipboardCopyIcon, XIcon } from './Icons';

interface ServerInfoBannerProps {
    isBackendConnected: boolean;
}

const ServerInfoBanner: React.FC<ServerInfoBannerProps> = ({ isBackendConnected }) => {
    const [showModal, setShowModal] = useState(false);
    const [copied, setCopied] = useState(false);

    if (isBackendConnected) {
        return null;
    }
    
    const handleCopy = () => {
        navigator.clipboard.writeText(SERVER_CODE.trim());
        setCopied(true);
        setTimeout(() => setCopied(false), 2000);
    };

    return (
        <>
            <div className="mt-4 p-4 bg-yellow-900/40 border border-yellow-600 rounded-lg text-yellow-200 text-sm flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
                <div>
                    <p className="font-bold">Backend server is not running.</p>
                    <p className="mt-1 text-yellow-300">
                       Start the server with: <code className="bg-yellow-900/60 px-1 rounded">npm start</code>
                    </p>
                </div>
                <button
                    onClick={() => setShowModal(true)}
                    className="flex items-center gap-2 bg-cyan-600 hover:bg-cyan-500 text-white font-bold py-2 px-4 rounded-md transition-colors duration-200 whitespace-nowrap"
                >
                    <DownloadIcon className="w-5 h-5" />
                    <span>View Server Code</span>
                </button>
            </div>

            {showModal && (
                <div className="fixed inset-0 bg-black/80 flex items-center justify-center z-50 p-4">
                    <div className="bg-gray-800 border border-cyan-500 rounded-lg shadow-2xl w-full max-w-2xl max-h-[90vh] flex flex-col">
                        <div className="flex justify-between items-center p-4 border-b border-gray-700">
                            <h2 className="text-lg font-bold text-cyan-400">Node.js Server Code (server.js)</h2>
                            <button onClick={() => setShowModal(false)} className="text-gray-400 hover:text-white">
                                <XIcon className="w-6 h-6" />
                            </button>
                        </div>
                        <div className="p-4 overflow-y-auto">
                            <p className="text-gray-300 mb-2">This is the code currently running in <code className="bg-gray-700 text-cyan-300 px-1 rounded">server.js</code>.</p>
                            <pre className="bg-gray-900 rounded-md p-4 overflow-auto text-sm">
                                <code className="language-javascript">{SERVER_CODE.trim()}</code>
                            </pre>
                        </div>
                    </div>
                </div>
            )}
        </>
    );
};

export default ServerInfoBanner;
EOF

# 13. Create components/SearchBar.tsx
cat > components/SearchBar.tsx << 'EOF'
import React, { useState } from 'react';
import { SearchIcon } from './Icons';

interface SearchBarProps {
    onSearch: (query: string) => void;
    isSearching: boolean;
}

const SearchBar: React.FC<SearchBarProps> = ({ onSearch, isSearching }) => {
    const [query, setQuery] = useState('');

    const handleSubmit = (e: React.FormEvent) => {
        e.preventDefault();
        onSearch(query);
    };

    return (
        <form onSubmit={handleSubmit} className="flex gap-2">
            <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search for a track or paste a SoundCloud URL..."
                className="flex-grow bg-gray-800 border border-gray-600 rounded-md px-4 py-2 focus:outline-none focus:ring-2 focus:ring-cyan-500 focus:border-cyan-500 transition text-white"
                disabled={isSearching}
            />
            <button
                type="submit"
                disabled={isSearching || !query}
                className="flex items-center justify-center gap-2 bg-cyan-600 hover:bg-cyan-500 text-white font-bold py-2 px-4 rounded-md transition-colors duration-200 disabled:bg-gray-600 disabled:cursor-not-allowed"
            >
                {isSearching ? <span>Searching...</span> : (
                    <>
                        <SearchIcon className="w-5 h-5"/>
                        <span>Search</span>
                    </>
                )}
            </button>
        </form>
    );
};

export default SearchBar;
EOF

# 14. Create components/SearchResults.tsx
cat > components/SearchResults.tsx << 'EOF'
import React from 'react';
import type { Track } from '../types';
import { PlusIcon, CheckIcon } from './Icons';

interface SearchResultsProps {
    results: Track[];
    onAddToQueue: (track: Track) => void;
    isLoading: boolean;
    queueIds: number[];
}

const SearchResults: React.FC<SearchResultsProps> = ({ results, onAddToQueue, isLoading, queueIds }) => {
    return (
        <div className="bg-gray-800/50 border border-gray-700 rounded-lg p-4 h-[60vh] flex flex-col">
            <h2 className="text-xl font-bold text-cyan-400 mb-4 pb-2 border-b border-gray-600">Search Results</h2>
            <div className="flex-grow overflow-y-auto pr-2">
                {isLoading && (
                    <div className="flex items-center justify-center h-full text-gray-400">Loading results...</div>
                )}
                {!isLoading && results.length === 0 && (
                    <div className="flex items-center justify-center h-full text-gray-500 text-center">
                        <p>No search results.</p>
                    </div>
                )}
                <ul className="space-y-3">
                    {results.map(track => {
                        const isInQueue = queueIds.includes(track.id);
                        return (
                            <li key={track.id} className="flex items-center gap-4 bg-gray-700/50 p-2 rounded-md">
                                <img
                                    src={track.artwork_url || 'https://picsum.photos/100/100'}
                                    alt={track.title}
                                    className="w-12 h-12 rounded-md object-cover"
                                />
                                <div className="flex-grow min-w-0">
                                    <p className="text-white truncate font-semibold">{track.title}</p>
                                    <p className="text-sm text-gray-400 truncate">{track.user.username}</p>
                                </div>
                                <button
                                    onClick={() => onAddToQueue(track)}
                                    disabled={isInQueue}
                                    className={`p-2 rounded-full transition-colors ${isInQueue ? 'bg-green-600' : 'bg-cyan-600 hover:bg-cyan-500'}`}
                                >
                                    {isInQueue ? <CheckIcon className="w-5 h-5 text-white" /> : <PlusIcon className="w-5 h-5 text-white" />}
                                </button>
                            </li>
                        );
                    })}
                </ul>
            </div>
        </div>
    );
};

export default SearchResults;
EOF

# 15. Create components/DownloadQueue.tsx
cat > components/DownloadQueue.tsx << 'EOF'
import React from 'react';
import type { QueuedTrack } from '../types';
import { DownloadIcon, TrashIcon, XIcon, CheckCircleIcon, ExclamationCircleIcon } from './Icons';

interface DownloadQueueProps {
    queue: QueuedTrack[];
    onRemoveFromQueue: (trackId: number) => void;
    onDownload: () => void;
    onClearQueue: () => void;
    isDownloading: boolean;
}

const ProgressBar: React.FC<{ track: QueuedTrack }> = ({ track }) => {
    let barColor = 'bg-cyan-500';
    let statusText = `${track.progress}%`;
    
    if (track.status === 'pending') statusText = 'Pending';
    else if (track.status === 'completed') { barColor = 'bg-green-500'; statusText = 'Completed'; }
    else if (track.status === 'error') { barColor = 'bg-red-500'; statusText = 'Error'; }

    return (
        <div className="w-full bg-gray-600 rounded-full h-2.5 mt-1">
            <div className={`h-2.5 rounded-full transition-all duration-300 ${barColor}`} style={{ width: `${track.progress}%` }}></div>
            <p className="text-xs text-right text-gray-400 mt-0.5">{statusText}</p>
        </div>
    );
};

const DownloadQueue: React.FC<DownloadQueueProps> = ({ queue, onRemoveFromQueue, onDownload, onClearQueue, isDownloading }) => {
    const pendingCount = queue.filter(t => t.status === 'pending').length;
    return (
        <div className="bg-gray-800/50 border border-gray-700 rounded-lg p-4 h-[60vh] flex flex-col">
            <div className="flex justify-between items-center mb-4 pb-2 border-b border-gray-600">
                 <h2 className="text-xl font-bold text-cyan-400">Download Queue ({queue.length})</h2>
                 <button onClick={onClearQueue} disabled={isDownloading} className="flex items-center gap-1 text-sm text-gray-400 hover:text-red-400 disabled:opacity-50">
                     <TrashIcon className="w-4 h-4" /> Clear
                 </button>
            </div>
            <div className="flex-grow overflow-y-auto pr-2 mb-4">
                 {queue.length === 0 && (
                    <div className="flex items-center justify-center h-full text-gray-500 text-center">
                        <p>Queue is empty.</p>
                    </div>
                )}
                <ul className="space-y-4">
                    {queue.map(track => (
                        <li key={track.id} className="flex items-start gap-3">
                            <div className="flex-grow">
                                <div className="flex items-start">
                                    <div className="flex-grow min-w-0">
                                        <p className="text-white truncate font-semibold">{track.title}</p>
                                        <p className="text-sm text-gray-400 truncate">{track.user.username}</p>
                                    </div>
                                    <div className="ml-2">
                                        {track.status === 'completed' && <CheckCircleIcon className="w-5 h-5 text-green-400" />}
                                        {track.status === 'error' && <ExclamationCircleIcon className="w-5 h-5 text-red-400" />}
                                    </div>
                                </div>
                                <ProgressBar track={track} />
                            </div>
                            <button onClick={() => onRemoveFromQueue(track.id)} disabled={isDownloading && (track.status === 'downloading' || track.status === 'completed')} className="text-gray-500 hover:text-red-400 p-1 disabled:opacity-50 mt-1">
                                <XIcon className="w-5 h-5" />
                            </button>
                        </li>
                    ))}
                </ul>
            </div>
            <button
                onClick={onDownload}
                disabled={isDownloading || pendingCount === 0}
                className="w-full flex items-center justify-center gap-2 bg-green-600 hover:bg-green-500 text-white font-bold py-3 px-4 rounded-md transition-colors duration-200 disabled:bg-gray-600 disabled:cursor-not-allowed"
            >
                {isDownloading ? (
                   <>
                     <span className="animate-spin h-5 w-5 border-2 border-white border-t-transparent rounded-full mr-2"></span>
                     <span>Downloading...</span>
                   </>
                ) : (
                    <>
                        <DownloadIcon className="w-5 h-5" />
                        <span>Download {pendingCount > 0 ? `(${pendingCount})` : ''}</span>
                    </>
                )}
            </button>
        </div>
    );
};

export default DownloadQueue;
EOF

# 16. Create App.tsx
cat > App.tsx << 'EOF'
import React, { useState, useEffect, useCallback, useRef } from 'react';
import type { Track, QueuedTrack } from './types';
import { BACKEND_URL } from './constants';
import Header from './components/Header';
import ServerInfoBanner from './components/ServerInfoBanner';
import SearchBar from './components/SearchBar';
import SearchResults from './components/SearchResults';
import DownloadQueue from './components/DownloadQueue';

const App: React.FC = () => {
    const [isBackendConnected, setIsBackendConnected] = useState(false);
    const [searchTerm, setSearchTerm] = useState('');
    const [searchResults, setSearchResults] = useState<Track[]>([]);
    const [downloadQueue, setDownloadQueue] = useState<QueuedTrack[]>([]);
    const [isSearching, setIsSearching] = useState(false);
    const [isDownloading, setIsDownloading] = useState(false);
    const [error, setError] = useState<string | null>(null);

    const activeDownloads = useRef(0);

    const checkBackendStatus = useCallback(async () => {
        try {
            const response = await fetch(`${BACKEND_URL}/ping`);
            if (response.ok) {
                setIsBackendConnected(true);
                setError(null);
            } else {
                setIsBackendConnected(false);
            }
        } catch (err) {
            setIsBackendConnected(false);
        }
    }, []);

    useEffect(() => {
        checkBackendStatus();
        const interval = setInterval(checkBackendStatus, 5000);
        return () => clearInterval(interval);
    }, [checkBackendStatus]);

    const handleSearch = async (query: string) => {
        if (!query) return;
        setIsSearching(true);
        setError(null);
        setSearchResults([]);

        try {
            const endpoint = query.includes('soundcloud.com') ? 'track-info' : 'search';
            const url = `${BACKEND_URL}/${endpoint}?query=${encodeURIComponent(query)}`;
            const response = await fetch(url);
            
            if (!response.ok) {
                const errData = await response.json().catch(() => ({}));
                throw new Error(errData.details || errData.error || `Server error: ${response.statusText}`);
            }

            const data = await response.json();
            setSearchResults(Array.isArray(data) ? data : [data]);

        } catch (err: any) {
            console.error(err);
            setError(err.message || 'Search failed.');
        } finally {
            setIsSearching(false);
        }
    };

    const addToQueue = (track: Track) => {
        if (!downloadQueue.some(item => item.id === track.id)) {
            setDownloadQueue(prev => [...prev, { ...track, progress: 0, status: 'pending' }]);
        }
    };

    const removeFromQueue = (trackId: number) => {
        setDownloadQueue(prev => prev.filter(item => item.id !== trackId));
    };

    const startDownload = async () => {
        if (isDownloading || downloadQueue.filter(t => t.status === 'pending').length === 0) return;

        setIsDownloading(true);
        activeDownloads.current = downloadQueue.filter(t => t.status === 'pending').length;

        for (const track of downloadQueue) {
            if (track.status === 'pending') {
                await downloadTrack(track);
            }
        }
    };
    
    useEffect(() => {
        if (activeDownloads.current === 0) setIsDownloading(false);
    }, [downloadQueue]);

    const downloadTrack = async (track: QueuedTrack) => {
        setDownloadQueue(prev => prev.map(t => t.id === track.id ? { ...t, status: 'downloading' } : t));

        try {
            const response = await fetch(`${BACKEND_URL}/download?url=${encodeURIComponent(track.permalink_url)}`);
            if (!response.ok || !response.body) {
                const errData = await response.json().catch(() => ({}));
                throw new Error(errData.details || errData.error || 'Download failed');
            }

            const contentLength = response.headers.get('Content-Length');
            const totalSize = contentLength ? parseInt(contentLength, 10) : 0;
            let loadedSize = 0;
            const reader = response.body.getReader();
            const chunks: Uint8Array[] = [];

            while (true) {
                const { done, value } = await reader.read();
                if (done) break;
                
                chunks.push(value);
                loadedSize += value.length;
                if (totalSize > 0) {
                    const progress = Math.round((loadedSize / totalSize) * 100);
                    setDownloadQueue(prev => prev.map(t => t.id === track.id ? { ...t, progress } : t));
                }
            }

            const blob = new Blob(chunks, { type: 'audio/mpeg' });
            const url = window.URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.style.display = 'none';
            a.href = url;
            const safeFilename = track.title.replace(/[^\w\s.-]/g, '') || 'track';
            a.download = `${safeFilename}.mp3`;
            document.body.appendChild(a);
            a.click();
            window.URL.revokeObjectURL(url);
            a.remove();
            setDownloadQueue(prev => prev.map(t => t.id === track.id ? { ...t, status: 'completed', progress: 100 } : t));

        } catch (err) {
            console.error('Download failed for:', track.title, err);
            setDownloadQueue(prev => prev.map(t => t.id === track.id ? { ...t, status: 'error' } : t));
        } finally {
             activeDownloads.current -= 1;
             if(activeDownloads.current === 0) setIsDownloading(false);
        }
    };
    
    const clearQueue = () => setDownloadQueue([]);

    return (
        <div className="min-h-screen bg-gray-900 text-gray-200 font-mono flex flex-col items-center p-4 sm:p-6 md:p-8">
            <div className="w-full max-w-4xl mx-auto">
                <Header isBackendConnected={isBackendConnected} />
                <ServerInfoBanner isBackendConnected={isBackendConnected} />
                <main className="mt-6">
                    <SearchBar onSearch={handleSearch} isSearching={isSearching || isDownloading} />

                    {error && <div className="bg-red-900/50 border border-red-500 text-red-300 p-3 rounded-md my-4 text-center text-sm">{error}</div>}

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-8 mt-8">
                        <SearchResults
                            results={searchResults}
                            onAddToQueue={addToQueue}
                            isLoading={isSearching}
                            queueIds={downloadQueue.map(t => t.id)}
                        />
                        <DownloadQueue
                            queue={downloadQueue}
                            onRemoveFromQueue={removeFromQueue}
                            onDownload={startDownload}
                            onClearQueue={clearQueue}
                            isDownloading={isDownloading}
                        />
                    </div>
                </main>
            </div>
        </div>
    );
};

export default App;
EOF

# 17. Create setup.sh (Automated Install & Build)
cat > setup.sh << 'EOF'
#!/bin/bash
echo "Installing dependencies..."
npm install

echo "Building frontend..."
npm run build

echo "Setup complete! Starting server..."
npm start
EOF

# 18. Make setup.sh executable and run it
chmod +x setup.sh
./setup.sh
