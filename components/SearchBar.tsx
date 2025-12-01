import React, { useState } from 'react';
import { SearchIcon } from './Icons';
interface SearchBarProps { onSearch: (query: string) => void; isSearching: boolean; }
const SearchBar: React.FC<SearchBarProps> = ({ onSearch, isSearching }) => {
    const [query, setQuery] = useState('');
    const handleSubmit = (e: React.FormEvent) => { e.preventDefault(); onSearch(query); };
    return (
        <form onSubmit={handleSubmit} className="flex gap-2">
            <input type="text" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search for a track or paste a SoundCloud URL..." className="flex-grow bg-gray-800 border border-gray-600 rounded-md px-4 py-2 focus:outline-none focus:ring-2 focus:ring-cyan-500 text-white" disabled={isSearching} />
            <button type="submit" disabled={isSearching || !query} className="flex items-center justify-center gap-2 bg-cyan-600 hover:bg-cyan-500 text-white font-bold py-2 px-4 rounded-md transition-colors disabled:bg-gray-600">
                {isSearching ? <span>Searching...</span> : <><SearchIcon className="w-5 h-5"/><span>Search</span></>}
            </button>
        </form>
    );
};
export default SearchBar;
