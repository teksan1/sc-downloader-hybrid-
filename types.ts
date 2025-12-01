export interface Track {
    id: number;
    title: string;
    user: { username: string; };
    artwork_url: string | null;
    permalink_url: string;
}
export interface QueuedTrack extends Track {
    progress: number;
    status: 'pending' | 'downloading' | 'completed' | 'error';
}
