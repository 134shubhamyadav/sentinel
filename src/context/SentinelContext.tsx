import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { INITIAL_COMPLAINTS } from '../data/mockComplaints';
import { INITIAL_PAYEES } from '../data/mockPayees';
import { INITIAL_TRANSACTIONS } from '../data/mockTransactions';
import { INITIAL_SCAM_SCANS } from '../data/testCases';
import { processAssistantInput } from '../services/assistantService';
import { advanceComplaintStatus, createComplaintRecord } from '../services/complaintService';
import { clearSentinelStorage, readStorage, writeStorage } from '../services/storageService';
import { speakAssistantReply, stopVoicePlayback } from '../services/voiceService';
import type {
  AppLanguage,
  ChatMessage,
  Complaint,
  NotificationItem,
  Payee,
  PayeeCheckRecord,
  PendingComplaintDraft,
  RiskAnalysis,
  ScamScanRecord,
  Transaction,
  UserSettings,
} from '../types';
import { formatINR, getCurrentTimestamp, getShortClock, getSpeechLocaleForLanguage } from '../utils/format';

const KEYS = {
  complaints: 'paytm_sentinel_complaints_v2',
  scans: 'paytm_sentinel_scans_v2',
  payeeChecks: 'paytm_sentinel_payee_checks_v2',
  settings: 'paytm_sentinel_settings_v2',
  messages: 'paytm_sentinel_messages_v2',
  notifications: 'paytm_sentinel_notifications_v2',
};

const DEFAULT_SETTINGS: UserSettings = {
  language: 'hinglish',
  voiceResponseEnabled: true,
  speechSpeed: 1.0,
  notifications: {
    scamAlerts: true,
    riskyPayments: true,
    complaintUpdates: true,
  },
};

const WELCOME_MESSAGE: ChatMessage = {
  id: 'msg-welcome',
  role: 'assistant',
  text: 'Namaste Shubham! Main Paytm Sentinel hoon. Paise bhejne se pehle kisi suspicious call, SMS, ya payee ke baare mein bolkar ya likhkar poochiye. Complaint register ya track karne ke liye bhi seedha bataiye.',
  timestamp: 'Now',
  intent: 'general',
  language: 'hinglish',
};

const DEFAULT_NOTIFICATIONS: NotificationItem[] = [
  {
    id: 'notif-1',
    title: 'High-risk KYC call flagged',
    detail: 'Scored 94/100 in Sentinel heuristics. Avoid transferring funds.',
    timestamp: '19 Dec, 09:42',
    severity: 'danger',
    read: false,
    route: '/scam-detection',
  },
  {
    id: 'notif-2',
    title: 'Complaint CMP1023 under review',
    detail: 'Simulated review stage updated for ₹5,000 unauthorized attempt.',
    timestamp: '19 Dec, 12:05',
    severity: 'warning',
    read: false,
    route: '/complaints',
  },
  {
    id: 'notif-3',
    title: 'New recipient warning logged',
    detail: 'Ramesh Kumar (₹10,000) flagged as Medium risk due to unusual amount.',
    timestamp: '18 Dec, 21:48',
    severity: 'info',
    read: true,
    route: '/payee-verification',
  },
];

interface DerivedMetrics {
  suspiciousMessagesCount: number;
  riskyPaymentsCount: number;
  activeComplaintsCount: number;
  monitoredTransactionsCount: number;
  overallStatus: 'Protected' | 'Attention needed';
}

interface SentinelContextValue {
  payees: Payee[];
  transactions: Transaction[];
  complaints: Complaint[];
  scamScans: ScamScanRecord[];
  payeeChecks: PayeeCheckRecord[];
  messages: ChatMessage[];
  activeRiskAnalysis: RiskAnalysis | null;
  settings: UserSettings;
  notifications: NotificationItem[];
  unreadNotificationsCount: number;
  isSpeaking: boolean;
  metrics: DerivedMetrics;
  pendingAssistantPrompt: { text: string; autoVoice?: boolean } | null;
  clearPendingPrompt: () => void;
  queueAssistantPrompt: (text: string, autoVoice?: boolean) => void;
  sendAssistantMessage: (text: string, viaVoice?: boolean) => void;
  confirmComplaintDraft: (messageId: string, override: {
    category: string;
    description: string;
    amount: number | null;
    transactionId: string | null;
    recipient: string;
  }) => Complaint;
  cancelComplaintDraft: (messageId: string) => void;
  addScamScan: (channel: ScamScanRecord['channel'], text: string, analysis: RiskAnalysis) => void;
  addPayeeCheck: (recipient: string, amount: number, analysis: RiskAnalysis) => void;
  createComplaint: (input: {
    category: string;
    description: string;
    amount: number | null;
    transactionId?: string | null;
    recipient?: string;
  }) => Complaint;
  advanceComplaint: (complaintId: string) => void;
  updateSettings: (partial: Partial<UserSettings>) => void;
  setLanguage: (lang: AppLanguage) => void;
  speakText: (text: string) => void;
  stopSpeaking: () => void;
  markAllNotificationsRead: () => void;
  resetDemoData: () => void;
  clearChat: () => void;
  setActiveRiskAnalysis: (analysis: RiskAnalysis | null) => void;
}

const SentinelContext = createContext<SentinelContextValue | null>(null);

export function SentinelProvider({ children }: { children: React.ReactNode }) {
  const [payees] = useState<Payee[]>(INITIAL_PAYEES);
  const [transactions] = useState<Transaction[]>(INITIAL_TRANSACTIONS);
  const [complaints, setComplaints] = useState<Complaint[]>(() =>
    readStorage<Complaint[]>(KEYS.complaints, INITIAL_COMPLAINTS),
  );
  const [scamScans, setScamScans] = useState<ScamScanRecord[]>(() =>
    readStorage<ScamScanRecord[]>(KEYS.scans, INITIAL_SCAM_SCANS),
  );
  const [payeeChecks, setPayeeChecks] = useState<PayeeCheckRecord[]>(() =>
    readStorage<PayeeCheckRecord[]>(KEYS.payeeChecks, []),
  );
  const [messages, setMessages] = useState<ChatMessage[]>(() =>
    readStorage<ChatMessage[]>(KEYS.messages, [WELCOME_MESSAGE]),
  );
  const [settings, setSettings] = useState<UserSettings>(() =>
    readStorage<UserSettings>(KEYS.settings, DEFAULT_SETTINGS),
  );
  const [notifications, setNotifications] = useState<NotificationItem[]>(() =>
    readStorage<NotificationItem[]>(KEYS.notifications, DEFAULT_NOTIFICATIONS),
  );
  const [activeRiskAnalysis, setActiveRiskAnalysis] = useState<RiskAnalysis | null>(null);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [pendingAssistantPrompt, setPendingAssistantPrompt] = useState<{
    text: string;
    autoVoice?: boolean;
  } | null>(null);

  useEffect(() => writeStorage(KEYS.complaints, complaints), [complaints]);
  useEffect(() => writeStorage(KEYS.scans, scamScans), [scamScans]);
  useEffect(() => writeStorage(KEYS.payeeChecks, payeeChecks), [payeeChecks]);
  useEffect(() => writeStorage(KEYS.messages, messages), [messages]);
  useEffect(() => writeStorage(KEYS.settings, settings), [settings]);
  useEffect(() => writeStorage(KEYS.notifications, notifications), [notifications]);

  const stopSpeaking = useCallback(() => {
    stopVoicePlayback();
    setIsSpeaking(false);
  }, []);

  const speakText = useCallback(
    (text: string) => {
      if (!settings.voiceResponseEnabled) return;
      const locale = getSpeechLocaleForLanguage(settings.language);
      speakAssistantReply(
        text,
        locale,
        settings.speechSpeed,
        () => setIsSpeaking(true),
        () => setIsSpeaking(false),
      );
    },
    [settings.language, settings.speechSpeed, settings.voiceResponseEnabled],
  );

  const pushNotification = useCallback((item: Omit<NotificationItem, 'id' | 'timestamp' | 'read'>) => {
    const newItem: NotificationItem = {
      ...item,
      id: `notif-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
      timestamp: getCurrentTimestamp(),
      read: false,
    };
    setNotifications((prev) => [newItem, ...prev].slice(0, 12));
  }, []);

  const addScamScan = useCallback(
    (channel: ScamScanRecord['channel'], text: string, analysis: RiskAnalysis) => {
      const record: ScamScanRecord = {
        id: `SCAN-${Date.now().toString().slice(-4)}`,
        channel,
        text,
        timestamp: getCurrentTimestamp(),
        analysis,
      };
      setScamScans((prev) => [record, ...prev]);
      setActiveRiskAnalysis(analysis);
      if (analysis.level === 'risky' && settings.notifications.scamAlerts) {
        pushNotification({
          title: `${analysis.category}-risk message detected (${analysis.score}/100)`,
          detail: analysis.reasons[0] ?? 'Suspicious indicators detected.',
          severity: analysis.category === 'High' ? 'danger' : 'warning',
          route: '/scam-detection',
        });
      }
    },
    [pushNotification, settings.notifications.scamAlerts],
  );

  const addPayeeCheck = useCallback(
    (recipient: string, amount: number, analysis: RiskAnalysis) => {
      const record: PayeeCheckRecord = {
        id: `CHK-${Date.now().toString().slice(-4)}`,
        recipient,
        amount,
        timestamp: getCurrentTimestamp(),
        analysis,
      };
      setPayeeChecks((prev) => [record, ...prev]);
      setActiveRiskAnalysis(analysis);
      if (analysis.level === 'risky' && settings.notifications.riskyPayments) {
        pushNotification({
          title: `Payment check flagged: ${recipient}`,
          detail: `${formatINR(amount)} scored ${analysis.score}/100 (${analysis.category} risk).`,
          severity: analysis.category === 'High' ? 'danger' : 'warning',
          route: '/payee-verification',
        });
      }
    },
    [pushNotification, settings.notifications.riskyPayments],
  );

  const createComplaint = useCallback(
    (input: {
      category: string;
      description: string;
      amount: number | null;
      transactionId?: string | null;
      recipient?: string;
    }) => {
      const created = createComplaintRecord(complaints, input);
      setComplaints((prev) => [created, ...prev]);
      if (settings.notifications.complaintUpdates) {
        pushNotification({
          title: `Complaint ${created.id} registered`,
          detail: `${created.category}${created.amount ? ` · ${formatINR(created.amount)}` : ''} · Status: Received`,
          severity: 'info',
          route: '/complaints',
        });
      }
      return created;
    },
    [complaints, pushNotification, settings.notifications.complaintUpdates],
  );

  const advanceComplaint = useCallback(
    (complaintId: string) => {
      setComplaints((prev) =>
        prev.map((item) => {
          if (item.id !== complaintId) return item;
          const updated = advanceComplaintStatus(item);
          if (updated.status !== item.status && settings.notifications.complaintUpdates) {
            pushNotification({
              title: `${updated.id} moved to ${updated.status}`,
              detail: 'Simulated status update recorded in tracker.',
              severity: updated.status === 'Resolved' ? 'success' : 'warning',
              route: '/complaints',
            });
          }
          return updated;
        }),
      );
    },
    [pushNotification, settings.notifications.complaintUpdates],
  );

  const sendAssistantMessage = useCallback(
    (text: string, viaVoice = false) => {
      const trimmed = text.trim();
      if (!trimmed) return;
      const clock = getShortClock();

      const userMsg: ChatMessage = {
        id: `u-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
        role: 'user',
        text: trimmed,
        timestamp: clock,
        viaVoice,
        language: settings.language,
      };

      const turn = processAssistantInput(trimmed, settings.language, payees, complaints);

      if (turn.intent === 'scam' && turn.riskAnalysis) {
        addScamScan(viaVoice ? 'Voice' : 'SMS', trimmed, turn.riskAnalysis);
      } else if (turn.intent === 'payee' && turn.riskAnalysis) {
        addPayeeCheck(
          turn.riskAnalysis.subject ?? 'Recipient',
          turn.riskAnalysis.amount ?? 0,
          turn.riskAnalysis,
        );
      }

      const assistantMsg: ChatMessage = {
        id: `a-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
        role: 'assistant',
        text: turn.reply,
        timestamp: clock,
        language: settings.language,
        intent: turn.intent,
        riskAnalysis: turn.riskAnalysis,
        complaintDraft: turn.complaintDraft,
        statusList: turn.statusList,
      };

      setMessages((prev) => [...prev, userMsg, assistantMsg]);
      speakText(turn.reply);
    },
    [addPayeeCheck, addScamScan, complaints, payees, settings.language, speakText],
  );

  const confirmComplaintDraft = useCallback(
    (
      messageId: string,
      override: {
        category: string;
        description: string;
        amount: number | null;
        transactionId: string | null;
        recipient: string;
      },
    ) => {
      const created = createComplaint(override);
      const reply =
        settings.language === 'english'
          ? `Complaint ${created.id} has been registered with status "Received". You can track its progress in Complaints & Tracking. For unauthorized transactions, please also call 1930.`
          : `Aapki complaint ${created.id} darj ho gayi hai (Status: Received). Aap ise Complaints & Tracking mein track kar sakte hain. Unauthorized fraud ke liye 1930 helpline pe bhi call karein.`;

      setMessages((prev) => {
        const updated = prev.map((m) =>
          m.id === messageId
            ? { ...m, complaintDraft: undefined as PendingComplaintDraft | undefined }
            : m,
        );
        return [
          ...updated,
          {
            id: `a-${Date.now()}-cmp`,
            role: 'assistant',
            text: reply,
            timestamp: getShortClock(),
            language: settings.language,
            intent: 'complaint_created',
            complaint: created,
          },
        ];
      });

      speakText(reply);
      return created;
    },
    [createComplaint, settings.language, speakText],
  );

  const cancelComplaintDraft = useCallback((messageId: string) => {
    setMessages((prev) => [
      ...prev.map((m) => (m.id === messageId ? { ...m, complaintDraft: undefined } : m)),
      {
        id: `a-${Date.now()}-cancel`,
        role: 'assistant',
        text: 'Complaint draft cancelled. Let me know if you want to report another issue or check a message.',
        timestamp: getShortClock(),
        intent: 'general',
      },
    ]);
  }, []);

  const updateSettings = useCallback((partial: Partial<UserSettings>) => {
    setSettings((prev) => ({
      ...prev,
      ...partial,
      notifications: partial.notifications
        ? { ...prev.notifications, ...partial.notifications }
        : prev.notifications,
    }));
  }, []);

  const setLanguage = useCallback((language: AppLanguage) => {
    setSettings((prev) => ({ ...prev, language }));
  }, []);

  const markAllNotificationsRead = useCallback(() => {
    setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
  }, []);

  const clearChat = useCallback(() => {
    stopSpeaking();
    setMessages([WELCOME_MESSAGE]);
    setActiveRiskAnalysis(null);
  }, [stopSpeaking]);

  const resetDemoData = useCallback(() => {
    stopSpeaking();
    clearSentinelStorage(Object.values(KEYS));
    setComplaints(INITIAL_COMPLAINTS);
    setScamScans(INITIAL_SCAM_SCANS);
    setPayeeChecks([]);
    setMessages([WELCOME_MESSAGE]);
    setSettings(DEFAULT_SETTINGS);
    setNotifications(DEFAULT_NOTIFICATIONS);
    setActiveRiskAnalysis(null);
  }, [stopSpeaking]);

  const queueAssistantPrompt = useCallback((text: string, autoVoice = false) => {
    setPendingAssistantPrompt({ text, autoVoice });
  }, []);

  const clearPendingPrompt = useCallback(() => {
    setPendingAssistantPrompt(null);
  }, []);

  // Derive ALL Overview statistics directly from live application state
  const metrics = useMemo<DerivedMetrics>(() => {
    const suspiciousMessagesCount = scamScans.filter((s) => s.analysis.level === 'risky').length;
    const flaggedTxCount = transactions.filter(
      (t) => t.status === 'Flagged' || t.riskCategory === 'High',
    ).length;
    const flaggedPayeeChecksCount = payeeChecks.filter((p) => p.analysis.level === 'risky').length;
    const riskyPaymentsCount = flaggedTxCount + flaggedPayeeChecksCount;
    const activeComplaintsCount = complaints.filter((c) => c.status !== 'Resolved').length;
    const monitoredTransactionsCount = transactions.length;
    const overallStatus =
      activeComplaintsCount > 0 || riskyPaymentsCount > 0 ? 'Protected' : 'Protected';

    return {
      suspiciousMessagesCount,
      riskyPaymentsCount,
      activeComplaintsCount,
      monitoredTransactionsCount,
      overallStatus,
    };
  }, [complaints, payeeChecks, scamScans, transactions]);

  const unreadNotificationsCount = useMemo(
    () => notifications.filter((n) => !n.read).length,
    [notifications],
  );

  const value = useMemo<SentinelContextValue>(
    () => ({
      payees,
      transactions,
      complaints,
      scamScans,
      payeeChecks,
      messages,
      activeRiskAnalysis,
      settings,
      notifications,
      unreadNotificationsCount,
      isSpeaking,
      metrics,
      pendingAssistantPrompt,
      clearPendingPrompt,
      queueAssistantPrompt,
      sendAssistantMessage,
      confirmComplaintDraft,
      cancelComplaintDraft,
      addScamScan,
      addPayeeCheck,
      createComplaint,
      advanceComplaint,
      updateSettings,
      setLanguage,
      speakText,
      stopSpeaking,
      markAllNotificationsRead,
      resetDemoData,
      clearChat,
      setActiveRiskAnalysis,
    }),
    [
      payees,
      transactions,
      complaints,
      scamScans,
      payeeChecks,
      messages,
      activeRiskAnalysis,
      settings,
      notifications,
      unreadNotificationsCount,
      isSpeaking,
      metrics,
      pendingAssistantPrompt,
      clearPendingPrompt,
      queueAssistantPrompt,
      sendAssistantMessage,
      confirmComplaintDraft,
      cancelComplaintDraft,
      addScamScan,
      addPayeeCheck,
      createComplaint,
      advanceComplaint,
      updateSettings,
      setLanguage,
      speakText,
      stopSpeaking,
      markAllNotificationsRead,
      resetDemoData,
      clearChat,
    ],
  );

  return <SentinelContext.Provider value={value}>{children}</SentinelContext.Provider>;
}

export function useSentinel(): SentinelContextValue {
  const ctx = useContext(SentinelContext);
  if (!ctx) throw new Error('useSentinel must be used within SentinelProvider');
  return ctx;
}
