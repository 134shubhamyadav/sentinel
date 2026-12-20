import type { SecurityEducationTopic } from '../types';

export const SECURITY_EDUCATION_TOPICS: SecurityEducationTopic[] = [
  {
    id: 'upi-scams',
    title: 'Common UPI Scams',
    subtitle: 'Fake collect requests and disguised transfer approvals',
    riskTag: 'Payment Fraud',
    howItWorks:
      'Fraudsters send a UPI "Collect Request" disguised as a refund, marketplace payment, or cashback claim. Approving it with your UPI PIN actually debits money from your account instead of crediting it.',
    warningSigns: [
      'A caller insists you must enter your UPI PIN to receive money.',
      'Collect requests arrive from unknown handles with urgent notes like "REFUND APPROVED".',
      'Buyer asks you to accept a payment link immediately without meeting or verification.',
    ],
    howToStaySafe: [
      'Remember one rule: UPI PIN is only required to SEND money, never to receive it.',
      'Decline unexpected collect requests immediately.',
      'Always read the recipient name and action ("Paying" vs "Receiving") on the approval screen.',
    ],
    ifAffected: [
      'Take screenshots of the UPI ID, transaction reference (UTR), and chat logs.',
      'Immediately notify your bank/payment app support to block further debits.',
      'Report the fraud on cybercrime.gov.in or call 1930 as soon as possible.',
    ],
    testPrompt: 'Sir bol rahe hain refund ke liye collect request approve karke UPI PIN daalo.',
  },
  {
    id: 'kyc-scams',
    title: 'Fake KYC Scams',
    subtitle: 'Urgent calls or SMS claiming your account will be blocked',
    riskTag: 'Impersonation',
    howItWorks:
      'Scammers pretend to be bank or wallet officials claiming your KYC has expired and your account will be frozen within hours. They push you to click a phishing link, install an app, or transfer a "verification amount".',
    warningSigns: [
      'Threats like "Account block ho jayega" or "KYC expire ho gaya" with strict deadlines.',
      'Requests to complete KYC over WhatsApp, SMS links, or phone calls.',
      'Demands for OTP, debit card details, or small test transfers.',
    ],
    howToStaySafe: [
      'Check your KYC status only inside the official app settings — never via incoming links.',
      'Banks and payment providers never ask for OTP, PIN, or transfer fees to update KYC.',
      'Hang up and call the verified helpline number listed on your card or official app.',
    ],
    ifAffected: [
      'Reset your banking passwords and UPI PIN immediately.',
      'Inform your bank to freeze compromised cards or accounts.',
      'Call 1930 and file a complaint through the Grievance Tracker.',
    ],
    testPrompt: 'Mujhe call aaya hai ki KYC expire ho gaya aur account block ho jayega, 5000 bhejne hain.',
  },
  {
    id: 'qr-fraud',
    title: 'QR Code Fraud',
    subtitle: 'Scanning QR codes sent over WhatsApp to "receive" payment',
    riskTag: 'QR Misuse',
    howItWorks:
      'When selling used items online or expecting a refund, scammers send a QR code and ask you to scan it and enter your PIN to "receive" money. Scanning a payment QR always initiates an outgoing debit.',
    warningSigns: [
      'Unknown buyer refuses bank transfer and insists on sending a QR code.',
      'Amount is already pre-filled with a note claiming "Receive Money".',
      'Heavy urgency to scan quickly while staying on a voice call.',
    ],
    howToStaySafe: [
      'Never scan a QR code sent to you when you are supposed to receive money.',
      'Share only your public UPI ID or bank account details to receive payments.',
      'Double-check the exact recipient name before confirming any QR payment.',
    ],
    ifAffected: [
      'Save the QR screenshot and sender phone number/UPI ID.',
      'Raise an unauthorized transaction complaint with the UTR reference.',
      'Report to the National Cybercrime Helpline (1930) promptly.',
    ],
    testPrompt: 'OLX buyer ne QR code bheja hai bol raha hai scan karke PIN daalo paise aa jayenge.',
  },
  {
    id: 'otp-fraud',
    title: 'OTP Fraud',
    subtitle: 'Social engineering calls to steal one-time passwords',
    riskTag: 'Credential Theft',
    howItWorks:
      'Attackers already have partial personal info (phone number or masked card digits) and call pretending to verify an order, cancel a charge, or deliver a parcel. Their sole goal is reading back the 4- or 6-digit OTP sent to your phone.',
    warningSigns: [
      'Caller claims an OTP was sent "by mistake" and asks you to forward it.',
      'Fake delivery, bank security, or electricity board alert requiring OTP verification.',
      'Multiple rapid SMS OTPs arriving while you are on a call.',
    ],
    howToStaySafe: [
      'Never share an OTP, CVV, MPIN, or UPI PIN with anyone on a phone call or chat.',
      'Read the full SMS text carefully — it states the exact transaction amount and purpose.',
      'End the call immediately if pressed for any numeric code.',
    ],
    ifAffected: [
      'Immediately block your card/UPI access through your bank helpline.',
      'Check recent transactions and change email/banking passwords.',
      'Dial 1930 within the golden hour to improve recovery chances.',
    ],
    testPrompt: 'Mujhe SMS aaya aur caller OTP batao bol raha hai warna account block kar denge.',
  },
  {
    id: 'screen-sharing',
    title: 'Screen-Sharing Scams',
    subtitle: 'Remote access apps like AnyDesk or TeamViewer',
    riskTag: 'Account Takeover',
    howItWorks:
      'Fake support agents convince users to install remote access apps (AnyDesk, TeamViewer QuickSupport, RustDesk) to "fix a failed transaction" or "complete KYC". Once connected, they view incoming OTPs and control your payment apps live.',
    warningSigns: [
      'Caller asks you to install an app from Play Store or an APK link.',
      'Request to read out a 9-digit connection code.',
      'Instructions to keep the screen unlocked while entering banking credentials.',
    ],
    howToStaySafe: [
      'Legitimate customer support never asks to install AnyDesk or view your phone screen.',
      'Never download APK files shared over WhatsApp or SMS.',
      'Uninstall any remote-access tool immediately if installed on someone else’s request.',
    ],
    ifAffected: [
      'Turn off mobile data/Wi-Fi immediately to sever remote access.',
      'Uninstall the remote control app and change all banking PINs from a separate device.',
      'Alert your bank and file a report on 1930 / cybercrime.gov.in.',
    ],
    testPrompt: 'Customer support bol raha hai AnyDesk download karo aur screen share karke refund lo.',
  },
  {
    id: 'fake-support',
    title: 'Fake Customer Support',
    subtitle: 'Fraudulent helpline numbers planted in search results',
    riskTag: 'Impersonation',
    howItWorks:
      'Scammers buy ads or post fake helpline numbers on maps, forums, and social media comments. When users search for a merchant or bank support number after a failed payment, they unknowingly call a fraudster.',
    warningSigns: [
      'Helpline listed on a personal blog, comment section, or unverified social media reply.',
      'Support agent responds from a personal mobile number or asks to chat on WhatsApp.',
      'Requests to fill out a Google Form or transfer a "refund verification fee".',
    ],
    howToStaySafe: [
      'Always use the in-app Help & Support section rather than web search results.',
      'Verify official domain names before submitting any complaint form.',
      'Never pay a fee to unlock or speed up a customer refund.',
    ],
    ifAffected: [
      'Stop communicating with the fake number and report it to your telecom carrier.',
      'Review recent UPI mandates and bank statements for unknown entries.',
      'File a complaint inside Sentinel and contact 1930 if money was lost.',
    ],
    testPrompt: 'Google se customer care number mila, woh refund ke liye 2000 rupaye bhejne bol rahe hain.',
  },
  {
    id: 'lottery-fraud',
    title: 'Lottery & Reward Fraud',
    subtitle: 'Prize wins, KBC claims, and advance fee traps',
    riskTag: 'Advance Fee',
    howItWorks:
      'Messages announce surprise cash prizes, festive jackpots, or huge cashback rewards. To release the prize, scammers ask victims to pay GST, registration charges, or processing fees upfront via UPI.',
    warningSigns: [
      'You win a contest or lottery you never entered.',
      'Urgent claim window ("valid only for 10 minutes") with a WhatsApp link.',
      'Requirement to send a small processing fee before receiving a large reward.',
    ],
    howToStaySafe: [
      'Treat unsolicited prize wins and exaggerated cashback messages as scams.',
      'Do not click links or share bank details to claim supposed rewards.',
      'Verify offers directly inside the official app Cashback & Offers section.',
    ],
    ifAffected: [
      'Stop sending any further installments or "tax clearance" fees.',
      'Preserve chat transcripts, phone numbers, and transaction receipts.',
      'Report to cybercrime.gov.in and call 1930 immediately.',
    ],
    testPrompt: 'Congratulations lottery lag gayi hai, reward claim karo link pe click karke aur 500 bhejo.',
  },
  {
    id: 'refund-fraud',
    title: 'Refund Fraud',
    subtitle: 'Fake reversal links and "send ₹1 to confirm refund" traps',
    riskTag: 'Refund Scam',
    howItWorks:
      'After an online order fails or gets cancelled, scammers impersonate merchants or courier teams promising an instant refund. They send phishing links or UPI collect requests asking you to enter your PIN or pay a small verification fee to unlock the refund.',
    warningSigns: [
      'A message urges you to click an external link to claim an automatic refund.',
      'Agent asks you to send ₹1 or ₹10 first to "activate" your bank refund.',
      'Caller pressures you to enter your UPI PIN while reading a fake refund notification.',
    ],
    howToStaySafe: [
      'Genuine refunds return automatically to your original payment method — no PIN or fee needed.',
      'Always check order refund status directly inside the official shopping or bank app.',
      'Ignore SMS links from unknown mobile numbers claiming "Instant Refund Approved".',
    ],
    ifAffected: [
      'Freeze the affected payment instrument through your bank support immediately.',
      'Collect the phishing URL, phone number, and UTR transaction ID.',
      'Report promptly at cybercrime.gov.in or dial 1930.',
    ],
    testPrompt: 'Mera order cancel hua tha, ek caller bola refund ke liye link khol kar UPI PIN daalo.',
  },
];
