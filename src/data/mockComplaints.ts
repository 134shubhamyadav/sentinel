import type { Complaint } from '../types';

export const INITIAL_COMPLAINTS: Complaint[] = [
  {
    id: 'CMP1023',
    transactionId: 'TXN904218',
    category: 'Unauthorized Transaction',
    description:
      'Received an urgent KYC call demanding ₹5,000 immediately to prevent account blocking. Reported suspicious UPI debit attempt.',
    amount: 5000,
    recipient: 'Unknown Merchant',
    status: 'Under Review',
    createdAt: '19 Dec 2026, 10:22',
    updatedAt: '19 Dec 2026, 12:05',
    estimatedResolution: '3–5 working days (illustrative mock data)',
    history: [
      {
        status: 'Received',
        timestamp: '19 Dec 2026, 10:22',
        note: 'Complaint logged via Sentinel Assistant with transaction reference TXN904218.',
      },
      {
        status: 'Under Review',
        timestamp: '19 Dec 2026, 12:05',
        note: 'Dispute team initiated simulated review of beneficiary account and reported call details.',
        simulated: true,
      },
    ],
  },
  {
    id: 'CMP1018',
    transactionId: 'TXN903875',
    category: 'Failed Payment Deduction',
    description:
      'Payment of ₹780 at Apollo Pharmacy showed failed on merchant terminal while amount was debited temporarily.',
    amount: 780,
    recipient: 'Apollo Pharmacy',
    status: 'Resolved',
    createdAt: '08 Dec 2026, 18:10',
    updatedAt: '09 Dec 2026, 14:30',
    estimatedResolution: 'Resolved in 20 hours (illustrative mock data)',
    history: [
      {
        status: 'Received',
        timestamp: '08 Dec 2026, 18:10',
        note: 'Auto-debit mismatch logged with reference TXN903875.',
      },
      {
        status: 'Under Review',
        timestamp: '09 Dec 2026, 09:00',
        note: 'Bank reconciliation check initiated for pending settlement reversal.',
        simulated: true,
      },
      {
        status: 'Resolved',
        timestamp: '09 Dec 2026, 14:30',
        note: 'Illustrative status: ₹780 auto-reversal confirmed back to source account.',
        simulated: true,
      },
    ],
  },
];
