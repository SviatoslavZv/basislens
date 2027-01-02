import { z } from "zod";

import { type AssetId, isAssetId } from "@/domain/assetId";
import { toDecimal, ZERO } from "@/domain/decimal";
import type { Transaction } from "@/domain/types";

// How a transaction is stored in IndexedDB (ADR 0007). Decimals are plain
// strings, so no digit is lost; moments are UTC milliseconds.

export const TRANSACTION_SOURCES = ["manual", "csv"] as const;

// Plain notation only: "0.00000001", never "1e-8", never a sign.
const DECIMAL_PATTERN = /^\d+(\.\d+)?$/;

function isDecimalString(value: string): boolean {
  return DECIMAL_PATTERN.test(value);
}

function isPositiveDecimalString(value: string): boolean {
  return isDecimalString(value) && toDecimal(value).gt(ZERO);
}

const decimalStringSchema = z.string().refine(isDecimalString);
const positiveDecimalStringSchema = z.string().refine(isPositiveDecimalString);
const timestampSchema = z.int().nonnegative();

export const transactionRecordSchema = z.object({
  id: z.string().min(1),
  type: z.enum(["buy", "sell"]),
  assetId: z.custom<AssetId>(
    (value) => typeof value === "string" && isAssetId(value),
  ),
  executedAt: timestampSchema,
  quantity: positiveDecimalStringSchema,
  pricePerUnit: decimalStringSchema,
  fee: decimalStringSchema,
  source: z.enum(TRANSACTION_SOURCES),
  createdAt: timestampSchema,
  updatedAt: timestampSchema,
});

export type TransactionRecord = z.infer<typeof transactionRecordSchema>;

// Fields that only the storage knows about; the engine never needs them.
export type RecordMeta = Pick<
  TransactionRecord,
  "source" | "createdAt" | "updatedAt"
>;

// A row that failed validation. It is skipped, reported and left untouched
// in the database, so one bad row never hides the rest of the portfolio.
export type CorruptedRecord = {
  readonly type: "corrupted-record";
  readonly recordId: string | null;
};

export type ReadTransactionsResult = {
  readonly transactions: readonly Transaction[];
  readonly corrupted: readonly CorruptedRecord[];
};

const recordIdSchema = transactionRecordSchema.pick({ id: true });

export function toTransactionRecord(
  transaction: Transaction,
  meta: RecordMeta,
): TransactionRecord {
  return {
    id: transaction.id,
    type: transaction.type,
    assetId: transaction.assetId,
    executedAt: transaction.executedAt,
    quantity: transaction.quantity.toString(),
    pricePerUnit: transaction.pricePerUnit.toString(),
    fee: transaction.fee.toString(),
    ...meta,
  };
}

export function fromTransactionRecord(record: TransactionRecord): Transaction {
  return {
    id: record.id,
    type: record.type,
    assetId: record.assetId,
    executedAt: record.executedAt,
    quantity: toDecimal(record.quantity),
    pricePerUnit: toDecimal(record.pricePerUnit),
    fee: toDecimal(record.fee),
  };
}

export function readTransactionRecords(
  rows: readonly unknown[],
): ReadTransactionsResult {
  const transactions: Transaction[] = [];
  const corrupted: CorruptedRecord[] = [];

  for (const row of rows) {
    const parsed = transactionRecordSchema.safeParse(row);

    if (parsed.success) {
      transactions.push(fromTransactionRecord(parsed.data));
    } else {
      const recordId = recordIdSchema.safeParse(row);
      corrupted.push({
        type: "corrupted-record",
        recordId: recordId.success ? recordId.data.id : null,
      });
    }
  }

  return { transactions, corrupted };
}
