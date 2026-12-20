# Sentinel

> **Talk before you pay.** A voice and chat assistant in Hindi/Hinglish that checks scams before money leaves your account, and files complaints after fraud happens.

Built for the **Paytm BFSI Hackathon** by Team: Luckshith, Pranav, Shubham.
Plays covered: **Play 1 (Trust as a product feature)** + **Play 2 (Conversations, not screens)**.

---

## Problem

Fraud, fake KYC calls and bad grievance handling decide which payment app people trust. Today, trust is invisible: users only find out something is wrong after the money is gone. And most apps still depend on menus, forms and English, which leaves out many Indian users.

## Solution

Sentinel makes trust visible, and makes it a conversation:

1. **Scam check**: the user says or types what happened, e.g. *"Call aaya, KYC expire ho gaya, 5000 bhejo"*. The app replies *"Yeh scam lag raha hai, paise mat bhejo"* and shows the reasons.
2. **Payee check**: *"Ramesh ko 10000 bhejo"* returns a risk score for the payee, with a warning if risky.
3. **Complaint**: *"Mera paisa galat jagah gaya"* files a complaint and shows a live tracker (Received, Under Review, Resolved).

Every warning comes with **reasons**, so the user can see *why* something is risky.

## Features

- Voice input in Hindi (`hi-IN`) using the browser Web Speech API
- Spoken replies using `speechSynthesis`
- Text box fallback if voice fails
- Risk popup (green / red) with a score and a list of reasons
- Complaint filing with a status tracker
- Safety summary card on the dashboard

## Tech stack

| Layer | Choice |
|---|---|
| Frontend | React (Vite) |
| Voice in / out | Web Speech API, `speechSynthesis` (Chrome recommended) |
| Scoring | Rule-based weighted keyword and signal scoring (plain JavaScript) |
| Data | Mock data, no backend |

## Project structure

```
src/
  ui/        Chat screen, mic, risk popup          (Luckshith)
  logic/     analyzeMessage, checkPayee, fileComplaint   (Pranav)
  data/      mockData.js (payees, test sentences)  (Shubham)
  tracker/   Complaint tracker screen              (Shubham)
```

## Core interface

All three modules agree on these function signatures:

```js
analyzeMessage(text)      // -> { score: 0-100, level: "safe" | "risky", reasons: string[], reply: string }
checkPayee(name, amount)  // -> { score, level, reasons, reply }
fileComplaint(details)    // -> { id: string, status: "Received" }
```

## Getting started

```bash
git clone <repo-url>
cd <repo-folder>
npm install
npm run dev
```

Open the app in **Google Chrome** and allow microphone access.

## Demo script

1. Say: *"Mujhe call aaya, bol raha hai KYC expire ho gaya, link pe click karo"* -> scam warning with reasons, spoken reply.
2. Say: *"Ramesh ko 10000 bhejo"* -> payee check, risky payee flagged.
3. Say: *"Mera paisa galat jagah chala gaya"* -> complaint ID and live tracker.

## How scoring works (prototype)

The prototype uses a transparent rule engine:

- Message signals: words like KYC, OTP, link, turant, lottery, block, expire, "paise bhejo", AnyDesk (Hindi and Hinglish)
- Payee signals: new payee, number of user reports, amount much higher than the user's usual spend, odd-hour payments

Each signal adds to the score, and each match adds a human-readable reason.

## Roadmap

- Replace rules with an **XGBoost** fraud model trained on transaction data (e.g. PaySim)
- Add **SHAP** explanations for every score
- Speech-to-text with **Bhashini** for more Indian languages (Marathi, Tamil, and more)
- Scam-text classifier for SMS and WhatsApp messages
- Family alert: notify a trusted contact on large or risky payments (for senior citizens)
- Real grievance integration with live status updates

## Known limitations

- Voice recognition works best in Chrome and may struggle in noisy places
- Scoring is rule-based and uses mock data, so it is a prototype, not a production fraud system

## Team

| Name | Role |
|---|---|
| Luckshith | Voice and main UI |
| Pranav | Scam and payee logic, complaint flow |
| Shubham | Mock data, tracker screen, testing |
