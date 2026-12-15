"use client";

import { useEffect, useId, useRef, useState } from "react";
import {
  CheckCircle2,
  CircleAlert,
  FileText,
  ImageIcon,
  LoaderCircle,
  RefreshCw,
  Trash2,
  Upload,
} from "lucide-react";

import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export type UploadFolder = "products" | "brands" | "blogs" | "brochures" | "documents";

export interface UploadedAsset {
  id: string;
  key: string;
  url?: string;
  visibility: "public" | "private";
  folder: string;
  mimeType: string;
  sizeBytes: number;
  originalFileName?: string;
  createdAt?: string;
}

export interface FileUploadProps {
  folder: UploadFolder;
  label?: string;
  helpText?: string;
  accept?: string;
  maxSizeMB?: number;
  initialAsset?: UploadedAsset | null;
  disabled?: boolean;
  className?: string;
  onUploaded?: (asset: UploadedAsset) => void;
  onRemoved?: (asset: UploadedAsset) => void;
}

const MB = 1024 * 1024;

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < MB) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / MB).toFixed(1)} MB`;
}

async function deleteAsset(id: string): Promise<void> {
  await fetch(`/api/upload/${encodeURIComponent(id)}`, { method: "DELETE" });
}

export function FileUpload({
  folder,
  label,
  helpText,
  accept,
  maxSizeMB,
  initialAsset = null,
  disabled = false,
  className,
  onUploaded,
  onRemoved,
}: FileUploadProps) {
  const inputId = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const isDocument = folder === "brochures" || folder === "documents";
  const sizeLimitMB = maxSizeMB ?? (isDocument ? 15 : 5);
  const accepted = accept ?? (isDocument ? "application/pdf" : "image/jpeg,image/png,image/webp,image/avif");

  const [asset, setAsset] = useState<UploadedAsset | null>(initialAsset);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [progress, setProgress] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [dragActive, setDragActive] = useState(false);

  useEffect(() => {
    return () => {
      if (previewUrl && previewUrl.startsWith("blob:")) {
        URL.revokeObjectURL(previewUrl);
      }
    };
  }, [previewUrl]);

  function openPicker() {
    if (!disabled && !busy) inputRef.current?.click();
  }

  function startUpload(file: File, replacing: UploadedAsset | null) {
    setBusy(true);
    setError(null);
    setSuccess(null);
    setProgress(0);

    const form = new FormData();
    form.append("file", file);
    form.append("folder", folder);

    const xhr = new XMLHttpRequest();
    xhr.open("POST", "/api/upload");
    xhr.responseType = "json";

    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable && event.total > 0) {
        setProgress(Math.round((event.loaded / event.total) * 100));
      }
    };

    xhr.onload = () => {
      const data = xhr.response as
        | { ok?: boolean; media?: UploadedAsset; message?: string }
        | null;

      if (xhr.status >= 200 && xhr.status < 300 && data?.ok && data.media) {
        setAsset(data.media);
        setProgress(100);
        setSuccess("Upload complete.");
        onUploaded?.(data.media);
        if (replacing && replacing.id !== data.media.id) {
          void deleteAsset(replacing.id).catch(() => undefined);
        }
      } else {
        setProgress(null);
        setError(data?.message ?? "Upload failed. Please try again.");
      }
      setBusy(false);
    };

    xhr.onerror = () => {
      setProgress(null);
      setError("A network error interrupted the upload.");
      setBusy(false);
    };

    xhr.onabort = () => {
      setProgress(null);
      setBusy(false);
    };

    xhr.send(form);
  }

  function handleFile(file: File) {
    setError(null);
    setSuccess(null);

    if (file.size === 0) {
      setError("The selected file is empty.");
      return;
    }
    if (file.size > sizeLimitMB * MB) {
      setError(`File is too large. Maximum size is ${sizeLimitMB} MB.`);
      return;
    }

    setPreviewUrl(file.type.startsWith("image/") ? URL.createObjectURL(file) : null);
    startUpload(file, asset);
  }

  function onInputChange(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (file) handleFile(file);
  }

  function onDrop(event: React.DragEvent<HTMLDivElement>) {
    event.preventDefault();
    setDragActive(false);
    if (disabled || busy) return;
    const file = event.dataTransfer.files?.[0];
    if (file) handleFile(file);
  }

  async function handleRemove() {
    if (!asset) return;
    setBusy(true);
    setError(null);
    setSuccess(null);
    try {
      const response = await fetch(`/api/upload/${encodeURIComponent(asset.id)}`, {
        method: "DELETE",
      });
      const data = (await response.json().catch(() => null)) as { ok?: boolean; message?: string } | null;
      if (!response.ok || !data?.ok) {
        throw new Error(data?.message ?? "Could not remove the file.");
      }
      onRemoved?.(asset);
      setAsset(null);
      setPreviewUrl(null);
      setSuccess("File removed.");
    } catch (removeError) {
      setError(removeError instanceof Error ? removeError.message : "Could not remove the file.");
    } finally {
      setBusy(false);
    }
  }

  const showImage =
    Boolean(previewUrl) || Boolean(asset?.url && asset.mimeType.startsWith("image/"));
  const imageSrc = previewUrl ?? (asset?.mimeType.startsWith("image/") ? asset?.url : undefined);

  return (
    <div className={cn("space-y-2", className)}>
      {label ? (
        <label htmlFor={inputId} className="text-sm font-medium">
          {label}
        </label>
      ) : null}

      <input
        ref={inputRef}
        id={inputId}
        type="file"
        accept={accepted}
        className="sr-only"
        disabled={disabled || busy}
        onChange={onInputChange}
      />

      <div
        onDragOver={(event) => {
          event.preventDefault();
          if (!disabled && !busy) setDragActive(true);
        }}
        onDragLeave={() => setDragActive(false)}
        onDrop={onDrop}
        className={cn(
          "rounded-xl border border-dashed bg-muted/30 p-4 transition-colors",
          dragActive && "border-teal-600 bg-teal-50/60 dark:bg-teal-950/30",
          disabled && "opacity-60",
        )}
      >
        {asset || previewUrl ? (
          <div className="flex items-start gap-4">
            <div className="flex size-16 shrink-0 items-center justify-center overflow-hidden rounded-lg border bg-background">
              {showImage && imageSrc ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={imageSrc} alt="Selected file preview" className="size-full object-cover" />
              ) : (
                <FileText aria-hidden className="size-7 text-muted-foreground" />
              )}
            </div>

            <div className="min-w-0 flex-1 space-y-1">
              <p className="truncate text-sm font-medium">
                {asset?.originalFileName ?? "Selected file"}
              </p>
              <p className="text-xs text-muted-foreground">
                {asset
                  ? `${asset.mimeType} · ${formatBytes(asset.sizeBytes)} · ${asset.visibility}`
                  : "Ready to upload"}
              </p>

              {progress !== null ? (
                <div className="pt-1">
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-muted">
                    <div
                      className="h-full rounded-full bg-teal-600 transition-[width]"
                      style={{ width: `${progress}%` }}
                    />
                  </div>
                  <p className="pt-1 text-xs text-muted-foreground">{progress}%</p>
                </div>
              ) : null}

              <div className="flex flex-wrap gap-2 pt-1">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={openPicker}
                  disabled={disabled || busy}
                >
                  <RefreshCw aria-hidden />
                  Replace
                </Button>
                <Button
                  type="button"
                  variant="destructive"
                  size="sm"
                  onClick={handleRemove}
                  disabled={disabled || busy || !asset}
                >
                  {busy ? <LoaderCircle aria-hidden className="animate-spin" /> : <Trash2 aria-hidden />}
                  Remove
                </Button>
              </div>
            </div>
          </div>
        ) : (
          <button
            type="button"
            onClick={openPicker}
            disabled={disabled || busy}
            className="flex w-full flex-col items-center justify-center gap-2 rounded-lg py-6 text-center focus-visible:ring-3 focus-visible:ring-ring/40 focus-visible:outline-none"
          >
            <span className="flex size-10 items-center justify-center rounded-full bg-background">
              {isDocument ? (
                <FileText aria-hidden className="size-5 text-muted-foreground" />
              ) : (
                <ImageIcon aria-hidden className="size-5 text-muted-foreground" />
              )}
            </span>
            <span className="flex items-center gap-1.5 text-sm font-medium">
              <Upload aria-hidden className="size-4" />
              Choose a file or drag it here
            </span>
            <span className="text-xs text-muted-foreground">
              {isDocument ? "PDF up to" : "JPEG, PNG, WebP or AVIF up to"} {sizeLimitMB} MB
            </span>
          </button>
        )}
      </div>

      {helpText ? <p className="text-xs text-muted-foreground">{helpText}</p> : null}

      <div aria-live="polite" className="space-y-1">
        {error ? (
          <p className="flex items-center gap-1.5 text-xs text-destructive">
            <CircleAlert aria-hidden className="size-3.5 shrink-0" />
            {error}
          </p>
        ) : null}
        {success && !error ? (
          <p className="flex items-center gap-1.5 text-xs text-teal-700 dark:text-teal-400">
            <CheckCircle2 aria-hidden className="size-3.5 shrink-0" />
            {success}
          </p>
        ) : null}
      </div>
    </div>
  );
}
