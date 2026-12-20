import type { AppLanguage } from '../../types';

const MARATHI_WORDS = [
  'आहे',
  'नाही',
  'मला',
  'तुम्हाला',
  'तुमचे',
  'तुमच्या',
  'माझ्या',
  'माझे',
  'संशयास्पद',
  'सुरक्षित',
  'मेसेज',
  'तपासून',
  'सांगा',
  'फसवणूक',
  'पैसे',
  'खात्यातून',
  'पाठवा',
  'झाले',
  'तक्रार',
  'कृपया',
  'लगेच',
];

const MARATHI_PATTERN = new RegExp(
  `ळ|(?:^|\\s)(${MARATHI_WORDS.join('|')})(?=$|\\s|[,.!?।])`,
);

export function detectLanguageFromText(text: string, fallback: AppLanguage): AppLanguage {
  const cleaned = text.trim();
  if (!cleaned) return fallback;

  const hasDevanagari = /[\u0900-\u097F]/.test(cleaned);
  if (hasDevanagari) {
    if (MARATHI_PATTERN.test(cleaned)) {
      return 'marathi';
    }
    return 'hindi';
  }

  const lowerTokens = cleaned.toLowerCase().split(/[^a-z]+/).filter(Boolean);
  if (lowerTokens.length >= 4) return 'english';
  return fallback;
}

const ONES_EN = ['', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine'];
const TEENS_EN = [
  'ten',
  'eleven',
  'twelve',
  'thirteen',
  'fourteen',
  'fifteen',
  'sixteen',
  'seventeen',
  'eighteen',
  'nineteen',
];
const TENS_EN = ['', '', 'twenty', 'thirty', 'forty', 'fifty', 'sixty', 'seventy', 'eighty', 'ninety'];

function numberToEnglishWords(n: number): string {
  if (n === 0) return 'zero';
  if (n >= 100000) {
    const lakhs = Math.floor(n / 100000);
    const rest = n % 100000;
    return `${numberToEnglishWords(lakhs)} lakh${rest ? ` ${numberToEnglishWords(rest)}` : ''}`;
  }
  if (n >= 1000) {
    const th = Math.floor(n / 1000);
    const rest = n % 1000;
    return `${numberToEnglishWords(th)} thousand${rest ? ` ${numberToEnglishWords(rest)}` : ''}`;
  }
  if (n >= 100) {
    const h = Math.floor(n / 100);
    const rest = n % 100;
    return `${ONES_EN[h]} hundred${rest ? ` ${numberToEnglishWords(rest)}` : ''}`;
  }
  if (n >= 20) {
    const t = Math.floor(n / 10);
    const r = n % 10;
    return `${TENS_EN[t]}${r ? ` ${ONES_EN[r]}` : ''}`;
  }
  if (n >= 10) return TEENS_EN[n - 10];
  return ONES_EN[n];
}

function formatRupeesSpoken(rawDigits: string, language: AppLanguage): string {
  const num = Number(rawDigits.replace(/,/g, ''));
  if (!Number.isFinite(num) || num <= 0) return rawDigits;

  const rounded = Math.round(num);
  if (language === 'hindi') {
    if (rounded === 5000) return 'पाँच हज़ार रुपये';
    if (rounded === 10000) return 'दस हज़ार रुपये';
    if (rounded === 2000) return 'दो हज़ार रुपये';
    if (rounded === 1000) return 'एक हज़ार रुपये';
    if (rounded === 500) return 'पाँच सौ रुपये';
    if (rounded >= 1000 && rounded % 1000 === 0) return `${rounded / 1000} हज़ार रुपये`;
    return `${rounded} रुपये`;
  }
  if (language === 'marathi') {
    if (rounded === 5000) return 'पाच हजार रुपये';
    if (rounded === 10000) return 'दहा हजार रुपये';
    if (rounded === 2000) return 'दोन हजार रुपये';
    if (rounded === 1000) return 'एक हजार रुपये';
    if (rounded === 500) return 'पाचशे रुपये';
    if (rounded >= 1000 && rounded % 1000 === 0) return `${rounded / 1000} हजार रुपये`;
    return `${rounded} रुपये`;
  }
  return `${numberToEnglishWords(rounded)} rupees`;
}

export function prepareTextForSpeech(text: string, language: AppLanguage): string {
  let clean = text
    .replace(/[*_`~#>]/g, ' ')
    .replace(/[•·→←✓✔✕⚠🔒🛡📞]/g, ' ')
    .replace(/\|/g, ' ')
    .replace(
      /https?:\/\/\S+/g,
      language === 'marathi' ? 'एक लिंक' : language === 'hindi' ? 'एक लिंक' : 'a link',
    );

  clean = clean.replace(/(?:₹|Rs\.?|INR)\s*([\d,]+(?:\.\d{1,2})?)/gi, (_m, digits: string) =>
    formatRupeesSpoken(digits, language),
  );

  clean = clean.replace(/\bCMP(\d{2})(\d{2,4})\b/gi, 'complaint C M P $1 $2');
  clean = clean.replace(/\b(UTR|TXN)([-_A-Z0-9]{4,14})\b/gi, (_m, prefix: string, rest: string) =>
    `${prefix.split('').join(' ')} ${rest.replace(/[-_]/g, ' ')}`,
  );

  if (language === 'marathi') {
    clean = clean
      .replace(/\bUPI\b/g, 'यूपीआय')
      .replace(/\bOTP\b/g, 'ओटीपी')
      .replace(/\bKYC\b/g, 'केवायसी')
      .replace(/\bCVV\b/g, 'सीव्हीव्ही')
      .replace(/\bPIN\b/g, 'पिन')
      .replace(/\bQR\b/g, 'क्यूआर')
      .replace(/\bINR\b/g, 'रुपये')
      .replace(/\b1930\b/g, 'एक नऊ तीन शून्य');
  } else if (language === 'hindi') {
    clean = clean
      .replace(/\bUPI\b/g, 'यूपीआई')
      .replace(/\bOTP\b/g, 'ओटीपी')
      .replace(/\bKYC\b/g, 'केवाईसी')
      .replace(/\bCVV\b/g, 'सीवीवी')
      .replace(/\bPIN\b/g, 'पिन')
      .replace(/\bQR\b/g, 'क्यूआर')
      .replace(/\bINR\b/g, 'रुपये')
      .replace(/\b1930\b/g, 'एक नौ तीन शून्य');
  } else {
    clean = clean
      .replace(/\bUPI\b/g, 'U P I')
      .replace(/\bOTP\b/g, 'O T P')
      .replace(/\bKYC\b/g, 'K Y C')
      .replace(/\bCVV\b/g, 'C V V')
      .replace(/\bPIN\b/g, 'pin')
      .replace(/\bQR\b/g, 'Q R')
      .replace(/\bINR\b/g, 'rupees')
      .replace(/\b1930\b/g, 'one nine three zero');
  }

  return clean.replace(/\s{2,}/g, ' ').trim();
}
