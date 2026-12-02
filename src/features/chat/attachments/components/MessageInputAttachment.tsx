import { X, Image, File } from 'lucide-react';
export const MessageInputAttachment = (props: {
  file: File;
  onRemove: () => void;
}) => {
  const fileExtension = (name: string) => {
    const extension = name.split('.').pop();
    return extension && extension !== name ? extension.toUpperCase() : 'FILE';
  };
  const formatFileSize = (bytes: number) => {
    if (bytes < 1024 * 1024)
      return `${Math.max(1, Math.round(bytes / 1024))} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  };
  return (
    <div className='flex items-center h-full w-fit max-w-50 p-3 gap-2 bg-surface rounded-[7px] border border-border'>
      <div className='w-8 h-8 shrink-0 rounded-[7px] bg-primary-soft items-center justify-center flex text-primary-strong'>
        {props.file.type.startsWith('image/') ? <Image /> : <File />}
      </div>

      <div className='flex min-w-0 flex-1 flex-col gap-1'>
        <div className='truncate text-xs font-medium text-foreground'>
          {props.file.name}
        </div>

        <div className='text-[10px] text-muted text-primary-muted flex gap-3'>
          <div>{fileExtension(props.file.name)}</div>
          <div>{formatFileSize(props.file.size)}</div>
        </div>
      </div>

      <button
        type='button'
        onClick={props.onRemove}
        className='shrink-0 text-muted hover:text-muted-foreground p-1 duration-150 ease-in-out rounded-sm hover:bg-muted/10'
      >
        <X size={16} />
      </button>
    </div>
  );
};
