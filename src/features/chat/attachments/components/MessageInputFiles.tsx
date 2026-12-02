import { MessageInputAttachment } from '@/features/chat/attachments/components/MessageInputAttachment';
import { messageFileKey } from '@/features/chat/attachments/hooks/useMessageInputFiles';

export const MessageInputFiles = (props: {
  files: File[];
  disabled?: boolean;
  onAddMore: () => void;
  onRemove: (index: number) => void;
}) => {
  const { files, disabled, onAddMore, onRemove } = props;

  if (files.length === 0) return null;

  return (
    <div className='ml-14 mr-16 p-2 gap-2 rounded-t-lg bg-panel-raised min-w-0'>
      <div className='flex flex-col min-w-0'>
        <div className='flex justify-between items-center mb-3 mt-1'>
          <span className='text-xs text-muted-foreground'>
            {files.length} files selected
          </span>

          <button
            type='button'
            onClick={onAddMore}
            disabled={disabled}
            className='text-xs text-primary-strong hover:opacity-75 disabled:opacity-50'
          >
            Add More
          </button>
        </div>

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
