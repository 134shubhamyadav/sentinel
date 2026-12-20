import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { onAuthStateChanged, signInWithPopup, signOut, type User } from 'firebase/auth';
import { AuthScreen } from '../components/AuthScreen';
import { LogoutPage } from '../pages/LogoutPage';
import {
  auth,
  db,
  googleProvider,
  handleFirestoreError,
  OperationType,
  testFirestoreConnection,
} from '../lib/firebase';
import {
  analyzePayeeLive,
  analyzeScamLive,
  fetchServerHealth,
  sendAssistantLive,
  type VoiceServiceHealth,
} from '../services/liveApiService';
import type { ParsedCsvTransaction } from '../services/csvParser';
import {
  detectLanguageFromText,
  pauseBrowserTTS,
  resumeBrowserTTS,
  speakWithSentinel,
  stopVoicePlayback,
  type BrowserVoiceInfo,
  type VoiceProviderUsed,
  type VoiceTone,
} from '../services/voiceService';
import {
  SIMULATED_DEMO_COMPLAINTS,
  SIMULATED_DEMO_REPORTS,
  SIMULATED_DEMO_SCANS,
  SIMULATED_DEMO_TRANSACTIONS,
} from '../data/demoScenarios';
import type {
  AppLanguage,
  ChatMessage,
  Complaint,
  ComplaintHistoryItem,
  ComplaintStatus,
  PayeeCheckRecord,
  PayeeReport,
  PendingComplaintDraft,
  RiskAnalysis,
  ScamScanRecord,
  SentinelVoiceId,
  Transaction,
  UserSettings,
} from '../types';
import { formatINR, normalizeAppLanguage } from '../utils/format';

const PREFS_STORAGE_KEY = 'sentinel_voice_prefs_v2';

interface LocalVoicePrefs {
  autoDetectLanguage: boolean;
  preferNaturalVoice: boolean;
  voiceId: SentinelVoiceId;
  voiceVolume: number;
  demoMode: boolean;
}

const VALID_VOICE_IDS: SentinelVoiceId[] = ['priya', 'kavya', 'shruti', 'shreya', 'ritu'];

function normalizeVoiceId(raw: unknown): SentinelVoiceId {
  if (typeof raw === 'string' && VALID_VOICE_IDS.includes(raw as SentinelVoiceId)) {
    return raw as SentinelVoiceId;
  }
  if (raw === 'Zephyr') return 'kavya';
  return 'priya';
}

function loadLocalVoicePrefs(): LocalVoicePrefs {
  try {
    const raw = window.localStorage.getItem(PREFS_STORAGE_KEY);
    if (!raw) throw new Error('empty');
    const parsed = JSON.parse(raw) as Partial<LocalVoicePrefs>;
    return {
      autoDetectLanguage: parsed.autoDetectLanguage ?? false,
      preferNaturalVoice: parsed.preferNaturalVoice ?? true,
      voiceId: normalizeVoiceId(parsed.voiceId),
      voiceVolume:
        typeof parsed.voiceVolume === 'number'
          ? Math.min(1, Math.max(0.1, parsed.voiceVolume))
          : 0.9,
      demoMode: Boolean(parsed.demoMode),
    };
  } catch {
    return {
      autoDetectLanguage: false,
      preferNaturalVoice: true,
      voiceId: 'priya',
      voiceVolume: 0.9,
      demoMode: false,
    };
  }
}

function saveLocalVoicePrefs(prefs: LocalVoicePrefs): void {
  try {
    window.localStorage.setItem(PREFS_STORAGE_KEY, JSON.stringify(prefs));
  } catch {
    // Ignore storage quota errors
  }
}

const DEFAULT_SETTINGS: UserSettings = {
  language: 'english',
  autoDetectLanguage: false,
  voiceResponseEnabled: true,
  preferNaturalVoice: true,
  voiceId: 'priya',
  voiceVolume: 0.9,
  speechSpeed: 1.0,
  typicalSpend: 2500,
  notifications: {
    scamAlerts: true,
    riskyPayments: true,
    complaintUpdates: true,
  },
};

function formatTimestampValue(value: unknown): string {
  if (value instanceof Timestamp) {
    const d = value.toDate();
    return d.toLocaleString('en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  }
  return 'Just now';
}

function formatClockValue(value: unknown): string {
  if (value instanceof Timestamp) {
    const d = value.toDate();
    return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
  }
  const now = new Date();
  return `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
}

function clampStr(value: string, maxLen: number): string {
  return value.trim().slice(0, maxLen);
}

function clampStringList(list: string[], maxItems: number): string[] {
  return list
    .map((s) => clampStr(String(s || ''), 390))
    .filter(Boolean)
    .slice(0, maxItems);
}

function sortByCreatedDesc<T extends { _sortMs?: number }>(items: T[]): T[] {
  return [...items].sort((a, b) => (b._sortMs ?? 0) - (a._sortMs ?? 0));
}

function sortByCreatedAsc<T extends { _sortMs?: number }>(items: T[]): T[] {
  return [...items].sort((a, b) => (a._sortMs ?? 0) - (b._sortMs ?? 0));
}

function toMillis(value: unknown): number {
  if (value instanceof Timestamp) return value.toMillis();
  return Date.now();
}

function makeDocId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 10);
  return `${prefix}_${Date.now()}_${rand}`.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64);
}

interface DerivedMetrics {
  suspiciousMessagesCount: number;
  riskyPaymentsCount: number;
  activeComplaintsCount: number;
  monitoredTransactionsCount: number;
  communityReportsCount: number;
}

interface SentinelContextValue {
  user: User;
  liveAiConfigured: boolean;
  voiceHealth: VoiceServiceHealth | null;
  activeEngine:
    | 'sentinel-slm'
    | 'slm-service-rules'
    | 'groq-free'
    | 'openrouter-free'
    | 'openai-fallback'
    | 'gemini-fallback'
    | 'rule-based-fallback';
  demoMode: boolean;
  setDemoMode: (enabled: boolean) => void;
  scamScans: ScamScanRecord[];
  payeeChecks: PayeeCheckRecord[];
  communityReports: PayeeReport[];
  complaints: Complaint[];
  transactions: Transaction[];
  messages: ChatMessage[];
  activeRiskAnalysis: RiskAnalysis | null;
  settings: UserSettings;
  isSpeaking: boolean;
  isSpeechPaused: boolean;
  speechAmplitude: number;
  activeVoiceProvider: VoiceProviderUsed;
  activeBrowserVoice: BrowserVoiceInfo | null;
  voiceFallbackNotice: string | null;
  clearVoiceFallbackNotice: () => void;
  micMuted: boolean;
  setMicMuted: (muted: boolean) => void;
  pendingNavigationRoute: string | null;
  clearPendingNavigation: () => void;
  assistantBusy: boolean;
  assistantError: string | null;
  metrics: DerivedMetrics;
  pendingAssistantPrompt: { text: string; autoVoice?: boolean } | null;
  clearPendingPrompt: () => void;
  queueAssistantPrompt: (text: string, autoVoice?: boolean) => void;
  clearAssistantError: () => void;
  runScamScan: (channel: ScamScanRecord['channel'], text: string) => Promise<RiskAnalysis>;
  runPayeeCheck: (params: {
    recipientName: string;
    upiId: string;
    amount: number;
    isOddHour: boolean;
  }) => Promise<RiskAnalysis>;
  submitPayeeReport: (input: {
    recipientName: string;
    upiId: string;
    category: string;
    reason: string;
  }) => Promise<void>;
  deleteOwnPayeeReport: (reportId: string) => Promise<void>;
  sendAssistantMessage: (text: string, viaVoice?: boolean) => Promise<void>;
  confirmComplaintDraft: (
    messageId: string,
    override: {
      category: string;
      description: string;
      amount: number | null;
      transactionId: string;
      recipient: string;
    },
  ) => Promise<Complaint>;
  cancelComplaintDraft: (messageId: string) => void;
  createComplaint: (input: {
    category: string;
    description: string;
    amount: number | null;
    transactionId?: string;
    recipient?: string;
  }) => Promise<Complaint>;
  advanceComplaint: (complaintId: string) => Promise<void>;
  loadComplaintEvents: (complaintId: string) => Promise<ComplaintHistoryItem[]>;
  addManualTransaction: (tx: ParsedCsvTransaction) => Promise<Transaction>;
  importCsvTransactions: (rows: ParsedCsvTransaction[]) => Promise<number>;
  deleteTransaction: (txId: string) => Promise<void>;
  updateSettings: (partial: Partial<UserSettings>) => Promise<void>;
  setLanguage: (lang: AppLanguage) => void;
  speakText: (
    text: string,
    opts?: { language?: AppLanguage; tone?: VoiceTone; voice?: SentinelVoiceId },
  ) => void;
  pauseSpeaking: () => void;
  resumeSpeaking: () => void;
  stopSpeaking: () => void;
  clearMyChat: () => Promise<void>;
  clearAllMyRecords: () => Promise<void>;
  signOutUser: () => Promise<void>;
  setActiveRiskAnalysis: (analysis: RiskAnalysis | null) => void;
}

const SentinelContext = createContext<SentinelContextValue | null>(null);

export function SentinelProvider({ children }: { children: React.ReactNode }) {
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [authError, setAuthError] = useState<string | null>(null);
  const [signedOutView, setSignedOutView] = useState(false);
  const [lastLanguage, setLastLanguage] = useState<AppLanguage>('english');
  const [liveAiConfigured, setLiveAiConfigured] = useState(false);
  const [voiceHealth, setVoiceHealth] = useState<VoiceServiceHealth | null>(null);
  const [micMuted, setMicMuted] = useState(false);
  const [pendingNavigationRoute, setPendingNavigationRoute] = useState<string | null>(null);
  const [activeEngine, setActiveEngine] = useState<
    | 'sentinel-slm'
    | 'slm-service-rules'
    | 'groq-free'
    | 'openrouter-free'
    | 'openai-fallback'
    | 'gemini-fallback'
    | 'rule-based-fallback'
  >('rule-based-fallback');

  const [initialPrefs] = useState<LocalVoicePrefs>(() =>
    typeof window !== 'undefined' ? loadLocalVoicePrefs() : {
      autoDetectLanguage: false,
      preferNaturalVoice: true,
      voiceId: 'priya',
      voiceVolume: 0.9,
      demoMode: false,
    },
  );
  const [demoMode, setDemoModeState] = useState<boolean>(initialPrefs.demoMode);
  const [demoComplaintOverrides, setDemoComplaintOverrides] = useState<
    Record<string, { status: ComplaintStatus; events: ComplaintHistoryItem[]; updatedAt: string }>
  >({});
  const [hiddenDemoTxIds, setHiddenDemoTxIds] = useState<Record<string, boolean>>({});
  const [hiddenDemoReportIds, setHiddenDemoReportIds] = useState<Record<string, boolean>>({});
  const [settings, setSettings] = useState<UserSettings>({
    ...DEFAULT_SETTINGS,
    autoDetectLanguage: initialPrefs.autoDetectLanguage,
    preferNaturalVoice: initialPrefs.preferNaturalVoice,
    voiceId: initialPrefs.voiceId,
    voiceVolume: initialPrefs.voiceVolume,
  });
  const [scamScans, setScamScans] = useState<ScamScanRecord[]>([]);
  const [payeeChecks, setPayeeChecks] = useState<PayeeCheckRecord[]>([]);
  const [communityReports, setCommunityReports] = useState<PayeeReport[]>([]);
  const [complaints, setComplaints] = useState<Complaint[]>([]);
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [draftOverrides, setDraftOverrides] = useState<Record<string, PendingComplaintDraft>>({});
  const [cancelledDraftIds, setCancelledDraftIds] = useState<Record<string, boolean>>({});
  const [activeRiskAnalysis, setActiveRiskAnalysis] = useState<RiskAnalysis | null>(null);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [isSpeechPaused, setIsSpeechPaused] = useState(false);
  const [speechAmplitude, setSpeechAmplitude] = useState(0);
  const [activeVoiceProvider, setActiveVoiceProvider] = useState<VoiceProviderUsed>('none');
  const [activeBrowserVoice, setActiveBrowserVoice] = useState<BrowserVoiceInfo | null>(null);
  const [voiceFallbackNotice, setVoiceFallbackNotice] = useState<string | null>(null);
  const [assistantBusy, setAssistantBusy] = useState(false);
  const [assistantError, setAssistantError] = useState<string | null>(null);
  const [pendingAssistantPrompt, setPendingAssistantPrompt] = useState<{
    text: string;
    autoVoice?: boolean;
  } | null>(null);

  useEffect(() => {
    void testFirestoreConnection();
    void fetchServerHealth()
      .then((res) => {
        setLiveAiConfigured(res.liveAiConfigured);
        if (res.activeEngine) setActiveEngine(res.activeEngine);
        if (res.voice) setVoiceHealth(res.voice);
      })
      .catch(() => setLiveAiConfigured(false));

    const unsubscribe = onAuthStateChanged(auth, (nextUser) => {
      setUser(nextUser);
      setAuthReady(true);
    });
    return unsubscribe;
  }, []);

  const uid = user?.uid ?? null;

  // Ensure private user profile document exists in Firestore
  useEffect(() => {
    if (!authReady || !user || !user.email) return;
    const profileRef = doc(db, 'users', user.uid);
    let cancelled = false;

    const ensureProfile = async () => {
      try {
        const snap = await getDoc(profileRef);
        if (cancelled) return;
        if (!snap.exists()) {
          await setDoc(profileRef, {
            ownerId: user.uid,
            displayName: clampStr(user.displayName || user.email?.split('@')[0] || 'User', 120),
            email: clampStr(user.email || '', 200),
            language: DEFAULT_SETTINGS.language,
            voiceResponseEnabled: DEFAULT_SETTINGS.voiceResponseEnabled,
            speechSpeed: DEFAULT_SETTINGS.speechSpeed,
            scamAlerts: DEFAULT_SETTINGS.notifications.scamAlerts,
            riskyPayments: DEFAULT_SETTINGS.notifications.riskyPayments,
            complaintUpdates: DEFAULT_SETTINGS.notifications.complaintUpdates,
            typicalSpend: DEFAULT_SETTINGS.typicalSpend,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        } else {
          const data = snap.data();
          const savedPrefs = loadLocalVoicePrefs();
          setSettings({
            language: normalizeAppLanguage(data.language),
            autoDetectLanguage: savedPrefs.autoDetectLanguage,
            voiceResponseEnabled: Boolean(data.voiceResponseEnabled ?? true),
            preferNaturalVoice: savedPrefs.preferNaturalVoice,
            voiceId: savedPrefs.voiceId,
            voiceVolume: savedPrefs.voiceVolume,
            speechSpeed: Number(data.speechSpeed) || 1.0,
            typicalSpend: Number(data.typicalSpend) || 2500,
            notifications: {
              scamAlerts: Boolean(data.scamAlerts ?? true),
              riskyPayments: Boolean(data.riskyPayments ?? true),
              complaintUpdates: Boolean(data.complaintUpdates ?? true),
            },
          });
        }
      } catch (error) {
        handleFirestoreError(error, OperationType.WRITE, `users/${user.uid}`);
      }
    };

    void ensureProfile();
    return () => {
      cancelled = true;
    };
  }, [authReady, user]);

  // Real-time Firestore listeners (strictly gated on authReady && uid, bounded with limit)
  useEffect(() => {
    if (!authReady || !uid) return;

    const unsubScans = onSnapshot(
      query(collection(db, 'scamScans'), where('ownerId', '==', uid), limit(50)),
      (snap) => {
        const list = snap.docs.map((d) => {
          const data = d.data();
          return {
            id: d.id,
            ownerId: String(data.ownerId),
            channel: data.channel as ScamScanRecord['channel'],
            text: String(data.text || ''),
            timestamp: formatTimestampValue(data.createdAt),
            _sortMs: toMillis(data.createdAt),
            analysis: {
              score: Number(data.score) || 0,
              level: data.level as 'safe' | 'risky',
              category: data.category as 'Low' | 'Medium' | 'High',
              headline: String(data.headline || ''),
              reasons: Array.isArray(data.reasons) ? data.reasons.map(String) : [],
              recommendation: String(data.recommendation || ''),
              source: 'message' as const,
              isSimulated: false,
            },
          };
        });
        setScamScans(sortByCreatedDesc(list));
      },
      (error) => handleFirestoreError(error, OperationType.LIST, 'scamScans'),
    );

    const unsubChecks = onSnapshot(
      query(collection(db, 'payeeChecks'), where('ownerId', '==', uid), limit(50)),
      (snap) => {
        const list = snap.docs.map((d) => {
          const data = d.data();
          return {
            id: d.id,
            ownerId: String(data.ownerId),
            recipientName: String(data.recipientName || ''),
            upiId: String(data.upiId || ''),
            amount: Number(data.amount) || 0,
            timestamp: formatTimestampValue(data.createdAt),
            _sortMs: toMillis(data.createdAt),
            analysis: {
              score: Number(data.score) || 0,
              level: data.level as 'safe' | 'risky',
              category: data.category as 'Low' | 'Medium' | 'High',
              verificationTier: data.verificationTier,
              communityReportCount: Number(data.communityReportCount) || 0,
              reasons: Array.isArray(data.reasons) ? data.reasons.map(String) : [],
              recommendation: String(data.recommendation || ''),
              subject: String(data.recipientName || ''),
              amount: Number(data.amount) || 0,
              source: 'payee' as const,
              requiresExtraConfirmation: data.category === 'High',
              isSimulated: false,
            },
          };
        });
        setPayeeChecks(sortByCreatedDesc(list));
      },
      (error) => handleFirestoreError(error, OperationType.LIST, 'payeeChecks'),
    );

    const unsubReports = onSnapshot(
      query(collection(db, 'payeeReports'), where('isPublicSignal', '==', true), limit(100)),
      (snap) => {
        const list = snap.docs.map((d) => {
          const data = d.data();
          return {
            id: d.id,
            ownerId: String(data.ownerId),
            upiIdNormalized: String(data.upiIdNormalized || ''),
            recipientName: String(data.recipientName || ''),
            category: String(data.category || ''),
            reason: String(data.reason || ''),
            isPublicSignal: Boolean(data.isPublicSignal),
            createdAt: formatTimestampValue(data.createdAt),
            _sortMs: toMillis(data.createdAt),
          };
        });
        setCommunityReports(sortByCreatedDesc(list));
      },
      (error) => handleFirestoreError(error, OperationType.LIST, 'payeeReports'),
    );

    const unsubComplaints = onSnapshot(
      query(collection(db, 'complaints'), where('ownerId', '==', uid), limit(50)),
      (snap) => {
        const list = snap.docs.map((d) => {
          const data = d.data();
          return {
            id: d.id,
            ownerId: String(data.ownerId),
            referenceCode: String(data.referenceCode || ''),
            transactionId: String(data.transactionId || ''),
            category: String(data.category || ''),
            description: String(data.description || ''),
            amount: data.hasAmount ? Number(data.amount) : null,
            recipient: String(data.recipient || ''),
            status: data.status as ComplaintStatus,
            createdAt: formatTimestampValue(data.createdAt),
            updatedAt: formatTimestampValue(data.updatedAt),
            _sortMs: toMillis(data.createdAt),
            events: [] as ComplaintHistoryItem[],
          };
        });
        setComplaints(sortByCreatedDesc(list));
      },
      (error) => handleFirestoreError(error, OperationType.LIST, 'complaints'),
    );

    const unsubTransactions = onSnapshot(
      query(collection(db, 'transactions'), where('ownerId', '==', uid), limit(100)),
      (snap) => {
        const list = snap.docs.map((d) => {
          const data = d.data();
          return {
            id: d.id,
            ownerId: String(data.ownerId),
            referenceId: String(data.referenceId || ''),
            recipient: String(data.recipient || ''),
            upiId: String(data.upiId || ''),
            amount: Number(data.amount) || 0,
            txDate: String(data.txDate || ''),
            type: data.type as Transaction['type'],
            status: data.status as Transaction['status'],
            riskCategory: data.riskCategory as Transaction['riskCategory'],
            riskScore: Number(data.riskScore) || 0,
            riskReasons: Array.isArray(data.riskReasons) ? data.riskReasons.map(String) : [],
            source: data.source as 'manual' | 'csv',
            note: String(data.note || ''),
            createdAt: formatTimestampValue(data.createdAt),
            _sortMs: toMillis(data.createdAt),
          };
        });
        setTransactions(sortByCreatedDesc(list));
      },
      (error) => handleFirestoreError(error, OperationType.LIST, 'transactions'),
    );

    const unsubMessages = onSnapshot(
      query(collection(db, 'messages'), where('ownerId', '==', uid), limit(80)),
      (snap) => {
        const list = snap.docs.map((d) => {
          const data = d.data();
          const hasRisk = Boolean(data.hasRisk);
          return {
            id: d.id,
            role: data.role as 'user' | 'assistant',
            text: String(data.text || ''),
            timestamp: formatClockValue(data.createdAt),
            viaVoice: Boolean(data.viaVoice),
            language: normalizeAppLanguage(data.language),
            intent: data.intent as ChatMessage['intent'],
            complaintRef: String(data.complaintRef || '') || undefined,
            _sortMs: toMillis(data.createdAt),
            riskAnalysis: hasRisk
              ? {
                  score: Number(data.riskScore) || 0,
                  level: ((Number(data.riskScore) || 0) >= 30 ? 'risky' : 'safe') as 'risky' | 'safe',
                  category: data.riskCategory as 'Low' | 'Medium' | 'High',
                  headline: String(data.riskHeadline || ''),
                  reasons: Array.isArray(data.riskReasons) ? data.riskReasons.map(String) : [],
                  recommendation: String(data.riskRecommendation || ''),
                  source: (data.intent === 'payee' ? 'payee' : 'message') as 'payee' | 'message',
                  isSimulated: false,
                }
              : undefined,
          };
        });
        setMessages(sortByCreatedAsc(list));
      },
      (error) => handleFirestoreError(error, OperationType.LIST, 'messages'),
    );

    return () => {
      unsubScans();
      unsubChecks();
      unsubReports();
      unsubComplaints();
      unsubTransactions();
      unsubMessages();
    };
  }, [authReady, uid]);

  const clearVoiceFallbackNotice = useCallback(() => {
    setVoiceFallbackNotice(null);
  }, []);

  const stopSpeaking = useCallback(() => {
    stopVoicePlayback();
    setIsSpeaking(false);
    setIsSpeechPaused(false);
    setSpeechAmplitude(0);
  }, []);

  const pauseSpeaking = useCallback(() => {
    const paused = pauseBrowserTTS();
    if (paused) {
      setIsSpeechPaused(true);
      setSpeechAmplitude(0);
    }
  }, []);

  const resumeSpeaking = useCallback(() => {
    const resumed = resumeBrowserTTS((level) => setSpeechAmplitude(level));
    if (resumed) {
      setIsSpeechPaused(false);
    }
  }, []);

  const setDemoMode = useCallback(
    (enabled: boolean) => {
      setDemoModeState(enabled);
      saveLocalVoicePrefs({
        autoDetectLanguage: settings.autoDetectLanguage,
        preferNaturalVoice: settings.preferNaturalVoice,
        voiceId: settings.voiceId,
        voiceVolume: settings.voiceVolume,
        demoMode: enabled,
      });
    },
    [settings.autoDetectLanguage, settings.preferNaturalVoice, settings.voiceId, settings.voiceVolume],
  );

  const speakText = useCallback(
    (
      text: string,
      opts?: { language?: AppLanguage; tone?: VoiceTone; voice?: SentinelVoiceId },
    ) => {
      if (!settings.voiceResponseEnabled && !opts) return;
      const targetLang = opts?.language ?? settings.language;
      setIsSpeechPaused(false);
      setVoiceFallbackNotice(null);
      setActiveBrowserVoice(null);
      void speakWithSentinel({
        text,
        language: targetLang,
        voice: opts?.voice ?? settings.voiceId,
        tone: opts?.tone ?? 'friendly',
        speed: settings.speechSpeed,
        volume: settings.voiceVolume,
        preferNaturalVoice: false,
        onVoiceInfo: (info) => {
          setActiveBrowserVoice(info);
          setVoiceFallbackNotice(info.notice);
        },
        onStart: (provider) => {
          setIsSpeaking(true);
          setIsSpeechPaused(false);
          setActiveVoiceProvider(provider);
        },
        onAmplitude: (level) => setSpeechAmplitude(level),
        onEnd: () => {
          setIsSpeaking(false);
          setIsSpeechPaused(false);
          setSpeechAmplitude(0);
        },
      });
    },
    [
      settings.language,
      settings.speechSpeed,
      settings.voiceId,
      settings.voiceResponseEnabled,
      settings.voiceVolume,
    ],
  );

  const handleSignIn = useCallback(async () => {
    setAuthError(null);
    try {
      await signInWithPopup(auth, googleProvider);
      setSignedOutView(false);
      if (typeof window !== 'undefined' && window.location.pathname === '/logout') {
        window.history.replaceState({}, '', '/');
      }
    } catch (error) {
      setAuthError(error instanceof Error ? error.message : 'Google sign-in failed.');
    }
  }, []);

  const signOutUser = useCallback(async () => {
    stopSpeaking();
    setLastLanguage(settings.language);
    setSignedOutView(true);
    if (typeof window !== 'undefined' && window.location.pathname !== '/logout') {
      window.history.replaceState({}, '', '/logout');
    }
    await signOut(auth);
  }, [settings.language, stopSpeaking]);

  const updateSettings = useCallback(
    async (partial: Partial<UserSettings>) => {
      if (!user) return;
      const merged: UserSettings = {
        ...settings,
        ...partial,
        notifications: partial.notifications
          ? { ...settings.notifications, ...partial.notifications }
          : settings.notifications,
      };
      setSettings(merged);
      saveLocalVoicePrefs({
        autoDetectLanguage: merged.autoDetectLanguage,
        preferNaturalVoice: merged.preferNaturalVoice,
        voiceId: merged.voiceId,
        voiceVolume: merged.voiceVolume,
        demoMode,
      });
      const ref = doc(db, 'users', user.uid);
      try {
        await updateDoc(ref, {
          language: merged.language,
          voiceResponseEnabled: merged.voiceResponseEnabled,
          speechSpeed: Math.min(1.6, Math.max(0.5, merged.speechSpeed)),
          scamAlerts: merged.notifications.scamAlerts,
          riskyPayments: merged.notifications.riskyPayments,
          complaintUpdates: merged.notifications.complaintUpdates,
          typicalSpend: Math.min(10000000, Math.max(100, merged.typicalSpend)),
          updatedAt: serverTimestamp(),
        });
      } catch (error) {
        handleFirestoreError(error, OperationType.UPDATE, `users/${user.uid}`);
      }
    },
    [demoMode, settings, user],
  );

  const setLanguage = useCallback(
    (language: AppLanguage) => {
      void updateSettings({ language });
    },
    [updateSettings],
  );

  const runScamScan = useCallback(
    async (channel: ScamScanRecord['channel'], text: string): Promise<RiskAnalysis> => {
      if (!user) throw new Error('Please sign in first.');
      const analysis = await analyzeScamLive(text, channel, settings.language);
      setActiveRiskAnalysis(analysis);

      const scanId = makeDocId('scan');
      try {
        await setDoc(doc(db, 'scamScans', scanId), {
          ownerId: user.uid,
          channel,
          text: clampStr(text, 2000),
          score: analysis.score,
          level: analysis.level,
          category: analysis.category,
          headline: clampStr(analysis.headline || 'Risk analysis', 200),
          reasons: clampStringList(analysis.reasons, 12),
          recommendation: clampStr(analysis.recommendation, 1200),
          createdAt: serverTimestamp(),
        });
      } catch (error) {
        handleFirestoreError(error, OperationType.CREATE, `scamScans/${scanId}`);
      }
      return analysis;
    },
    [settings.language, user],
  );

  const evaluateTxRiskLocal = useCallback(
    (recipient: string, upiId: string, amount: number): {
      riskScore: number;
      riskCategory: 'Low' | 'Medium' | 'High';
      riskReasons: string[];
      status: Transaction['status'];
    } => {
      const normalizedUpi = (upiId || recipient).trim().toLowerCase();
      const matchingReports = communityReports.filter(
        (r) =>
          (upiId && r.upiIdNormalized === normalizedUpi) ||
          r.recipientName.toLowerCase() === recipient.trim().toLowerCase(),
      );

      let score = 0;
      const reasons: string[] = [];

      if (matchingReports.length > 0) {
        score += Math.min(70, 45 + matchingReports.length * 10);
        reasons.push(
          `${matchingReports.length} live community fraud report(s) matched this recipient/UPI.`,
        );
      }

      const avg =
        transactions.length > 0
          ? transactions.reduce((acc, t) => acc + t.amount, 0) / transactions.length
          : settings.typicalSpend;

      if (avg > 0 && amount >= avg * 3 && amount >= 3000) {
        score += 24;
        reasons.push(
          `Amount ${formatINR(amount)} is over 3x your average spend (${formatINR(Math.round(avg))}).`,
        );
      }

      const bounded = Math.min(100, Math.round(score));
      const riskCategory: 'Low' | 'Medium' | 'High' =
        bounded >= 60 ? 'High' : bounded >= 30 ? 'Medium' : 'Low';
      if (reasons.length === 0) {
        reasons.push('No live community fraud reports matched and amount fits your baseline.');
      }

      return {
        riskScore: bounded,
        riskCategory,
        riskReasons: reasons,
        status: riskCategory === 'High' ? 'Flagged' : 'Completed',
      };
    },
    [communityReports, settings.typicalSpend, transactions],
  );

  const runPayeeCheck = useCallback(
    async (params: {
      recipientName: string;
      upiId: string;
      amount: number;
      isOddHour: boolean;
    }): Promise<RiskAnalysis> => {
      if (!user) throw new Error('Please sign in first.');
      const normalizedUpi = params.upiId.trim().toLowerCase();
      const normalizedName = params.recipientName.trim().toLowerCase();

      const matchingReports = communityReports.filter(
        (r) =>
          (normalizedUpi && r.upiIdNormalized === normalizedUpi) ||
          r.recipientName.toLowerCase() === normalizedName ||
          (normalizedName.length >= 3 && r.recipientName.toLowerCase().includes(normalizedName)),
      );

      const previousTxCount = transactions.filter(
        (t) =>
          (normalizedUpi && t.upiId.toLowerCase() === normalizedUpi) ||
          t.recipient.toLowerCase() === normalizedName,
      ).length;

      const avgSpend =
        transactions.length > 0
          ? Math.round(transactions.reduce((acc, t) => acc + t.amount, 0) / transactions.length)
          : settings.typicalSpend;

      const analysis = await analyzePayeeLive({
        recipientName: params.recipientName,
        upiId: params.upiId,
        amount: params.amount,
        language: settings.language,
        previousTxCount,
        averageUserSpend: avgSpend,
        communityReportCount: matchingReports.length,
        reportReasons: matchingReports.slice(0, 5).map((r) => r.reason),
        isOddHour: params.isOddHour,
      });

      setActiveRiskAnalysis(analysis);

      const checkId = makeDocId('chk');
      try {
        await setDoc(doc(db, 'payeeChecks', checkId), {
          ownerId: user.uid,
          recipientName: clampStr(params.recipientName, 120),
          upiId: clampStr(params.upiId, 120),
          amount: Math.max(1, Math.round(params.amount)),
          score: analysis.score,
          level: analysis.level,
          category: analysis.category,
          verificationTier: analysis.verificationTier ?? 'Unverified recipient',
          communityReportCount: matchingReports.length,
          reasons: clampStringList(analysis.reasons, 12),
          recommendation: clampStr(analysis.recommendation, 1200),
          createdAt: serverTimestamp(),
        });
      } catch (error) {
        handleFirestoreError(error, OperationType.CREATE, `payeeChecks/${checkId}`);
      }

      return analysis;
    },
    [communityReports, settings.language, settings.typicalSpend, transactions, user],
  );

  const submitPayeeReport = useCallback(
    async (input: {
      recipientName: string;
      upiId: string;
      category: string;
      reason: string;
    }) => {
      if (!user) throw new Error('Please sign in first.');
      const normalizedUpi = (input.upiId || input.recipientName).trim().toLowerCase();
      const reportId = makeDocId('rpt');
      try {
        await setDoc(doc(db, 'payeeReports', reportId), {
          ownerId: user.uid,
          upiIdNormalized: clampStr(normalizedUpi, 120),
          recipientName: clampStr(input.recipientName, 120),
          category: clampStr(input.category, 80),
          reason: clampStr(input.reason, 600),
          isPublicSignal: true,
          createdAt: serverTimestamp(),
        });
      } catch (error) {
        handleFirestoreError(error, OperationType.CREATE, `payeeReports/${reportId}`);
      }
    },
    [user],
  );

  const deleteOwnPayeeReport = useCallback(async (reportId: string) => {
    if (reportId.startsWith('demo-')) {
      setHiddenDemoReportIds((prev) => ({ ...prev, [reportId]: true }));
      return;
    }
    try {
      await deleteDoc(doc(db, 'payeeReports', reportId));
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `payeeReports/${reportId}`);
    }
  }, []);

  const createComplaint = useCallback(
    async (input: {
      category: string;
      description: string;
      amount: number | null;
      transactionId?: string;
      recipient?: string;
    }): Promise<Complaint> => {
      if (!user) throw new Error('Please sign in first.');
      const complaintId = makeDocId('cmp');
      const eventId = makeDocId('evt');
      const randomSuffix = Math.floor(1000 + Math.random() * 9000);
      const referenceCode = `CMP${randomSuffix}`;
      const hasAmount = typeof input.amount === 'number' && Number.isFinite(input.amount) && input.amount > 0;
      const numericAmount = hasAmount ? Math.round(input.amount as number) : 0;

      const batch = writeBatch(db);
      const cmpRef = doc(db, 'complaints', complaintId);
      const evtRef = doc(db, 'complaints', complaintId, 'events', eventId);

      batch.set(cmpRef, {
        ownerId: user.uid,
        referenceCode,
        category: clampStr(input.category || 'Unauthorized Transaction', 80),
        description: clampStr(input.description, 2000),
        amount: numericAmount,
        hasAmount,
        transactionId: clampStr(input.transactionId || '', 64),
        recipient: clampStr(input.recipient || 'Reported Merchant / Payee', 120),
        status: 'Received',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      batch.set(evtRef, {
        ownerId: user.uid,
        status: 'Received',
        note: clampStr(
          `Complaint ${referenceCode} registered live${input.transactionId ? ` for ${input.transactionId}` : ''}.`,
          600,
        ),
        createdAt: serverTimestamp(),
      });

      try {
        await batch.commit();
      } catch (error) {
        handleFirestoreError(error, OperationType.WRITE, `complaints/${complaintId}`);
      }

      return {
        id: complaintId,
        ownerId: user.uid,
        referenceCode,
        transactionId: input.transactionId || '',
        category: input.category,
        description: input.description,
        amount: hasAmount ? numericAmount : null,
        recipient: input.recipient || 'Reported Merchant / Payee',
        status: 'Received',
        createdAt: 'Just now',
        updatedAt: 'Just now',
        events: [
          {
            id: eventId,
            status: 'Received',
            timestamp: 'Just now',
            note: `Complaint ${referenceCode} registered live.`,
          },
        ],
      };
    },
    [user],
  );

  const advanceComplaint = useCallback(
    async (complaintId: string) => {
      if (!user) return;
      if (complaintId.startsWith('demo-')) {
        const base = SIMULATED_DEMO_COMPLAINTS.find((c) => c.id === complaintId);
        if (!base) return;
        const currentStatus = demoComplaintOverrides[complaintId]?.status ?? base.status;
        if (currentStatus === 'Resolved') return;
        const nextStatus: ComplaintStatus =
          currentStatus === 'Received' ? 'Under Review' : 'Resolved';
        const existingEvents = demoComplaintOverrides[complaintId]?.events ?? base.events;
        const newEvent: ComplaintHistoryItem = {
          id: makeDocId('demoevt'),
          status: nextStatus,
          timestamp: 'Just now (simulated)',
          note:
            nextStatus === 'Under Review'
              ? 'Simulated demo progression: moved to Under Review (not stored in Firestore).'
              : 'Simulated demo progression: marked Resolved and locked locally.',
        };
        setDemoComplaintOverrides((prev) => ({
          ...prev,
          [complaintId]: {
            status: nextStatus,
            updatedAt: 'Just now (simulated)',
            events: [...existingEvents, newEvent],
          },
        }));
        return;
      }

      const target = complaints.find((c) => c.id === complaintId);
      if (!target || target.status === 'Resolved') return;
      const nextStatus: ComplaintStatus =
        target.status === 'Received' ? 'Under Review' : 'Resolved';
      const eventId = makeDocId('evt');

      const batch = writeBatch(db);
      const cmpRef = doc(db, 'complaints', complaintId);
      const evtRef = doc(db, 'complaints', complaintId, 'events', eventId);

      batch.update(cmpRef, {
        status: nextStatus,
        updatedAt: serverTimestamp(),
      });

      batch.set(evtRef, {
        ownerId: user.uid,
        status: nextStatus,
        note:
          nextStatus === 'Under Review'
            ? 'Status updated to Under Review.'
            : 'Status marked Resolved and locked.',
        createdAt: serverTimestamp(),
      });

      try {
        await batch.commit();
      } catch (error) {
        handleFirestoreError(error, OperationType.UPDATE, `complaints/${complaintId}`);
      }
    },
    [complaints, demoComplaintOverrides, user],
  );

  const loadComplaintEvents = useCallback(
    async (complaintId: string): Promise<ComplaintHistoryItem[]> => {
      if (complaintId.startsWith('demo-')) {
        const override = demoComplaintOverrides[complaintId];
        if (override) return override.events;
        const base = SIMULATED_DEMO_COMPLAINTS.find((c) => c.id === complaintId);
        return base?.events ?? [];
      }

      const eventsPath = `complaints/${complaintId}/events`;
      try {
        const snap = await getDocs(query(collection(db, eventsPath), limit(25)));
        const list = snap.docs.map((d) => {
          const data = d.data();
          return {
            id: d.id,
            status: data.status as ComplaintStatus,
            timestamp: formatTimestampValue(data.createdAt),
            note: String(data.note || ''),
            _sortMs: toMillis(data.createdAt),
          };
        });
        return sortByCreatedAsc(list).map(({ id, status, timestamp, note }) => ({
          id,
          status,
          timestamp,
          note,
        }));
      } catch (error) {
        handleFirestoreError(error, OperationType.LIST, eventsPath);
      }
    },
    [demoComplaintOverrides],
  );

  const persistMessage = useCallback(
    async (msg: {
      role: 'user' | 'assistant';
      text: string;
      intent: NonNullable<ChatMessage['intent']>;
      viaVoice: boolean;
      riskAnalysis?: RiskAnalysis;
      complaintRef?: string;
    }): Promise<string> => {
      if (!user) return makeDocId('msg');
      const messageId = makeDocId('msg');
      try {
        await setDoc(doc(db, 'messages', messageId), {
          ownerId: user.uid,
          role: msg.role,
          text: clampStr(msg.text, 3000),
          intent: msg.intent,
          viaVoice: msg.viaVoice,
          language: settings.language,
          createdAt: serverTimestamp(),
          hasRisk: Boolean(msg.riskAnalysis),
          riskScore: msg.riskAnalysis ? msg.riskAnalysis.score : 0,
          riskCategory: msg.riskAnalysis ? msg.riskAnalysis.category : 'Low',
          riskHeadline: msg.riskAnalysis ? clampStr(msg.riskAnalysis.headline || '', 200) : '',
          riskReasons: msg.riskAnalysis ? clampStringList(msg.riskAnalysis.reasons, 12) : [],
          riskRecommendation: msg.riskAnalysis
            ? clampStr(msg.riskAnalysis.recommendation, 1200)
            : '',
          complaintRef: clampStr(msg.complaintRef || '', 32),
        });
      } catch (error) {
        handleFirestoreError(error, OperationType.CREATE, `messages/${messageId}`);
      }
      return messageId;
    },
    [settings.language, user],
  );

  const sendAssistantMessage = useCallback(
    async (text: string, viaVoice = false) => {
      if (!user) return;
      const trimmed = text.trim();
      if (!trimmed) return;

      setAssistantBusy(true);
      setAssistantError(null);

      try {
        await persistMessage({
          role: 'user',
          text: trimmed,
          intent: 'general',
          viaVoice,
        });

        const inferredLang = settings.autoDetectLanguage
          ? detectLanguageFromText(trimmed, settings.language)
          : settings.language;

        const apiResp = await sendAssistantLive({
          message: trimmed,
          language: inferredLang,
          autoDetectLanguage: settings.autoDetectLanguage,
          complaints: demoMode ? [...complaints, ...SIMULATED_DEMO_COMPLAINTS] : complaints,
          communityReports: demoMode
            ? [...communityReports, ...SIMULATED_DEMO_REPORTS]
            : communityReports,
          userTransactions: demoMode
            ? [...transactions, ...SIMULATED_DEMO_TRANSACTIONS]
            : transactions,
        });

        const replyLang = apiResp.detectedLanguage ?? inferredLang;
        const replyTone: VoiceTone =
          apiResp.tone ??
          (apiResp.riskScore >= 60
            ? 'protective'
            : apiResp.intent === 'complaint_draft'
              ? 'empathetic'
              : 'friendly');

        const riskAnalysis: RiskAnalysis | undefined = apiResp.hasRisk
          ? {
              score: apiResp.riskScore,
              level: apiResp.riskLevel,
              category: apiResp.riskCategory,
              headline: apiResp.riskHeadline,
              reasons: apiResp.riskReasons,
              evidencePhrases: apiResp.evidencePhrases,
              recommendation: apiResp.riskRecommendation,
              needsReview: apiResp.needsReview,
              engineSource: apiResp.engineSource,
              promptInjectionDetected: apiResp.promptInjectionDetected,
              subject: apiResp.subject || undefined,
              amount: apiResp.amount ?? undefined,
              source: apiResp.intent === 'payee' ? 'payee' : 'message',
              isSimulated: demoMode,
            }
          : undefined;

        if (riskAnalysis) {
          setActiveRiskAnalysis(riskAnalysis);
        }

        const assistantMsgId = await persistMessage({
          role: 'assistant',
          text: apiResp.reply,
          intent: apiResp.intent,
          viaVoice: false,
          riskAnalysis,
        });

        if (apiResp.intent === 'scam' && riskAnalysis && !demoMode) {
          await setDoc(doc(db, 'scamScans', makeDocId('scan')), {
            ownerId: user.uid,
            channel: viaVoice ? 'Voice' : 'SMS',
            text: clampStr(trimmed, 2000),
            score: riskAnalysis.score,
            level: riskAnalysis.level,
            category: riskAnalysis.category,
            headline: clampStr(riskAnalysis.headline || 'Risk analysis', 200),
            reasons: clampStringList(riskAnalysis.reasons, 12),
            recommendation: clampStr(riskAnalysis.recommendation, 1200),
            createdAt: serverTimestamp(),
          });
        } else if (apiResp.intent === 'payee' && riskAnalysis && !demoMode) {
          await setDoc(doc(db, 'payeeChecks', makeDocId('chk')), {
            ownerId: user.uid,
            recipientName: clampStr(apiResp.subject || 'Recipient', 120),
            upiId: '',
            amount: Math.max(1, apiResp.amount ?? 1),
            score: riskAnalysis.score,
            level: riskAnalysis.level,
            category: riskAnalysis.category,
            verificationTier: 'Unverified recipient',
            communityReportCount: communityReports.filter((r) =>
              apiResp.subject
                ? r.recipientName.toLowerCase().includes(apiResp.subject.toLowerCase())
                : false,
            ).length,
            reasons: clampStringList(riskAnalysis.reasons, 12),
            recommendation: clampStr(riskAnalysis.recommendation, 1200),
            createdAt: serverTimestamp(),
          });
        } else if (apiResp.intent === 'complaint_draft') {
          setDraftOverrides((prev) => ({
            ...prev,
            [assistantMsgId]: {
              category: apiResp.complaintCategory || 'Unauthorized Transaction',
              description: trimmed,
              amount: apiResp.amount,
              transactionId: apiResp.complaintTransactionId || '',
              recipient: apiResp.complaintRecipient || '',
            },
          }));
        }

        if (apiResp.navigationRoute) {
          setPendingNavigationRoute(apiResp.navigationRoute);
        }

        if (settings.voiceResponseEnabled) {
          speakText(apiResp.spokenText || apiResp.reply, {
            language: replyLang,
            tone: replyTone,
          });
        }
      } catch (error) {
        setAssistantError(
          error instanceof Error ? error.message : 'Unable to reach live assistant service.',
        );
      } finally {
        setAssistantBusy(false);
      }
    },
    [
      communityReports,
      complaints,
      demoMode,
      persistMessage,
      settings.autoDetectLanguage,
      settings.language,
      settings.voiceResponseEnabled,
      speakText,
      transactions,
      user,
    ],
  );

  const confirmComplaintDraft = useCallback(
    async (
      messageId: string,
      override: {
        category: string;
        description: string;
        amount: number | null;
        transactionId: string;
        recipient: string;
      },
    ) => {
      const created = await createComplaint(override);
      setCancelledDraftIds((prev) => ({ ...prev, [messageId]: true }));
      const reply = `Complaint ${created.referenceCode} has been saved live with status "Received". Track updates in Complaints & Tracking. For unauthorized fraud, call 1930 immediately.`;
      await persistMessage({
        role: 'assistant',
        text: reply,
        intent: 'complaint_created',
        viaVoice: false,
        complaintRef: created.referenceCode,
      });
      speakText(reply);
      return created;
    },
    [createComplaint, persistMessage, speakText],
  );

  const cancelComplaintDraft = useCallback((messageId: string) => {
    setCancelledDraftIds((prev) => ({ ...prev, [messageId]: true }));
  }, []);

  const addManualTransaction = useCallback(
    async (tx: ParsedCsvTransaction): Promise<Transaction> => {
      if (!user) throw new Error('Please sign in first.');
      const txId = makeDocId('tx');
      const risk = evaluateTxRiskLocal(tx.recipient, tx.upiId, tx.amount);
      const finalStatus = risk.riskCategory === 'High' ? 'Flagged' : tx.status;

      try {
        await setDoc(doc(db, 'transactions', txId), {
          ownerId: user.uid,
          referenceId: clampStr(tx.referenceId, 64),
          recipient: clampStr(tx.recipient, 120),
          upiId: clampStr(tx.upiId, 120),
          amount: Math.max(0, Math.round(tx.amount)),
          txDate: clampStr(tx.txDate, 32),
          type: tx.type,
          status: finalStatus,
          riskCategory: risk.riskCategory,
          riskScore: risk.riskScore,
          riskReasons: clampStringList(risk.riskReasons, 10),
          source: 'manual',
          note: clampStr(tx.note, 400),
          createdAt: serverTimestamp(),
        });
      } catch (error) {
        handleFirestoreError(error, OperationType.CREATE, `transactions/${txId}`);
      }

      return {
        id: txId,
        ownerId: user.uid,
        referenceId: tx.referenceId,
        recipient: tx.recipient,
        upiId: tx.upiId,
        amount: tx.amount,
        txDate: tx.txDate,
        type: tx.type,
        status: finalStatus,
        riskCategory: risk.riskCategory,
        riskScore: risk.riskScore,
        riskReasons: risk.riskReasons,
        source: 'manual',
        note: tx.note,
        createdAt: 'Just now',
      };
    },
    [evaluateTxRiskLocal, user],
  );

  const importCsvTransactions = useCallback(
    async (rows: ParsedCsvTransaction[]): Promise<number> => {
      if (!user) throw new Error('Please sign in first.');
      const limited = rows.slice(0, 50);
      const batch = writeBatch(db);

      for (const tx of limited) {
        const txId = makeDocId('tx');
        const risk = evaluateTxRiskLocal(tx.recipient, tx.upiId, tx.amount);
        const finalStatus = risk.riskCategory === 'High' ? 'Flagged' : tx.status;

        batch.set(doc(db, 'transactions', txId), {
          ownerId: user.uid,
          referenceId: clampStr(tx.referenceId, 64),
          recipient: clampStr(tx.recipient, 120),
          upiId: clampStr(tx.upiId, 120),
          amount: Math.max(0, Math.round(tx.amount)),
          txDate: clampStr(tx.txDate, 32),
          type: tx.type,
          status: finalStatus,
          riskCategory: risk.riskCategory,
          riskScore: risk.riskScore,
          riskReasons: clampStringList(risk.riskReasons, 10),
          source: 'csv',
          note: clampStr(tx.note || 'Imported via CSV', 400),
          createdAt: serverTimestamp(),
        });
      }

      try {
        await batch.commit();
      } catch (error) {
        handleFirestoreError(error, OperationType.WRITE, 'transactions');
      }
      return limited.length;
    },
    [evaluateTxRiskLocal, user],
  );

  const deleteTransaction = useCallback(async (txId: string) => {
    if (txId.startsWith('demo-')) {
      setHiddenDemoTxIds((prev) => ({ ...prev, [txId]: true }));
      return;
    }
    try {
      await deleteDoc(doc(db, 'transactions', txId));
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `transactions/${txId}`);
    }
  }, []);

  const clearMyChat = useCallback(async () => {
    if (!user) return;
    stopSpeaking();
    const snap = await getDocs(
      query(collection(db, 'messages'), where('ownerId', '==', user.uid), limit(100)),
    );
    const batch = writeBatch(db);
    snap.docs.forEach((d) => batch.delete(d.ref));
    await batch.commit();
    setActiveRiskAnalysis(null);
    setDraftOverrides({});
    setCancelledDraftIds({});
  }, [stopSpeaking, user]);

  const clearAllMyRecords = useCallback(async () => {
    if (!user) return;
    stopSpeaking();
    const names = ['scamScans', 'payeeChecks', 'transactions', 'messages'];
    for (const colName of names) {
      const snap = await getDocs(
        query(collection(db, colName), where('ownerId', '==', user.uid), limit(100)),
      );
      if (!snap.empty) {
        const batch = writeBatch(db);
        snap.docs.forEach((d) => batch.delete(d.ref));
        await batch.commit();
      }
    }
    setActiveRiskAnalysis(null);
    setDraftOverrides({});
    setCancelledDraftIds({});
  }, [stopSpeaking, user]);

  const queueAssistantPrompt = useCallback((text: string, autoVoice = false) => {
    setPendingAssistantPrompt({ text, autoVoice });
  }, []);

  const clearPendingPrompt = useCallback(() => {
    setPendingAssistantPrompt(null);
  }, []);

  // Merge transient complaint drafts into messages for rendering
  const hydratedMessages = useMemo<ChatMessage[]>(() => {
    return messages.map((m) => {
      if (cancelledDraftIds[m.id]) return { ...m, complaintDraft: undefined };
      const draft = draftOverrides[m.id];
      if (draft) return { ...m, complaintDraft: draft };
      return m;
    });
  }, [cancelledDraftIds, draftOverrides, messages]);

  const effectiveScamScans = useMemo(
    () => (demoMode ? [...scamScans, ...SIMULATED_DEMO_SCANS] : scamScans),
    [demoMode, scamScans],
  );
  const effectiveCommunityReports = useMemo(() => {
    if (!demoMode) return communityReports;
    const demoVisible = SIMULATED_DEMO_REPORTS.filter((r) => !hiddenDemoReportIds[r.id]);
    return [...communityReports, ...demoVisible];
  }, [communityReports, demoMode, hiddenDemoReportIds]);
  const effectiveTransactions = useMemo(() => {
    if (!demoMode) return transactions;
    const demoVisible = SIMULATED_DEMO_TRANSACTIONS.filter((t) => !hiddenDemoTxIds[t.id]);
    return [...transactions, ...demoVisible];
  }, [demoMode, hiddenDemoTxIds, transactions]);
  const effectiveComplaints = useMemo(() => {
    if (!demoMode) return complaints;
    const demoHydrated = SIMULATED_DEMO_COMPLAINTS.map((c) => {
      const ov = demoComplaintOverrides[c.id];
      return ov ? { ...c, status: ov.status, events: ov.events, updatedAt: ov.updatedAt } : c;
    });
    return [...complaints, ...demoHydrated];
  }, [complaints, demoComplaintOverrides, demoMode]);

  const metrics = useMemo<DerivedMetrics>(() => {
    const suspiciousMessagesCount = effectiveScamScans.filter(
      (s) => s.analysis.level === 'risky',
    ).length;
    const flaggedTx = effectiveTransactions.filter(
      (t) => t.status === 'Flagged' || t.riskCategory === 'High',
    ).length;
    const flaggedPayeeChecks = payeeChecks.filter((p) => p.analysis.level === 'risky').length;
    return {
      suspiciousMessagesCount,
      riskyPaymentsCount: flaggedTx + flaggedPayeeChecks,
      activeComplaintsCount: effectiveComplaints.filter((c) => c.status !== 'Resolved').length,
      monitoredTransactionsCount: effectiveTransactions.length,
      communityReportsCount: effectiveCommunityReports.length,
    };
  }, [
    effectiveCommunityReports.length,
    effectiveComplaints,
    effectiveScamScans,
    effectiveTransactions,
    payeeChecks,
  ]);

  const value = useMemo<SentinelContextValue>(
    () => ({
      user: user!,
      liveAiConfigured,
      voiceHealth,
      activeEngine,
      demoMode,
      setDemoMode,
      scamScans: effectiveScamScans,
      payeeChecks,
      communityReports: effectiveCommunityReports,
      complaints: effectiveComplaints,
      transactions: effectiveTransactions,
      messages: hydratedMessages,
      activeRiskAnalysis,
      settings,
      isSpeaking,
      isSpeechPaused,
      speechAmplitude,
      activeVoiceProvider,
      activeBrowserVoice,
      voiceFallbackNotice,
      clearVoiceFallbackNotice,
      micMuted,
      setMicMuted,
      pendingNavigationRoute,
      clearPendingNavigation: () => setPendingNavigationRoute(null),
      assistantBusy,
      assistantError,
      metrics,
      pendingAssistantPrompt,
      clearPendingPrompt,
      queueAssistantPrompt,
      clearAssistantError: () => setAssistantError(null),
      runScamScan,
      runPayeeCheck,
      submitPayeeReport,
      deleteOwnPayeeReport,
      sendAssistantMessage,
      confirmComplaintDraft,
      cancelComplaintDraft,
      createComplaint,
      advanceComplaint,
      loadComplaintEvents,
      addManualTransaction,
      importCsvTransactions,
      deleteTransaction,
      updateSettings,
      setLanguage,
      speakText,
      pauseSpeaking,
      resumeSpeaking,
      stopSpeaking,
      clearMyChat,
      clearAllMyRecords,
      signOutUser,
      setActiveRiskAnalysis,
    }),
    [
      user,
      liveAiConfigured,
      voiceHealth,
      activeEngine,
      demoMode,
      setDemoMode,
      effectiveScamScans,
      payeeChecks,
      effectiveCommunityReports,
      effectiveComplaints,
      effectiveTransactions,
      hydratedMessages,
      activeRiskAnalysis,
      settings,
      isSpeaking,
      isSpeechPaused,
      speechAmplitude,
      activeVoiceProvider,
      activeBrowserVoice,
      voiceFallbackNotice,
      clearVoiceFallbackNotice,
      micMuted,
      pendingNavigationRoute,
      assistantBusy,
      assistantError,
      metrics,
      pendingAssistantPrompt,
      clearPendingPrompt,
      queueAssistantPrompt,
      runScamScan,
      runPayeeCheck,
      submitPayeeReport,
      deleteOwnPayeeReport,
      sendAssistantMessage,
      confirmComplaintDraft,
      cancelComplaintDraft,
      createComplaint,
      advanceComplaint,
      loadComplaintEvents,
      addManualTransaction,
      importCsvTransactions,
      deleteTransaction,
      updateSettings,
      setLanguage,
      speakText,
      pauseSpeaking,
      resumeSpeaking,
      stopSpeaking,
      clearMyChat,
      clearAllMyRecords,
      signOutUser,
    ],
  );

  // Silence unused import warning for addDoc
  void addDoc;

  if (!authReady) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#F5F8FC] text-sm font-medium text-[#64748B]">
        Connecting to Paytm Sentinel…
      </div>
    );
  }

  if (!user) {
    if (signedOutView || (typeof window !== 'undefined' && window.location.pathname === '/logout')) {
      return (
        <LogoutPage
          language={lastLanguage}
          onSignIn={handleSignIn}
          error={authError}
        />
      );
    }
    return <AuthScreen onSignIn={handleSignIn} error={authError} />;
  }

  return <SentinelContext.Provider value={value}>{children}</SentinelContext.Provider>;
}

export function useSentinel(): SentinelContextValue {
  const ctx = useContext(SentinelContext);
  if (!ctx) throw new Error('useSentinel must be used within SentinelProvider');
  return ctx;
}
