import React from 'react';
interface HeaderProps { isBackendConnected: boolean; }
const Header: React.FC<HeaderProps> = ({ isBackendConnected }) => {
    return (
        <header className="flex flex-col sm:flex-row justify-between items-center pb-4 border-b border-gray-700">
            <h1 className="text-2xl sm:text-3xl font-bold text-cyan-400 tracking-wider mb-2 sm:mb-0">SC-DL &gt;<span className="animate-pulse">_</span></h1>
            <div className="flex items-center space-x-4">
                <div className="flex items-center space-x-2 text-sm">
                    <span className={`w-3 h-3 rounded-full ${isBackendConnected ? 'bg-green-500 animate-pulse' : 'bg-red-500'}`}></span>
                    <span className="text-gray-400">Backend:</span>
                    <span className={isBackendConnected ? 'text-green-400' : 'text-red-400'}>{isBackendConnected ? 'Connected' : 'Offline'}</span>
                </div>
            </div>
        </header>
    );
};
export default Header;
