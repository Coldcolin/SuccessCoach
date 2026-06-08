import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { salvageGoalsFromConversation } from "./salvageGoals.ts";

describe("salvageGoalsFromConversation", () => {
  it("returns the latest goals_ready payload from assistant messages", () => {
    const payload = salvageGoalsFromConversation([
      { role: "user", content: "My goals for today" },
      {
        role: "assistant",
        content: `Almost there!\n{"type":"conversation","reply":"Tell me more"}`,
      },
      { role: "user", content: "That is enough" },
      {
        role: "assistant",
        content: `Great!\n{"type":"goals_ready","goals":[{"text":"Ship feature","priority":"high"}],"reply":"Goals saved!"}`,
      },
    ]);

    assert.ok(payload);
    assert.equal(payload?.goals.length, 1);
    assert.equal(payload?.goals[0]?.text, "Ship feature");
  });

  it("returns null when no assistant message contains goals", () => {
    const payload = salvageGoalsFromConversation([
      { role: "assistant", content: "What does success look like today?" },
    ]);
    assert.equal(payload, null);
  });
});
