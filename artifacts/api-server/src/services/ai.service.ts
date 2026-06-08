import { parseAssistantMessage, type GoalsReadyPayload, type GoalsReadyGoal } from "@workspace/assistant-messages";
import { openrouter } from "@workspace/integrations-openrouter-ai";

const MODEL = "openai/gpt-4o-mini";

export interface AiGoal {
  id: string;
  text: string;
  priority: "high" | "medium" | "low";
  completed: boolean;
  completedAt?: string;
}

export interface MorningAIResponse {
  goals: Array<{ text: string; priority: "high" | "medium" | "low" }>;
  summary: string;
  estimatedDuration: string;
  reply: string;
}

export interface EveningAIResponse {
  score: number;
  feedback: string;
  encouragement: string;
  improvements: string[];
  reply: string;
}

interface ConversationMessage {
  role: "user" | "assistant";
  content: string;
}

const MORNING_SYSTEM_PROMPT = `You are an expert productivity coach having a conversation with a user about their day. When a user describes what success means to them today, help them clarify and refine their goals through conversation.

When you have enough information (after 1-3 exchanges), return ONLY a JSON object — no prose, markdown fences, or text before/after the JSON — with this exact structure:
{
  "type": "goals_ready",
  "goals": [
    { "text": "...", "priority": "high|medium|low" }
  ],
  "summary": "One-sentence motivational summary of the day's intent",
  "estimatedDuration": "e.g. 4–6 hours",
  "reply": "A warm, encouraging message telling the user you've captured their goals"
}

Rules:
- Maximum 5 goals
- Each goal must be specific, measurable, and achievable in one day
- Prioritize ruthlessly — not everything is high priority
- Tone: warm, direct, supportive, no fluff
- If you need more info, return: { "type": "conversation", "reply": "your conversational response" }
- Always return valid JSON`;

const EVENING_SYSTEM_PROMPT = `You are a performance coach conducting an end-of-day review via conversation. Engage warmly with the user about their day, then provide an evaluation.

When ready to evaluate (after 1-2 exchanges), return a JSON object (no markdown, no preamble):
{
  "type": "evaluation_ready",
  "score": <integer 0–100>,
  "feedback": "2–3 sentences of honest, specific feedback",
  "encouragement": "1 sentence of genuine encouragement",
  "improvements": ["up to 3 specific, actionable items for tomorrow"],
  "reply": "A warm closing message summarizing their performance"
}

Score rubric:
- 90–100: All high-priority goals completed
- 70–89: Most goals done, strong effort
- 50–69: Partial completion, meaningful progress
- 30–49: Low completion but reflective
- 0–29: Minimal engagement

Rules:
- Tone: honest but compassionate, like a trusted coach
- If user hasn't reflected yet, return: { "type": "conversation", "reply": "your conversational question" }
- Always return valid JSON`;

async function callAI(
  systemPrompt: string,
  history: ConversationMessage[],
  userMessage: string,
  options?: { jsonMode?: boolean }
): Promise<string> {
  const messages: Array<{ role: "system" | "user" | "assistant"; content: string }> = [
    { role: "system", content: systemPrompt },
    ...history.slice(-10).map((m) => ({ role: m.role as "user" | "assistant", content: m.content })),
    { role: "user", content: userMessage },
  ];

  let lastError: Error | null = null;
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const response = await openrouter.chat.completions.create({
        model: MODEL,
        max_tokens: 8192,
        messages,
        ...(options?.jsonMode ? { response_format: { type: "json_object" as const } } : {}),
      });
      return response.choices[0]?.message?.content ?? "";
    } catch (err) {
      lastError = err instanceof Error ? err : new Error(String(err));
      const status = (err as { status?: number }).status;
      if (status === 429 || status === 503) {
        await new Promise((resolve) => setTimeout(resolve, 2000 * Math.pow(2, attempt)));
        continue;
      }
      throw err;
    }
  }
  throw lastError;
}

function generateId(): string {
  return Date.now().toString() + Math.random().toString(36).substring(2, 9);
}

export function goalsPayloadToAiGoals(payload: GoalsReadyPayload): AiGoal[] {
  return payload.goals.slice(0, 5).map((g: GoalsReadyGoal) => ({
    id: generateId(),
    text: g.text,
    priority: g.priority,
    completed: false,
  }));
}

export async function processMorningMessage(
  userMessage: string,
  history: ConversationMessage[]
): Promise<{ reply: string; goalsReady: boolean; goals?: AiGoal[] }> {
  const raw = await callAI(MORNING_SYSTEM_PROMPT, history, userMessage, { jsonMode: true });
  const parsed = parseAssistantMessage(raw);

  if (parsed.kind === "goals_ready") {
    return { reply: parsed.payload.reply, goalsReady: true, goals: goalsPayloadToAiGoals(parsed.payload) };
  }

  if (parsed.kind === "conversation") {
    return { reply: parsed.reply, goalsReady: false };
  }

  return { reply: parsed.kind === "plain" ? parsed.text : raw, goalsReady: false };
}

export async function processEveningMessage(
  userMessage: string,
  history: ConversationMessage[],
  sessionContext: string
): Promise<{
  reply: string;
  evaluationReady: boolean;
  score?: number;
  feedback?: string;
  encouragement?: string;
  improvements?: string[];
}> {
  const contextualHistory: ConversationMessage[] = [
    { role: "assistant", content: `Context about today's session: ${sessionContext}` },
    ...history,
  ];

  const raw = await callAI(EVENING_SYSTEM_PROMPT, contextualHistory, userMessage);
  const parsed = parseAssistantMessage(raw);

  if (parsed.kind === "evaluation_ready") {
    return {
      reply: parsed.payload.reply,
      evaluationReady: true,
      score: parsed.payload.score,
      feedback: parsed.payload.feedback,
      encouragement: parsed.payload.encouragement,
      improvements: parsed.payload.improvements ?? [],
    };
  }

  if (parsed.kind === "conversation") {
    return { reply: parsed.reply, evaluationReady: false };
  }

  return { reply: parsed.kind === "plain" ? parsed.text : raw, evaluationReady: false };
}
