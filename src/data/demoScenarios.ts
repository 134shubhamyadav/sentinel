import type {
  AppLanguage,
  Complaint,
  PayeeReport,
  ScamScanRecord,
  Transaction,
} from '../types';

export interface ReadyScenario {
  id: string;
  label: string;
  shortTag: string;
  language: AppLanguage;
  prompt: string;
  description: string;
}

export const READY_DEMO_SCENARIOS: ReadyScenario[] = [
  {
    id: 'kyc-call',
    label: 'Fake KYC Call',
    shortTag: 'English',
    language: 'english',
    prompt: 'I got a call saying my KYC expired and I must send 5000 immediately to avoid account block.',
    description: 'Detects urgency, KYC expiry threat, and direct transfer demand.',
  },
  {
    id: 'payee-ramesh',
    label: 'Payee Check: Ramesh',
    shortTag: 'English',
    language: 'english',
    prompt: 'I need to send ₹10,000 to Ramesh Kumar. Is this payment safe?',
    description: 'Checks recipient history, unusual amount, and risk guidance.',
  },
  {
    id: 'complaint-deduct',
    label: 'File Complaint ₹5,000',
    shortTag: 'हिन्दी',
    language: 'hindi',
    prompt: 'मेरे खाते से 5000 रुपये गलत कट गए हैं। शिकायत दर्ज करनी है।',
    description: 'Starts the grievance flow and prepares a confirmation summary.',
  },
  {
    id: 'complaint-status',
    label: 'Track Complaint',
    shortTag: 'English',
    language: 'english',
    prompt: 'What is the status of my complaint?',
    description: 'Looks up existing complaint status from active records.',
  },
  {
    id: 'marathi-msg',
    label: 'Marathi Scam Check',
    shortTag: 'मराठी',
    language: 'marathi',
    prompt: 'तुमचे बँक खाते आजच बंद होणार आहे. कृपया लगेच 5000 पाठवा आणि ओटीपी सांगा.',
    description: 'Demonstrates authentic spoken and written Marathi fraud analysis.',
  },
  {
    id: 'marathi-complaint',
    label: 'Marathi Complaint Flow',
    shortTag: 'मराठी',
    language: 'marathi',
    prompt: 'माझ्या खात्यातून 5000 रुपये चुकीने कट झाले आहेत. तक्रार नोंदवायची आहे.',
    description: 'Files a grievance in strict Marathi with 1930 guidance.',
  },
];

export const SIMULATED_DEMO_SCANS: ScamScanRecord[] = [
  {
    id: 'demo-scan-1',
    ownerId: 'demo',
    channel: 'Phone Call',
    text: 'Sir aapka KYC expire ho gaya hai. Account block ho jayega, turant 5000 bhejo aur OTP batao.',
    timestamp: 'Simulated Demo · Today',
    analysis: {
      score: 94,
      level: 'risky',
      category: 'High',
      headline: 'High-risk KYC impersonation scam',
      reasons: [
        'Urgent KYC expiration threat creating panic',
        'Direct money transfer demand (₹5,000)',
        'Explicit request for one-time password (OTP)',
      ],
      evidencePhrases: ['KYC expire ho gaya', 'Account block ho jayega', 'turant 5000 bhejo', 'OTP batao'],
      matchedPatterns: [
        { id: 'kyc', label: 'KYC expiry pressure', weight: 32, detail: 'Official banks never demand KYC payments over calls.' },
        { id: 'otp', label: 'OTP credential theft', weight: 38, detail: 'Sharing OTP gives immediate unauthorized access.' },
        { id: 'urg', label: 'Account block urgency', weight: 24, detail: 'Time pressure used to stop independent verification.' },
      ],
      recommendation:
        'Paise bilkul mat bhejiye. OTP, UPI PIN ya banking credentials share mat kijiye. Official app support se verify kijiye.',
      source: 'message',
      isSimulated: true,
    },
  },
  {
    id: 'demo-scan-2',
    ownerId: 'demo',
    channel: 'WhatsApp',
    text: 'Congratulations! You won ₹25,000 lottery cashback. Click link and pay ₹500 fee to claim reward.',
    timestamp: 'Simulated Demo · Yesterday',
    analysis: {
      score: 82,
      level: 'risky',
      category: 'High',
      headline: 'Advance-fee lottery trap',
      reasons: [
        'Unsolicited lottery reward promise',
        'Upfront processing fee requested before payout',
        'External phishing link invitation',
      ],
      evidencePhrases: ['lottery cashback', 'Click link', 'pay ₹500 fee'],
      matchedPatterns: [
        { id: 'lot', label: 'Lottery / reward bait', weight: 36, detail: 'Unrequested prizes are a classic advance-fee hook.' },
        { id: 'fee', label: 'Upfront claim fee', weight: 28, detail: 'Genuine cashback never charges claiming fees.' },
        { id: 'lnk', label: 'Unknown external link', weight: 18, detail: 'Links often mimic payment pages to capture PINs.' },
      ],
      recommendation: 'Do not click the link or pay any claim fee. Block and report the sender.',
      source: 'message',
      isSimulated: true,
    },
  },
  {
    id: 'demo-scan-3',
    ownerId: 'demo',
    channel: 'SMS',
    text: 'Your electricity bill of ₹1,420 for meter 4481 is paid. Thank you for using Paytm.',
    timestamp: 'Simulated Demo · 2 days ago',
    analysis: {
      score: 12,
      level: 'safe',
      category: 'Low',
      headline: 'Normal payment confirmation',
      reasons: ['No request for OTP, PIN, or urgent transfer', 'Routine receipt phrasing without threats'],
      evidencePhrases: [],
      recommendation: 'Looks benign. Still confirm important bills inside your official app history.',
      source: 'message',
      isSimulated: true,
    },
  },
];

export const SIMULATED_DEMO_REPORTS: PayeeReport[] = [
  {
    id: 'demo-rpt-1',
    ownerId: 'demo-community',
    upiIdNormalized: 'fastkychelpdesk@ybl',
    recipientName: 'Unknown Merchant (KYC Desk)',
    category: 'KYC / Account Block Scam',
    reason: 'Simulated Demo: Multiple callers pressured users to send ₹5,000 verification amount.',
    isPublicSignal: true,
    createdAt: 'Simulated Demo',
  },
  {
    id: 'demo-rpt-2',
    ownerId: 'demo-community',
    upiIdNormalized: 'instantrefund99@okaxis',
    recipientName: 'Fake Refund Support',
    category: 'QR / Refund Trick',
    reason: 'Simulated Demo: Sent QR collect requests claiming instant order refunds.',
    isPublicSignal: true,
    createdAt: 'Simulated Demo',
  },
];

export const SIMULATED_DEMO_TRANSACTIONS: Transaction[] = [
  {
    id: 'demo-tx-1',
    ownerId: 'demo',
    referenceId: 'DEMO-UTR882104',
    recipient: 'Rahul Sharma',
    upiId: 'rahul.sharma@paytm',
    amount: 1200,
    txDate: '2026-12-18',
    type: 'UPI',
    status: 'Completed',
    riskCategory: 'Low',
    riskScore: 8,
    riskReasons: ['Simulated Demo: Previously paid trusted contact, normal amount.'],
    source: 'manual',
    note: 'Dinner split',
    createdAt: 'Simulated Demo',
  },
  {
    id: 'demo-tx-2',
    ownerId: 'demo',
    referenceId: 'DEMO-UTR882219',
    recipient: 'Priya Verma',
    upiId: 'priya.v@okhdfcbank',
    amount: 2400,
    txDate: '2026-12-17',
    type: 'UPI',
    status: 'Completed',
    riskCategory: 'Low',
    riskScore: 10,
    riskReasons: ['Simulated Demo: Frequent payee with clean history.'],
    source: 'manual',
    note: 'Office groceries',
    createdAt: 'Simulated Demo',
  },
  {
    id: 'demo-tx-3',
    ownerId: 'demo',
    referenceId: 'DEMO-UTR882491',
    recipient: 'Ramesh Kumar',
    upiId: 'ramesh.k22@ibl',
    amount: 10000,
    txDate: '2026-12-18',
    type: 'UPI',
    status: 'Pending',
    riskCategory: 'Medium',
    riskScore: 46,
    riskReasons: ['Simulated Demo: New recipient and amount above typical spend baseline.'],
    source: 'manual',
    note: 'Pending review',
    createdAt: 'Simulated Demo',
  },
  {
    id: 'demo-tx-4',
    ownerId: 'demo',
    referenceId: 'DEMO-UTR882775',
    recipient: 'Unknown Merchant (KYC Desk)',
    upiId: 'fastkychelpdesk@ybl',
    amount: 5000,
    txDate: '2026-12-19',
    type: 'Bank Transfer',
    status: 'Flagged',
    riskCategory: 'High',
    riskScore: 91,
    riskReasons: ['Simulated Demo: Matches reported KYC fraud signal handle.'],
    source: 'manual',
    note: 'Flagged demo attempt',
    createdAt: 'Simulated Demo',
  },
];

export const SIMULATED_DEMO_COMPLAINTS: Complaint[] = [
  {
    id: 'demo-cmp-1',
    ownerId: 'demo',
    referenceCode: 'CMP1023',
    transactionId: 'DEMO-UTR882775',
    category: 'Unauthorized Transaction',
    description: 'Simulated Demo: Caller threatened KYC expiry and requested ₹5,000 transfer.',
    amount: 5000,
    recipient: 'Unknown Merchant (KYC Desk)',
    status: 'Under Review',
    createdAt: 'Simulated Demo · 19 Dec 2026',
    updatedAt: 'Simulated Demo · 19 Dec 2026',
    events: [
      {
        id: 'demo-evt-1',
        status: 'Received',
        timestamp: '19 Dec 2026, 10:12',
        note: 'Simulated demo event: Complaint CMP1023 registered.',
      },
      {
        id: 'demo-evt-2',
        status: 'Under Review',
        timestamp: '19 Dec 2026, 11:40',
        note: 'Simulated demo status: Flagged for review (not a live bank ticket).',
      },
    ],
  },
];
