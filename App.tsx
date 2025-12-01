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
    const [searchResults, setSearchResults] = useState<Track[]>([]);
    const [downloadQueue, setDownloadQueue] = useState<QueuedTrack[]>([]);
    const [isSearching, setIsSearching] = useState(false);
    const [isDownloading, setIsDownloading] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const activeDownloads = useRef(0);

    const checkBackendStatus = useCallback(async () => {
        try {
            const response = await fetch(`${BACKEND_URL}/ping`);
            setIsBackendConnected(response.ok);
            if(response.ok) setError(null);
        } catch (err) { setIsBackendConnected(false); }
    }, []);

    useEffect(() => {
        checkBackendStatus();
        const interval = setInterval(checkBackendStatus, 5000);
        return () => clearInterval(interval);
    }, [checkBackendStatus]);

    const handleSearch = async (query: string) => {
        if (!query) return;
        setIsSearching(true); setError(null); setSearchResults([]);
        try {
            const endpoint = query.includes('soundcloud.com') ? 'track-info' : 'search';
            const url = `${BACKEND_URL}/${endpoint}?query=${encodeURIComponent(query)}`;
            const response = await fetch(url);
            if (!response.ok) throw new Error('Search failed');
            const data = await response.json();
            setSearchResults(Array.isArray(data) ? data : [data]);
        } catch (err: any) { setError(err.message || 'Search failed.'); } finally { setIsSearching(false); }
    };

    const addToQueue = (track: Track) => {
        if (!downloadQueue.some(item => item.id === track.id)) setDownloadQueue(prev => [...prev, { ...track, progress: 0, status: 'pending' }]);
    };
    const removeFromQueue = (trackId: number) => setDownloadQueue(prev => prev.filter(item => item.id !== trackId));
    const clearQueue = () => setDownloadQueue([]);

    const startDownload = async () => {
        if (isDownloading) return;
        setIsDownloading(true);
        activeDownloads.current = downloadQueue.filter(t => t.status === 'pending').length;
        for (const track of downloadQueue) { if (track.status === 'pending') await downloadTrack(track); }
    };
    
    useEffect(() => { if (activeDownloads.current === 0) setIsDownloading(false); }, [downloadQueue]);

    const downloadTrack = async (track: QueuedTrack) => {
        setDownloadQueue(prev => prev.map(t => t.id === track.id ? { ...t, status: 'downloading' } : t));
        try {
            const response = await fetch(`${BACKEND_URL}/download?url=${encodeURIComponent(track.permalink_url)}`);
            if (!response.ok) throw new Error('Download failed');
            const contentLength = response.headers.get('Content-Length');
            const totalSize = contentLength ? parseInt(contentLength, 10) : 0;
            let loadedSize = 0;
            const reader = response.body!.getReader();
            const chunks = [];
            while (true) {
                const { done, value } = await reader.read();
                if (done) break;
                chunks.push(value); loadedSize += value.length;
                if (totalSize > 0) setDownloadQueue(prev => prev.map(t => t.id === track.id ? { ...t, progress: Math.round((loadedSize / totalSize) * 100) } : t));
            }
            const blob = new Blob(chunks, { type: 'audio/mpeg' });
            const url = window.URL.createObjectURL(blob);
            const a = document.createElement('a'); a.href = url; a.download = `${track.title}.mp3`;
            document.body.appendChild(a); a.click(); a.remove(); window.URL.revokeObjectURL(url);
            setDownloadQueue(prev => prev.map(t => t.id === track.id ? { ...t, status: 'completed', progress: 100 } : t));
        } catch (err) {
            setDownloadQueue(prev => prev.map(t => t.id === track.id ? { ...t, status: 'error' } : t));
        } finally {
             activeDownloads.current -= 1;
             if(activeDownloads.current === 0) setIsDownloading(false);
        }
    };

    return (
        <div className="min-h-screen bg-gray-900 text-gray-200 font-mono flex flex-col items-center p-4">
            <div className="w-full max-w-4xl mx-auto">
                <Header isBackendConnected={isBackendConnected} />
                <ServerInfoBanner isBackendConnected={isBackendConnected} />
                <main className="mt-6">
                    <SearchBar onSearch={handleSearch} isSearching={isSearching || isDownloading} />
                    {error && <div className="bg-red-900/50 border border-red-500 text-red-300 p-3 rounded-md my-4 text-center">{error}</div>}
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-8 mt-8">
                        <SearchResults results={searchResults} onAddToQueue={addToQueue} isLoading={isSearching} queueIds={downloadQueue.map(t => t.id)} />
                        <DownloadQueue queue={downloadQueue} onRemoveFromQueue={removeFromQueue} onDownload={startDownload} onClearQueue={clearQueue} isDownloading={isDownloading} />
                    </div>
                </main>
            </div>
        </div>
    );
};
export default App;
