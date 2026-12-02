import { MessageInputAttachment } from '@/features/chat/attachments/components/MessageInputAttachment';
import { messageFileKey } from '@/features/chat/attachments/hooks/useMessageInputFiles';
import { MAX_ATTACHMENT_FILES } from '@/features/chat/attachments/utils/chatFiles';

export const MessageInputFiles = (props: {
  files: File[];
  error?: string | null;
  disabled?: boolean;
  onAddMore: () => void;
  onRemove: (index: number) => void;
}) => {
  const { files, error, disabled, onAddMore, onRemove } = props;
  const atLimit = files.length >= MAX_ATTACHMENT_FILES;

  if (files.length === 0) return null;

  return (
    <div className='md:ml-14 ml-12.5 mr-14.5 md:mr-16 p-2 gap-2 rounded-t-lg bg-panel-raised min-w-0'>
      <div className='flex flex-col min-w-0'>
        <div className='flex justify-between items-center mb-3 mt-1'>
          <span
            className={`text-xs ${
              atLimit
                ? 'font-medium text-primary-strong'
                : 'text-muted-foreground'
            }`}
          >
            {atLimit
              ? `Maximum ${MAX_ATTACHMENT_FILES} files selected`
              : `${files.length} of ${MAX_ATTACHMENT_FILES} files selected`}
          </span>

          {atLimit ? (
            <span className='text-xs text-muted'>Remove one to add more</span>
          ) : (
            <button
              type='button'
              onClick={onAddMore}
              disabled={disabled}
              className='text-xs text-primary-strong hover:opacity-75 disabled:opacity-50'
            >
              Add More
            </button>
          )}
        </div>

        {error && (
          <p
            role='alert'
            className='mb-3 rounded-md border border-destructive/25 bg-destructive/10 px-2 py-1.5 text-xs text-destructive'
          >
            {error}
          </p>
        )}

        <div className='attachment-scroll flex gap-2 overflow-x-auto min-w-0'>
          {files.map((file, index) => (
            <MessageInputAttachment
              key={messageFileKey(file)}
              file={file}
              onRemove={() => onRemove(index)}
            />
          ))}
        </div>
      </div>
    </div>
  );
};
