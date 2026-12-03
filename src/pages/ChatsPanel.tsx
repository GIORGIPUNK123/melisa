import { useAuth } from '@/features/auth/hooks/useAuth';
import { useChatStore } from '@/store/useChatStore';
import { PanelSidebar } from '@/features/workspace/sidebar/PanelSidebar';

export const ChatsPanel = (props: { onlineUserIds: Set<string> }) => {
  const { user } = useAuth();
  const { conversations, isLoading, activeConversationId } = useChatStore();

  const activeConversation = conversations.find(
    (conv) => conv.id === activeConversationId,
  );
  console.log('conversations: ', conversations);

  return (
    <PanelSidebar
      currentUserId={user?.id}
      conversations={conversations}
      isLoading={isLoading}
      className={activeConversation ? 'hidden xl:flex' : 'flex'}
      showTabs={true}
      activeTab='messages'
      onlineUserIds={props.onlineUserIds}
    />
  );
};
