import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { parseAssistantMessage } from "./parseAssistantMessage.ts";

const GOALS_JSON = {
  type: "goals_ready",
  goals: [{ text: "Ship feature", priority: "high" }],
  summary: "Focus day",
  estimatedDuration: "4 hours",
  reply: "Your goals are set!",
};

describe("parseAssistantMessage", () => {
  it("parses plain JSON goals_ready", () => {
    const raw = JSON.stringify(GOALS_JSON);
    const parsed = parseAssistantMessage(raw);
    assert.equal(parsed.kind, "goals_ready");
    if (parsed.kind === "goals_ready") {
      assert.equal(parsed.payload.goals.length, 1);
    }
  });

  it("parses fenced JSON that strict JSON.parse on full body rejects", () => {
    const raw = `Here are your goals:\n\`\`\`json\n${JSON.stringify(GOALS_JSON, null, 2)}\n\`\`\``;
    assert.throws(() => JSON.parse(raw));
    const parsed = parseAssistantMessage(raw);
    assert.equal(parsed.kind, "goals_ready");
  });

  it("parses trailing JSON after prose", () => {
    const raw = `Great work today!\n${JSON.stringify(GOALS_JSON)}`;
    assert.throws(() => JSON.parse(raw));
    const parsed = parseAssistantMessage(raw);
    assert.equal(parsed.kind, "goals_ready");
  });
});
