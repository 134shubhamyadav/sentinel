import type {
  AppLanguage,
  Complaint,
  Payee,
  PendingComplaintDraft,
  RiskAnalysis,
} from '../types';
import { extractComplaintId, formatINR } from '../utils/format';
import { buildComplaintDraftFromText } from './complaintService';
import { analyzePayeeRisk, extractPayeeIntent } from './payeeRisk';
import { analyzeScamMessage } from './scamDetection';

export interface AssistantTurnResult {
  reply: string;
  intent: 'scam' | 'payee' | 'complaint_draft' | 'complaint_status' | 'general';
  riskAnalysis?: RiskAnalysis;
  complaintDraft?: PendingComplaintDraft;
  statusList?: Complaint[];
}

const COMPLAINT_STATUS_KEYWORDS = [
  'status',
  'track',
  'kahan tak',
  'update',
  'shikayat ka kya',
  'complaint ka status',
  'मेरी शिकायत',
  'तक्रार स्थिती',
];

const COMPLAINT_FILE_KEYWORDS = [
  'galat transaction',
  'galat deduct',
  'deduct ho gaye',
  'deduct ho gaya',
  'paisa deduct',
  'payment fail',
  'wrong upi',
  'galat upi',
  'fraud hua',
  'mere saath fraud',
  'scam ho gaya',
  'unauthorized',
  'money deducted',
  'file complaint',
  'report transaction',
  'raise complaint',
  'शिकायत दर्ज',
  'चुकीचा व्यवहार',
  'पैसे कट',
];

export function processAssistantInput(
  text: string,
  language: AppLanguage,
  payees: Payee[],
  complaints: Complaint[],
): AssistantTurnResult {
  const lower = text.trim().toLowerCase();

  // 1. Complaint status inquiry (e.g. "Meri complaint ka status kya hai?" or "CMP1023")
  const explicitComplaintId = extractComplaintId(text);
  const asksStatus =
    Boolean(explicitComplaintId) ||
    COMPLAINT_STATUS_KEYWORDS.some((kw) => lower.includes(kw));

  if (asksStatus && !COMPLAINT_FILE_KEYWORDS.some((kw) => lower.includes(kw))) {
    const matched = explicitComplaintId
      ? complaints.filter((c) => c.id === explicitComplaintId)
      : complaints.filter((c) => c.status !== 'Resolved');

    const listToShow = matched.length > 0 ? matched : complaints.slice(0, 2);

    if (listToShow.length === 0) {
      return {
        intent: 'complaint_status',
        statusList: [],
        reply:
          language === 'english'
            ? 'You do not have any complaints registered yet. If you faced a wrong transaction, tell me what happened and I will help file one.'
            : 'Abhi koi complaint registered nahi hai. Agar koi galat transaction hua ho to mujhe batayein, main complaint file karne mein madad karunga.',
      };
    }

    const top = listToShow[0];
    const reply =
      language === 'english'
        ? `Your complaint ${top.id} (${top.category}${top.amount ? `, ${formatINR(top.amount)}` : ''}) is currently "${top.status}". Updated ${top.updatedAt}.`
        : language === 'hindi'
          ? `आपकी शिकायत ${top.id} (${top.category}${top.amount ? `, ${formatINR(top.amount)}` : ''}) अभी "${top.status}" स्थिति में है। अंतिम अपडेट: ${top.updatedAt}।`
          : language === 'marathi'
            ? `तुमची तक्रार ${top.id} (${top.category}) सध्या "${top.status}" स्थितीत आहे. अपडेट: ${top.updatedAt}.`
            : `Aapki complaint ${top.id} (${top.category}${top.amount ? `, ${formatINR(top.amount)}` : ''}) abhi "${top.status}" status par hai. Last update: ${top.updatedAt}.`;

    return {
      intent: 'complaint_status',
      statusList: listToShow,
      reply,
    };
  }

  // 2. Complaint registration intent (must precede generic scam check when user says money was already deducted)
  const isComplaintFiling = COMPLAINT_FILE_KEYWORDS.some((kw) => lower.includes(kw));
  if (isComplaintFiling) {
    const draft = buildComplaintDraftFromText(text);
    const amountInfo = draft.amount ? formatINR(draft.amount) : 'amount not provided yet';

    const reply =
      language === 'english'
        ? `I have prepared a ${draft.category} complaint summary (${amountInfo}). Please confirm the details below—and add a transaction ID if available—before I register it. For unauthorized transactions, please also contact your bank and call 1930 immediately.`
        : language === 'hindi'
          ? `मैंने "${draft.category}" शिकायत का सारांश तैयार कर दिया है (${amountInfo})। कृपया नीचे विवरण जांचकर पुष्टि करें। अनधिकृत लेनदेन होने पर तुरंत अपने बैंक और 1930 हेल्पलाइन से संपर्क करें।`
          : language === 'marathi'
            ? `मी "${draft.category}" तक्रारीचा सारांश तयार केला आहे (${amountInfo}). कृपया खालील माहिती तपासून नोंदणीसाठी पुष्टी करा. अनधिकृत व्यवहारासाठी तातडीने बँक आणि 1930 वर संपर्क साधा.`
            : `Maine "${draft.category}" complaint ka summary bana liya hai (${amountInfo}). Register karne se pehle neeche details check karke confirm karein (Transaction ID ho to add kar sakte hain). Unauthorized fraud ke liye bank aur 1930 helpline pe turant call karein.`;

    return {
      intent: 'complaint_draft',
      complaintDraft: draft,
      reply,
    };
  }

  // 3. Payee verification intent (e.g. "Ramesh ko 10000 bhejne hain")
  // Only route to payee check when message doesn't carry strong scam threats like KYC/OTP/block
  const scamPreview = analyzeScamMessage(text, language);
  const hasStrongScamSignal =
    (scamPreview.matchedPatterns?.some(
      (p) =>
        p.id === 'kyc_threat' ||
        p.id === 'otp_request' ||
        p.id === 'remote_access' ||
        p.id === 'account_block' ||
        p.id === 'lottery_reward',
    ) ?? false);

  const payeeIntent = extractPayeeIntent(text);
  if (payeeIntent && !hasStrongScamSignal) {
    const analysis = analyzePayeeRisk(payees, payeeIntent.recipient, payeeIntent.amount);
    const name = analysis.subject ?? payeeIntent.recipient;
    const reply =
      analysis.category === 'High'
        ? language === 'english'
          ? `High risk alert for ${name} (${formatINR(payeeIntent.amount)}). Risk score ${analysis.score}/100. Multiple suspicious indicators found—do not proceed without independent verification.`
          : `Savdhan! ${name} ko ${formatINR(payeeIntent.amount)} bhejna high risk hai (${analysis.score}/100). Reports ke mutabik yeh suspicious handle ho sakta hai — bina verify kiye paise na bhejein.`
        : analysis.category === 'Medium'
          ? language === 'english'
            ? `${name} (${formatINR(payeeIntent.amount)}) shows Medium risk (${analysis.score}/100). This recipient is new or the amount is unusual compared to your normal spend. Verify details before paying.`
            : `${name} ko ${formatINR(payeeIntent.amount)} bhejne par Medium risk dikh raha hai (${analysis.score}/100). Yeh recipient naya hai aur amount aapke usual spend se alag hai — confirm karke hi pay karein.`
          : language === 'english'
            ? `${name} (${formatINR(payeeIntent.amount)}) looks Low risk (${analysis.score}/100). Consistent with your past history.`
            : `${name} ko ${formatINR(payeeIntent.amount)} bhejna Low risk lag raha hai (${analysis.score}/100). Yeh aapke pichle history ke mutabik safe dikhta hai.`;

    return {
      intent: 'payee',
      riskAnalysis: analysis,
      reply,
    };
  }

  // 4. Scam detection fallback / message analysis
  const reply =
    scamPreview.category === 'High'
      ? language === 'english'
        ? `Caution! This looks like a potentially fraudulent request. Risk score: ${scamPreview.score}/100 (HIGH). Do not send money or share OTP/UPI PIN.`
        : language === 'hindi'
          ? `सावधान! यह संभावित रूप से धोखाधड़ी वाला अनुरोध लग रहा है। जोखिम स्कोर: ${scamPreview.score}/100 (HIGH)। पैसे न भेजें और OTP/UPI PIN साझा न करें।`
          : language === 'marathi'
            ? `सावधान! ही संभाव्य फसवणूक विनंती वाटत आहे. धोका स्कोर: ${scamPreview.score}/100 (HIGH). पैसे पाठवू नका आणि OTP/UPI PIN शेअर करू नका.`
            : `सावधान! Yeh potentially fraudulent request lag rahi hai. Risk score: ${scamPreview.score}/100 (HIGH). Neeche suspicious indicators aur recommendation check kijiye.`
      : scamPreview.category === 'Medium'
        ? language === 'english'
          ? `Be careful — I detected ${scamPreview.reasons.length} suspicious signal(s). Risk score: ${scamPreview.score}/100 (MEDIUM). Verify independently before acting.`
          : `Savdhan rahein — is message mein ${scamPreview.reasons.length} suspicious signal mile hain (${scamPreview.score}/100, MEDIUM). Action lene se pehle official source se verify karein.`
        : language === 'english'
          ? `No high-risk scam patterns matched (${scamPreview.score}/100, LOW). Remember: never share your OTP, UPI PIN, or scan unknown QR codes.`
          : `Is message mein koi high-risk scam pattern nahi mila (${scamPreview.score}/100, LOW). Phir bhi OTP, UPI PIN ya unknown links se hamesha savdhan rahein.`;

  return {
    intent: 'scam',
    riskAnalysis: scamPreview,
    reply,
  };
}
