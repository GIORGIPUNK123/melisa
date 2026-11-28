import { useState, useEffect } from 'react';
import { supabase } from '../../../db/supabase';
import { avatarPathForUser } from '../../../shared/utils/avatars';
import { UserT } from '../../../types';

const withAvatarPath = (data: any): UserT => ({
  ...data,
  avatarUrl: avatarPathForUser(data?.id),
});

export const useCurrentUserProfile = (userId: string | undefined) => {
  const [profile, setProfile] = useState<UserT | null>(null);

  useEffect(() => {
    if (!userId) return;

    const fetchUserProfile = async () => {
      const { data, error } = await supabase
        .from('users')
        .select(
          'id,email,username,nickname,appear_offline,created_at, iv, salt, encrypted_private_key, public_key',
        )
        .eq('id', userId)
        .single();

      if (error) {
        const message = String(error.message || '').toLowerCase();
        if (message.includes('appear_offline')) {
          const { data: fallbackData, error: fallbackError } = await supabase
            .from('users')
            .select(
              'id,email,username,nickname,created_at, iv, salt, encrypted_private_key, public_key',
            )
            .eq('id', userId)
            .single();

          if (fallbackError) {
            console.error(
              'Failed to fetch current user profile:',
              fallbackError,
            );
            return;
          }

          if (fallbackData) setProfile(withAvatarPath(fallbackData));
          return;
        }

        console.error('Failed to fetch current user profile:', error);
        return;
      }
      if (data) setProfile(withAvatarPath(data));
    };

    fetchUserProfile();

    const channel = supabase
      .channel(`self-profile:${userId}`)
      .on(
        'postgres_changes',
        {
          event: 'UPDATE',
          schema: 'public',
          table: 'users',
          filter: `id=eq.${userId}`,
        },
        (payload) => {
          const updated = payload.new as UserT;
          setProfile((prev) => (prev ? { ...prev, ...updated } : updated));
        },
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [userId]);

  return { profile, setProfile };
};
