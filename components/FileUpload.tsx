import React, { useRef, useState } from 'react';
import { Upload, Image as ImageIcon, X } from 'lucide-react';

interface FileUploadProps {
  onFileSelect: (base64: string) => void;
  selectedImage: string | null;
  onClear: () => void;
}

const FileUpload: React.FC<FileUploadProps> = ({ onFileSelect, selectedImage, onClear }) => {
  const [isDragging, setIsDragging] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleFile = (file: File) => {
    if (file && file.type.startsWith('image/')) {
      const reader = new FileReader();
      reader.onloadend = () => {
        onFileSelect(reader.result as string);
      };
      reader.readAsDataURL(file);
    }
  };

  const onDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(true);
  };

  const onDragLeave = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
  };

  const onDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      handleFile(e.dataTransfer.files[0]);
    }
  };

  if (selectedImage) {
    return (
      <div className="relative rounded-xl overflow-hidden border border-[var(--border)] shadow-sm bg-[var(--bg-card)] p-2">
        <button
          onClick={onClear}
          className="absolute top-3 right-3 p-1 bg-white/80 hover:bg-red-50 text-slate-500 hover:text-red-500 rounded-full transition-colors backdrop-blur-sm z-10"
        >
          <X size={20} />
        </button>
        <img src={selectedImage} alt="Uploaded note" className="w-full h-64 object-contain rounded-lg bg-[var(--bg-secondary)]" />
        <div className="absolute bottom-3 left-3 bg-black/50 backdrop-blur-md text-white text-xs px-2 py-1 rounded">
          Image Ready for Analysis
        </div>
      </div>
    );
  }

  return (
    <div
      onClick={() => fileInputRef.current?.click()}
      onDragOver={onDragOver}
      onDragLeave={onDragLeave}
      onDrop={onDrop}
      className={`
        relative group cursor-pointer flex flex-col items-center justify-center w-full h-64 
        rounded-xl border-2 border-dashed transition-all duration-300
        ${isDragging 
          ? 'border-[var(--primary)] bg-[var(--accent-bg)]' 
          : 'border-[var(--border)] bg-[var(--bg-card)] hover:border-[var(--primary)] hover:bg-[var(--bg-secondary)]'}
      `}
    >
      <input
        type="file"
        ref={fileInputRef}
        className="hidden"
        accept="image/*"
        onChange={(e) => e.target.files && handleFile(e.target.files[0])}
      />
      
      <div className={`p-4 rounded-full transition-colors mb-4 ${isDragging ? 'bg-[var(--accent-bg)]' : 'bg-[var(--bg-secondary)] group-hover:bg-[var(--accent-bg)]'}`}>
        <Upload className={`w-8 h-8 ${isDragging ? 'text-[var(--primary)]' : 'text-[var(--text-muted)] group-hover:text-[var(--primary)]'}`} />
      </div>
      
      <p className="text-sm font-medium text-[var(--text-main)] group-hover:text-[var(--primary)]">
        Click to upload or drag & drop
      </p>
      <p className="text-xs text-[var(--text-muted)] mt-2 text-center max-w-xs">
        Supports handwritten notes, textbook photos, and diagrams.
      </p>
    </div>
  );
};

export default FileUpload;