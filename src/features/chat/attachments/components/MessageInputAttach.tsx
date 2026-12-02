import type { ChangeEvent, RefObject } from 'react';
import { Paperclip } from 'lucide-react';

export const MessageInputAttach = (props: {
  inputRef: RefObject<HTMLInputElement | null>;
  disabled?: boolean;
  onChange: (event: ChangeEvent<HTMLInputElement>) => void;
  onPick: () => void;
}) => {
  const { inputRef, disabled, onChange, onPick } = props;

  return (
    <>
      <input
        ref={inputRef}
        type='file'
        // accept='image/*'
        multiple
        className='hidden'
        onChange={onChange}
      />

      <button
        type='button'
        onClick={onPick}
        disabled={disabled}
        aria-label='Attach image'
        className='focus-ring flex justify-center items-center w-11 h-11 rounded-lg shrink-0 text-muted-foreground hover:bg-surface-hover hover:text-foreground disabled:opacity-50'
      >
        <Paperclip className='w-5 h-5' />
      </button>
    </>
  );
};
