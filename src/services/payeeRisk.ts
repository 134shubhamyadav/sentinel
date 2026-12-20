import { USER_TYPICAL_SPEND } from '../data/mockPayees';
import type { Payee, RiskAnalysis, RiskPatternMatch, VerificationTier } from '../types';
import { formatINR, getRiskCategoryFromScore } from '../utils/format';

export function findMatchingPayee(payees: Payee[], query: string): Payee | undefined {
  const q = query.trim().toLowerCase();
  if (!q) return undefined;
  return payees.find(
    (p) =>
      p.name.toLowerCase() === q ||
      p.upiId.toLowerCase() === q ||
      p.name.toLowerCase().includes(q) ||
      q.includes(p.name.toLowerCase().split(' ')[0]),
  );
}

export function extractPayeeIntent(text: string): { recipient: string; amount: number } | null {
  const cleaned = text.replace(/,/g, '').trim();

  // Pattern: "Ramesh ko 10000 bhejne hain" / "Rahul Sharma ko ₹500 bhejo"
  const hiMatch = cleaned.match(
    /([a-zA-Z][a-zA-Z\s.]{1,30}?)\s+ko\s+(?:₹|rs\.?|inr)?\s*(\d{2,7})\s*(?:rs\.?|rupaye|rupees|inr)?\s*(?:bhejne|bhejo|bhej|send|pay|transfer|de\s*do)?/i,
  );
  if (hiMatch) {
    const recipient = hiMatch[1]
      .replace(/^(please|mujhe|main|mein|verify|check|yaar|bhai)\s+/i, '')
      .trim()
      .split(/\s+/)
      .map((w) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase())
      .join(' ');
    const amount = Math.round(Number(hiMatch[2]));
    if (recipient && Number.isFinite(amount) && amount > 0) {
      return { recipient, amount };
    }
  }

  // Pattern: "Send 10000 to Ramesh Kumar" / "Verify Ramesh 10000"
  const enMatch = cleaned.match(
    /(?:send|pay|transfer|verify|check)\s+(?:₹|rs\.?|inr)?\s*(\d{2,7})\s*(?:rs\.?|rupaye|rupees|inr)?\s*(?:to|for)\s+([a-zA-Z][a-zA-Z\s.]{1,30})/i,
  );
  if (enMatch) {
    const amount = Math.round(Number(enMatch[1]));
    const recipient = enMatch[2]
      .replace(/\s+(now|please|immediately|abhi|turant)$/i, '')
      .trim()
      .split(/\s+/)
      .map((w) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase())
      .join(' ');
    if (recipient && Number.isFinite(amount) && amount > 0) {
      return { recipient, amount };
    }
  }

  return null;
}

export function analyzePayeeRisk(
  payees: Payee[],
  recipientQuery: string,
  amount: number,
  options?: { isOddHour?: boolean },
): RiskAnalysis & { payee?: Payee } {
  const safeAmount = Math.max(0, Math.round(Number(amount) || 0));
  const payee = findMatchingPayee(payees, recipientQuery);
  const displayName = payee?.name ?? (recipientQuery.trim() || 'Unknown Recipient');

  let score = 0;
  const reasons: string[] = [];
  const matchedPatterns: RiskPatternMatch[] = [];
  let verificationTier: VerificationTier = payee?.verificationTier ?? 'Unverified recipient';

  if (!payee) {
    score += 26;
    reasons.push('Recipient is not in your previous payment contacts (new recipient).');
    matchedPatterns.push({
      id: 'new_recipient',
      label: 'New / unverified recipient',
      weight: 26,
      detail: 'Being new does not automatically mean fraud, but we recommend confirming identity before sending larger sums.',
    });
  } else {
    if (payee.reportedSuspicious) {
      score += 56;
      reasons.push(
        `Reported suspicious by ${payee.reportCount} users in simulated community reports.`,
      );
      matchedPatterns.push({
        id: 'suspicious_reports',
        label: `${payee.reportCount} suspicious activity reports`,
        weight: 56,
        detail: 'Multiple simulated user complaints link this handle to urgent payment requests.',
      });
    }

    if (payee.isNew) {
      score += 22;
      reasons.push('No prior completed transaction history with this recipient.');
      matchedPatterns.push({
        id: 'no_history',
        label: 'No previous payment history',
        weight: 22,
        detail: 'First-time recipient. Being new alone does not confirm a scam, so verify recipient details carefully.',
      });
    }

    if (payee.accountAgeDays < 30) {
      score += 12;
      reasons.push(`Account handle appears newly created (${payee.accountAgeDays} days old in mock data).`);
      matchedPatterns.push({
        id: 'young_account',
        label: 'Recently created handle',
        weight: 12,
        detail: 'Very new UPI handles warrant extra care on high-value transfers.',
      });
    }

    if (payee.verificationTier === 'Verified identity') {
      score = Math.max(0, score - 10);
    } else if (payee.previouslyPaid) {
      score = Math.max(0, score - 6);
    }
  }

  // Amount anomaly scoring
  const baseline = payee?.averagePaidAmount ?? USER_TYPICAL_SPEND;
  if (safeAmount >= baseline * 3 && safeAmount >= 5000) {
    score += 20;
    reasons.push(
      `Amount ${formatINR(safeAmount)} is significantly higher than your usual transfer average (${formatINR(baseline)}).`,
    );
    matchedPatterns.push({
      id: 'unusual_amount',
      label: 'Unusual transaction amount',
      weight: 20,
      detail: `${formatINR(safeAmount)} is ${Math.round(safeAmount / baseline)}x your normal spend baseline.`,
    });
  } else if (safeAmount > baseline * 1.8 && safeAmount >= 3000) {
    score += 12;
    reasons.push(
      `Amount ${formatINR(safeAmount)} is above your usual transfer average (${formatINR(baseline)}).`,
    );
    matchedPatterns.push({
      id: 'above_average',
      label: 'Above average amount',
      weight: 12,
      detail: `Transfer exceeds your typical ${formatINR(baseline)} range.`,
    });
  }

  if (options?.isOddHour && safeAmount >= 2000) {
    score += 8;
    reasons.push('Late-night or odd-hour timing noted for this transfer amount.');
    matchedPatterns.push({
      id: 'odd_hour',
      label: 'Odd-hour transfer timing',
      weight: 8,
      detail: 'Payments initiated during late-night hours merit a quick pause before confirming.',
    });
  }

  const boundedScore = Math.min(100, Math.max(0, Math.round(score)));
  const category = getRiskCategoryFromScore(boundedScore);
  const level = boundedScore >= 30 ? 'risky' : 'safe';

  if (reasons.length === 0) {
    reasons.push(
      payee?.previouslyPaid
        ? `Previously paid ${payee.previousTxCount} times (${verificationTier}).`
        : 'No suspicious community reports recorded for this handle.',
    );
    reasons.push(`Amount ${formatINR(safeAmount)} is within your typical payment range.`);
  }

  const headline =
    category === 'High'
      ? `High-risk warning: ${displayName}`
      : category === 'Medium'
        ? `Review before paying: ${displayName}`
        : `Low-risk recipient: ${displayName}`;

  const recommendation =
    category === 'High'
      ? 'Strongly avoid paying this unverified handle until confirmed through an official independent channel. Extra confirmation is required in this prototype.'
      : category === 'Medium'
        ? 'This recipient is new or the amount is unusual — not proof of fraud, but please confirm the payee’s name and phone number directly before proceeding.'
        : 'Consistent with your previous history. Double-check the UPI ID and amount before confirming any real transfer.';

  return {
    score: boundedScore,
    level,
    category,
    reasons,
    recommendation,
    matchedPatterns,
    headline,
    source: 'payee',
    subject: displayName,
    amount: safeAmount,
    verificationTier,
    requiresExtraConfirmation: category === 'High',
    isSimulated: true,
    payee,
  };
}
