import { Router } from "express";
import { eq, and, desc } from "drizzle-orm";
import { db } from "@workspace/db";
import { usersTable, dailySessionsTable } from "@workspace/db";
import { salvageGoalsFromConversation } from "@workspace/assistant-messages";
import { requireAuth } from "../middlewares/auth.js";
import { processMorningMessage, processEveningMessage, goalsPayloadToAiGoals } from "../services/ai.service.js";

const router = Router();

function generateId(): string {
  return Date.now().toString(36) + Math.random().toString(36).substring(2, 9);
}

function todayDate(): string {
  return new Date().toISOString().slice(0, 10);
}

interface Goal {
  id: string;
  text: string;
  priority: "high" | "medium" | "low";
  completed: boolean;
  completedAt?: string;
}

interface CustomTask {
  id: string;
  text: string;
  completed: boolean;
}

interface ConvMessage {
  role: "user" | "assistant";
  content: string;
  timestamp: string;
}

function formatSession(s: typeof dailySessionsTable.$inferSelect) {
  const goals = (s.aiRefinedGoals as Goal[]) ?? [];
  const tasks = (s.customTasks as CustomTask[]) ?? [];
  const conv = (s.conversationHistory as ConvMessage[]) ?? [];

  return {
    id: s.id,
    userId: s.userId,
    date: s.date,
    successDefinition: s.successDefinition,
    aiRefinedGoals: goals,
    customTasks: tasks,
    status: s.status,
    morningCompletedAt: s.morningCompletedAt?.toISOString() ?? null,
    eveningReflection: s.eveningReflection,
    evaluation: s.evaluationScore != null
      ? {
          score: s.evaluationScore,
          feedback: s.evaluationFeedback ?? "",
          encouragement: s.evaluationEncouragement ?? "",
          improvements: (s.evaluationImprovements as string[]) ?? [],
        }
      : null,
    conversationHistory: conv,
    createdAt: s.createdAt.toISOString(),
    updatedAt: s.updatedAt.toISOString(),
  };
}

function hasSavedGoals(session: typeof dailySessionsTable.$inferSelect): boolean {
  return ((session.aiRefinedGoals as Goal[]) ?? []).length > 0;
}

function salvagedGoalsFromSession(session: typeof dailySessionsTable.$inferSelect): Goal[] | null {
  const history = (session.conversationHistory as ConvMessage[]) ?? [];
  const payload = salvageGoalsFromConversation(history);
  return payload ? goalsPayloadToAiGoals(payload) : null;
}

async function persistSalvagedGoals(session: typeof dailySessionsTable.$inferSelect) {
  if (hasSavedGoals(session)) return session;

  const goals = salvagedGoalsFromSession(session);
  if (!goals) return session;

  const [updated] = await db
    .update(dailySessionsTable)
    .set({ aiRefinedGoals: goals, morningCompletedAt: session.morningCompletedAt ?? new Date(), updatedAt: new Date() })
    .where(eq(dailySessionsTable.id, session.id))
    .returning();

  return updated;
}

async function updateStreak(userId: string): Promise<void> {
  const [user] = await db.select().from(usersTable).where(eq(usersTable.id, userId)).limit(1);
  if (!user) return;

  const today = todayDate();
  const yesterday = new Date(Date.now() - 86400000).toISOString().slice(0, 10);

  let newCurrent = user.streakCurrent;
  if (!user.lastActive) {
    newCurrent = 1;
  } else if (user.lastActive === yesterday) {
    newCurrent = user.streakCurrent + 1;
  } else if (user.lastActive === today) {
    return; // idempotent
  } else {
    newCurrent = 1;
  }

  const newLongest = Math.max(user.streakLongest, newCurrent);
  await db.update(usersTable).set({ streakCurrent: newCurrent, streakLongest: newLongest, lastActive: today }).where(eq(usersTable.id, userId));
}

// GET /api/sessions/today
router.get("/today", requireAuth, async (req, res) => {
  const today = todayDate();
  const [session] = await db
    .select()
    .from(dailySessionsTable)
    .where(and(eq(dailySessionsTable.userId, req.userId!), eq(dailySessionsTable.date, today)))
    .limit(1);

  res.json({ session: session ? formatSession(await persistSalvagedGoals(session)) : null });
});

// POST /api/sessions/morning
router.post("/morning", requireAuth, async (req, res) => {
  const { message } = req.body as { message: string };
  if (!message?.trim()) {
    res.status(400).json({ success: false, error: { code: "VALIDATION_ERROR", message: "message is required" } });
    return;
  }

  const today = todayDate();
  let [session] = await db
    .select()
    .from(dailySessionsTable)
    .where(and(eq(dailySessionsTable.userId, req.userId!), eq(dailySessionsTable.date, today)))
    .limit(1);

  if (!session) {
    const [newSession] = await db
      .insert(dailySessionsTable)
      .values({ id: generateId(), userId: req.userId!, date: today, successDefinition: message, status: "in_progress" })
      .returning();
    session = newSession;
  }

  const history = (session.conversationHistory as ConvMessage[]) ?? [];
  const aiHistory = history.map((m) => ({ role: m.role as "user" | "assistant", content: m.content }));

  const result = await processMorningMessage(message, aiHistory);

  const newHistory: ConvMessage[] = [
    ...history,
    { role: "user", content: message, timestamp: new Date().toISOString() },
    { role: "assistant", content: result.reply, timestamp: new Date().toISOString() },
  ];

  const updates: Record<string, unknown> = {
    conversationHistory: newHistory,
    updatedAt: new Date(),
    successDefinition: history.length === 0 ? message : session.successDefinition,
  };

  if (result.goalsReady && result.goals) {
    updates["aiRefinedGoals"] = result.goals;
    updates["morningCompletedAt"] = new Date();
    updates["status"] = "in_progress";
  } else if (!hasSavedGoals(session)) {
    const salvaged = salvagedGoalsFromSession({ ...session, conversationHistory: newHistory });
    if (salvaged) {
      updates["aiRefinedGoals"] = salvaged;
      updates["morningCompletedAt"] = session.morningCompletedAt ?? new Date();
      updates["status"] = "in_progress";
    }
  }

  const [updated] = await db.update(dailySessionsTable).set(updates).where(eq(dailySessionsTable.id, session.id)).returning();
  const goalsReady = result.goalsReady || (!hasSavedGoals(session) && hasSavedGoals(updated));

  res.json({ reply: result.reply, session: formatSession(updated), goalsReady });
});

// POST /api/sessions/evening
router.post("/evening", requireAuth, async (req, res) => {
  const { message } = req.body as { message: string };
  if (!message?.trim()) {
    res.status(400).json({ success: false, error: { code: "VALIDATION_ERROR", message: "message is required" } });
    return;
  }

  const today = todayDate();
  const [session] = await db
    .select()
    .from(dailySessionsTable)
    .where(and(eq(dailySessionsTable.userId, req.userId!), eq(dailySessionsTable.date, today)))
    .limit(1);

  if (!session) {
    res.status(404).json({ success: false, error: { code: "NO_SESSION", message: "No session found for today. Complete your morning check-in first." } });
    return;
  }

  const goals = (session.aiRefinedGoals as Goal[]) ?? [];
  const tasks = (session.customTasks as CustomTask[]) ?? [];
  const completed = goals.filter((g) => g.completed).length;
  const total = goals.length + tasks.length;
  const completedAll = goals.filter((g) => g.completed).length + tasks.filter((t) => t.completed).length;

  const sessionContext = `
Today's goals: ${goals.map((g) => `${g.text} [${g.priority}] - ${g.completed ? "DONE" : "pending"}`).join("; ")}
Custom tasks: ${tasks.map((t) => `${t.text} - ${t.completed ? "DONE" : "pending"}`).join("; ")}
Completed: ${completedAll}/${total}
User's success definition: ${session.successDefinition}
  `.trim();

  const history = (session.conversationHistory as ConvMessage[]) ?? [];
  const eveningHistory = history.filter((m) =>
    session.morningCompletedAt ? new Date(m.timestamp) > new Date(session.morningCompletedAt) : false
  );
  const aiHistory = eveningHistory.map((m) => ({ role: m.role as "user" | "assistant", content: m.content }));

  const result = await processEveningMessage(message, aiHistory, sessionContext);

  const newHistory: ConvMessage[] = [
    ...history,
    { role: "user", content: message, timestamp: new Date().toISOString() },
    { role: "assistant", content: result.reply, timestamp: new Date().toISOString() },
  ];

  const updates: Record<string, unknown> = {
    conversationHistory: newHistory,
    eveningReflection: message,
    updatedAt: new Date(),
  };

  if (result.evaluationReady) {
    updates["evaluationScore"] = result.score;
    updates["evaluationFeedback"] = result.feedback;
    updates["evaluationEncouragement"] = result.encouragement;
    updates["evaluationImprovements"] = result.improvements ?? [];
    updates["status"] = "evaluated";
    await updateStreak(req.userId!);
  }

  const [updated] = await db.update(dailySessionsTable).set(updates).where(eq(dailySessionsTable.id, session.id)).returning();

  res.json({ reply: result.reply, session: formatSession(updated), evaluationReady: result.evaluationReady ?? false });
});

// POST /api/sessions/tasks
router.post("/tasks", requireAuth, async (req, res) => {
  const { text } = req.body as { text: string };
  if (!text?.trim()) {
    res.status(400).json({ success: false, error: { code: "VALIDATION_ERROR", message: "text is required" } });
    return;
  }

  const today = todayDate();
  const [session] = await db
    .select()
    .from(dailySessionsTable)
    .where(and(eq(dailySessionsTable.userId, req.userId!), eq(dailySessionsTable.date, today)))
    .limit(1);

  if (!session) {
    res.status(404).json({ success: false, error: { code: "NO_SESSION", message: "No session for today" } });
    return;
  }

  const tasks = (session.customTasks as CustomTask[]) ?? [];
  const newTask: CustomTask = { id: generateId(), text: text.trim(), completed: false };
  const [updated] = await db.update(dailySessionsTable)
    .set({ customTasks: [...tasks, newTask], updatedAt: new Date() })
    .where(eq(dailySessionsTable.id, session.id))
    .returning();

  res.status(201).json(formatSession(updated));
});

// PATCH /api/sessions/tasks/:taskId
router.patch("/tasks/:taskId", requireAuth, async (req, res) => {
  const { taskId } = req.params;
  const { completed, taskType } = req.body as { completed: boolean; taskType: "goal" | "custom" };

  const today = todayDate();
  const [session] = await db
    .select()
    .from(dailySessionsTable)
    .where(and(eq(dailySessionsTable.userId, req.userId!), eq(dailySessionsTable.date, today)))
    .limit(1);

  if (!session) {
    res.status(404).json({ success: false, error: { code: "NO_SESSION", message: "No session for today" } });
    return;
  }

  const updates: Record<string, unknown> = { updatedAt: new Date() };

  if (taskType === "goal") {
    const goals = (session.aiRefinedGoals as Goal[]) ?? [];
    updates["aiRefinedGoals"] = goals.map((g) =>
      g.id === taskId ? { ...g, completed, completedAt: completed ? new Date().toISOString() : undefined } : g
    );
  } else {
    const tasks = (session.customTasks as CustomTask[]) ?? [];
    updates["customTasks"] = tasks.map((t) =>
      t.id === taskId ? { ...t, completed } : t
    );
  }

  const [updated] = await db.update(dailySessionsTable).set(updates).where(eq(dailySessionsTable.id, session.id)).returning();
  res.json(formatSession(updated));
});

// GET /api/sessions/history
router.get("/history", requireAuth, async (req, res) => {
  const page = Math.max(1, parseInt(String(req.query["page"] ?? "1"), 10));
  const limit = Math.min(50, Math.max(1, parseInt(String(req.query["limit"] ?? "10"), 10)));
  const offset = (page - 1) * limit;

  const sessions = await db
    .select()
    .from(dailySessionsTable)
    .where(eq(dailySessionsTable.userId, req.userId!))
    .orderBy(desc(dailySessionsTable.date))
    .limit(limit)
    .offset(offset);

  const total = sessions.length; // simplified; real pagination would count
  const totalPages = Math.ceil(total / limit);

  res.json({
    sessions: sessions.map(formatSession),
    total,
    page,
    totalPages: Math.max(1, totalPages),
  });
});

export default router;
