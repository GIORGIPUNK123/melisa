import { useEffect } from 'react';
import { useRefreshConversations } from '@/features/chat/hooks/useRefreshConversations';

/**
 * Loads the conversation list once for the signed-in user and exposes the
 * manual refresh used by pull-to-refresh.
 */
export const useConversations = () => {
  const refreshConversations = useRefreshConversations();

  useEffect(() => {
    void refreshConversations();
  }, [refreshConversations]);

  return refreshConversations;
};
