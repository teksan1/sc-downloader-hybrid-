import React from 'react';
interface ServerInfoBannerProps { isBackendConnected: boolean; }
const ServerInfoBanner: React.FC<ServerInfoBannerProps> = ({ isBackendConnected }) => {
    if (isBackendConnected) return null;
    return (
        <div className="mt-4 p-4 bg-yellow-900/40 border border-yellow-600 rounded-lg text-yellow-200 text-sm">
            <p className="font-bold">Backend server is not running.</p>
            <p className="mt-1">Please wait for the build process to finish, or restart using <code className="bg-yellow-900/60 px-1 rounded">npm start</code>.</p>
        </div>
    );
};
export default ServerInfoBanner;
