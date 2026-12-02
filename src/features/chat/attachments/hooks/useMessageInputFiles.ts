import { ChangeEvent, useRef, useState } from 'react';

export const messageFileKey = (file: File) =>
  `${file.name}::${file.size}::${file.lastModified}::${file.type}`;

export const useMessageInputFiles = (params: { disabled?: boolean }) => {
  const { disabled } = params;
  const [selectedFiles, setSelectedFiles] = useState<File[]>([]);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleFileChange = (event: ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(event.target.files ?? []);
    event.target.value = '';

    if (!files.length || disabled) return;

    setSelectedFiles((previous) => {
      const keys = new Set(previous.map(messageFileKey));
      const additions = files.filter((file) => {
        const key = messageFileKey(file);
        if (keys.has(key)) return false;
        keys.add(key);
        return true;
      });

      return additions.length ? [...previous, ...additions] : previous;
    });
  };

  const removeFile = (index: number) => {
    setSelectedFiles((previous) => previous.filter((_, i) => i !== index));
  };

  const clearFiles = () => {
    setSelectedFiles([]);
  };

  const openFilePicker = () => {
    if (disabled) return;
    fileInputRef.current?.click();
  };

  return {
    selectedFiles,
    hasFiles: selectedFiles.length > 0,
    fileInputRef,
    handleFileChange,
    removeFile,
    clearFiles,
    openFilePicker,
  };
};
