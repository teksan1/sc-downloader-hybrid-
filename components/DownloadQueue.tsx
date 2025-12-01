import React from 'react';
import type { QueuedTrack } from '../types';
import { DownloadIcon, TrashIcon, XIcon, CheckCircleIcon, ExclamationCircleIcon } from './Icons';
interface DownloadQueueProps { queue: QueuedTrack[]; onRemoveFromQueue: (trackId: number) => void; onDownload: () => void; onClearQueue: () => void; isDownloading: boolean; }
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
                 <button onClick={onClearQueue} disabled={isDownloading} className="flex items-center gap-1 text-sm text-gray-400 hover:text-red-400 disabled:opacity-50"><TrashIcon className="w-4 h-4" /> Clear</button>
            </div>
            <div className="flex-grow overflow-y-auto pr-2 mb-4">
                 {queue.length === 0 && <div className="text-gray-500 text-center">Queue is empty.</div>}
                <ul className="space-y-4">
                    {queue.map(track => (
                        <li key={track.id} className="flex items-start gap-3">
                            <div className="flex-grow">
                                <div className="flex items-start">
                                    <div className="flex-grow min-w-0"><p className="text-white truncate font-semibold">{track.title}</p><p className="text-sm text-gray-400 truncate">{track.user.username}</p></div>
                                    <div className="ml-2">
                                        {track.status === 'completed' && <CheckCircleIcon className="w-5 h-5 text-green-400" />}
                                        {track.status === 'error' && <ExclamationCircleIcon className="w-5 h-5 text-red-400" />}
                                    </div>
                                </div>
                                <ProgressBar track={track} />
                            </div>
                            <button onClick={() => onRemoveFromQueue(track.id)} disabled={isDownloading && (track.status === 'downloading' || track.status === 'completed')} className="text-gray-500 hover:text-red-400 p-1 disabled:opacity-50 mt-1"><XIcon className="w-5 h-5" /></button>
                        </li>
                    ))}
                </ul>
            </div>
            <button onClick={onDownload} disabled={isDownloading || pendingCount === 0} className="w-full flex items-center justify-center gap-2 bg-green-600 hover:bg-green-500 text-white font-bold py-3 px-4 rounded-md transition-colors disabled:bg-gray-600">
                {isDownloading ? <span>Downloading...</span> : <><DownloadIcon className="w-5 h-5" /><span>Download {pendingCount > 0 ? `(${pendingCount})` : ''}</span></>}
            </button>
        </div>
    );
};
export default DownloadQueue;
