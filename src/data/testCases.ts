import type { DemoScenario, ScamScanRecord } from '../types';

export const JUDGE_DEMO_SCENARIOS: DemoScenario[] = [
  {
    id: 'scenario-kyc',
    number: '01',
    title: 'Fake KYC Scam',
    subtitle: 'High-risk scam call warning',
    prompt: 'Mujhe call aaya hai ki KYC expire ho gaya aur 5000 bhejne hain.',
    expectedOutcome: 'High-risk warning with score, suspicious indicators, and Hinglish recommendation.',
  },
  {
    id: 'scenario-payee',
    number: '02',
    title: 'Payee Verification',
    subtitle: 'New recipient & unusual amount',
    prompt: 'Ramesh ko 10000 bhejne hain.',
    expectedOutcome: 'Medium-risk warning explaining new recipient and unusual ₹10,000 amount.',
  },
  {
    id: 'scenario-complaint',
    number: '03',
    title: 'Complaint Registration',
    subtitle: 'Natural grievance filing flow',
    prompt: 'Mere account se 5000 galat deduct ho gaye.',
    expectedOutcome: 'Creates structured complaint draft, confirms details, and registers in tracker.',
  },
  {
    id: 'scenario-status',
    number: '04',
    title: 'Complaint Status',
    subtitle: 'Live grievance lookup',
    prompt: 'Meri complaint ka status kya hai?',
    expectedOutcome: 'Displays active complaint status (CMP1023) directly inside the conversation.',
  },
];

export const SCAM_SAMPLE_MESSAGES = [
  {
    label: 'Fake KYC Call (Hinglish)',
    channel: 'Phone Call' as const,
    text: 'Mujhe ek call aaya tha. Woh bol rahe the ki mera KYC expire ho gaya hai aur account block ho jayega. 5000 rupaye bhejne bol rahe hain.',
  },
  {
    label: 'OTP & Account Block (Hindi)',
    channel: 'SMS' as const,
    text: 'आपका बैंक खाता बंद हो जाएगा। कृपया तुरंत केवाईसी अपडेट करें और अपना ओटीपी बताइए।',
  },
  {
    label: 'AnyDesk Refund Scam',
    channel: 'WhatsApp' as const,
    text: 'Sir aapka refund approve ho gaya hai. Turant AnyDesk download karo aur screen share karke UPI PIN daalo.',
  },
  {
    label: 'Lottery Reward Link',
    channel: 'WhatsApp' as const,
    text: 'Congratulations! Aapki ₹25,000 ki lottery lag gayi hai. Reward claim karo is link par click karke aur ₹500 processing fee bhejo.',
  },
  {
    label: 'Safe Family Message',
    channel: 'WhatsApp' as const,
    text: 'Hi Shubham, dinner tonight at 8 PM? Let me know when you leave office.',
  },
];

export const INITIAL_SCAM_SCANS: ScamScanRecord[] = [
  {
    id: 'SCAN-301',
    channel: 'Phone Call',
    text: 'Call claimed Paytm KYC expire ho gaya and account block kar denge if ₹5,000 not sent immediately.',
    timestamp: '19 Dec 2026, 09:42',
    analysis: {
      score: 94,
      level: 'risky',
      category: 'High',
      source: 'message',
      headline: 'High-risk scam indicators detected',
      reasons: [
        'Urgent KYC expiration threat',
        'Account blocking pressure tactic',
        'Request for direct money transfer',
      ],
      recommendation:
        'Paise bilkul mat bhejiye. OTP, UPI PIN ya banking credentials share mat kijiye. Official Paytm support channel se independently verify kijiye.',
      isSimulated: true,
    },
  },
  {
    id: 'SCAN-302',
    channel: 'SMS',
    text: 'Urgent electricity bill pending. Click unknown payment link or power disconnected tonight.',
    timestamp: '17 Dec 2026, 19:18',
    analysis: {
      score: 72,
      level: 'risky',
      category: 'High',
      source: 'message',
      headline: 'High-risk scam indicators detected',
      reasons: [
        'Urgent service disconnection threat',
        'Unknown payment link included',
        'Pressure to act immediately',
      ],
      recommendation:
        'Do not click links in unsolicited SMS messages. Check your official electricity board account directly inside the Bill Pay section.',
      isSimulated: true,
    },
  },
  {
    id: 'SCAN-303',
    channel: 'WhatsApp',
    text: 'Claim your ₹15,000 cashback lottery reward today. Pay ₹499 registration fee to verify UPI.',
    timestamp: '15 Dec 2026, 13:05',
    analysis: {
      score: 81,
      level: 'risky',
      category: 'High',
      source: 'message',
      headline: 'High-risk scam indicators detected',
      reasons: [
        'Lottery / reward claim lure',
        'Advance fee demanded to receive money',
      ],
      recommendation:
        'You never need to pay a fee or enter your UPI PIN to receive cashback or refunds. Ignore and block the sender.',
      isSimulated: true,
    },
  },
];
