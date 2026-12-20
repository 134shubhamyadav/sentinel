export type AppLanguage = 'english' | 'hindi' | 'marathi';

export type SpeechLocale = 'hi-IN' | 'en-IN' | 'mr-IN';

export type RiskCategory = 'Low' | 'Medium' | 'High';

export type BinaryRiskLevel = 'safe' | 'risky';

export type SentinelVoiceId =
  | 'priya'
  | 'kavya'
  | 'shruti'
  | 'shreya'
  | 'ritu'
  | 'Kore'
  | 'Zephyr';

export type VoiceTone = 'protective' | 'empathetic' | 'reassuring' | 'friendly';

export type VerificationTier =
  | 'Verified identity'
  | 'Known recipient'
  | 'Previously used recipient'
  | 'Unverified recipient';

export type ComplaintStatus = 'Received' | 'Under Review' | 'Resolved';

export type TransactionType = 'UPI' | 'Merchant QR' | 'Bill Pay' | 'Bank Transfer';

export type TransactionStatus = 'Completed' | 'Pending' | 'Failed' | 'Flagged';

export interface RiskPatternMatch {
  id: string;
  label: string;
  weight: number;
  detail: string;
}

export type AnalysisEngineSource =
  | 'sentinel-slm'
  | 'slm-service-rules'
  | 'groq-free'
  | 'openrouter-free'
  | 'openai-fallback'
  | 'gemini-fallback'
  | 'rule-based-fallback';

export interface RiskAnalysis {
  score: number;
  level: BinaryRiskLevel;
  category: RiskCategory;
  reasons: string[];
  recommendation: string;
  matchedPatterns?: RiskPatternMatch[];
  evidencePhrases?: string[];
  headline?: string;
  source?: 'message' | 'payee';
  engineSource?: AnalysisEngineSource;
  needsReview?: boolean;
  promptInjectionDetected?: boolean;
  subject?: string;
  amount?: number;
  verificationTier?: VerificationTier;
  communityReportCount?: number;
  requiresExtraConfirmation?: boolean;
  isSimulated?: boolean;
}

export interface PayeeReport {
  id: string;
  ownerId: string;
  upiIdNormalized: string;
  recipientName: string;
  category: string;
  reason: string;
  isPublicSignal: boolean;
  createdAt: string;
}

export interface Transaction {
  id: string;
  ownerId: string;
  referenceId: string;
  recipient: string;
  upiId: string;
  amount: number;
  txDate: string;
  type: TransactionType;
  status: TransactionStatus;
  riskCategory: RiskCategory;
  riskScore: number;
  riskReasons: string[];
  source: 'manual' | 'csv';
  note: string;
  createdAt: string;
}

export interface ComplaintHistoryItem {
  id: string;
  status: ComplaintStatus;
  timestamp: string;
  note: string;
}

export interface Complaint {
  id: string;
  ownerId: string;
  referenceCode: string;
  transactionId: string;
  category: string;
  description: string;
  amount: number | null;
  recipient: string;
  status: ComplaintStatus;
  createdAt: string;
  updatedAt: string;
  events: ComplaintHistoryItem[];
}

export interface PendingComplaintDraft {
  category: string;
  description: string;
  amount: number | null;
  transactionId: string;
  recipient: string;
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  spokenText?: string;
  tone?: VoiceTone;
  timestamp: string;
  viaVoice?: boolean;
  language?: AppLanguage;
  intent?: 'scam' | 'payee' | 'complaint_draft' | 'complaint_created' | 'complaint_status' | 'general';
  riskAnalysis?: RiskAnalysis;
  complaintDraft?: PendingComplaintDraft;
  complaintRef?: string;
  statusList?: Complaint[];
}

export interface ScamScanRecord {
  id: string;
  ownerId: string;
  channel: 'SMS' | 'WhatsApp' | 'Phone Call' | 'Voice';
  text: string;
  timestamp: string;
  analysis: RiskAnalysis;
}

export interface PayeeCheckRecord {
  id: string;
  ownerId: string;
  recipientName: string;
  upiId: string;
  amount: number;
  timestamp: string;
  analysis: RiskAnalysis;
}

export interface UserSettings {
  language: AppLanguage;
  autoDetectLanguage: boolean;
  voiceResponseEnabled: boolean;
  preferNaturalVoice: boolean;
  voiceId: SentinelVoiceId;
  voiceVolume: number;
  speechSpeed: number;
  typicalSpend: number;
  notifications: {
    scamAlerts: boolean;
    riskyPayments: boolean;
    complaintUpdates: boolean;
  };
}

export interface SecurityEducationTopic {
  id: string;
  title: string;
  subtitle: string;
  riskTag: string;
  howItWorks: string;
  warningSigns: string[];
  howToStaySafe: string[];
  ifAffected: string[];
  testPrompt: string;
}
