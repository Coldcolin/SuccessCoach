export interface EvaluationReadyPayload {
  type: "evaluation_ready";
  score: number;
  feedback: string;
  encouragement: string;
  improvements: string[];
  reply: string;
}

export interface GoalsReadyGoal {
  text: string;
  priority: "high" | "medium" | "low";
}

export interface GoalsReadyPayload {
  type: "goals_ready";
  goals: GoalsReadyGoal[];
  summary?: string;
  estimatedDuration?: string;
  reply: string;
}

export interface ConversationPayload {
  type: "conversation";
  reply: string;
}

export type ParsedAssistantMessage =
  | { kind: "plain"; text: string }
  | { kind: "conversation"; reply: string; intro?: string }
  | { kind: "goals_ready"; intro?: string; payload: GoalsReadyPayload }
  | { kind: "evaluation_ready"; intro?: string; payload: EvaluationReadyPayload }
  | { kind: "json"; intro?: string; value: unknown };

const FENCE_RE = /```(?:json)?\s*([\s\S]*?)```/i;

function isEvaluationReadyPayload(v: unknown): v is EvaluationReadyPayload {
  if (!v || typeof v !== "object") return false;
  const o = v as Record<string, unknown>;
  if (o.type !== "evaluation_ready") return false;
  if (typeof o.score !== "number") return false;
  if (typeof o.feedback !== "string") return false;
  if (typeof o.encouragement !== "string") return false;
  if (typeof o.reply !== "string") return false;
  if (!Array.isArray(o.improvements) || !o.improvements.every((x) => typeof x === "string")) return false;
  return true;
}

function isGoalsReadyPayload(v: unknown): v is GoalsReadyPayload {
  if (!v || typeof v !== "object") return false;
  const o = v as Record<string, unknown>;
  if (o.type !== "goals_ready") return false;
  if (typeof o.reply !== "string") return false;
  if (o.summary !== undefined && typeof o.summary !== "string") return false;
  if (o.estimatedDuration !== undefined && typeof o.estimatedDuration !== "string") return false;
  if (!Array.isArray(o.goals) || o.goals.length === 0) return false;
  for (const g of o.goals) {
    if (!g || typeof g !== "object") return false;
    const goal = g as Record<string, unknown>;
    if (typeof goal.text !== "string") return false;
    if (goal.priority !== "high" && goal.priority !== "medium" && goal.priority !== "low") return false;
  }
  return true;
}

function isConversationPayload(v: unknown): v is ConversationPayload {
  if (!v || typeof v !== "object") return false;
  const o = v as Record<string, unknown>;
  return o.type === "conversation" && typeof o.reply === "string";
}

/** Balanced `{` … `}` from `start`, ignoring braces inside JSON strings (best-effort). */
function braceRangeFrom(content: string, start: number): [number, number] | null {
  if (content[start] !== "{") return null;
  let depth = 0;
  let inString = false;
  let escape = false;
  for (let i = start; i < content.length; i++) {
    const c = content[i];
    if (inString) {
      if (escape) {
        escape = false;
        continue;
      }
      if (c === "\\") {
        escape = true;
        continue;
      }
      if (c === '"') inString = false;
      continue;
    }
    if (c === '"') {
      inString = true;
      continue;
    }
    if (c === "{") depth++;
    else if (c === "}") {
      depth--;
      if (depth === 0) return [start, i];
    }
  }
  return null;
}

function mergeIntro(a?: string, b?: string): string | undefined {
  const parts = [a, b].map((s) => s?.trim()).filter(Boolean) as string[];
  return parts.length > 0 ? parts.join("\n\n") : undefined;
}

function unwrapFencedJson(content: string): { slice: string; intro?: string } {
  const match = content.match(FENCE_RE);
  if (!match || match.index === undefined) return { slice: content };
  const inner = match[1].trim();
  const before = content.slice(0, match.index).trim();
  const after = content.slice(match.index + match[0].length).trim();
  const intro = mergeIntro(before, after);
  return { slice: inner, intro };
}

function tryParseJsonValue(slice: string): unknown | null {
  const trimmed = slice.trim();
  if (!trimmed.startsWith("{") && !trimmed.startsWith("[")) return null;
  try {
    const parsed: unknown = JSON.parse(trimmed);
    if (typeof parsed === "object" && parsed !== null) return parsed;
  } catch {
    /* not valid JSON */
  }
  return null;
}

function tryParseTrailingObject(content: string): { obj: unknown; intro: string } | null {
  const trimmedEnd = content.trimEnd();
  for (let s = trimmedEnd.lastIndexOf("{"); s >= 0; s = trimmedEnd.lastIndexOf("{", s - 1)) {
    const bounds = braceRangeFrom(trimmedEnd, s);
    if (!bounds) continue;
    const [, end] = bounds;
    if (trimmedEnd.slice(end + 1).trim() !== "") continue;
    try {
      const raw = trimmedEnd.slice(s, end + 1);
      const parsed: unknown = JSON.parse(raw);
      if (typeof parsed !== "object" || parsed === null) continue;
      return { obj: parsed, intro: content.slice(0, s).trimEnd() };
    } catch {
      /* try earlier `{` */
    }
  }
  return null;
}

function classifyParsed(obj: unknown, intro?: string): ParsedAssistantMessage | null {
  if (isEvaluationReadyPayload(obj)) {
    return { kind: "evaluation_ready", intro, payload: obj };
  }
  if (isGoalsReadyPayload(obj)) {
    return { kind: "goals_ready", intro, payload: obj };
  }
  if (isConversationPayload(obj)) {
    return { kind: "conversation", reply: obj.reply, intro };
  }
  if (typeof obj === "object" && obj !== null) {
    return { kind: "json", intro, value: obj };
  }
  return null;
}

/**
 * Parses assistant message content that may be plain text, fenced JSON, whole JSON,
 * or prose followed by a trailing JSON object.
 */
export function parseAssistantMessage(content: string): ParsedAssistantMessage {
  const { slice, intro: fenceIntro } = unwrapFencedJson(content);

  const whole = tryParseJsonValue(slice);
  if (whole !== null) {
    const classified = classifyParsed(whole, fenceIntro);
    if (classified) return classified;
  }

  const trailingSources = slice === content ? [content] : [content, slice];
  for (const source of trailingSources) {
    const trailing = tryParseTrailingObject(source);
    if (!trailing) continue;
    const intro =
      source === content ? trailing.intro || undefined : mergeIntro(fenceIntro, trailing.intro);
    const classified = classifyParsed(trailing.obj, intro);
    if (classified) return classified;
  }

  return { kind: "plain", text: content };
}
