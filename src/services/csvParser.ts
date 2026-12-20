import type { TransactionStatus, TransactionType } from '../types';

export interface ParsedCsvTransaction {
  referenceId: string;
  recipient: string;
  upiId: string;
  amount: number;
  txDate: string;
  type: TransactionType;
  status: TransactionStatus;
  note: string;
}

function splitCsvLine(line: string): string[] {
  const result: string[] = [];
  let current = '';
  let inQuotes = false;

  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i += 1;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === ',' && !inQuotes) {
      result.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  result.push(current.trim());
  return result;
}

function findColumn(headers: string[], candidates: string[]): number {
  return headers.findIndex((h) => candidates.some((c) => h.includes(c)));
}

function normalizeType(raw: string): TransactionType {
  const lower = raw.toLowerCase();
  if (lower.includes('qr')) return 'Merchant QR';
  if (lower.includes('bill') || lower.includes('recharge')) return 'Bill Pay';
  if (lower.includes('bank') || lower.includes('neft') || lower.includes('imps')) return 'Bank Transfer';
  return 'UPI';
}

function normalizeStatus(raw: string): TransactionStatus {
  const lower = raw.toLowerCase();
  if (lower.includes('flag')) return 'Flagged';
  if (lower.includes('pend')) return 'Pending';
  if (lower.includes('fail')) return 'Failed';
  return 'Completed';
}

export function parseTransactionsCsv(content: string): ParsedCsvTransaction[] {
  const lines = content
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  if (lines.length < 2) {
    throw new Error('CSV must include a header row and at least one transaction row.');
  }

  const headers = splitCsvLine(lines[0]).map((h) => h.toLowerCase().replace(/[^a-z0-9]/g, ''));
  const dateIdx = findColumn(headers, ['date', 'time', 'txdate']);
  const recipientIdx = findColumn(headers, ['recipient', 'merchant', 'payee', 'name', 'narration', 'description']);
  const upiIdx = findColumn(headers, ['upi', 'vpa', 'handle', 'account']);
  const amountIdx = findColumn(headers, ['amount', 'debit', 'value', 'inr', 'rs']);
  const refIdx = findColumn(headers, ['ref', 'utr', 'txnid', 'transactionid', 'id']);
  const typeIdx = findColumn(headers, ['type', 'mode', 'channel']);
  const statusIdx = findColumn(headers, ['status', 'state']);
  const noteIdx = findColumn(headers, ['note', 'remark', 'memo']);

  if (recipientIdx === -1 || amountIdx === -1) {
    throw new Error(
      'CSV headers must include at least "recipient" (or merchant/payee/description) and "amount".',
    );
  }

  const parsed: ParsedCsvTransaction[] = [];

  for (let i = 1; i < lines.length && parsed.length < 100; i += 1) {
    const cols = splitCsvLine(lines[i]);
    const rawAmt = (cols[amountIdx] ?? '').replace(/[₹,INR\s]/gi, '');
    const amount = Math.abs(Number(rawAmt));
    const recipient = (cols[recipientIdx] ?? '').trim().slice(0, 120);

    if (!recipient || !Number.isFinite(amount) || amount <= 0) continue;

    parsed.push({
      referenceId: ((refIdx >= 0 ? cols[refIdx] : '') || `CSV-${Date.now().toString().slice(-5)}-${i}`).slice(0, 64),
      recipient,
      upiId: (upiIdx >= 0 ? cols[upiIdx] ?? '' : '').trim().slice(0, 120),
      amount: Math.round(amount),
      txDate: ((dateIdx >= 0 ? cols[dateIdx] : '') || new Date().toISOString().slice(0, 10)).slice(0, 32),
      type: normalizeType(typeIdx >= 0 ? cols[typeIdx] ?? '' : ''),
      status: normalizeStatus(statusIdx >= 0 ? cols[statusIdx] ?? '' : ''),
      note: (noteIdx >= 0 ? cols[noteIdx] ?? '' : 'Imported via CSV').trim().slice(0, 400),
    });
  }

  if (parsed.length === 0) {
    throw new Error('No valid transaction rows were found in the uploaded CSV.');
  }

  return parsed;
}
