export type AppLanguage = 'hinglish' | 'hindi' | 'marathi' | 'english';

export type SpeechLocale = 'hi-IN' | 'en-IN' | 'mr-IN';

export type RiskCategory = 'Low' | 'Medium' | 'High';

export type BinaryRiskLevel = 'safe' | 'risky';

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

export interface RiskAnalysis {
  score: number;
  level: BinaryRiskLevel;
  category: RiskCategory;
  reasons: string[];
  recommendation: string;
  matchedPatterns?: RiskPatternMatch[];
  headline?: string;
  source?: 'message' | 'payee';
  subject?: string;
  amount?: number;
  verificationTier?: VerificationTier;
  requiresExtraConfirmation?: boolean;
  isSimulated?: boolean;
}

export interface Payee {
  id: string;
  name: string;
  upiId: string;
  bankLabel: string;
  category: string;
  isNew: boolean;
  previouslyPaid: boolean;
  previousTxCount: number;
  lastPaidAmount: number | null;
  lastPaidDate: string | null;
  averagePaidAmount: number | null;
  reportedSuspicious: boolean;
  reportCount: number;
  accountAgeDays: number;
  verificationTier: VerificationTier;
  notes: string;
}

export interface Transaction {
  id: string;
  referenceId: string;
  recipient: string;
  upiId: string;
  amount: number;
  date: string;
  time: string;
  type: TransactionType;
  status: TransactionStatus;
  riskCategory: RiskCategory;
  riskScore: number;
  riskReasons: string[];
  location: string;
  note: string;
}

export interface ComplaintHistoryItem {
  status: ComplaintStatus;
  timestamp: string;
  note: string;
  simulated?: boolean;
}

export interface Complaint {
  id: string;
  transactionId: string | null;
  category: string;
  description: string;
  amount: number | null;
  recipient: string;
  status: ComplaintStatus;
  createdAt: string;
  updatedAt: string;
  estimatedResolution: string;
  history: ComplaintHistoryItem[];
}

export interface PendingComplaintDraft {
  category: string;
  description: string;
  amount: number | null;
  transactionId: string | null;
  recipient: string;
  missingFields: Array<'amount' | 'transactionId'>;
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  timestamp: string;
  viaVoice?: boolean;
  language?: AppLanguage;
  intent?: 'scam' | 'payee' | 'complaint_draft' | 'complaint_created' | 'complaint_status' | 'general';
  riskAnalysis?: RiskAnalysis;
  complaintDraft?: PendingComplaintDraft;
  complaint?: Complaint;
  statusList?: Complaint[];
}

export interface ScamScanRecord {
  id: string;
  channel: 'SMS' | 'WhatsApp' | 'Phone Call' | 'Voice';
  text: string;
  timestamp: string;
  analysis: RiskAnalysis;
}

export interface PayeeCheckRecord {
  id: string;
  recipient: string;
  amount: number;
  timestamp: string;
  analysis: RiskAnalysis;
}

export interface UserSettings {
  language: AppLanguage;
  voiceResponseEnabled: boolean;
  speechSpeed: number;
  notifications: {
    scamAlerts: boolean;
    riskyPayments: boolean;
    complaintUpdates: boolean;
  };
}

export interface NotificationItem {
  id: string;
  title: string;
  detail: string;
  timestamp: string;
  severity: 'danger' | 'warning' | 'info' | 'success';
  read: boolean;
  route: string;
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

export interface DemoScenario {
  id: string;
  number: string;
  title: string;
  subtitle: string;
  prompt: string;
  expectedOutcome: string;
}
