import type { AppLanguage, RiskCategory, SpeechLocale } from '../types';

export function formatINR(amount: number): string {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(amount);
}

export function getRiskCategoryFromScore(score: number): RiskCategory {
  if (score >= 60) return 'High';
  if (score >= 30) return 'Medium';
  return 'Low';
}

export function getCurrentTimestamp(): string {
  const now = new Date();
  const dd = String(now.getDate()).padStart(2, '0');
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const mon = months[now.getMonth()];
  const yyyy = now.getFullYear();
  const hh = String(now.getHours()).padStart(2, '0');
  const mm = String(now.getMinutes()).padStart(2, '0');
  return `${dd} ${mon} ${yyyy}, ${hh}:${mm}`;
}

export function getShortClock(): string {
  const now = new Date();
  return `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
}

export function getSpeechLocaleForLanguage(language: AppLanguage): SpeechLocale {
  if (language === 'english') return 'en-IN';
  if (language === 'marathi') return 'mr-IN';
  return 'hi-IN';
}

export function normalizeAppLanguage(raw: unknown): AppLanguage {
  if (raw === 'marathi' || raw === 'hindi' || raw === 'english') {
    return raw;
  }
  return 'english';
}

export function getLanguageLabel(language: AppLanguage): string {
  switch (language) {
    case 'hindi':
      return 'हिन्दी';
    case 'marathi':
      return 'मराठी';
    case 'english':
    default:
      return 'English';
  }
}

export function extractAmount(text: string): number | null {
  const cleaned = text.replace(/,/g, '');
  const patterns = [
    /(?:₹|rs\.?|inr)\s*(\d{2,7}(?:\.\d{1,2})?)/i,
    /(\d{2,7}(?:\.\d{1,2})?)\s*(?:rs\.?|rupaye|rupees|रुपये|रुपए|₹|inr)/i,
    /(?:amount|amt|transfer|deduct|bhejo|bhejne|send|pay)\s+(?:of\s+)?(\d{2,7})/i,
  ];
  for (const regex of patterns) {
    const match = cleaned.match(regex);
    if (match?.[1]) {
      const value = Math.round(Number(match[1]));
      if (Number.isFinite(value) && value > 0) return value;
    }
  }
  // Fallback: standalone 3–6 digit number likely representing an amount (avoiding years like 2026)
  const fallback = cleaned.match(/\b(\d{3,6})\b/);
  if (fallback?.[1]) {
    const value = Number(fallback[1]);
    if (value !== 1930 && value !== 2025 && value !== 2026 && value >= 100) {
      return value;
    }
  }
  return null;
}

export function extractTransactionId(text: string): string | null {
  const match = text.match(/\b((?:TXN|UPI|UTR|PAY|REF)[-_A-Z0-9]{4,16})\b/i);
  return match?.[1] ? match[1].toUpperCase() : null;
}

export function extractComplaintId(text: string): string | null {
  const match = text.match(/\b(CMP\d{3,6})\b/i);
  return match?.[1] ? match[1].toUpperCase() : null;
}

export function getEstimatedResolutionWindow(): string {
  return '3–5 working days (typical bank dispute window)';
}
