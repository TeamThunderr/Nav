// useProfile.ts — Travel Profile hook
// No auth. Uses device_id from localStorage to identify the user.

import { useState, useEffect, useCallback } from 'react';
import { supabase } from '../lib/supabase';

export type TravelStyle = 'budget' | 'balanced' | 'premium';

export interface TravelProfile {
    device_id: string;
    full_name: string;
    travel_style: TravelStyle;
    created_at?: string;
}

// ── Device ID ─────────────────────────────────────────────────
function getOrCreateDeviceId(): string {
    const KEY = 'travault_device_id';
    let id = localStorage.getItem(KEY);
    if (!id) {
        id = crypto.randomUUID();
        localStorage.setItem(KEY, id);
    }
    return id;
}

// ── Hook ──────────────────────────────────────────────────────
export function useProfile() {
    const [profile, setProfile] = useState<TravelProfile | null>(null);
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    const [welcome, setWelcome] = useState('');

    const deviceId = getOrCreateDeviceId();

    // Fetch existing profile on mount
    useEffect(() => {
        async function fetchProfile() {
            setLoading(true);
            const { data, error } = await supabase
                .from('travel_profiles')
                .select('*')
                .eq('device_id', deviceId)
                .maybeSingle();

            if (!error && data) {
                setProfile(data as TravelProfile);
            }
            setLoading(false);
        }
        void fetchProfile();
    }, [deviceId]);

    // Save (upsert) profile
    const saveProfile = useCallback(
        async (name: string, style: TravelStyle) => {
            setSaving(true);
            const row: TravelProfile = {
                device_id: deviceId,
                full_name: name.trim(),
                travel_style: style,
            };

            const { data, error } = await supabase
                .from('travel_profiles')
                .upsert(row, { onConflict: 'device_id' })
                .select()
                .single();

            setSaving(false);
            if (error) throw error;

            const saved = data as TravelProfile;
            setProfile(saved);
            setWelcome(`Welcome, ${saved.full_name} 👋`);
            setTimeout(() => setWelcome(''), 4000);
            return saved;
        },
        [deviceId]
    );

    // Clear profile from DB + localStorage key
    const clearProfile = useCallback(async () => {
        await supabase.from('travel_profiles').delete().eq('device_id', deviceId);
        setProfile(null);
        setWelcome('');
    }, [deviceId]);

    return { profile, loading, saving, welcome, saveProfile, clearProfile, deviceId };
}
