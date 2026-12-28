import type { Types } from "mongoose";

export interface UserRecord {
  _id: Types.ObjectId;
  username: string;
  email: string;
  // Absent from ordinary query results.
  passwordHash?: string;
  sessionVersion: number;
  isVerified: boolean;
  acceptsMessages: boolean;
  feedbackNotifications: boolean;
  createdAt: Date;
  updatedAt: Date;
}

export interface MessageRecord {
  _id: Types.ObjectId;
  recipient: Types.ObjectId;
  content: string;
  isRead: boolean;
  createdAt: Date;
}
