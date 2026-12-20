/**
 * Server-side validated Sentinel financial & navigation intent engine.
 *
 * Strictly grounded rules:
 * - Never invents account balances or unverified bank ledger records.
 * - Computes summaries strictly from the authenticated caller's live transaction array.
 * - Enforces allowlisted routes for voice navigation.
 * - Supports English, Hindi, Marathi, and code-mixed Hinglish utterances seamlessly.
 */

export type VoiceRoute =
  | '/'
  | '/assistant'
  | '/scam-detection'
  | '/payee-verification'
  | '/complaints'
  | '/transactions'
  | '/education'
  | '/settings';

export type SentinelToolIntent =
  | 'balance_query'
  | 'today_transactions'
  | 'recent_transactions'
  | 'suspicious_transactions'
  | 'monthly_spending'
  | 'navigate';

export interface TxRecordInput {
  referenceId?: string;
  recipient?: string;
  upiId?: string;
  amount?: number;
  txDate?: string;
  status?: string;
  riskCategory?: string;
}

export interface IntentExecutionResult {
  handled: boolean;
  intent: 'general' | 'scam' | 'payee' | 'complaint_status';
  toolIntent?: SentinelToolIntent;
  navigationRoute?: VoiceRoute;
  navigationLabel?: string;
  tone: 'protective' | 'empathetic' | 'reassuring' | 'friendly';
  reply: string;
  spokenText: string;
  hasRisk?: boolean;
  riskScore?: number;
  riskCategory?: 'Low' | 'Medium' | 'High';
  riskHeadline?: string;
  riskReasons?: string[];
  riskRecommendation?: string;
  dataSummary?: Record<string, unknown>;
}

const ROUTE_LABELS: Record<VoiceRoute, { english: string; hindi: string; marathi: string }> = {
  '/': { english: 'Overview', hindi: 'ओवरव्यू', marathi: 'ओव्हरव्ह्यू' },
  '/assistant': { english: 'Sentinel Assistant', hindi: 'सेंटिनल सहायक', marathi: 'सेंटिनल सहाय्यक' },
  '/scam-detection': { english: 'Scam Detection', hindi: 'स्कैम जांच', marathi: 'फसवणूक तपासणी' },
  '/payee-verification': { english: 'Payee Verification', hindi: 'प्राप्तकर्ता जांच', marathi: 'प्राप्तकर्ता पडताळणी' },
  '/complaints': { english: 'Complaints & Tracking', hindi: 'शिकायत ट्रैकर', marathi: 'तक्रार ट्रॅकर' },
  '/transactions': { english: 'Transaction History', hindi: 'लेनदेन इतिहास', marathi: 'व्यवहार इतिहास' },
  '/education': { english: 'Security Education', hindi: 'सुरक्षा शिक्षा', marathi: 'सुरक्षा माहिती' },
  '/settings': { english: 'Settings & Profile', hindi: 'सेटिंग्स', marathi: 'सेटिंग्ज' },
};

function formatINRSimple(amount: number): string {
  return `₹${Math.round(amount).toLocaleString('en-IN')}`;
}

function getLang(raw: string): 'english' | 'hindi' | 'marathi' {
  if (raw === 'marathi' || raw === 'hindi' || raw === 'english') return raw;
  return 'english';
}

function matchNavigationRoute(text: string): VoiceRoute | null {
  const wantsOpen =
    /\b(open|go to|navigate|take me|show page|kholo|khol|dikhao|chalo|ughada|उघडा|दाखवा|खोलो|दिखाओ|जा)\b/i.test(
      text,
    );
  if (!wantsOpen) return null;

  if (/(transaction history|transactions page|लेनदेन इतिहास|व्यवहार इतिहास|transaction.*khol|history.*open)/i.test(text)) {
    return '/transactions';
  }
  if (/(scam detection|scam scanner|स्कैम जांच|फसवणूक तपासणी|scam.*khol|scanner.*open)/i.test(text)) {
    return '/scam-detection';
  }
  if (/(payee verification|check payee|प्राप्तकर्ता|payee.*khol|verify payee)/i.test(text)) {
    return '/payee-verification';
  }
  if (/(complaint.*tracker|complaints page|शिकायत.*खोलो|तक्रार.*उघडा|complaints.*open)/i.test(text)) {
    return '/complaints';
  }
  if (/(education|learn safety|सुरक्षा शिक्षा|सुरक्षा माहिती|tips.*open)/i.test(text)) {
    return '/education';
  }
  if (/(settings|profile|सेटिंग्स|सेटिंग्ज|language.*change)/i.test(text)) {
    return '/settings';
  }
  if (/(overview|dashboard|home screen|मुख्य पान|डैशबोर्ड)/i.test(text)) {
    return '/';
  }
  return null;
}

export function tryExecuteSentinelVoiceIntent(params: {
  message: string;
  language: string;
  userTransactions: TxRecordInput[];
}): IntentExecutionResult | null {
  const text = params.message.trim();
  if (!text) return null;
  const lang = getLang(params.language);

  const safeTxs = Array.isArray(params.userTransactions)
    ? params.userTransactions.filter((t) => t && typeof t === 'object')
    : [];

  // 1. Account balance query — NEVER fabricate bank ledger data
  if (
    /(account balance|bank balance|balance kitna|kitna balance|balance batao|बैलेंस कितना|खाते का बैलेंस|शिल्लक किती|बॅलन्स किती|balance\?)/i.test(
      text,
    )
  ) {
    const monitoredTotal = safeTxs.reduce((acc, t) => acc + Math.max(0, Number(t.amount) || 0), 0);
    const count = safeTxs.length;
    const reply =
      lang === 'marathi'
        ? count > 0
          ? `पेटीएम सेंटिनल थेट बँक बॅलन्स वाचत नाही, त्यामुळे मी खोटा आकडा सांगणार नाही. मात्र तुमच्या नोंदवलेल्या ${count} व्यवहारांची एकूण रक्कम ${formatINRSimple(monitoredTotal)} आहे.`
          : 'पेटीएम सेंटिनल थेट बँक बॅलन्स वाचत नाही, त्यामुळे मी खोटा आकडा सांगणार नाही. खऱ्या शिल्लकीसाठी तुमचे अधिकृत बँक किंवा पेटीएम अ‍ॅप तपासा.'
        : lang === 'hindi'
          ? count > 0
            ? `पेटीएम सेंटिनल सीधे बैंक बैलेंस से नहीं जुड़ता, इसलिए मैं कोई अनुमानित राशि नहीं बता सकती। हालांकि आपके दर्ज ${count} लेनदेनों का कुल मूल्य ${formatINRSimple(monitoredTotal)} है।`
            : 'पेटीएम सेंटिनल सीधे बैंक बैलेंस से नहीं जुड़ता, इसलिए मैं कोई अनुमानित बैलेंस नहीं बता सकती। कृपया अपना आधिकारिक बैंक या पेटीएम ऐप देखें।'
          : count > 0
            ? `Paytm Sentinel does not connect directly to your private bank ledger, so I will never guess your live balance. Across your ${count} tracked transaction(s), the logged total is ${formatINRSimple(monitoredTotal)}.`
            : 'Paytm Sentinel does not connect directly to your private bank ledger, so I will never invent a live balance. Please check your official bank or Paytm app for real-time balance.';

    return {
      handled: true,
      intent: 'general',
      toolIntent: 'balance_query',
      tone: 'reassuring',
      reply,
      spokenText: reply,
      dataSummary: { bankLedgerConnected: false, monitoredTransactions: count, monitoredTotal },
    };
  }

  // 2. Suspicious / flagged transactions query
  if (
    /(suspicious transaction|flagged transaction|risky transaction|suspicious.*dikhao|suspicious.*batao|संदिग्ध लेनदेन|संशयास्पद व्यवहार|धोखाधड़ी.*लेनदेन)/i.test(
      text,
    )
  ) {
    const flagged = safeTxs.filter(
      (t) =>
        String(t.status || '').toLowerCase() === 'flagged' ||
        String(t.riskCategory || '').toLowerCase() === 'high' ||
        String(t.riskCategory || '').toLowerCase() === 'medium',
    );
    const totalFlagged = flagged.reduce((sum, t) => sum + Math.max(0, Number(t.amount) || 0), 0);
    const topNames = flagged
      .slice(0, 3)
      .map((t) => `${String(t.recipient || 'Unknown')} (${formatINRSimple(Number(t.amount) || 0)})`)
      .join(', ');

    const reply =
      flagged.length === 0
        ? lang === 'marathi'
          ? 'सध्या तुमच्या नोंदींमध्ये कोणताही संशयास्पद किंवा फ्लॅग केलेला व्यवहार नाही.'
          : lang === 'hindi'
            ? 'अभी आपके दर्ज रिकॉर्ड में कोई भी संदिग्ध या फ्लैग किया गया लेनदेन नहीं है।'
            : 'There are currently no suspicious or flagged transactions in your tracked records.'
        : lang === 'marathi'
          ? `तुमच्या खात्यात ${flagged.length} संशयास्पद व्यवहार आढळले आहेत, एकूण ${formatINRSimple(totalFlagged)}. यामध्ये ${topNames} यांचा समावेश आहे. मी व्यवहार इतिहास उघडू शकते.`
          : lang === 'hindi'
            ? `आपके रिकॉर्ड में ${flagged.length} संदिग्ध लेनदेन मिले हैं, कुल ${formatINRSimple(totalFlagged)}। इनमें ${topNames} शामिल हैं।`
            : `I found ${flagged.length} suspicious or flagged transaction(s) totaling ${formatINRSimple(totalFlagged)}: ${topNames}. Opening Transaction History lets you inspect full risk reasons.`;

    return {
      handled: true,
      intent: 'scam',
      toolIntent: 'suspicious_transactions',
      navigationRoute: '/transactions',
      navigationLabel: ROUTE_LABELS['/transactions'][lang],
      tone: flagged.length > 0 ? 'protective' : 'reassuring',
      reply,
      spokenText: reply,
      hasRisk: flagged.length > 0,
      riskScore: flagged.length > 0 ? 74 : 8,
      riskCategory: flagged.length > 0 ? 'High' : 'Low',
      riskHeadline:
        flagged.length > 0
          ? `${flagged.length} flagged transaction(s) need attention`
          : 'No flagged transactions found',
      riskReasons:
        flagged.length > 0
          ? flagged.slice(0, 4).map(
              (t) => `${String(t.recipient || 'Payee')} · ${formatINRSimple(Number(t.amount) || 0)} · ${String(t.riskCategory || t.status || 'Flagged')}`,
            )
          : ['No high- or medium-risk transactions exist in your active history.'],
      riskRecommendation:
        flagged.length > 0
          ? 'Review each flagged payment carefully. If any debit was unauthorized, call 1930 and file a complaint immediately.'
          : 'Continue checking new payees before entering your UPI PIN.',
      dataSummary: { flaggedCount: flagged.length, totalFlagged },
    };
  }

  // 3. Today's transaction count
  if (
    /(aaj kitne transaction|today.?s? transaction|transactions today|aaj ke transaction|आज कितने लेनदेन|आज किती व्यवहार)/i.test(
      text,
    )
  ) {
    const today = new Date().toISOString().slice(0, 10);
    const todayTxs = safeTxs.filter((t) => String(t.txDate || '').startsWith(today));
    const sum = todayTxs.reduce((acc, t) => acc + Math.max(0, Number(t.amount) || 0), 0);

    const reply =
      lang === 'marathi'
        ? todayTxs.length > 0
          ? `आज (${today}) तुमच्याकडे ${todayTxs.length} नोंदवलेले व्यवहार आहेत, एकूण ${formatINRSimple(sum)}.`
          : `आज (${today}) कोणतेही व्यवहार नोंदवलेले नाहीत.`
        : lang === 'hindi'
          ? todayTxs.length > 0
            ? `आज (${today}) आपके ${todayTxs.length} दर्ज लेनदेन हैं, कुल राशि ${formatINRSimple(sum)}।`
            : `आज (${today}) कोई लेनदेन दर्ज नहीं हुआ है।`
          : todayTxs.length > 0
            ? `You have ${todayTxs.length} recorded transaction(s) today totaling ${formatINRSimple(sum)}.`
            : 'There are no recorded transactions for today in your tracked history.';

    return {
      handled: true,
      intent: 'general',
      toolIntent: 'today_transactions',
      tone: 'friendly',
      reply,
      spokenText: reply,
      dataSummary: { date: today, count: todayTxs.length, total: sum },
    };
  }

  // 4. Last month spending summary
  if (
    /(last month.*spend|last month.*summary|pichle mahine|पिछले महीने|मागील महिन्याचा|spending summary)/i.test(
      text,
    )
  ) {
    const now = new Date();
    const prevDate = new Date(now.getFullYear(), now.getMonth() - 1, 1);
    const prevPrefix = `${prevDate.getFullYear()}-${String(prevDate.getMonth() + 1).padStart(2, '0')}`;
    const lastMonthTxs = safeTxs.filter((t) => String(t.txDate || '').startsWith(prevPrefix));
    const lastMonthTotal = lastMonthTxs.reduce((acc, t) => acc + Math.max(0, Number(t.amount) || 0), 0);

    const fallbackAllTotal = safeTxs.reduce((acc, t) => acc + Math.max(0, Number(t.amount) || 0), 0);
    const reply =
      lastMonthTxs.length > 0
        ? lang === 'marathi'
          ? `मागील महिन्यात (${prevPrefix}) तुमचे ${lastMonthTxs.length} व्यवहार नोंदवले गेले, एकूण खर्च ${formatINRSimple(lastMonthTotal)}.`
          : lang === 'hindi'
            ? `पिछले महीने (${prevPrefix}) आपके ${lastMonthTxs.length} लेनदेन दर्ज हुए, कुल खर्च ${formatINRSimple(lastMonthTotal)} रहा।`
            : `Last month (${prevPrefix}) you logged ${lastMonthTxs.length} transaction(s) totaling ${formatINRSimple(lastMonthTotal)}.`
        : lang === 'marathi'
          ? `मागील महिन्यासाठी (${prevPrefix}) कोणतेही व्यवहार नोंदवलेले नाहीत. तुमच्या संपूर्ण इतिहासात एकूण ${safeTxs.length} व्यवहार (${formatINRSimple(fallbackAllTotal)}) आहेत.`
          : lang === 'hindi'
            ? `पिछले महीने (${prevPrefix}) का कोई लेनदेन दर्ज नहीं है। आपके कुल इतिहास में ${safeTxs.length} लेनदेन (${formatINRSimple(fallbackAllTotal)}) हैं।`
            : `No transactions were recorded for last month (${prevPrefix}). Across all tracked history, you have ${safeTxs.length} transaction(s) totaling ${formatINRSimple(fallbackAllTotal)}.`;

    return {
      handled: true,
      intent: 'general',
      toolIntent: 'monthly_spending',
      tone: 'friendly',
      reply,
      spokenText: reply,
      dataSummary: { month: prevPrefix, count: lastMonthTxs.length, total: lastMonthTotal },
    };
  }

  // 5. Recent transactions list
  if (
    /(recent transaction|latest transaction|pichle transaction|recent.*dikhao|हालिया लेनदेन|अलीकडील व्यवहार)/i.test(
      text,
    )
  ) {
    const recent = safeTxs.slice(0, 3);
    const summaryText = recent
      .map((t) => `${String(t.recipient || 'Payee')} ${formatINRSimple(Number(t.amount) || 0)}`)
      .join(', ');

    const reply =
      recent.length === 0
        ? lang === 'marathi'
          ? 'सध्या तुमच्या खात्यात कोणतेही व्यवहार नोंदवलेले नाहीत. तुम्ही व्यवहार इतिहास पानावर CSV आयात किंवा मॅन्युअल नोंद करू शकता.'
          : lang === 'hindi'
            ? 'अभी कोई लेनदेन दर्ज नहीं है। आप लेनदेन इतिहास पृष्ठ पर मैन्युअल या CSV से लेनदेन जोड़ सकते हैं।'
            : 'No transactions are logged yet. You can add them manually or import a CSV inside Transaction History.'
        : lang === 'marathi'
          ? `तुमचे अलीकडील ${recent.length} व्यवहार: ${summaryText}.`
          : lang === 'hindi'
            ? `आपके हालिया ${recent.length} लेनदेन: ${summaryText}।`
            : `Your latest ${recent.length} recorded transaction(s): ${summaryText}.`;

    return {
      handled: true,
      intent: 'general',
      toolIntent: 'recent_transactions',
      navigationRoute: '/transactions',
      navigationLabel: ROUTE_LABELS['/transactions'][lang],
      tone: 'friendly',
      reply,
      spokenText: reply,
      dataSummary: { count: recent.length },
    };
  }

  // 6. Voice navigation commands
  const navRoute = matchNavigationRoute(text);
  if (navRoute) {
    const label = ROUTE_LABELS[navRoute][lang];
    const reply =
      lang === 'marathi'
        ? `नक्कीच, मी ${label} उघडत आहे.`
        : lang === 'hindi'
          ? `बिल्कुल, मैं ${label} खोल रही हूँ।`
          : `Opening ${label} now.`;
    return {
      handled: true,
      intent: 'general',
      toolIntent: 'navigate',
      navigationRoute: navRoute,
      navigationLabel: label,
      tone: 'friendly',
      reply,
      spokenText: reply,
    };
  }

  return null;
}
