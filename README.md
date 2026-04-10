# ✈️ AI Travel Planner — Multi-Agent System

A full-stack AI web application where **4 specialized agents** collaborate to create a complete travel plan, with persistent memory and a conversational chat interface to refine it.

---

## 🏗️ Project Structure

```
ai-travel-planner/
├── server.js          ← Node.js + Express backend (all agents + API)
├── package.json       ← Project dependencies
├── public/
│   └── index.html     ← Complete frontend (HTML + CSS + JS)
└── README.md          ← This file
```

---

## ⚡ Quick Start (3 steps)

### Step 1 — Install dependencies
```bash
cd ai-travel-planner
npm install
```

### Step 2 — (Optional) Set your OpenAI API key
```bash
# macOS / Linux
export OPENAI_API_KEY=sk-your-key-here

# Windows Command Prompt
set OPENAI_API_KEY=sk-your-key-here

# Windows PowerShell
$env:OPENAI_API_KEY="sk-your-key-here"
```
> **No key? No problem.** The app includes rich mock responses that demonstrate the full UI and workflow without any API key.

### Step 3 — Start the server
```bash
node server.js
```

Open your browser at **http://localhost:3000** 🎉

---

## 🤖 How the Multi-Agent System Works

```
User Input
    │
    ▼
┌─────────────────────────────────────────────────────┐
│                  POST /generate-plan                │
│                                                     │
│  ①  Planner Agent   → Trip phases & planning steps │
│  ②  Research Agent  → Places, food, local tips     │
│  ③  Budget Agent    → Cost breakdown & savings     │
│  ④  Itinerary Agent → Day-by-day schedule          │
│                                                     │
│  All results stored in server-side memory object   │
└─────────────────────────────────────────────────────┘
    │
    ▼
┌─────────────────────────────────────────────────────┐
│                  POST /chat                         │
│                                                     │
│  Memory context injected → AI system prompt        │
│  Full conversation history maintained               │
│  Any aspect of the plan can be refined             │
└─────────────────────────────────────────────────────┘
```

### The 4 Agents

| Agent | Role | Prompt Focus |
|-------|------|--------------|
| 🗺️ Planner | Trip architect | Phases, logistics, pre-trip checklist |
| 🔍 Research | Local expert | Attractions, food, neighborhoods, tips |
| 💰 Budget | Financial analyst | Cost breakdown, money-saving strategies |
| 📅 Itinerary | Schedule builder | Hour-by-hour day plans |

### Memory Object (in-memory store)
```js
{
  destination: "Tokyo, Japan",
  budget: 2000,
  days: 7,
  plan: {
    planner: "...",
    research: "...",
    budget: "...",
    itinerary: "..."
  },
  chatHistory: [
    { role: "user", content: "Reduce the budget" },
    { role: "assistant", content: "Here are 5 ways..." }
  ]
}
```

### Chat Flow
1. User sends a message like *"Add more day trips"*
2. Backend pulls the full stored plan from memory
3. Injects it as context into the AI system prompt
4. Sends the conversation history for multi-turn coherence
5. Returns a specific, plan-aware response

---

## 🔌 API Reference

### `POST /generate-plan`
```json
// Request
{
  "destination": "Tokyo, Japan",
  "budget": 2000,
  "days": 7
}

// Response
{
  "success": true,
  "plan": {
    "planner": "## Trip Planning Overview...",
    "research": "## Research Report...",
    "budget": "## Budget Breakdown...",
    "itinerary": "## Day 1 — Arrival..."
  }
}
```

### `POST /chat`
```json
// Request
{ "message": "How can I reduce the budget by $300?" }

// Response
{
  "success": true,
  "reply": "Here are targeted ways to save $300 on your Tokyo trip..."
}
```

### `GET /memory`
Returns the current memory state (for debugging).

---

## 🎯 Features

- ✅ **4-agent pipeline** with distinct roles and system prompts
- ✅ **Agent log stream** — animated terminal showing which agent is running
- ✅ **Persistent memory** — plan stored in JS object, used for all chats
- ✅ **Multi-turn chat** — conversation history maintained per session
- ✅ **Suggestion chips** — one-click common refinements
- ✅ **Markdown rendering** — AI responses rendered with full formatting
- ✅ **Mock mode** — works 100% without OpenAI key
- ✅ **Zero database** — everything in memory
- ✅ **Clean typography** — Playfair Display + DM Sans

---

## 📁 Technology Choices

| Layer | Technology | Why |
|-------|-----------|-----|
| Frontend | Vanilla HTML/CSS/JS | No build step, beginner-friendly |
| Backend | Node.js + Express | Simple, fast, async-friendly |
| AI | OpenAI GPT-3.5-turbo | Reliable, affordable |
| Memory | JS object | Zero config, perfect for prototypes |
| Markdown | marked.js (CDN) | Renders AI markdown in browser |

---

## 🚀 Production Ideas (next steps)

- Replace in-memory store with Redis or SQLite
- Add user sessions so multiple users can use simultaneously
- Stream agent responses with Server-Sent Events (SSE)
- Add a "Save Plan" feature that exports to PDF
- Deploy to Railway, Render, or Fly.io (all free tiers available)
