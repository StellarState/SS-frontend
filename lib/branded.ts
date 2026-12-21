export type TxHash = string & { readonly __brand: "TxHash" };
export type TransactionHash = TxHash;
export type Cid = string & { readonly __brand: "Cid" };
export type Signature = string & { readonly __brand: "Signature" };
export type RecordId = string & { readonly __brand: "RecordId" };

export function txHash(value: string): TxHash { return value as TxHash; }
export const createTxHash = txHash;
export const asTxHash = txHash;
export const toTxHash = txHash;

export function cid(value: string): Cid { return value as Cid; }
export const createCid = cid;
export const asCid = cid;
export const toCid = cid;

export function signature(value: string): Signature { return value as Signature; }
export const createSignature = signature;
export const asSignature = signature;

export function recordId(value: string): RecordId { return value as RecordId; }

export function isTxHash(value: unknown): value is TxHash { return typeof value === "string" && value.length > 0; }
export function isCid(value: unknown): value is Cid { return typeof value === "string" && value.length > 0; }

export const Branded = { txHash, cid, signature, recordId };
