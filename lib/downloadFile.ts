"use client";

export type CsvValue = string | number | boolean | null | undefined;

export interface DownloadFileOptions {
  filename?: string;
  name?: string;
  content?: Blob | BlobPart | BlobPart[];
  data?: Blob | BlobPart | BlobPart[];
  blob?: Blob;
  url?: string;
  mimeType?: string;
  type?: string;
}

const FORMULA_PREFIX = /^[=+\-@\t\r]/;

function escapeCsvValue(value: CsvValue): string {
  let text = value == null ? "" : String(value);

  if (FORMULA_PREFIX.test(text)) {
    text = `'${text}`;
  }

  if (/[",\n\r]/.test(text)) {
    return `"${text.replace(/"/g, '""')}"`;
  }
  return text;
}

export function toCsv(...args: unknown[]): string {
  let headers: string[] | null = null;
  let rows: unknown[][] = [];

  const first = args[0];

  if (Array.isArray(first)) {
    if (
      first.length > 0 &&
      first[0] !== null &&
      typeof first[0] === "object" &&
      !Array.isArray(first[0])
    ) {
      headers = Object.keys(first[0] as Record<string, unknown>);
      rows = (first as Record<string, CsvValue>[]).map((row) =>
        headers!.map((key) => row[key])
      );
    } else if (
      args.length >= 2 &&
      Array.isArray(args[1]) &&
      (args[1].length === 0 || Array.isArray(args[1][0]))
    ) {
      headers = (first as unknown[]).map((value) => String(value));
      rows = (args[1] as unknown[][]).map((row) => (Array.isArray(row) ? row : [row]));
    } else {
      rows = (first as unknown[]).map((row) => (Array.isArray(row) ? row : [row]));
      const last = args[args.length - 1];
      if (last && typeof last === "object" && !Array.isArray(last)) {
        const opts = last as { headers?: string[] };
        if (opts.headers) headers = opts.headers;
      }
    }
  }

  const last = args[args.length - 1];
  if (last && typeof last === "object" && !Array.isArray(last)) {
    const opts = last as { headers?: string[] };
    if (opts.headers && !headers) headers = opts.headers;
  }

  const lines: string[] = [];
  if (headers) {
    lines.push(headers.map(escapeCsvValue).join(","));
  }
  for (const row of rows) {
    lines.push(row.map((value) => escapeCsvValue(value as CsvValue)).join(","));
  }
  return lines.join("\n");
}

function parseDownloadArgs(args: unknown[]): {
  filename: string;
  content: Blob | BlobPart | BlobPart[];
  mimeType: string;
} {
  let filename: string | undefined;
  let content: unknown;
  let mimeType = "application/octet-stream";

  if (args.length === 1 && args[0] && typeof args[0] === "object" && !Array.isArray(args[0])) {
    const opts = args[0] as DownloadFileOptions;
    filename = opts.filename ?? opts.name;
    content = opts.content ?? opts.data ?? opts.blob;
    if (opts.url) content = opts.url;
    mimeType = opts.mimeType ?? opts.type ?? mimeType;
  } else if (typeof args[0] === "string") {
    if (
      args.length >= 2 &&
      (typeof args[1] === "string" || isBlobLike(args[1]) || Array.isArray(args[1]))
    ) {
      filename = args[0];
      content = args[1];
      if (typeof args[2] === "string") mimeType = args[2];
      else if (args[2] && typeof args[2] === "object") {
        const opts = args[2] as DownloadFileOptions;
        mimeType = opts.mimeType ?? opts.type ?? mimeType;
        filename = opts.filename ?? opts.name ?? filename;
      }
    } else {
      content = args[0];
      if (typeof args[1] === "string") filename = args[1];
      if (typeof args[2] === "string") mimeType = args[2];
    }
  } else {
    content = args[0];
    if (typeof args[1] === "string") filename = args[1];
    if (typeof args[2] === "string") mimeType = args[2];
    else if (args[2] && typeof args[2] === "object") {
      const opts = args[2] as DownloadFileOptions;
      mimeType = opts.mimeType ?? opts.type ?? mimeType;
      filename = opts.filename ?? opts.name ?? filename;
    }
  }

  if (content == null) content = "";

  if (!filename) {
    const date = new Date().toISOString().slice(0, 10);
    filename = `download-${date}`;
  }

  return { filename, content: content as Blob | BlobPart | BlobPart[], mimeType };
}

function isBlobLike(value: unknown): boolean {
  return (
    value instanceof Blob ||
    typeof value === "string" ||
    value instanceof ArrayBuffer ||
    ArrayBuffer.isView(value) ||
    value instanceof ReadableStream
  );
}

export function downloadFile(...args: unknown[]): void {
  if (typeof document === "undefined") return;

  const { filename, content, mimeType } = parseDownloadArgs(args);

  // URL passthrough
  if (typeof content === "string" && /^https?:\/\//.test(content)) {
    const link = document.createElement("a");
    link.href = content;
    link.download = filename;
    link.click();
    return;
  }

  let blob: Blob;
  if (content instanceof Blob) {
    blob = content;
  } else if (Array.isArray(content)) {
    blob = new Blob(content as BlobPart[], { type: mimeType });
  } else {
    blob = new Blob([content as BlobPart], { type: mimeType });
  }

  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}

const defaultExport = downloadFile;
export default defaultExport;
