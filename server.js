/**
 * ============================================================
 * AI TRAVEL PLANNER — Upgraded Server (Groq Edition)
 * ============================================================
 * Changes vs previous version:
 *  - SSE /generate-plan now emits named events that match the
 *    frontend: agent_start, agent_done, complete, error
 *  - /chat now streams tokens via SSE (event: token / done)
 *    instead of returning plain JSON
 *  - Token usage tracked and sent back to frontend
 *  - Port configurable via .env (default 3002 to match UI)
 *  - CORS opened so the HTML file can call from file:// too
 * ============================================================
 */

require("dotenv").config();

const express = require("express");
const Groq    = require("groq-sdk");
const cors    = require("cors");
const path    = require("path");

const app  = express();
const PORT = process.env.PORT || 3002;

const groq = new Groq({ apiKey: process.env.GROQ_API_KEY });

// Allow all origins — needed when index.html is opened as a local file
app.use(cors({ origin: "*" }));
app.use(express.json());
app.use(express.static(path.join(__dirname, "public")));

// ── In-memory plan store ─────────────────────────────────────
let planMemory = {
  destination: null,
  budget: null,
  days: null,
  plan: null,
  totalTokens: 0,
};

// ── Groq helper — returns { text, tokens } ───────────────────
async function callGroq(systemPrompt, userPrompt, maxTokens = 1200) {
  const completion = await groq.chat.completions.create({
    model: "llama-3.3-70b-versatile",
    messages: [
      { role: "system", content: systemPrompt },
      { role: "user",   content: userPrompt   },
    ],
    max_tokens: maxTokens,
    temperature: 0.7,
  });

  return {
    text:   completion.choices[0].message.content,
    tokens: completion.usage?.total_tokens || 0,
  };
}

// ── Groq streaming helper ─────────────────────────────────────
// Calls Groq with stream:true and yields token chunks
async function* streamGroq(systemPrompt, userPrompt, maxTokens = 800) {
  const stream = await groq.chat.completions.create({
    model: "llama-3.3-70b-versatile",
    messages: [
      { role: "system", content: systemPrompt },
      { role: "user",   content: userPrompt   },
    ],
    max_tokens: maxTokens,
    temperature: 0.7,
    stream: true,
  });

  for await (const chunk of stream) {
    const token = chunk.choices[0]?.delta?.content || "";
    if (token) yield token;
  }
}

// ── Agent definitions ─────────────────────────────────────────
const agents = {
  planner: {
    name: "Planner Agent",
    key:  "planner",
    system: `You are an expert travel planning strategist. Use markdown formatting.
Create a high-level trip framework with these sections:
## Overview
## Getting There (flights, visa)
## Where to Stay (neighborhoods, hotel tiers)
## Getting Around (transport options + costs)
## Key Tips (cultural notes, best time to visit, safety)
Be specific and practical. Max 350 words.`,
    buildPrompt: (dest, budget, days) =>
      `Plan a ${days}-day trip to ${dest} with a $${budget} total budget. Cover logistics, neighborhoods, transport, and cultural tips.`,
  },

  research: {
    name: "Research Agent",
    key:  "research",
    system: `You are a destination research specialist. Use markdown formatting.
Structure your response as:
## Must-See Attractions
(Top 5 with a one-line description each)
## Hidden Gems
(2-3 lesser-known spots with why they're special)
## Food & Drink
(5 dishes/drinks to try with where to find them)
## Local Tips
(Practical do's and don'ts, scams to avoid)
Use real place names. Max 350 words.`,
    buildPrompt: (dest, budget, days) =>
      `Research ${dest} for a ${days}-day trip ($${budget} budget). Give specific attractions, hidden gems, food, and local tips.`,
  },

  budget: {
    name: "Budget Agent",
    key:  "budget",
    system: `You are a travel budget analyst. Use markdown + tables where helpful.
Break down costs into:
## Accommodation (budget / mid / splurge per night)
## Food (daily estimates for budget / mid)
## Transport (local daily cost)
## Activities (key entrance fees)
## Misc (SIM, tips, shopping buffer)
## Daily & Grand Total vs Given Budget
## 3 Money-Saving Tips
Be realistic with numbers. Max 350 words.`,
    buildPrompt: (dest, budget, days) =>
      `Create a detailed budget for ${days} days in ${dest}. Total budget: $${budget}. Show per-category costs, daily/grand totals, and saving tips.`,
  },

  itinerary: {
    name: "Itinerary Agent",
    key:  "itinerary",
    system: `You are a master itinerary designer. Use markdown formatting.
For EACH day write:
### Day N — [Theme Title]
**Morning (8:00–12:00):** activities with specific venue names
**Lunch:** specific restaurant + dish recommendation
**Afternoon (13:00–17:00):** activities
**Evening (18:00+):** dinner spot + evening activity
**Transport:** how to get between each location
Group nearby attractions. Be specific. Max 450 words total.`,
    buildPrompt: (dest, budget, days) =>
      `Create a complete day-by-day itinerary for ${days} days in ${dest} ($${budget} budget). Include times, venues, meals, and transport for every day.`,
  },
};

// ── POST /generate-plan ───────────────────────────────────────
// Emits named SSE events: agent_start, agent_done, complete, error
app.post("/generate-plan", async (req, res) => {
  const { destination, budget, days, budgetNote } = req.body;

  if (!destination || !budget || !days) {
    return res.status(400).json({ error: "destination, budget, and days are required" });
  }

  // Append INR context to every agent if provided by the frontend
  const inrNote = budgetNote
    ? `\n\nIMPORTANT: ${budgetNote} Always quote all costs in Indian Rupees (₹). Never use USD ($).`
    : "";

  // SSE headers
  res.setHeader("Content-Type", "text/event-stream");
  res.setHeader("Cache-Control", "no-cache");
  res.setHeader("Connection", "keep-alive");
  res.setHeader("Access-Control-Allow-Origin", "*");

  // Helper: write a named SSE event
  const emit = (event, data) =>
    res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);

  const results     = {};
  let   totalTokens = 0;

  try {
    for (const [key, agent] of Object.entries(agents)) {
      // Signal frontend: this agent is starting
      emit("agent_start", { agent: key });

      const prompt = agent.buildPrompt(destination, budget, days);
      const { text, tokens } = await callGroq(agent.system + inrNote, prompt);

      results[key]  = text;
      totalTokens  += tokens;

      // Signal frontend: agent finished, send its result + token count
      emit("agent_done", {
        agent:  key,
        result: text,
        tokens: totalTokens,
      });
    }

    // Store in memory for chat
    planMemory = {
      destination, budget, days,
      plan: results,
      totalTokens,
    };

    // Final event with full plan + token usage
    emit("complete", {
      plan: results,
      tokenUsage: { total: totalTokens },
    });
    res.end();

  } catch (error) {
    console.error("Error in /generate-plan:", error.message);
    emit("error", { message: error.message });
    res.end();
  }
});

// ── POST /chat ────────────────────────────────────────────────
// Streams tokens via SSE: event: token {token: "..."}, then event: done
app.post("/chat", async (req, res) => {
  const { message } = req.body;

  if (!message) {
    return res.status(400).json({ error: "message is required" });
  }
  if (!planMemory.plan) {
    return res.status(400).json({
      error: "No plan in memory — please generate a plan first.",
    });
  }

  // SSE headers
  res.setHeader("Content-Type", "text/event-stream");
  res.setHeader("Cache-Control", "no-cache");
  res.setHeader("Connection", "keep-alive");
  res.setHeader("Access-Control-Allow-Origin", "*");

  const emit = (event, data) =>
    res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);

  const context = `
CURRENT TRAVEL PLAN:
Destination : ${planMemory.destination}
Budget      : $${planMemory.budget} USD
Duration    : ${planMemory.days} days

PLANNER OUTPUT:
${planMemory.plan.planner}

RESEARCH OUTPUT:
${planMemory.plan.research}

BUDGET OUTPUT:
${planMemory.plan.budget}

ITINERARY OUTPUT:
${planMemory.plan.itinerary}
`.trim();

  const chatSystem = `You are an expert AI travel assistant. The user's full travel plan is provided.
Respond in markdown. Be concise, specific, and reference actual details from their plan.
For itinerary changes, only show the affected days. Max 250 words.`;

  try {
    for await (const token of streamGroq(chatSystem, `${context}\n\nUSER: ${message}`)) {
      emit("token", { token });
    }
    emit("done", { ok: true });
    res.end();
  } catch (error) {
    console.error("Error in /chat:", error.message);
    emit("error", { message: error.message });
    res.end();
  }
});

// ── GET /memory ───────────────────────────────────────────────
app.get("/memory", (req, res) => {
  res.json({
    destination:  planMemory.destination,
    budget:       planMemory.budget,
    days:         planMemory.days,
    hasPlan:      !!planMemory.plan,
    totalTokens:  planMemory.totalTokens,
  });
});

// ── Start ─────────────────────────────────────────────────────
app.listen(PORT, () => {
  const keyOk = !!process.env.GROQ_API_KEY;
  console.log(`\n✈  Voyager AI — http://localhost:${PORT}`);
  console.log(`🔑 GROQ_API_KEY : ${keyOk ? "loaded ✓" : "MISSING — add to .env!"}`);
  console.log(`🤖 Model        : llama-3.3-70b-versatile`);
  console.log(`📡 SSE events   : agent_start | agent_done | complete | error | token | done\n`);
});
