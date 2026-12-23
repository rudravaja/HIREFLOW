import { useState } from 'react';
import { UploadCloud, FileText, X } from 'lucide-react';

const MAX_SIZE_BYTES = 5 * 1024 * 1024;

export const ResumeDropzone = ({
  file,
  onFileSelect,
  error = '',
  onError,
  existingFileName = '',
  label = 'Resume Upload (PDF only, max 5 MB)',
  required = false,
}) => {
  const [isDragging, setIsDragging] = useState(false);

  const validateAndSet = (selected) => {
    onError?.('');
    if (!selected) {
      onFileSelect(null);
      return;
    }
    const isPdf =
      selected.type === 'application/pdf' || selected.name.toLowerCase().endsWith('.pdf');
    if (!isPdf) {
      onError?.('Only PDF files are accepted');
      onFileSelect(null);
      return;
    }
    if (selected.size > MAX_SIZE_BYTES) {
      onError?.('Resume file must be 5 MB or smaller');
      onFileSelect(null);
      return;
    }
    onFileSelect(selected);
  };

  const handleDragOver = (e) => {
    e.preventDefault();
    e.stopPropagation();
    if (!isDragging) setIsDragging(true);
  };

  const handleDragLeave = (e) => {
    e.preventDefault();
    e.stopPropagation();
    if (e.currentTarget.contains(e.relatedTarget)) return;
    setIsDragging(false);
  };

  const handleDrop = (e) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
    const droppedFile = e.dataTransfer?.files?.[0];
    if (droppedFile) validateAndSet(droppedFile);
  };

  const formatSize = (bytes) => {
    if (!bytes) return '';
    if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  };

  return (
    <div>
      {label && (
        <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
          {label} {required && '*'}
        </label>
      )}
      <label
        onDragEnter={handleDragOver}
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onDrop={handleDrop}
        className={`flex cursor-pointer flex-col items-center justify-center gap-1.5 rounded-xl border border-dashed px-4 py-5 text-center transition-all duration-150 ${
          isDragging
            ? 'scale-[1.01] border-indigo-500 bg-indigo-50/70 ring-2 ring-indigo-500/20 dark:border-[#818CF8] dark:bg-[#818CF8]/15'
            : 'border-slate-300 bg-slate-50 hover:border-indigo-400 hover:bg-indigo-50/40 dark:border-[#27272A] dark:bg-[#18181B] dark:hover:border-[#818CF8]/60 dark:hover:bg-[#121215]'
        }`}
      >
        {file ? (
          <div className="flex w-full items-center justify-between gap-3 px-2">
            <div className="flex min-w-0 items-center gap-2.5">
              <FileText className="h-5 w-5 shrink-0 text-emerald-600 dark:text-[#34D399]" />
              <div className="min-w-0 text-left">
                <p className="truncate text-xs font-medium text-slate-900 dark:text-[#F1F5F9]">
                  {file.name}
                </p>
                <p className="text-[11px] text-slate-500 dark:text-[#A1A1AA]">
                  {formatSize(file.size)} · Ready to upload
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={(e) => {
                e.preventDefault();
                e.stopPropagation();
                onFileSelect(null);
                onError?.('');
              }}
              aria-label="Remove selected resume"
              className="rounded-lg p-1 text-slate-400 transition hover:bg-slate-200/70 hover:text-slate-700 dark:text-[#71717A] dark:hover:bg-[#27272A] dark:hover:text-[#F1F5F9]"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        ) : (
          <>
            <UploadCloud
              className={`h-6 w-6 transition-transform duration-150 ${
                isDragging
                  ? '-translate-y-0.5 text-indigo-600 dark:text-[#818CF8]'
                  : 'text-indigo-600 dark:text-[#818CF8]'
              }`}
            />
            <p className="text-xs font-medium text-slate-700 dark:text-[#F1F5F9]">
              {isDragging ? (
                'Drop your PDF resume here'
              ) : existingFileName ? (
                `Current: ${existingFileName} (drag & drop or click to replace)`
              ) : (
                <>
                  <span className="text-indigo-600 dark:text-[#818CF8]">Click to upload</span> or
                  drag and drop
                </>
              )}
            </p>
            <p className="text-[11px] text-slate-400 dark:text-[#71717A]">PDF only, up to 5 MB</p>
          </>
        )}
        <input
          type="file"
          accept="application/pdf,.pdf"
          onChange={(e) => validateAndSet(e.target.files?.[0] || null)}
          className="hidden"
        />
      </label>
      {error && <p className="mt-1 text-xs text-rose-500">{error}</p>}
    </div>
  );
};
