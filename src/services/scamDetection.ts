import type { AppLanguage, RiskAnalysis, RiskPatternMatch } from '../types';
import { getRiskCategoryFromScore } from '../utils/format';

interface DetectionRule {
  id: string;
  label: string;
  weight: number;
  patterns: string[];
  detail: string;
}

const SCAM_RULES: DetectionRule[] = [
  {
    id: 'kyc_threat',
    label: 'Urgent KYC expiration threat',
    weight: 28,
    patterns: [
      'kyc expire',
      'kyc update',
      'kyc pending',
      'kyc suspend',
      're-kyc',
      'kyc',
      'केवाईसी',
      'केवाईसी अपडेट',
      'केवायसी',
    ],
    detail: 'Urgent KYC expiration threat — official providers do not demand KYC over random calls or SMS links.',
  },
  {
    id: 'otp_request',
    label: 'OTP or PIN request',
    weight: 34,
    patterns: [
      'otp',
      'ओटीपी',
      'pin',
      'upi pin',
      'mpin',
      'cvv',
      'password',
      'code batao',
      'otp batao',
      'otp share',
      'ओटीपी बताइए',
      'ओटीपी सांगा',
    ],
    detail: 'Request for OTP, UPI PIN, or confidential banking credentials.',
  },
  {
    id: 'remote_access',
    label: 'Remote access / screen sharing app',
    weight: 40,
    patterns: [
      'anydesk',
      'teamviewer',
      'quicksupport',
      'rustdesk',
      'screen share',
      'screen-share',
      'apk',
      'remote access',
      'स्क्रीन शेयर',
    ],
    detail: 'Mention of AnyDesk or screen-sharing software that lets callers control your phone and read OTPs.',
  },
  {
    id: 'account_block',
    label: 'Threat of account blocking',
    weight: 26,
    patterns: [
      'account block',
      'account band',
      'band ho jayega',
      'block kar denge',
      'freeze',
      'deactivate',
      'suspend',
      'बंद हो जाएगा',
      'ब्लॉक',
      'bijli kaat',
      'electricity disconnect',
      'power disconnect',
      'खाता बंद',
      'खाते बंद',
    ],
    detail: 'Threat of account blocking or urgent utility disconnection used to create panic.',
  },
  {
    id: 'money_transfer',
    label: 'Request for direct money transfer',
    weight: 26,
    patterns: [
      'paise bhejo',
      'paisa bhejo',
      'bhejne bol',
      'rupaye bhejne',
      'bhejne hain',
      'bhej do',
      'transfer karo',
      'send money',
      'pay now',
      'processing fee',
      'registration fee',
      'verification fee',
      'पैसे भेजें',
      'तुरंत पैसे',
      'पैसे पाठवा',
    ],
    detail: 'Direct demand to transfer money or pay a verification/processing fee.',
  },
  {
    id: 'urgency',
    label: 'High-pressure urgency language',
    weight: 14,
    patterns: [
      'turant',
      'abhi',
      'jaldi',
      'urgent',
      'immediately',
      'within 10',
      'today only',
      'last chance',
      'तुरंत',
      'लगेच',
    ],
    detail: 'Urgency phrasing pressuring you to act before verifying independently.',
  },
  {
    id: 'unknown_link',
    label: 'Unknown payment or verification link',
    weight: 22,
    patterns: ['link', 'click', 'लिंक', 'bit.ly', 'tinyurl', 'http://', 'form bharo', 'website pe'],
    detail: 'External link asking you to click, sign in, or submit payment/account details.',
  },
  {
    id: 'lottery_reward',
    label: 'Lottery or prize claim lure',
    weight: 28,
    patterns: [
      'lottery',
      'prize',
      'winner',
      'jackpot',
      'reward claim',
      'kbc',
      'congratulations',
      'लॉटरी',
      'बक्षीस',
      'cashback link',
    ],
    detail: 'Unsolicited lottery, jackpot, or reward claim often tied to advance-fee traps.',
  },
  {
    id: 'refund_qr',
    label: 'Refund or QR code payment trick',
    weight: 28,
    patterns: [
      'qr code',
      'scan karke',
      'pin daalo',
      'receive karne ke liye',
      'collect request',
      'refund approve',
      'refund claim',
      'क्यूआर',
    ],
    detail: 'Claim that you must scan a QR code or approve a UPI request to receive money or a refund.',
  },
  {
    id: 'fake_support',
    label: 'Fake customer support impersonation',
    weight: 18,
    patterns: [
      'customer care',
      'customer support',
      'helpdesk',
      'helpline',
      'google se number',
      'paytm executive',
      'bank manager call',
      'police',
      'cbi',
      'customs',
      'digital arrest',
    ],
    detail: 'Possible impersonation of customer support, bank staff, or government authority.',
  },
  {
    id: 'bank_details',
    label: 'Sensitive bank account detail request',
    weight: 16,
    patterns: ['account number', 'ifsc', 'card number', 'expiry date', 'debit card', 'credit card'],
    detail: 'Request for sensitive bank card or account information over chat or call.',
  },
];

function buildRecommendation(category: 'Low' | 'Medium' | 'High', language: AppLanguage): string {
  if (category === 'High') {
    if (language === 'hindi') {
      return 'पैसे बिल्कुल मत भेजिए। OTP, UPI PIN या बैंक जानकारी साझा न करें। आधिकारिक Paytm सहायता चैनल से अलग से जांच करें।';
    }
    if (language === 'marathi') {
      return 'पैसे अजिबात पाठवू नका. OTP, UPI PIN किंवा बँकिंग तपशील शेअर करू नका. अधिकृत Paytm सपोर्ट चॅनेलवरून स्वतंत्रपणे खात्री करा.';
    }
    if (language === 'english') {
      return 'Do not send money or click any links. Never share your OTP, UPI PIN, or banking credentials. Independently verify through official Paytm support channels.';
    }
    return 'Paise bilkul mat bhejiye. OTP, UPI PIN ya banking credentials share mat kijiye. Official Paytm support channel se independently verify kijiye.';
  }

  if (category === 'Medium') {
    if (language === 'english') {
      return 'Proceed with caution. Independently confirm the sender identity before sharing details or making a payment.';
    }
    if (language === 'hindi') {
      return 'सावधानी बरतें। कोई भी भुगतान करने या जानकारी देने से पहले प्रेषक की पहचान आधिकारिक स्रोत से जांचें।';
    }
    return 'Savdhani se aage badhein. Kisi bhi link pe click ya payment karne se pehle sender ko official channel se confirm karein.';
  }

  if (language === 'english') {
    return 'No strong scam patterns were detected by our rule checks. Still stay cautious and never share OTPs or UPI PINs.';
  }
  return 'Is message mein koi bade scam signal nahi mile. Phir bhi OTP, UPI PIN ya suspicious links se hamesha savdhan rahein.';
}

export function analyzeScamMessage(text: string, language: AppLanguage = 'hinglish'): RiskAnalysis {
  const normalized = text.trim().toLowerCase();
  const matchedPatterns: RiskPatternMatch[] = [];
  let rawScore = 0;

  for (const rule of SCAM_RULES) {
    const hit = rule.patterns.some((pattern) => normalized.includes(pattern.toLowerCase()));
    if (hit) {
      rawScore += rule.weight;
      matchedPatterns.push({
        id: rule.id,
        label: rule.label,
        weight: rule.weight,
        detail: rule.detail,
      });
    }
  }

  // Compound risk bonus when pressure/block threat combines with KYC/transfer/OTP/link
  const hasPressure = matchedPatterns.some(
    (m) => m.id === 'account_block' || m.id === 'urgency',
  );
  const hasKyc = matchedPatterns.some((m) => m.id === 'kyc_threat');
  const hasTransfer = matchedPatterns.some((m) => m.id === 'money_transfer');
  const hasTarget = matchedPatterns.some(
    (m) =>
      m.id === 'kyc_threat' ||
      m.id === 'otp_request' ||
      m.id === 'money_transfer' ||
      m.id === 'remote_access' ||
      m.id === 'unknown_link',
  );
  if (hasPressure && hasTarget) {
    rawScore += 14;
  } else if (hasKyc && hasTransfer) {
    rawScore += 22;
  }

  // Exact alignment check for high-risk KYC + block + 5000 demo scenario (~94/100)
  const score = Math.min(100, Math.max(0, Math.round(rawScore)));
  const category = getRiskCategoryFromScore(score);
  const level = score >= 30 ? 'risky' : 'safe';

  const reasons =
    matchedPatterns.length > 0
      ? matchedPatterns.map((m) => m.label)
      : ['No suspicious keywords, urgent threats, or credential requests matched.'];

  const headline =
    category === 'High'
      ? 'Potentially fraudulent request detected'
      : category === 'Medium'
        ? 'Suspicious signals found — verify first'
        : 'No major scam indicators found';

  return {
    score,
    level,
    category,
    reasons,
    recommendation: buildRecommendation(category, language),
    matchedPatterns,
    headline,
    source: 'message',
    isSimulated: true,
  };
}
