import type { Complaint, ComplaintStatus, PendingComplaintDraft } from '../types';
import {
  extractAmount,
  extractTransactionId,
  getCurrentTimestamp,
  getEstimatedResolutionWindow,
} from '../utils/format';

export const COMPLAINT_CATEGORIES = [
  'Unauthorized Transaction',
  'Failed Payment Deduction',
  'Wrong UPI Transfer',
  'KYC / Impersonation Fraud',
  'QR / Refund Scam',
  'Other Payment Issue',
];

export function detectComplaintCategory(text: string): string {
  const lower = text.toLowerCase();
  if (lower.includes('fail') || lower.includes('deduct') && lower.includes('fail')) {
    return 'Failed Payment Deduction';
  }
  if (lower.includes('galat upi') || lower.includes('wrong upi') || lower.includes('wrong account')) {
    return 'Wrong UPI Transfer';
  }
  if (lower.includes('kyc') || lower.includes('block') || lower.includes('impersonat')) {
    return 'KYC / Impersonation Fraud';
  }
  if (lower.includes('qr') || lower.includes('refund')) {
    return 'QR / Refund Scam';
  }
  if (
    lower.includes('galat deduct') ||
    lower.includes('unauthorized') ||
    lower.includes('fraud') ||
    lower.includes('chori') ||
    lower.includes('scam')
  ) {
    return 'Unauthorized Transaction';
  }
  return 'Other Payment Issue';
}

export function buildComplaintDraftFromText(text: string): PendingComplaintDraft {
  const amount = extractAmount(text);
  const transactionId = extractTransactionId(text);
  const category = detectComplaintCategory(text);
  const missingFields: Array<'amount' | 'transactionId'> = [];
  if (!amount) missingFields.push('amount');
  if (!transactionId) missingFields.push('transactionId');

  return {
    category,
    description: text.trim(),
    amount,
    transactionId,
    recipient: 'To be confirmed / Reported via Assistant',
    missingFields,
  };
}

export function generateNextComplaintId(existing: Complaint[]): string {
  let maxNum = 1023;
  for (const item of existing) {
    const match = item.id.match(/CMP(\d+)/i);
    if (match?.[1]) {
      const n = Number(match[1]);
      if (Number.isFinite(n) && n > maxNum) maxNum = n;
    }
  }
  return `CMP${maxNum + 1}`;
}

export function createComplaintRecord(
  existing: Complaint[],
  input: {
    category: string;
    description: string;
    amount: number | null;
    transactionId?: string | null;
    recipient?: string;
  },
): Complaint {
  const id = generateNextComplaintId(existing);
  const timestamp = getCurrentTimestamp();

  return {
    id,
    transactionId: input.transactionId?.trim() || null,
    category: input.category || 'Unauthorized Transaction',
    description: input.description.trim(),
    amount: input.amount,
    recipient: input.recipient?.trim() || 'Reported Merchant / Payee',
    status: 'Received',
    createdAt: timestamp,
    updatedAt: timestamp,
    estimatedResolution: getEstimatedResolutionWindow(),
    history: [
      {
        status: 'Received',
        timestamp,
        note: `Complaint registered with reference ${id}${input.transactionId ? ` for ${input.transactionId}` : ''}.`,
      },
    ],
  };
}

export function advanceComplaintStatus(complaint: Complaint): Complaint {
  const order: ComplaintStatus[] = ['Received', 'Under Review', 'Resolved'];
  const idx = order.indexOf(complaint.status);
  if (idx === -1 || idx >= order.length - 1) return complaint;

  const nextStatus = order[idx + 1];
  const timestamp = getCurrentTimestamp();
  const note =
    nextStatus === 'Under Review'
      ? 'Simulated progression: Dispute analyst assigned and reviewing payment reference trail.'
      : 'Simulated progression: Marked resolved for prototype demonstration. Real disputes require official bank resolution.';

  return {
    ...complaint,
    status: nextStatus,
    updatedAt: timestamp,
    history: [
      ...complaint.history,
      {
        status: nextStatus,
        timestamp,
        note,
        simulated: true,
      },
    ],
  };
}
