import { ChangeEvent, useRef, useState } from 'react';
import { MAX_ATTACHMENT_FILES } from '@/features/chat/attachments/utils/chatFiles';

export const messageFileKey = (file: File) =>
  `${file.name}::${file.size}::${file.lastModified}::${file.type}`;

const FILE_LIMIT_ERROR = `You can attach up to ${MAX_ATTACHMENT_FILES} files at once.`;

export const useMessageInputFiles = (params: { disabled?: boolean }) => {
  const { disabled } = params;
  const [selectedFiles, setSelectedFiles] = useState<File[]>([]);
  const [fileError, setFileError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const showFileLimitError = () => {
    setFileError(FILE_LIMIT_ERROR);
    window.alert(FILE_LIMIT_ERROR);
  };

  const handleFileChange = (event: ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(event.target.files ?? []);
    event.target.value = '';

    if (!files.length || disabled) return;

    setFileError(null);

    const keys = new Set(selectedFiles.map(messageFileKey));
    const additions = files.filter((file) => {
      const key = messageFileKey(file);
      if (keys.has(key)) return false;
      keys.add(key);
      return true;
    });

    if (additions.length === 0) return;

    const availableSlots = MAX_ATTACHMENT_FILES - selectedFiles.length;
    if (availableSlots <= 0) {
      showFileLimitError();
      return;
    }

    const accepted = additions.slice(0, availableSlots);
    if (accepted.length < additions.length) {
      showFileLimitError();
    }

    setSelectedFiles([...selectedFiles, ...accepted]);
  };

  const removeFile = (index: number) => {
    setFileError(null);
    setSelectedFiles((previous) => previous.filter((_, i) => i !== index));
  };

  const clearFiles = () => {
    setFileError(null);
    setSelectedFiles([]);
  };

  const openFilePicker = () => {
    if (disabled) return;
    if (selectedFiles.length >= MAX_ATTACHMENT_FILES) {
      showFileLimitError();
      return;
    }
    setFileError(null);
    fileInputRef.current?.click();
  };

  return {
    selectedFiles,
    hasFiles: selectedFiles.length > 0,
    fileError,
    isAtFileLimit: selectedFiles.length >= MAX_ATTACHMENT_FILES,
    fileInputRef,
    handleFileChange,
    removeFile,
    clearFiles,
    openFilePicker,
  };
};
