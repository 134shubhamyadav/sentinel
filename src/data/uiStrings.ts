import type { AppLanguage } from '../types';

export interface UiStrings {
  langName: string;
  brandTagline: string;
  protectedLabel: string;
  demoModeLabel: string;
  settingsLinkHint: string;
  greetingPrefix: string;
  overviewSub: string;
  heroEyebrow: string;
  heroHeadline: string;
  heroSubline: string;
  talkToSentinel: string;
  analyzeMessage: string;
  askTitle: string;
  askPlaceholder: string;
  askButton: string;
  suggestedQuestions: string[];
  assistantSubtitle: string;
  assistantPlaceholder: string;
  assistantIdleLabel: string;
  assistantListeningLabel: string;
  assistantProcessingLabel: string;
  assistantSpeakingLabel: string;
  assistantErrorLabel: string;
  clearChat: string;
  send: string;
  stopSpeaking: string;
  tryScenariosTitle: string;
  riskIntelligenceTitle: string;
  riskIntelligenceSub: string;
  waitingTitle: string;
  waitingBody: string;
  recommendedAction: string;
  playVoice: string;
  manageInSettings: string;
  scamInputPlaceholder: string;
  settingsTitle: string;
  settingsSubtitle: string;
  preferredLangLabel: string;
  preferredLangNote: string;
  logoutTitle: string;
  logoutSubtitle: string;
  logoutSafetyTitle: string;
  logoutSafetyTips: string[];
  signBackIn: string;
  stayOnSignOutNote: string;
}

export const UI_STRINGS: Record<AppLanguage, UiStrings> = {
  english: {
    langName: 'English',
    brandTagline: 'Your Money. Your Safety. Your Voice.',
    protectedLabel: 'Protected',
    demoModeLabel: 'Demo Mode',
    settingsLinkHint: 'Change in Settings',
    greetingPrefix: 'Good morning',
    overviewSub: 'Real-time payment protection across messages, UPI payees, and disputes.',
    heroEyebrow: 'Voice-first protection',
    heroHeadline: 'Sentinel is ready to guard every payment decision.',
    heroSubline: 'Verify suspicious messages before paying. File structured complaints if something goes wrong.',
    talkToSentinel: 'Talk to Sentinel',
    analyzeMessage: 'Analyze a message',
    askTitle: 'Ask Sentinel right now',
    askPlaceholder: 'Ask about a suspicious SMS, UPI handle, or complaint...',
    askButton: 'Ask',
    suggestedQuestions: [
      'Is this message a scam?',
      'Can I trust this UPI ID?',
      'Help me report a transaction.',
      'Track my complaint.',
    ],
    assistantSubtitle: 'Voice-first financial safety assistant',
    assistantPlaceholder: 'Speak or type in English, Hindi, or Marathi...',
    assistantIdleLabel: 'Tap orb to speak',
    assistantListeningLabel: 'Listening live…',
    assistantProcessingLabel: 'Analyzing risk signals…',
    assistantSpeakingLabel: 'Speaking response…',
    assistantErrorLabel: 'Mic unavailable — type below',
    clearChat: 'Clear chat',
    send: 'Send',
    stopSpeaking: 'Stop voice',
    tryScenariosTitle: 'Run a live test scenario',
    riskIntelligenceTitle: 'Risk intelligence',
    riskIntelligenceSub: 'Explainable signals from the latest turn',
    waitingTitle: 'Ready to inspect',
    waitingBody: 'Share a suspicious message, UPI payee, or payment deduction to inspect risk signals here.',
    recommendedAction: 'Recommended action',
    playVoice: 'Play voice',
    manageInSettings: 'Language in Settings',
    scamInputPlaceholder: 'Paste any SMS, WhatsApp text, or call description in English, Hindi, or Marathi...',
    settingsTitle: 'Settings & Profile',
    settingsSubtitle: 'One unified place for your account, language, voice identity, spend baseline, and Demo Mode.',
    preferredLangLabel: 'App & assistant language',
    preferredLangNote: 'Changing language here updates Assistant replies, voice locale, and key interface copy everywhere.',
    logoutTitle: 'You have signed out safely.',
    logoutSubtitle: 'Your Paytm Sentinel session is closed on this browser. All saved scans, complaints, and settings remain protected in your Google account.',
    logoutSafetyTitle: 'Quick security check before you leave',
    logoutSafetyTips: [
      'Close this browser tab if you used a shared or lab computer.',
      'Never share OTPs, UPI PINs, or screen-sharing codes with callers.',
      'For suspected payment fraud, call the National Cybercrime Helpline at 1930.',
    ],
    signBackIn: 'Sign back in with Google',
    stayOnSignOutNote: 'Session cleared locally. Ready whenever you want to return.',
  },
  hindi: {
    langName: 'हिन्दी',
    brandTagline: 'आपका पैसा। आपकी सुरक्षा। आपकी आवाज़।',
    protectedLabel: 'सुरक्षित',
    demoModeLabel: 'डेमो मोड',
    settingsLinkHint: 'सेटिंग्स में बदलें',
    greetingPrefix: 'नमस्ते',
    overviewSub: 'संदेशों, यूपीआई प्राप्तकर्ताओं और शिकायतों के लिए तुरंत सुरक्षा।',
    heroEyebrow: 'वॉइस-फर्स्ट सुरक्षा',
    heroHeadline: 'हर भुगतान निर्णय से पहले सेंटिनल आपके साथ है।',
    heroSubline: 'धोखाधड़ी से पहले बोलकर जांचें। गलती होने पर तुरंत शिकायत दर्ज करें।',
    talkToSentinel: 'सेंटिनल से बात करें',
    analyzeMessage: 'संदेश जांचें',
    askTitle: 'अभी सेंटिनल से पूछें',
    askPlaceholder: 'किसी संदिग्ध संदेश, यूपीआई आईडी या शिकायत के बारे में पूछें...',
    askButton: 'पूछें',
    suggestedQuestions: [
      'क्या यह संदेश धोखाधड़ी है?',
      'क्या यह यूपीआई आईडी सुरक्षित है?',
      'गलत भुगतान की शिकायत दर्ज करें।',
      'मेरी शिकायत की स्थिति बताएं।',
    ],
    assistantSubtitle: 'वॉइस-फर्स्ट वित्तीय सुरक्षा सहायक',
    assistantPlaceholder: 'हिन्दी में बोलें या लिखें...',
    assistantIdleLabel: 'बोलने के लिए टैप करें',
    assistantListeningLabel: 'सुन रही हूँ…',
    assistantProcessingLabel: 'जांच चल रही है…',
    assistantSpeakingLabel: 'जवाब बोल रही हूँ…',
    assistantErrorLabel: 'माइक उपलब्ध नहीं — नीचे लिखें',
    clearChat: 'चैट साफ़ करें',
    send: 'भेजें',
    stopSpeaking: 'आवाज़ रोकें',
    tryScenariosTitle: 'तैयार उदाहरण जांचें',
    riskIntelligenceTitle: 'जोखिम विश्लेषण',
    riskIntelligenceSub: 'हालिया संदेश से मिले संकेत',
    waitingTitle: 'जांच के लिए तैयार',
    waitingBody: 'जोखिम संकेत देखने के लिए कोई संदिग्ध संदेश, यूपीआई आईडी या कटौती की जानकारी भेजें।',
    recommendedAction: 'सुझावित कदम',
    playVoice: 'आवाज़ सुनें',
    manageInSettings: 'भाषा सेटिंग्स',
    scamInputPlaceholder: 'कोई भी SMS, WhatsApp संदेश या कॉल का विवरण हिन्दी, मराठी या अंग्रेजी में पेस्ट करें...',
    settingsTitle: 'सेटिंग्स और प्रोफ़ाइल',
    settingsSubtitle: 'खाता, भाषा, आवाज़, खर्च सीमा और डेमो मोड के लिए एक ही जगह।',
    preferredLangLabel: 'ऐप और सहायक की भाषा',
    preferredLangNote: 'यहाँ भाषा बदलने से सहायक के जवाब, आवाज़ और प्रमुख स्क्रीन टेक्स्ट सभी जगह एक साथ बदलते हैं।',
    logoutTitle: 'आप सुरक्षित रूप से लॉग आउट हो गए हैं।',
    logoutSubtitle: 'इस ब्राउज़र पर आपका सत्र बंद कर दिया गया है। आपका सारा डेटा आपके Google खाते में सुरक्षित है।',
    logoutSafetyTitle: 'जाने से पहले सुरक्षा जांच',
    logoutSafetyTips: [
      'यदि यह साझा कंप्यूटर है, तो यह ब्राउज़र टैब बंद कर दें।',
      'किसी भी कॉलर को ओटीपी, यूपीआई पिन या स्क्रीन-शेयर कोड न बताएं।',
      'ऑनलाइन ठगी होने पर तुरंत 1930 पर कॉल करें।',
    ],
    signBackIn: 'Google से फिर साइन इन करें',
    stayOnSignOutNote: 'स्थानीय सत्र साफ़ हो गया है।',
  },
  marathi: {
    langName: 'मराठी',
    brandTagline: 'तुमचे पैसे. तुमची सुरक्षा. तुमचा आवाज.',
    protectedLabel: 'सुरक्षित',
    demoModeLabel: 'डेमो मोड',
    settingsLinkHint: 'सेटिंग्जमध्ये बदला',
    greetingPrefix: 'नमस्कार',
    overviewSub: 'संदेश, यूपीआय प्राप्तकर्ते आणि तक्रारींसाठी तत्काळ सुरक्षा.',
    heroEyebrow: 'आवाजावर आधारित सुरक्षा',
    heroHeadline: 'प्रत्येक पेमेंट निर्णयापूर्वी सेंटिनल तुमच्यासोबत आहे.',
    heroSubline: 'फसवणूक होण्यापूर्वी बोलून तपासा. काही चुकल्यास लगेच तक्रार नोंदवा.',
    talkToSentinel: 'सेंटिनलशी बोला',
    analyzeMessage: 'संदेश तपासा',
    askTitle: 'आताच सेंटिनलला विचारा',
    askPlaceholder: 'संशयास्पद मेसेज, यूपीआय आयडी किंवा तक्रारीबद्दल विचारा...',
    askButton: 'विचारा',
    suggestedQuestions: [
      'हा संदेश फसवणूक आहे का?',
      'हा यूपीआय आयडी सुरक्षित आहे का?',
      'चुकीच्या पेमेंटची तक्रार नोंदवा.',
      'माझ्या तक्रारीची स्थिती सांगा.',
    ],
    assistantSubtitle: 'आवाजावर आधारित आर्थिक सुरक्षा सहाय्यक',
    assistantPlaceholder: 'मराठीत बोला किंवा टाइप करा...',
    assistantIdleLabel: 'बोलण्यासाठी टॅप करा',
    assistantListeningLabel: 'ऐकत आहे…',
    assistantProcessingLabel: 'तपासणी सुरू आहे…',
    assistantSpeakingLabel: 'उत्तर सांगत आहे…',
    assistantErrorLabel: 'माइक उपलब्ध नाही — खाली टाइप करा',
    clearChat: 'चॅट साफ करा',
    send: 'पाठवा',
    stopSpeaking: 'आवाज थांबवा',
    tryScenariosTitle: 'उदाहरण तपासून पहा',
    riskIntelligenceTitle: 'जोखीम विश्लेषण',
    riskIntelligenceSub: 'नुकत्याच दिलेल्या संदेशातील स्पष्ट संकेत',
    waitingTitle: 'तपासणीसाठी तयार',
    waitingBody: 'जोखीम संकेत पाहण्यासाठी संशयास्पद संदेश, यूपीआय आयडी किंवा पेमेंट कट झाल्याची माहिती द्या.',
    recommendedAction: 'सुचवलेली कृती',
    playVoice: 'आवाज ऐका',
    manageInSettings: 'भाषा सेटिंग्ज',
    scamInputPlaceholder: 'कोणताही SMS, WhatsApp मेसेज किंवा कॉलचा तपशील मराठी, हिन्दी किंवा इंग्रजीत पेस्ट करा...',
    settingsTitle: 'सेटिंग्ज आणि प्रोफाइल',
    settingsSubtitle: 'खाते, भाषा, आवाज, खर्च मर्यादा आणि डेमो मोडसाठी एकच एकत्रित पान.',
    preferredLangLabel: 'अ‍ॅप आणि सहाय्यकाची भाषा',
    preferredLangNote: 'येथे भाषा बदलल्यास सहाय्यकाची उत्तरे, आवाज आणि मुख्य मजकूर सर्वत्र मराठीत येतो.',
    logoutTitle: 'तुम्ही सुरक्षितपणे लॉग आउट झाला आहात.',
    logoutSubtitle: 'या ब्राउझरवरील तुमचे सत्र बंद केले आहे. तुमचा सर्व डेटा तुमच्या Google खात्यात सुरक्षित आहे.',
    logoutSafetyTitle: 'जाण्यापूर्वी लहान सुरक्षा तपासणी',
    logoutSafetyTips: [
      'तुम्ही शेअर्ड किंवा लॅब कॉम्प्युटर वापरत असाल, तर हा टॅब बंद करा.',
      'कोणत्याही कॉलरला ओटीपी, यूपीआय पिन किंवा स्क्रीन-शेअर कोड देऊ नका.',
      'ऑनलाइन फसवणूक झाल्यास लगेच 1930 या हेल्पलाइनवर कॉल करा.',
    ],
    signBackIn: 'Google ने पुन्हा साइन इन करा',
    stayOnSignOutNote: 'स्थानिक सत्र साफ झाले आहे.',
  },
};
