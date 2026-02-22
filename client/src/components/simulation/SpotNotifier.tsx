import { useEffect, useRef } from 'react';
import type { Activity } from '../../data/mockItinerary';

interface Props {
    activities: Activity[];
    dayStatus: 'live' | 'past' | 'upcoming';
    tripStartConfirmed: boolean;
    onSpotArrival: (activity: Activity, idx: number) => void;
}

/** Converts "08:00 AM" → minutes-since-midnight */
function timeToMinutes(timeStr: string): number {
    const [time, modifier] = timeStr.split(' ');
    let [hours, minutes] = time.split(':').map(Number);
    if (modifier === 'PM' && hours < 12) hours += 12;
    if (modifier === 'AM' && hours === 12) hours = 0;
    return hours * 60 + minutes;
}

/**
 * Headless component — renders nothing.
 * Fires onSpotArrival once per activity when the wall clock enters its time window.
 * Only active on the live day after trip has been confirmed by user.
 */
export default function SpotNotifier({ activities, dayStatus, tripStartConfirmed, onSpotArrival }: Props) {
    const firedIds = useRef<Set<string>>(new Set());

    useEffect(() => {
        // Reset when activities list changes (day switch)
        firedIds.current = new Set();
    }, [activities]);

    useEffect(() => {
        if (dayStatus !== 'live' || !tripStartConfirmed) return;

        const check = () => {
            const now = new Date();
            const nowMins = now.getHours() * 60 + now.getMinutes();

            activities.forEach((act, idx) => {
                if (firedIds.current.has(act.id)) return;
                const actMins = timeToMinutes(act.time);
                // Fire notification within the minute the activity starts
                if (nowMins >= actMins && nowMins < actMins + 1) {
                    firedIds.current.add(act.id);
                    onSpotArrival(act, idx);
                }
            });
        };

        check(); // immediate check
        const interval = setInterval(check, 30_000); // every 30s
        return () => clearInterval(interval);
    }, [activities, dayStatus, tripStartConfirmed, onSpotArrival]);

    return null;
}
