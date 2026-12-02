import { FormEvent, useRef, useState } from 'react';
import { Send } from 'lucide-react';
import { MessageInputAttach } from '@/features/chat/attachments/components/MessageInputAttach';
import { MessageInputFiles } from '@/features/chat/attachments/components/MessageInputFiles';
import { useMessageInputFiles } from '@/features/chat/attachments/hooks/useMessageInputFiles';
import { MAX_ATTACHMENT_FILES } from '@/features/chat/attachments/utils/chatFiles';

interface MessageInputProps {
  onSubmit: (message: string, files: File[]) => void;
  disabled?: boolean;
}

export const MessageInput = ({ onSubmit, disabled }: MessageInputProps) => {
  const [message, setMessage] = useState('');

  const inputRef = useRef<HTMLInputElement>(null);
  const {
    selectedFiles,
    hasFiles,
    fileError,
    isAtFileLimit,
    fileInputRef,
    handleFileChange,
    removeFile,
    clearFiles,
    openFilePicker,
  } = useMessageInputFiles({ disabled });

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();

    if ((!message.trim() && !hasFiles) || disabled) return;

    onSubmit(message, selectedFiles);
    setMessage('');
    clearFiles();

    requestAnimationFrame(() => {
      inputRef.current?.focus();
    });
  };

  return (
    <div className='relative shrink-0 border-t border-solid border-border-strong bg-background px-3 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] md:px-4 md:pt-4 md:pb-4'>
      <form
        onSubmit={handleSubmit}
        className='flex min-w-0 items-center gap-1.5 sm:gap-2 md:gap-3'
      >
        <div className='flex flex-col w-full min-w-0'>
          <MessageInputFiles
            files={selectedFiles}
            error={fileError}
            disabled={disabled}
            onAddMore={openFilePicker}
            onRemove={removeFile}
          />

          <div className='flex min-w-0 w-full items-center gap-1.5 sm:gap-2 md:gap-3'>
            <MessageInputAttach
              inputRef={fileInputRef}
              disabled={disabled || isAtFileLimit}
              title={
                isAtFileLimit
                  ? `Maximum ${MAX_ATTACHMENT_FILES} files per message.`
                  : `Attach files (max ${MAX_ATTACHMENT_FILES})`
              }
              onChange={handleFileChange}
              onPick={openFilePicker}
            />

            <input
              ref={inputRef}
              type='text'
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              placeholder='Type a message...'
              disabled={disabled}
              className={`min-w-0 flex-1 ${hasFiles ? 'rounded-b-lg' : 'rounded-lg'} border border-border bg-panel-raised px-3 py-2.5 text-base text-foreground placeholder:text-muted focus:outline-none focus:ring-2 focus:ring-primary/20 disabled:cursor-not-allowed disabled:opacity-60 md:px-4`}
              autoComplete='off'
              enterKeyHint='send'
            />

            <button
              type='submit'
              disabled={disabled || (!message.trim() && !hasFiles)}
              aria-label='Send message'
              className='focus-ring flex h-11 w-13 shrink-0 items-center justify-center rounded-lg bg-surface text-foreground transition-colors hover:bg-primary/25 disabled:cursor-not-allowed disabled:opacity-50 px-4'
            >
              <Send className='w-5 h-5' />
            </button>
          </div>
        </div>
      </form>
    </div>
  );
};
