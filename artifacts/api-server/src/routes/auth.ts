import { Router } from "express";
import bcrypt from "bcryptjs";
import { eq } from "drizzle-orm";
import { db } from "@workspace/db";
import { usersTable, refreshTokensTable } from "@workspace/db";
import { RegisterUserBody, LoginUserBody, RefreshTokenBody, LogoutUserBody } from "@workspace/api-zod";
import { signAccessToken, signRefreshToken, verifyRefreshToken } from "../lib/jwt.js";
import { requireAuth } from "../middlewares/auth.js";

const router = Router();

function generateId(): string {
  return Date.now().toString(36) + Math.random().toString(36).substring(2, 9);
}

router.post("/register", async (req, res) => {
  const parsed = RegisterUserBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ success: false, error: { code: "VALIDATION_ERROR", message: parsed.error.message } });
    return;
  }

  const { email, password, name } = parsed.data;
  const lowerEmail = email.toLowerCase();

  const existing = await db.select().from(usersTable).where(eq(usersTable.email, lowerEmail)).limit(1);
  if (existing.length > 0) {
    res.status(409).json({ success: false, error: { code: "EMAIL_IN_USE", message: "Email is already in use" } });
    return;
  }

  const passwordHash = await bcrypt.hash(password, 12);
  const userId = generateId();
  const [user] = await db.insert(usersTable).values({ id: userId, email: lowerEmail, name, passwordHash }).returning();

  const accessToken = signAccessToken({ userId: user.id, email: user.email });
  const refreshToken = signRefreshToken({ userId: user.id, email: user.email });
  const refreshExpires = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
  await db.insert(refreshTokensTable).values({ id: generateId(), userId: user.id, token: refreshToken, expiresAt: refreshExpires });

  res.status(201).json({
    success: true,
    accessToken,
    refreshToken,
    user: {
      id: user.id,
      email: user.email,
      name: user.name,
      streakCurrent: user.streakCurrent,
      streakLongest: user.streakLongest,
      lastActive: user.lastActive,
      morningReminderTime: user.morningReminderTime,
      eveningReminderTime: user.eveningReminderTime,
      notificationsEnabled: user.notificationsEnabled,
      createdAt: user.createdAt,
    },
  });
});

router.post("/login", async (req, res) => {
  const parsed = LoginUserBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ success: false, error: { code: "VALIDATION_ERROR", message: parsed.error.message } });
    return;
  }

  const { email, password } = parsed.data;
  const [user] = await db.select().from(usersTable).where(eq(usersTable.email, email.toLowerCase())).limit(1);

  if (!user || !(await bcrypt.compare(password, user.passwordHash))) {
    res.status(401).json({ success: false, error: { code: "INVALID_CREDENTIALS", message: "Invalid email or password" } });
    return;
  }

  const accessToken = signAccessToken({ userId: user.id, email: user.email });
  const refreshToken = signRefreshToken({ userId: user.id, email: user.email });
  const refreshExpires = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
  await db.insert(refreshTokensTable).values({ id: generateId(), userId: user.id, token: refreshToken, expiresAt: refreshExpires });

  res.json({
    success: true,
    accessToken,
    refreshToken,
    user: {
      id: user.id,
      email: user.email,
      name: user.name,
      streakCurrent: user.streakCurrent,
      streakLongest: user.streakLongest,
      lastActive: user.lastActive,
      morningReminderTime: user.morningReminderTime,
      eveningReminderTime: user.eveningReminderTime,
      notificationsEnabled: user.notificationsEnabled,
      createdAt: user.createdAt,
    },
  });
});

router.post("/refresh", async (req, res) => {
  const parsed = RefreshTokenBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ success: false, error: { code: "VALIDATION_ERROR", message: "refreshToken is required" } });
    return;
  }

  const { refreshToken } = parsed.data;
  let payload;
  try {
    payload = verifyRefreshToken(refreshToken);
  } catch {
    res.status(401).json({ success: false, error: { code: "INVALID_TOKEN", message: "Invalid or expired refresh token" } });
    return;
  }

  const [stored] = await db.select().from(refreshTokensTable).where(eq(refreshTokensTable.token, refreshToken)).limit(1);
  if (!stored || stored.expiresAt < new Date()) {
    res.status(401).json({ success: false, error: { code: "INVALID_TOKEN", message: "Refresh token not found or expired" } });
    return;
  }

  await db.delete(refreshTokensTable).where(eq(refreshTokensTable.token, refreshToken));

  const newAccess = signAccessToken({ userId: payload.userId, email: payload.email });
  const newRefresh = signRefreshToken({ userId: payload.userId, email: payload.email });
  const newExpires = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
  await db.insert(refreshTokensTable).values({ id: generateId(), userId: payload.userId, token: newRefresh, expiresAt: newExpires });

  const [user] = await db.select().from(usersTable).where(eq(usersTable.id, payload.userId)).limit(1);
  res.json({
    success: true,
    accessToken: newAccess,
    refreshToken: newRefresh,
    user: {
      id: user.id,
      email: user.email,
      name: user.name,
      streakCurrent: user.streakCurrent,
      streakLongest: user.streakLongest,
      lastActive: user.lastActive,
      morningReminderTime: user.morningReminderTime,
      eveningReminderTime: user.eveningReminderTime,
      notificationsEnabled: user.notificationsEnabled,
      createdAt: user.createdAt,
    },
  });
});

router.post("/logout", async (req, res) => {
  const parsed = LogoutUserBody.safeParse(req.body);
  if (!parsed.success) {
    res.json({ success: true });
    return;
  }
  await db.delete(refreshTokensTable).where(eq(refreshTokensTable.token, parsed.data.refreshToken));
  res.json({ success: true });
});

router.get("/me", requireAuth, async (req, res) => {
  const [user] = await db.select().from(usersTable).where(eq(usersTable.id, req.userId!)).limit(1);
  if (!user) {
    res.status(401).json({ success: false, error: { code: "USER_NOT_FOUND", message: "User not found" } });
    return;
  }
  res.json({
    id: user.id,
    email: user.email,
    name: user.name,
    streakCurrent: user.streakCurrent,
    streakLongest: user.streakLongest,
    lastActive: user.lastActive,
    morningReminderTime: user.morningReminderTime,
    eveningReminderTime: user.eveningReminderTime,
    notificationsEnabled: user.notificationsEnabled,
    createdAt: user.createdAt,
  });
});

router.patch("/settings", requireAuth, async (req, res) => {
  const { morningReminderTime, eveningReminderTime, notificationsEnabled, name } = req.body as {
    morningReminderTime?: string;
    eveningReminderTime?: string;
    notificationsEnabled?: boolean;
    name?: string;
  };

  const updates: Record<string, unknown> = {};
  if (morningReminderTime !== undefined) updates["morningReminderTime"] = morningReminderTime;
  if (eveningReminderTime !== undefined) updates["eveningReminderTime"] = eveningReminderTime;
  if (notificationsEnabled !== undefined) updates["notificationsEnabled"] = notificationsEnabled;
  if (name !== undefined) updates["name"] = name;

  const [user] = await db.update(usersTable).set(updates).where(eq(usersTable.id, req.userId!)).returning();

  res.json({
    id: user.id,
    email: user.email,
    name: user.name,
    streakCurrent: user.streakCurrent,
    streakLongest: user.streakLongest,
    lastActive: user.lastActive,
    morningReminderTime: user.morningReminderTime,
    eveningReminderTime: user.eveningReminderTime,
    notificationsEnabled: user.notificationsEnabled,
    createdAt: user.createdAt,
  });
});

export default router;
