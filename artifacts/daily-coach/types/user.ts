export interface User {
  id: string;
  email: string;
  name?: string | null;
  streakCurrent: number;
  streakLongest: number;
  lastActive?: string | null;
  morningReminderTime: string;
  eveningReminderTime: string;
  notificationsEnabled: boolean;
  createdAt: string;
}
