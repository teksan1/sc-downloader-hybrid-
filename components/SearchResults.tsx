import React from 'react';
import type { Track } from '../types';
import { PlusIcon, CheckIcon } from './Icons';
interface SearchResultsProps { results: Track[]; onAddToQueue: (track: Track) => void; isLoading: boolean; queueIds: number[]; }
const SearchResults: React.FC<SearchResultsProps> = ({ results, onAddToQueue, isLoading, queueIds }) => {
    return (
        <div className="bg-gray-800/50 border border-gray-700 rounded-lg p-4 h-[60vh] flex flex-col">
            <h2 className="text-xl font-bold text-cyan-400 mb-4 pb-2 border-b border-gray-600">Search Results</h2>
            <div className="flex-grow overflow-y-auto pr-2">
                {isLoading && <div className="text-gray-400 text-center">Loading results...</div>}
                {!isLoading && results.length === 0 && <div className="text-gray-500 text-center">No search results.</div>}
                <ul className="space-y-3">
                    {results.map(track => {
                        const isInQueue = queueIds.includes(track.id);
                        return (
                            <li key={track.id} className="flex items-center gap-4 bg-gray-700/50 p-2 rounded-md">
                                <img src={track.artwork_url || 'https://picsum.photos/100/100'} alt={track.title} className="w-12 h-12 rounded-md object-cover" />
                                <div className="flex-grow min-w-0"><p className="text-white truncate font-semibold">{track.title}</p><p className="text-sm text-gray-400 truncate">{track.user.username}</p></div>
                                <button onClick={() => onAddToQueue(track)} disabled={isInQueue} className={`p-2 rounded-full transition-colors ${isInQueue ? 'bg-green-600' : 'bg-cyan-600 hover:bg-cyan-500'}`}>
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
