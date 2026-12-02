import { useCallback, useState } from 'react';
import { useAuth } from '@/features/auth/hooks/useAuth';
import { useFriendsList } from '@/features/friends/hooks/useFriendsList';
import { useChatStore } from '@/store/useChatStore';
import { PanelSidebar } from '@/features/workspace/sidebar/PanelSidebar';
import { useFriendStore } from '@/store/useFriendStore';
// import { getOrCreateConversationApi } from '@/features/friends/utils/friendsFunctions';
import { AddFriendsModal } from '@/features/friends/modals/AddFriendsModal';

export const FriendsPanel = (props: { onlineUserIds: Set<string> }) => {
  const { user } = useAuth();
  const [isAddFriendOpen, setIsAddFriendOpen] = useState(false);
  const { isLoading: isLoadingFriends, fetchFriends } = useFriendsList(user?.id);
  const refreshFriends = useCallback(
    async () => fetchFriends({ silent: true }),
    [fetchFriends],
  );

  const { conversations, activeConversationId } = useChatStore();
  const friends = useFriendStore((state) => state.friends);
  const handleFriendClick = async (conversationId: number) => {
    try {
      useChatStore.getState().setActiveConversationId(conversationId);
      // const conversation = await getOrCreateConversationApi(friendId);
      // if (conversation) {
      //   useChatStore.getState().setActiveConversationId(parseInt(conversation));
      // }
    } catch (error) {
      console.error('Error getting or creating conversation:', error);
    }
  };
  const activeConversation = conversations.find(
    (conv) => conv.id === activeConversationId,
  );

  return (
    <>
      {/* <div className='flex overflow-hidden w-full min-w-0 h-full min-h-0'> */}
      <PanelSidebar
        title='Friends'
        currentUserId={user?.id}
        conversations={conversations}
        friends={friends}
        isLoading={isLoadingFriends} // Only rely on friends loading state here
        className={activeConversation ? 'hidden xl:flex' : 'flex'}
        showTabs={false}
        activeTab='friends'
        handleFriendClick={handleFriendClick}
        onlineUserIds={props.onlineUserIds}
        onAddFriendClick={() => setIsAddFriendOpen(true)}
        onRefresh={refreshFriends}
      />
      {user && (
        <AddFriendsModal
          isOpen={isAddFriendOpen}
          setIsOpen={setIsAddFriendOpen}
          user={user}
        />
      )}
    </>
  );
};
