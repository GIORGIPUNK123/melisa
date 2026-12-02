import { useAuth } from '@/features/auth/hooks/useAuth';
import { EmptyChatState } from '@/features/chat/components/EmptyChatState';
import { ConversationT } from '@/types';
import { useMessages } from '@/features/chat/messages/hooks/useMessages';
import { MessageList } from '@/features/chat/messages/components/MessageList';
import { ChatHeader } from '@/features/chat/components/ChatHeader';
import { MessageInput } from '@/features/chat/messages/components/MessageInput';
import { ChatInfo } from '@/features/chat/components/ChatInfo';
import { useState } from 'react';
import { useMessageReactions } from '@/features/chat/messages/hooks/useMessageReactions';

export const ChatArea = (props: {
  conversation?: ConversationT;
  onBack?: () => void;
  className?: string;
  onlineUserIds: Set<string>;
}) => {
  const { conversation, onBack, className = '', onlineUserIds } = props;

  const { messages, openChatFile, sendMessage, toggleMute } = useMessages(
    conversation?.id ?? '',
  );
  const { user } = useAuth();
  const [chatInfoOpen, setChatInfoOpen] = useState(false);

  const { catalog, reactions, toggleReaction } = useMessageReactions(
    conversation?.id,
    user?.id ?? '',
  );
  if (!conversation) {
    return <EmptyChatState className={className} />;
  }

  const otherConversationMembers = conversation.conversationMembers.filter(
    (m) => m.id !== user!.id,
  );

  return (
    <div
      className={`${className} relative flex h-full min-h-0 w-full min-w-0 overflow-hidden bg-background`}
    >
      <div className='flex flex-col w-full min-w-0 h-full min-h-0'>
        <ChatHeader
          onlineUserIds={onlineUserIds}
          otherConversationMembers={otherConversationMembers}
          toggle={() => setChatInfoOpen(!chatInfoOpen)}
          conversation={conversation}
          onBack={onBack}
          isActive={chatInfoOpen}
        />
        <MessageList
          messages={messages}
          userId={user!.id}
          openFile={openChatFile}
          conversationId={conversation.id}
          catalog={catalog}
          reactions={reactions}
          onToggleReaction={toggleReaction}
        />
        {conversation.type === 'group' && 'GROUPS ARENT SUPPORTED YET'}
        <MessageInput
          disabled={conversation.type === 'group'}
          onSubmit={(message, files) => {
            sendMessage(message, files);
          }}
        />
      </div>

      <ChatInfo
        onlineUserIds={onlineUserIds}
        otherConversationMembers={otherConversationMembers}
        isOpen={chatInfoOpen}
        setOpen={setChatInfoOpen}
        conversation={conversation}
        toggleMute={toggleMute}
      />
    </div>
  );
};
