import { useEffect, useRef } from 'react';
import type { RealtimeChannel } from '@supabase/supabase-js';
import { supabase } from '@/db/supabase';
import { usePresenceStore } from '@/store/usePresenceStore';

export function usePresence({
  userId,
  appearOffline = false,
}: {
  userId: string | undefined;
  appearOffline?: boolean;
}) {
  const setOnlineUserIds = usePresenceStore((s) => s.setOnlineUserIds);

  const channelRef = useRef<RealtimeChannel | null>(null);
  const subscribedRef = useRef(false);
  const trackedRef = useRef(false);
  const appearOfflineRef = useRef(appearOffline);

  // Keep the latest visibility so the (re)connect handler can honour it.
  useEffect(() => {
    appearOfflineRef.current = appearOffline;
  }, [appearOffline]);

  // Subscribe once per user. Toggling visibility never tears the channel down.
  useEffect(() => {
    if (!userId) return;

    let disposed = false;
    const channel = supabase.channel('global-presence', {
      config: {
        presence: {
          key: userId,
        },
      },
    });
    channelRef.current = channel;

    const syncPresenceState = () => {
      if (disposed) return;
      const state = channel.presenceState();
      setOnlineUserIds(new Set(Object.keys(state)));
    };

    channel
      .on('presence', { event: 'sync' }, syncPresenceState)
      .on('presence', { event: 'join' }, syncPresenceState)
      .on('presence', { event: 'leave' }, syncPresenceState)
      .subscribe(async (status) => {
        if (disposed) return;

        if (status !== 'SUBSCRIBED') {
          subscribedRef.current = false;
          return;
        }

        subscribedRef.current = true;

        // Re-apply visibility after a (re)connect.
        if (appearOfflineRef.current) {
          if (trackedRef.current) {
            trackedRef.current = false;
            await channel.untrack();
          }
        } else {
          await channel.track({});
          trackedRef.current = true;
        }

        syncPresenceState();
      });

    return () => {
      disposed = true;
      subscribedRef.current = false;
      trackedRef.current = false;
      channelRef.current = null;
      void supabase.removeChannel(channel);
    };
  }, [userId, setOnlineUserIds]);

  // Live toggle: track/untrack on the existing channel (no reconnect).
  useEffect(() => {
    const channel = channelRef.current;
    if (!channel || !subscribedRef.current) return;

    if (appearOffline) {
      if (!trackedRef.current) return;
      trackedRef.current = false;

      // Optimistically drop ourselves from the online list.
      const state = channel.presenceState();
      setOnlineUserIds(
        new Set(Object.keys(state).filter((id) => id !== userId)),
      );

      // Untracking removes our presence entry entirely, so nobody can see us.
      void channel.untrack();
      return;
    }

    if (trackedRef.current) return;
    trackedRef.current = true;
    void channel.track({});
  }, [appearOffline, userId, setOnlineUserIds]);
}
