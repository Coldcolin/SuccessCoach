import { parseAssistantMessage, type GoalsReadyPayload } from "./parseAssistantMessage.ts";

/** Walk assistant messages newest-first and return the latest parsable goals payload. */
export function salvageGoalsFromConversation(
  messages: ReadonlyArray<{ role: string; content: string }>,
): GoalsReadyPayload | null {
  for (let i = messages.length - 1; i >= 0; i--) {
    const message = messages[i];
    if (message.role !== "assistant") continue;
    const parsed = parseAssistantMessage(message.content);
    if (parsed.kind === "goals_ready") return parsed.payload;
  }
  return null;
}
