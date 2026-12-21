/**
 * Stable React keys for dynamic lists (#848).
 *
 * Items created in the UI (proposal options, uploaded files) get an ID at
 * creation time so row state follows the item across reorder/delete,
 * instead of being keyed by array index.
 */
let counter = 0;

export function createStableId(prefix = "item"): string {
  counter += 1;
  const random =
    typeof crypto !== "undefined" && "randomUUID" in crypto
      ? crypto.randomUUID()
      : `${Date.now()}-${counter}`;
  return `${prefix}-${random}`;
}

/** Identity key for a File, stable for the same file across re-renders. */
export function fileKey(file: File): string {
  return `${file.name}-${file.size}-${file.lastModified}`;
}
