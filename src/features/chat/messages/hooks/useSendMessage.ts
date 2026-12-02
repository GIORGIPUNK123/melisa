import type { RealtimeChannel, User } from '@supabase/supabase-js';
import type { Dispatch, MutableRefObject, SetStateAction } from 'react';
import { supabase } from '@/db/supabase';
import type {
  ConversationMemberT,
  MessageT,
  PublicProfileT,
} from '@/types';
import { avatarPathForUser } from '@/shared/utils/avatars';
import { asId, sameId } from '@/shared/utils/ids';
import { buildEncryptedChatMessageContent } from '@/features/chat/messages/utils/chatCrypto';
import {
  encodeChatFile,
  MAX_ATTACHMENT_FILES,
  prepareChatFile,
  sealChatFile,
  uploadChatFile,
} from '@/features/chat/attachments/utils/chatFiles';

type SavedMessage = {
  id: string | number;
  created_at: string;
  updated_at: string;
};

const nextTempId = () =>
  `temp-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

export const useSendMessage = (params: {
  conversationId: string | number;
  isAuthenticated: boolean;
  privateKey: string | null;
  user: User | null;
  profile: PublicProfileT | null;
  conversationMembers: ConversationMemberT[];
  setMessages: Dispatch<SetStateAction<MessageT[]>>;
  roomChannelRef: MutableRefObject<RealtimeChannel | null>;
}) => {
  const {
    conversationId,
    isAuthenticated,
    privateKey,
    user,
    profile,
    conversationMembers,
    setMessages,
    roomChannelRef,
  } = params;

  const removeTempMessage = (tempId: string) => {
    setMessages((previous) =>
      previous.filter((message) => message.id !== tempId),
    );
  };

  const replaceTempMessage = (
    tempId: string,
    savedMessage: SavedMessage,
    content?: string,
  ) => {
    setMessages((previous) => {
      // The realtime INSERT can arrive before the insert request resolves.
      // In that case the saved row is already in state, so just drop the temp.
      if (previous.some((message) => sameId(message.id, savedMessage.id))) {
        return previous.filter((message) => message.id !== tempId);
      }

      return previous.map((message) =>
        message.id === tempId
          ? {
              ...message,
              id: asId(savedMessage.id),
              ...(content ? { content } : {}),
              createdAt: savedMessage.created_at,
              updatedAt: savedMessage.updated_at,
            }
          : message,
      );
    });
  };

  const broadcastMessage = async (savedMessage: SavedMessage) => {
    try {
      await roomChannelRef.current?.send({
        type: 'broadcast',
        event: 'message',
        payload: { message: savedMessage },
      });
    } catch (error) {
      console.error('Failed to broadcast message:', error);
    }
  };

  const sendMessage = async (messageText: string, files?: File[]) => {
    const text = messageText.trim();
    const attachments = (files ?? []).slice(0, MAX_ATTACHMENT_FILES);

    if (!text && attachments.length === 0) return;
    if (!isAuthenticated || !privateKey || !user || !profile) return;

    const currentUser = user;
    const currentProfile = profile;
    const currentPrivateKey = privateKey;

    const recipient = conversationMembers.find(
      (member) => member.id !== currentUser.id,
    );
    const recipientPublicKey =
      recipient?.publicKey || currentProfile.public_key;
    const senderPublicKey = currentProfile.public_key;

    if (!recipientPublicKey || !senderPublicKey) {
      console.error('Missing public key for message encryption');
      return;
    }

    const sender = {
      id: currentUser.id,
      nickname: currentProfile.nickname,
      username: currentProfile.username,
      avatarUrl: avatarPathForUser(currentUser.id) || undefined,
      publicKey: senderPublicKey,
    };

    const sendTextMessage = async () => {
      const encryptedContent = buildEncryptedChatMessageContent(
        text,
        senderPublicKey,
        recipientPublicKey,
        currentPrivateKey,
      );
      const tempId = nextTempId();
      const now = new Date().toISOString();

      setMessages((previous) => [
        ...previous,
        {
          id: tempId,
          conversationId: conversationId.toString(),
          content: text,
          messageType: 'text',
          isEdited: false,
          createdAt: now,
          updatedAt: now,
          sender,
        },
      ]);

      try {
        const { data: savedMessage, error } = await supabase
          .from('messages')
          .insert({
            conversation_id: conversationId,
            sender_id: currentUser.id,
            content: encryptedContent,
            message_type: 'text',
          })
          .select()
          .single();

        if (error) throw error;
        if (!savedMessage) throw new Error('Message was not saved');

        replaceTempMessage(tempId, savedMessage);
        await broadcastMessage(savedMessage);
      } catch (error) {
        console.error('Failed to send message:', error);
        removeTempMessage(tempId);
        window.alert('Failed to send message. Please try again.');
      }
    };

    const sendAttachment = async (file: File) => {
      const tempId = nextTempId();

      try {
        const prepared = await prepareChatFile(file);
        const sealed = sealChatFile(prepared.bytes, {
          groupKey: null,
          members: conversationMembers,
          senderId: currentUser.id,
          senderPrivateKey: currentPrivateKey,
        });

        const now = new Date().toISOString();
        setMessages((previous) => [
          ...previous,
          {
            id: tempId,
            conversationId: conversationId.toString(),
            content: prepared.name,
            messageType: prepared.kind,
            isEdited: false,
            createdAt: now,
            updatedAt: now,
            sender,
          },
        ]);

        const path = await uploadChatFile(
          conversationId.toString(),
          sealed.cipher,
        );
        const content = encodeChatFile({
          v: 1,
          kind: prepared.kind,
          mime: prepared.mime,
          name: prepared.name,
          path,
          nonce: sealed.nonce,
          group: sealed.group,
          wrappedBy: sealed.group ? undefined : sealed.wrappedBy,
          wraps: sealed.group ? undefined : sealed.wraps,
        });

        const { data: savedMessage, error } = await supabase
          .from('messages')
          .insert({
            conversation_id: conversationId,
            sender_id: currentUser.id,
            content,
            message_type: prepared.kind,
          })
          .select()
          .single();

        if (error) throw error;
        if (!savedMessage) throw new Error('File message was not saved');

        replaceTempMessage(tempId, savedMessage, content);
        await broadcastMessage(savedMessage);
      } catch (error) {
        console.error('Failed to send file:', error);
        removeTempMessage(tempId);
        window.alert(
          error instanceof Error
            ? error.message
            : 'Failed to send that file. Please try again.',
        );
      }
    };

    // Send the text bubble first so it appears right away, then upload the
    // attachments one at a time. Each attachment becomes its own message.
    if (text) {
      await sendTextMessage();
    }

    for (const file of attachments) {
      await sendAttachment(file);
    }
  };

  return { sendMessage };
};
