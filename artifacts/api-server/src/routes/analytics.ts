import { Router } from "express";
import { eq, desc } from "drizzle-orm";
import { db } from "@workspace/db";
import { usersTable, dailySessionsTable } from "@workspace/db";
import { requireAuth } from "../middlewares/auth.js";

const router = Router();

interface Goal {
  completed: boolean;
}

interface CustomTask {
  completed: boolean;
}

// GET /api/analytics/summary
router.get("/summary", requireAuth, async (req, res) => {
  const [user] = await db.select().from(usersTable).where(eq(usersTable.id, req.userId!)).limit(1);

  const sessions = await db
    .select()
    .from(dailySessionsTable)
    .where(eq(dailySessionsTable.userId, req.userId!))
    .orderBy(desc(dailySessionsTable.date))
    .limit(30);

  const evaluatedSessions = sessions.filter((s) => s.status === "evaluated" && s.evaluationScore != null);

  const avgScore = evaluatedSessions.length > 0
    ? evaluatedSessions.reduce((sum, s) => sum + (s.evaluationScore ?? 0), 0) / evaluatedSessions.length
    : 0;

  const completionRates = sessions.map((s) => {
    const goals = (s.aiRefinedGoals as Goal[]) ?? [];
    const tasks = (s.customTasks as CustomTask[]) ?? [];
    const total = goals.length + tasks.length;
    if (total === 0) return 0;
    const done = goals.filter((g) => g.completed).length + tasks.filter((t) => t.completed).length;
    return done / total;
  });

  const avgCompletionRate = completionRates.length > 0
    ? completionRates.reduce((a, b) => a + b, 0) / completionRates.length
    : 0;

  res.json({
    streakCurrent: user?.streakCurrent ?? 0,
    streakLongest: user?.streakLongest ?? 0,
    avgScore: Math.round(avgScore * 10) / 10,
    completionRate: Math.round(avgCompletionRate * 1000) / 10,
    totalSessions: sessions.length,
  });
});

// GET /api/analytics/weekly
router.get("/weekly", requireAuth, async (req, res) => {
  const days: Array<{ date: string; score: number | null; completionRate: number | null; status: string | null }> = [];

  for (let i = 6; i >= 0; i--) {
    const d = new Date(Date.now() - i * 86400000);
    days.push({ date: d.toISOString().slice(0, 10), score: null, completionRate: null, status: null });
  }

  const sessions = await db
    .select()
    .from(dailySessionsTable)
    .where(eq(dailySessionsTable.userId, req.userId!))
    .orderBy(desc(dailySessionsTable.date))
    .limit(7);

  for (const session of sessions) {
    const dayEntry = days.find((d) => d.date === session.date);
    if (dayEntry) {
      dayEntry.score = session.evaluationScore ?? null;
      dayEntry.status = session.status;

      const goals = (session.aiRefinedGoals as Goal[]) ?? [];
      const tasks = (session.customTasks as CustomTask[]) ?? [];
      const total = goals.length + tasks.length;
      if (total > 0) {
        const done = goals.filter((g) => g.completed).length + tasks.filter((t) => t.completed).length;
        dayEntry.completionRate = Math.round((done / total) * 1000) / 10;
      }
    }
  }

  res.json({ days });
});

export default router;
