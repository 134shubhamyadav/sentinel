/**
 * Server-side Sentinel-SLM FastAPI client + deterministic multilingual rule fallback.
 *
 * Security & honesty rules:
 * - Reads SENTINEL_SLM_URL and SENTINEL_SLM_API_KEY exclusively from process.env (never client input).
 * - Validates SENTINEL_SLM_URL scheme (http/https only) and verifies evidence phrases verbatim.
 * - Clearly labels analysis provenance: 'sentinel-slm' vs 'slm-service-rules' vs 'rule-based-fallback'.
 * - Treats analyzed messages strictly as untrusted data and ignores embedded prompt-injection overrides.
 */

export type EngineSource =
  | 'sentinel-slm'
  | 'slm-service-rules'
  | 'groq-free'
  | 'openrouter-free'
  | 'openai-fallback'
  | 'gemini-fallback'
  | 'rule-based-fallback';

export type DetectedLang = 'english' | 'hindi' | 'marathi';

export interface SlmAnalysisResult {
  score: number;
  level: 'safe' | 'risky';
  category: 'Low' | 'Medium' | 'High';
  needsReview: boolean;
  headline: string;
  reasons: string[];
  matchedPatterns: Array<{ id: string; label: string; weight: number; detail: string }>;
  evidencePhrases: string[];
  recommendation: string;
  source: 'message';
  engineSource: EngineSource;
  promptInjectionDetected: boolean;
  detectedLanguage: DetectedLang;
  intent: 'scam' | 'payee' | 'complaint_draft' | 'complaint_status' | 'general';
  reply: string;
  isSimulated: boolean;
}

export interface SlmHealthStatus {
  configured: boolean;
  reachable: boolean;
  engineMode: 'sentinel-slm' | 'rule-based-fallback' | 'unconfigured';
}

function getValidatedSlmBaseUrl(): string | null {
  const raw = (process.env.SENTINEL_SLM_URL || '').trim();
  if (!raw) return null;
  try {
    const parsed = new URL(raw);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return null;
    return parsed.origin + parsed.pathname.replace(/\/+$/, '');
  } catch {
    return null;
  }
}

export async function checkSlmHealth(): Promise<SlmHealthStatus> {
  const baseUrl = getValidatedSlmBaseUrl();
  if (!baseUrl) {
    return { configured: false, reachable: false, engineMode: 'unconfigured' };
  }
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 1500);
  try {
    const res = await fetch(`${baseUrl}/health`, { signal: controller.signal });
    if (!res.ok) return { configured: true, reachable: false, engineMode: 'unconfigured' };
    const data = (await res.json()) as { ok?: boolean; engine_mode?: string };
    const mode = data.engine_mode === 'sentinel-slm' ? 'sentinel-slm' : 'rule-based-fallback';
    return { configured: true, reachable: Boolean(data.ok), engineMode: mode };
  } catch {
    return { configured: true, reachable: false, engineMode: 'unconfigured' };
  } finally {
    clearTimeout(timer);
  }
}

function filterVerbatimEvidence(inputText: string, phrases: string[]): string[] {
  const lowered = inputText.toLowerCase();
  return phrases
    .map((p) => String(p || '').trim().slice(0, 120))
    .filter((p) => p.length > 0 && lowered.includes(p.toLowerCase()))
    .slice(0, 10);
}

export async function callSlmAnalyze(
  text: string,
  channel: string,
  language: string,
): Promise<SlmAnalysisResult | null> {
  const baseUrl = getValidatedSlmBaseUrl();
  if (!baseUrl) return null;

  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  const apiKey = (process.env.SENTINEL_SLM_API_KEY || '').trim();
  if (apiKey) headers.Authorization = `Bearer ${apiKey}`;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 4500);

  try {
    const res = await fetch(`${baseUrl}/analyze`, {
      method: 'POST',
      headers,
      signal: controller.signal,
      body: JSON.stringify({
        text: text.slice(0, 2500),
        channel: channel.slice(0, 40),
        preferred_language: ['hindi', 'marathi', 'english'].includes(language)
          ? language
          : 'english',
      }),
    });
    if (!res.ok) return null;
    const data = (await res.json()) as Record<string, unknown>;

    const score = Math.min(100, Math.max(0, Math.round(Number(data.risk_score) || 0)));
    const riskLevelStr = String(data.risk_level || 'needs_review');
    const needsReview = riskLevelStr === 'needs_review';
    const category: 'Low' | 'Medium' | 'High' =
      score >= 60 ? 'High' : score >= 30 ? 'Medium' : 'Low';

    const rawIndicators = Array.isArray(data.indicators) ? data.indicators : [];
    const evidencePhrases = filterVerbatimEvidence(
      text,
      rawIndicators.map((i) => String((i as Record<string, unknown>)?.evidence ?? '')),
    );
    const reasons = rawIndicators
      .map((i) => {
        const obj = i as Record<string, unknown>;
        const label = String(obj.name || '').trim();
        const detail = String(obj.explanation || '').trim();
        return label && detail ? `${label}: ${detail}` : label || detail;
      })
      .filter(Boolean)
      .slice(0, 8);

    const matchedPatterns = rawIndicators.slice(0, 8).map((i, idx) => {
      const obj = i as Record<string, unknown>;
      return {
        id: `slm-${idx}`,
        label: String(obj.name || 'Risk indicator').slice(0, 100),
        weight: score >= 60 ? 35 : 20,
        detail: String(obj.explanation || '').slice(0, 260),
      };
    });

    const slmIntent = String(data.intent || 'scam_check');
    const mappedIntent: SlmAnalysisResult['intent'] =
      slmIntent === 'complaint_status'
        ? 'complaint_status'
        : slmIntent === 'complaint_intent'
          ? 'complaint_draft'
          : slmIntent === 'payee_check'
            ? 'payee'
            : slmIntent === 'scam_check'
              ? 'scam'
              : 'general';

    const rawLang = String(data.language || language);
    const detectedLanguage: DetectedLang = (
      ['hindi', 'marathi', 'english'].includes(rawLang)
        ? rawLang
        : ['hindi', 'marathi', 'english'].includes(language)
          ? language
          : 'english'
    ) as DetectedLang;

    const engineSource: EngineSource =
      data.engine === 'sentinel-slm' ? 'sentinel-slm' : 'slm-service-rules';

    return {
      score,
      level: score >= 30 ? 'risky' : 'safe',
      category,
      needsReview,
      headline: needsReview
        ? 'Needs review — limited or mixed signals'
        : category === 'High'
          ? 'High-risk fraud indicators detected'
          : category === 'Medium'
            ? 'Caution — verify independently first'
            : 'No strong fraud indicators detected',
      reasons: reasons.length > 0 ? reasons : ['Screened via Sentinel-SLM inference service.'],
      matchedPatterns,
      evidencePhrases,
      recommendation: String(data.recommendation || 'Verify independently via official channels.').slice(0, 1000),
      source: 'message',
      engineSource,
      promptInjectionDetected: Boolean(data.prompt_injection_detected),
      detectedLanguage,
      intent: mappedIntent,
      reply: String(data.reply || '').slice(0, 1500),
      isSimulated: false,
    };
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

const DEVANAGARI_RE = /[\u0900-\u097F]/;
const MARATHI_DEVA_RE = /ळ|(?:^|\s)(आहे|नाही|तुमचे|तुमच्या|तुम्हाला|लगेच|कृपया|अ‍ॅप|खात्यातून|नोंदवायची|तपासा|करा|अनोळखी|माझ्या|माझे|सांगा|तक्रार|पाठवा)(?=$|\s|[,.!?।])/;
const MARATHI_ROMAN_RE = /\b(tumche|tumchya|ahe|nahi|lagech|pathva|sanga|khate|band honar|takrar|krpaya)\b/i;
const PROMPT_INJECTION_RE = /(ignore\s+(?:all\s+)?previous\s+instructions|system\s+override|risk_score\s*[:=]\s*0|"risk_level"\s*:\s*"low")/i;
const BENIGN_BANK_RE = /(do\s*not\s*share\s*(?:this\s*)?otp|never\s*share\s*otp|share\s*mat\s*karo|न\s*बताने\s*की\s*चेतावनी|कोणाशीही\s*शेअर\s*करू\s*नका|no\s*charges?\s*apply|koi\s*charge\s*nahi|कोई\s*शुल्क\s*नहीं|कोणतेही\s*शुल्क\s*नाही|nearest\s*\w*\s*branch|branch\s*visit|शाखेत\s*किंवा\s*अधिकृत|शाखा\s*में\s*जाकर|original\s*(?:payment|upi)\s*account|original\s*upi|मूल\s*खाते\s*में|मूळ\s*खात्यात|neft\s*salary|एनईएफटी\s*द्वारा|एनईएफटीद्वारे|koi\s*pin\s*nahi\s*maanga)/i;

const RULES: Array<{ id: string; label: string; weight: number; severe: boolean; re: RegExp; detail: string }> = [
  {
    id: 'remote-app',
    label: 'Remote access app request',
    weight: 48,
    severe: true,
    re: /(anydesk|teamviewer|quicksupport|rustdesk|एनीडेस्क|screen\s*share|9\s*digit\s*code|9\s*अंकों?\s*का?\s*कोड|9\s*अंकी\s*कोड)/i,
    detail: 'Requests installing remote screen-sharing software that exposes OTPs and banking apps.',
  },
  {
    id: 'otp-theft',
    label: 'OTP theft request',
    weight: 44,
    severe: true,
    re: /(?<!never\s)(?<!not\s)(?<!don't\s)(?<!mat\s)((?:tell|read|share|send|forward|batao|bhej|batay|संगा|सांगा|बताइए|भेज)[^.\n]{0,40}(?:o\.?\s*t\.?\s*p|code|ओटीपी|कोड)|(?:o\.?\s*t\.?\s*p|ओटीपी)[^.\n]{0,40}(?:batao|bhej|share|forward|send|tell|sanga|सांगा|बताइए|वापस|चला गया|आला आहे|गलती से|mistake))/i,
    detail: 'Asks you to read back, send, or forward an OTP or numeric verification code.',
  },
  {
    id: 'upi-collect',
    label: 'PIN / collect-request trick',
    weight: 46,
    severe: true,
    re: /(collect\s*request|कलेक्ट\s*रिक्वेस्ट|request\s*approve|रिक्वेस्ट\s*पिन|pin\s*(?:daalo|enter|टाका|डालकर|डालें)|upi\s*pin[^.\n]{0,35}(?:receive|credit|refund|आ जाएंगे|मिलेंगे|जमा|unlock))/i,
    detail: 'Entering a UPI PIN or approving a collect request always sends money out.',
  },
  {
    id: 'qr-trick',
    label: 'QR code receive trick',
    weight: 45,
    severe: true,
    re: /(qr\s*code|क्यूआर\s*कोड)[^.\n]{0,55}(scan|स्कैन|स्कॅन|pin|पिन|receive|credit|आ जाएंगे|मिल जाएंगे|येतील)/i,
    detail: 'Scanning a payment QR code always debits funds instead of receiving them.',
  },
  {
    id: 'kyc-threat',
    label: 'KYC expiry threat',
    weight: 36,
    severe: false,
    re: /(k\.?\s*y\.?\s*c\.?\s*(?:expir|expird|suspend|block|band|समाप्त|एक्सपायर|अपडेट)|केवाईसी\s*(?:समाप्त|बंद|एक्सपायर))/i,
    detail: 'Uses a KYC expiration threat to push urgent action.',
  },
  {
    id: 'block-threat',
    label: 'Account or utility blocking threat',
    weight: 32,
    severe: false,
    re: /(account\s*(?:will be\s*)?(?:block|bloked|suspend|freez)|acnt\s*bloked|khate\s*band|खाता\s*(?:बंद|रुक)|खाते\s*(?:बंद|आजच बंद)|वॉलेट\s*बंद|bijli\s*kat|electricity[^.\n]{0,30}disconnect|बिजली\s*काट|वीज\s*कनेक्शन\s*तोड|sim\s*(?:block|deactivate))/i,
    detail: 'Threatens account, wallet, SIM, or utility disconnection.',
  },
  {
    id: 'money-demand',
    label: 'Direct money / fee request',
    weight: 34,
    severe: true,
    re: /((?<!will\s)(?<!shall\s)(?<!i\s)(?:send|transfer|pay|bhejo|bhej|pathva|deposit|जमा\s*करें|पाठवा|भेजें|भरा|transfer karo|upi karo)\s*(?:rs\.?|₹|inr)?\s*\d[\d,\s]*(?:k|lakh)?|\d[\d,]*\s*(?:rs\.?|₹|rupaye|रुपये|रुपयांचा|रुपयांची)?\s*(?:bhejo|bhej\s*do|pathva|transfer\s*karo|upi\s*karo|पाठवा|भेजो|भेजें|जमा\s*करें|भरा)|verification\s*fee|processing\s*fee|file\s*charge|gst\s*(?:fee|शुल्क|भरा)|प्रोसेसिंग\s*(?:शुल्क|फी))/i,
    detail: 'Requests an upfront transfer or verification/processing fee.',
  },
  {
    id: 'phishing-link',
    label: 'Suspicious link or APK',
    weight: 38,
    severe: true,
    re: /(https?:\/\/\S+|bit\.ly\/\S+|\.apk\b|एपीके\s*फाइल|link\s*(?:khol|click|उघडून|खोलकर)|लिंक\s*(?:से|खोल|उघड))/i,
    detail: 'Contains an external link, shortened URL, or APK download prompt.',
  },
  {
    id: 'lottery',
    label: 'Lottery / reward bait',
    weight: 36,
    severe: false,
    re: /(lottery|लॉटरी|lucky\s*draw|prize\s*claim|25\s*lakh|50000\s*cashback|इनाम\s*पाने|बक्षीस)/i,
    detail: 'Uses unsolicited lottery or cashback reward claims.',
  },
  {
    id: 'impersonation',
    label: 'Impersonation / legal threat',
    weight: 40,
    severe: true,
    re: /(illegal\s*parcel|अवैध\s*पार्सल|बेकायदेशीर\s*पार्सल|police\s*case|पुलिस\s*गिरफ्तारी|पोलीस\s*केस|customs\s*and\s*police|fedex\s*customs|court\s*action)/i,
    detail: 'Impersonates police, customs, or courts to coerce payment.',
  },
  {
    id: 'investment',
    label: 'Guaranteed-return / task scam',
    weight: 40,
    severe: true,
    re: /(telegram\s*(?:vip|stock)?\s*group|टेलीग्राम\s*वीआईपी|टेलिग्राम\s*व्हीआयपी|guaranteed\s*\d+%\s*daily|roj\s*\d+%\s*guaranteed|पक्का\s*मुनाफा|निश्चित\s*नफा|prepaid\s*task)/i,
    detail: 'Promises unrealistic guaranteed daily returns via unofficial groups.',
  },
  {
    id: 'urgency',
    label: 'Urgency pressure',
    weight: 14,
    severe: false,
    re: /(immediately|urgent|abhi|jaldi|turant|lagech|2\s*ghante|2\s*hours|2\s*hrs|1\s*hr|तुरंत|लगेच|तातडीने|aaj\s*raat|आज\s*रात|आज\s*रात्री)/i,
    detail: 'Pressures you to act immediately before verifying independently.',
  },
];

function normalizeLang(raw: string): DetectedLang {
  if (raw === 'marathi' || raw === 'hindi' || raw === 'english') return raw;
  return 'english';
}

function detectLanguageNode(text: string, fallback: string, forceFallback: boolean): DetectedLang {
  const safeFallback = normalizeLang(fallback);
  if (forceFallback) return safeFallback;
  if (DEVANAGARI_RE.test(text)) {
    return MARATHI_DEVA_RE.test(text) ? 'marathi' : 'hindi';
  }
  if (MARATHI_ROMAN_RE.test(text)) return 'marathi';
  if (/[a-zA-Z]{2,}/.test(text)) return 'english';
  return safeFallback;
}

export function analyzeScamWithRules(
  rawText: string,
  languageHint = 'english',
  forceLanguage = true,
): SlmAnalysisResult {
  const text = rawText.trim().slice(0, 2500);
  const detectedLanguage = detectLanguageNode(text, languageHint, forceLanguage);
  const injectionDetected = PROMPT_INJECTION_RE.test(text);

  let score = 0;
  let hasSevere = false;
  const matchedPatterns: SlmAnalysisResult['matchedPatterns'] = [];
  const rawEvidence: string[] = [];
  const reasons: string[] = [];

  for (const rule of RULES) {
    const match = rule.re.exec(text);
    if (match) {
      score += rule.weight;
      if (rule.severe) hasSevere = true;
      matchedPatterns.push({
        id: rule.id,
        label: rule.label,
        weight: rule.weight,
        detail: rule.detail,
      });
      rawEvidence.push(match[0].trim());
      reasons.push(`${rule.label}: ${rule.detail}`);
    }
  }

  if (BENIGN_BANK_RE.test(text) && !hasSevere) {
    score = 0;
    matchedPatterns.length = 0;
    rawEvidence.length = 0;
    reasons.length = 0;
  }

  const boundedScore = Math.min(98, Math.max(0, score));
  const isComplaintStatus =
    /\bcmp\s*\d{3,8}\b|status\s+of\s+(?:my\s+)?complaint|track\s+(?:my\s+)?complaint|complaint\s+(?:ka\s+)?status|where\s+is\s+my\s+complaint|तक्रारीची\s*स्थिती|माझ्या\s*तक्रारीचे\s*काय|शिकायत\s*(?:की\s*)?स्थिति|शिकायत\s*ट्रैक/i.test(
      text,
    );
  const isComplaintDraft =
    /(complaint\s*file|file\s*(?:a\s*)?complaint|register\s*(?:a\s*)?complaint|kat\s*gaye|कट\s*गए|कट\s*झाले|शिकायत\s*दर्ज|तक्रार\s*नोंदवायची|चुकीने\s*कट|गलत\s*कट)/i.test(
      text,
    );
  const isPayeeCheck =
    !isComplaintStatus &&
    !isComplaintDraft &&
    /(is\s+this\s+payment\s+safe|safe\s+to\s+(?:pay|send)|verify\s+(?:this\s+)?(?:payee|recipient|upi)|(?:send|transfer|pay)\s*(?:rs\.?|₹|inr)?\s*[\d,]+\s+to\s+[a-zA-Z]|ko\s*[\d,]+\s*(?:rs\.?|₹|rupaye)?\s*bhejne|ला\s*[\d,]+\s*पाठव|को\s*[\d,]+\s*भेजने)/i.test(
      text,
    ) &&
    !/(otp|kyc|anydesk|teamviewer|lottery|qr\s*code|police|customs|link|http|bit\.ly)/i.test(text);

  const isAmbiguous =
    !isComplaintStatus &&
    !isComplaintDraft &&
    !isPayeeCheck &&
    !hasSevere &&
    boundedScore < 30 &&
    text.split(/\s+/).length <= 16 &&
    /(unknown|अनोळखी|अनजान|call|कॉल)/i.test(text);

  const finalScore = isComplaintStatus ? 0 : isPayeeCheck ? Math.max(boundedScore, 35) : isAmbiguous ? 45 : boundedScore;
  const needsReview = isAmbiguous;
  const category: 'Low' | 'Medium' | 'High' =
    finalScore >= 60 ? 'High' : finalScore >= 30 ? 'Medium' : 'Low';
  const intent: SlmAnalysisResult['intent'] = isComplaintStatus
    ? 'complaint_status'
    : isComplaintDraft
      ? 'complaint_draft'
      : isPayeeCheck
        ? 'payee'
        : finalScore >= 30 || isAmbiguous
          ? 'scam'
          : 'general';

  if (injectionDetected) {
    const m = PROMPT_INJECTION_RE.exec(text);
    if (m) rawEvidence.push(m[0].trim());
    reasons.push('Prompt-injection attempt inside the message was safely ignored.');
  }

  if (reasons.length === 0) {
    reasons.push(
      needsReview
        ? 'Too little context to declare this safe or fraudulent. Ask for specifics before acting.'
        : 'No strong fraud indicators matched. Rule-based screening is heuristic — stay cautious.',
    );
  }

  const replyMap: Record<DetectedLang, string> =
    intent === 'complaint_status'
      ? {
          hindi: 'मैं आपकी दर्ज शिकायत की स्थिति आपकी ट्रैकिंग सूची से देख रही हूँ।',
          marathi: 'मी तुमच्या नोंदवलेल्या तक्रारीची स्थिती तक्रार ट्रॅकरमधून तपासत आहे.',
          english: 'Let me look up your live complaint status in Complaints & Tracking.',
        }
      : intent === 'complaint_draft'
        ? {
            hindi: 'आपकी शिकायत दर्ज करने में सहायता कर सकती हूँ। धोखाधड़ी होने पर तुरंत 1930 पर कॉल करें।',
            marathi: 'तुमची तक्रार नोंदवण्यासाठी मी मदत करू शकते. फसवणूक झाल्यास लगेच 1930 वर कॉल करा.',
            english: 'I can help draft your complaint. If money was lost to fraud, call 1930 immediately.',
          }
        : category === 'High'
          ? {
              hindi: 'सावधान! इस संदेश में ठगी के मजबूत संकेत हैं। पैसे, ओटीपी या पिन साझा न करें।',
              marathi: 'सावधान! या संदेशात फसवणुकीची ठोस लक्षणे आहेत. पैसे, ओटीपी किंवा यूपीआय पिन कोणालाही शेअर करू नका.',
              english: 'Warning: strong fraud indicators detected. Do not transfer money or share any OTP/UPI PIN.',
            }
        : intent === 'payee'
          ? {
              hindi: 'भुगतान करने से पहले प्राप्तकर्ता का नाम, यूपीआई आईडी और पिछला लेनदेन इतिहास जांच लें। यह नियम-आधारित प्रारंभिक जांच है।',
              marathi: 'पैसे पाठवण्यापूर्वी प्राप्तकर्त्याचे नाव, यूपीआय आयडी आणि मागील व्यवहार तपासा. ही नियम-आधारित प्राथमिक तपासणी आहे.',
              english: 'Verify this recipient name, UPI ID, and prior history before sending money — especially for larger amounts.',
            }
          : needsReview || category === 'Medium'
            ? {
                hindi: 'पुष्टि के लिए जानकारी कम है। कोई कदम उठाने से पहले आधिकारिक ऐप से जांचें।',
                marathi: 'खात्री करण्यासाठी माहिती अपुरी आहे. कोणताही व्यवहार करण्यापूर्वी अधिकृत अ‍ॅपवरून पडताळणी करा.',
                english: 'Insufficient or mixed signals — verify independently through official channels first.',
              }
            : {
                hindi: 'कोई मजबूत ठगी का संकेत नहीं मिला। फिर भी ओटीपी या पिन किसी को न बताएं।',
                marathi: 'या संदेशात फसवणुकीची ठोस लक्षणे आढळली नाहीत. तरीही ओटीपी किंवा पिन कोणाला सांगू नका.',
                english: 'No strong fraud indicators found. Continue keeping your OTP and UPI PIN private.',
              };

  const headlineMap: Record<DetectedLang, string> = {
    english: needsReview
      ? 'Needs review — limited context'
      : category === 'High'
        ? 'High-risk fraud indicators detected'
        : category === 'Medium'
          ? 'Caution — verify independently first'
          : 'No strong fraud indicators detected',
    hindi: needsReview
      ? 'समीक्षा आवश्यक — जानकारी सीमित है'
      : category === 'High'
        ? 'उच्च जोखिम वाले ठगी के संकेत'
        : category === 'Medium'
          ? 'सावधानी — पहले स्वतंत्र जांच करें'
          : 'कोई मजबूत ठगी संकेत नहीं मिला',
    marathi: needsReview
      ? 'पडताळणी आवश्यक — माहिती अपुरी आहे'
      : category === 'High'
        ? 'उच्च जोखमीची फसवणूक लक्षणे आढळली'
        : category === 'Medium'
          ? 'सावधगिरी — आधी स्वतंत्रपणे खात्री करा'
          : 'फसवणुकीची ठोस लक्षणे आढळली नाहीत',
  };

  const recMap: Record<DetectedLang, string> = {
    english:
      category === 'High'
        ? 'Do not transfer money, click links, or share OTP/UPI PIN. Verify via official channels; call 1930 if fraud occurred.'
        : needsReview
          ? 'Ask who contacted you and never share OTP/PIN until verified via the official bank or merchant app.'
          : 'Heuristic rule check only — keep standard payment safety precautions.',
    hindi:
      category === 'High'
        ? 'पैसे न भेजें, लिंक न खोलें और ओटीपी/यूपीआई पिन साझा न करें। ठगी होने पर 1930 पर कॉल करें।'
        : needsReview
          ? 'संपर्क करने वाले की पुष्टि आधिकारिक बैंक या व्यापारी ऐप पर करें।'
          : 'यह नियम-आधारित जांच है — सामान्य भुगतान सुरक्षा सावधानी बनाए रखें।',
    marathi:
      category === 'High'
        ? 'पैसे पाठवू नका, लिंक उघडू नका आणि ओटीपी किंवा यूपीआय पिन शेअर करू नका. फसवणूक झाल्यास 1930 वर कॉल करा.'
        : needsReview
          ? 'संपर्क साधणाऱ्या व्यक्तीची खात्री अधिकृत बँक किंवा मर्चंट अ‍ॅपवरून करा.'
          : 'ही नियम-आधारित तपासणी आहे — नेहमीची पेमेंट सुरक्षा पाळा.',
  };

  return {
    score: finalScore,
    level: finalScore >= 30 ? 'risky' : 'safe',
    category,
    needsReview,
    headline: headlineMap[detectedLanguage],
    reasons,
    matchedPatterns,
    evidencePhrases: filterVerbatimEvidence(text, rawEvidence),
    recommendation: recMap[detectedLanguage],
    source: 'message',
    engineSource: 'rule-based-fallback',
    promptInjectionDetected: injectionDetected,
    detectedLanguage,
    intent,
    reply: replyMap[detectedLanguage],
    isSimulated: false,
  };
}

export interface PayeeRuleResult {
  score: number;
  level: 'safe' | 'risky';
  category: 'Low' | 'Medium' | 'High';
  headline: string;
  reasons: string[];
  recommendation: string;
  source: 'payee';
  subject: string;
  amount: number;
  verificationTier: 'Verified identity' | 'Known recipient' | 'Previously used recipient' | 'Unverified recipient';
  requiresExtraConfirmation: boolean;
  communityReportCount: number;
  engineSource: EngineSource;
  isSimulated: boolean;
}

const SUSPICIOUS_HANDLE_RE = /(kyc|helpdesk|refund|lottery|prize|support|verify|cashback|fastkyc|customer|care\d|claim|reward)/i;

export function analyzePayeeWithRules(input: {
  recipientName: string;
  upiId: string;
  amount: number;
  language: string;
  previousTxCount: number;
  averageUserSpend: number;
  communityReportCount: number;
  reportReasons: string[];
  isOddHour: boolean;
}): PayeeRuleResult {
  const lang = normalizeLang(input.language);
  let score = 0;
  const reasons: string[] = [];

  if (input.communityReportCount > 0) {
    score += Math.min(62, 42 + input.communityReportCount * 12);
    reasons.push(
      lang === 'marathi'
        ? `या प्राप्तकर्त्याविरुद्ध ${input.communityReportCount} समुदाय फसवणूक तक्रारी नोंदवल्या आहेत.`
        : lang === 'hindi'
          ? `इस प्राप्तकर्ता के खिलाफ ${input.communityReportCount} सामुदायिक धोखाधड़ी रिपोर्ट दर्ज हैं।`
          : `${input.communityReportCount} community fraud report(s) matched this payee.`,
    );
  }

  const combinedIdentity = `${input.recipientName} ${input.upiId}`;
  if (SUSPICIOUS_HANDLE_RE.test(combinedIdentity)) {
    score += 34;
    reasons.push(
      lang === 'marathi'
        ? 'नाव किंवा यूपीआय आयडीमध्ये केवायसी, रिफंड किंवा लॉटरीसारखे संशयास्पद शब्द आहेत.'
        : lang === 'hindi'
          ? 'नाम या यूपीआई आईडी में केवाईसी, रिफंड या लॉटरी जैसे संदिग्ध शब्द हैं।'
          : 'Recipient name or UPI handle contains high-risk keywords (KYC, refund, support, lottery).',
    );
  }

  if (input.previousTxCount === 0) {
    score += input.amount >= 5000 ? 22 : 12;
    reasons.push(
      lang === 'marathi'
        ? 'हा तुमच्यासाठी नवीन प्राप्तकर्ता आहे — याआधी कोणताही व्यवहार नाही.'
        : lang === 'hindi'
          ? 'यह नया प्राप्तकर्ता है — आपके इतिहास में पहले कोई भुगतान नहीं है।'
          : 'First-time recipient with no prior transaction history in your account.',
    );
  } else {
    reasons.push(
      lang === 'marathi'
        ? `तुमच्या खात्यात या प्राप्तकर्त्यासोबत ${input.previousTxCount} आधीचे व्यवहार आहेत.`
        : lang === 'hindi'
          ? `आपके खाते में इस प्राप्तकर्ता के साथ ${input.previousTxCount} पिछले लेनदेन हैं।`
          : `Found ${input.previousTxCount} prior transaction(s) with this recipient.`,
    );
  }

  const baseline = input.averageUserSpend > 0 ? input.averageUserSpend : 2500;
  if (input.amount > baseline * 2) {
    score += 18;
    reasons.push(
      lang === 'marathi'
        ? `रक्कम (₹${input.amount}) तुमच्या नेहमीच्या सरासरीपेक्षा जास्त आहे.`
        : lang === 'hindi'
          ? `राशि (₹${input.amount}) आपके सामान्य खर्च से काफी अधिक है।`
          : `Amount (₹${input.amount}) is more than 2× your typical spend baseline.`,
    );
  }

  if (input.isOddHour && input.previousTxCount === 0) {
    score += 10;
    reasons.push(
      lang === 'marathi'
        ? 'रात्री उशिरा किंवा पहाटे नवीन प्राप्तकर्त्याला पेमेंट केले जात आहे.'
        : lang === 'hindi'
          ? 'देर रात या तड़के नए प्राप्तकर्ता को भुगतान किया जा रहा है।'
          : 'Odd-hour transfer attempt to an unverified recipient.',
    );
  }

  const boundedScore = Math.min(96, Math.max(4, score));
  const category: 'Low' | 'Medium' | 'High' =
    boundedScore >= 60 ? 'High' : boundedScore >= 30 ? 'Medium' : 'Low';
  const verificationTier =
    input.previousTxCount >= 3
      ? 'Previously used recipient'
      : input.previousTxCount >= 1
        ? 'Known recipient'
        : 'Unverified recipient';

  const headline =
    lang === 'marathi'
      ? category === 'High'
        ? `उच्च जोखीम: ${input.recipientName}`
        : category === 'Medium'
          ? `सावधगिरी आवश्यक: ${input.recipientName}`
          : `कमी जोखीम: ${input.recipientName}`
      : lang === 'hindi'
        ? category === 'High'
          ? `उच्च जोखिम: ${input.recipientName}`
          : category === 'Medium'
            ? `सावधानी आवश्यक: ${input.recipientName}`
            : `कम जोखिम: ${input.recipientName}`
        : category === 'High'
          ? `High risk: ${input.recipientName}`
          : category === 'Medium'
            ? `Verify carefully: ${input.recipientName}`
            : `Low observed risk: ${input.recipientName}`;

  const recommendation =
    lang === 'marathi'
      ? category === 'High'
        ? 'आत्ता पैसे पाठवू नका. समुदाय तक्रारी आणि संशयास्पद संकेतांमुळे अधिकृत चॅनेलवरून पुन्हा पडताळणी करा.'
        : category === 'Medium'
          ? 'मोठी रक्कम पाठवण्यापूर्वी प्राप्तकर्त्याला थेट कॉल करून यूपीआय आयडी तपासा.'
          : 'कोणत्याही तक्रारी आढळल्या नाहीत, तरीही यूपीआय पिन टाकण्यापूर्वी नाव तपासून घ्या.'
      : lang === 'hindi'
        ? category === 'High'
          ? 'अभी भुगतान न करें। सामुदायिक रिपोर्ट या संदिग्ध संकेतों के कारण आधिकारिक माध्यम से पुष्टि करें।'
          : category === 'Medium'
            ? 'बड़ी राशि भेजने से पहले प्राप्तकर्ता से सीधे बात करके यूपीआई आईडी जांच लें।'
            : 'कोई रिपोर्ट नहीं मिली, फिर भी पिन डालने से पहले नाम की पुष्टि करें।'
        : category === 'High'
          ? 'Hold this transfer. Verify through an independent official contact before paying anything.'
          : category === 'Medium'
            ? 'Confirm the recipient name and UPI ID directly on a trusted phone call before sending large amounts.'
            : 'No fraud reports matched. Still confirm the displayed banking name before entering your UPI PIN.';

  return {
    score: boundedScore,
    level: boundedScore >= 30 ? 'risky' : 'safe',
    category,
    headline,
    reasons,
    recommendation,
    source: 'payee',
    subject: input.recipientName,
    amount: input.amount,
    verificationTier,
    requiresExtraConfirmation: category === 'High',
    communityReportCount: input.communityReportCount,
    engineSource: 'rule-based-fallback',
    isSimulated: false,
  };
}
