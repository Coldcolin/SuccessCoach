import { pgTable, text, integer, timestamp, jsonb } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";
import { usersTable } from "./users";

export const dailySessionsTable = pgTable("daily_sessions", {
  id: text("id").primaryKey(),
  userId: text("user_id").notNull().references(() => usersTable.id, { onDelete: "cascade" }),
  date: text("date").notNull(), // YYYY-MM-DD
  successDefinition: text("success_definition").notNull().default(""),
  aiRefinedGoals: jsonb("ai_refined_goals").notNull().default([]),
  customTasks: jsonb("custom_tasks").notNull().default([]),
  status: text("status").notNull().default("pending"), // pending | in_progress | evaluated
  morningCompletedAt: timestamp("morning_completed_at"),
  eveningReflection: text("evening_reflection"),
  evaluationScore: integer("evaluation_score"),
  evaluationFeedback: text("evaluation_feedback"),
  evaluationEncouragement: text("evaluation_encouragement"),
  evaluationImprovements: jsonb("evaluation_improvements").default([]),
  conversationHistory: jsonb("conversation_history").notNull().default([]),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
});

export const insertDailySessionSchema = createInsertSchema(dailySessionsTable).omit({ createdAt: true, updatedAt: true });
export type InsertDailySession = z.infer<typeof insertDailySessionSchema>;
export type DailySession = typeof dailySessionsTable.$inferSelect;
