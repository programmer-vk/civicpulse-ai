/**
 * CivicPulse AI Shared Type Definitions
 */

export enum UserRole {
  CITIZEN = "CITIZEN",
  FIELD_WORKER = "FIELD_WORKER",
  AUTHORITY_ADMIN = "AUTHORITY_ADMIN",
  SUPER_ADMIN = "SUPER_ADMIN"
}

export enum IssueCategory {
  POTHOLE = "POTHOLE",
  GARBAGE_OVERFLOW = "GARBAGE_OVERFLOW",
  WATER_LEAKAGE = "WATER_LEAKAGE",
  STREETLIGHT_OUT = "STREETLIGHT_OUT",
  OTHER = "OTHER"
}

export enum IssueStatus {
  OPEN = "OPEN",
  ASSIGNED = "ASSIGNED",
  IN_PROGRESS = "IN_PROGRESS",
  RESOLVED = "RESOLVED",
  VERIFIED = "VERIFIED",
  CLOSED = "CLOSED",
  REJECTED = "REJECTED",
  SPAM = "SPAM"
}

export enum PriorityLevel {
  LOW = "LOW",
  MEDIUM = "MEDIUM",
  HIGH = "HIGH",
  CRITICAL = "CRITICAL"
}

export interface GPSLocation {
  lat: number;
  lng: number;
  address: string;
}

export interface UserProfile {
  id: string;
  email: string;
  name: string;
  role: UserRole;
  xp: number;
  level: "Bronze" | "Silver" | "Gold" | "Platinum";
  badges: string[];
  pseudonym: string;
  isPseudonymous: boolean;
  registeredAt: string;
  rateLimitCountToday: number;
  lastReportedDate?: string;
  avatar?: string;
}

export interface Issue {
  id: string;
  tenantId: string;
  title: string;
  description: string;
  category: IssueCategory;
  status: IssueStatus;
  priority: PriorityLevel;
  priorityScore: number; // 0 - 100
  confidenceScore: number; // 0.0 - 1.0 (from Vision/NLP)
  location: GPSLocation;
  mediaUrl: string;
  voiceUrl?: string;
  voiceTranscript?: string;
  reporterId: string;
  reporterName: string;
  reporterPseudonym: string;
  isPseudonymous: boolean;
  assigneeId?: string;
  assigneeName?: string;
  reportsCount: number;
  votesCount: number;
  votesUsers: string[];
  followers: string[];
  linkedToIssueId?: string; // Duplicate detection linking
  createdAt: string;
  updatedAt: string;
  dueAt?: string;
  resolvedAt?: string;
  closedAt?: string;
  slaBreached: boolean;
  blurApplied?: boolean; // Responsible AI blur filter flag
  mediaType?: "image" | "video"; // Media type identifier
  communityRealVotes?: string[]; // Citizen user IDs who confirmed as a real active issue
  communityDuplicateVotes?: string[]; // Citizen user IDs who confirmed as duplicate
  communityFixedVotes?: string[]; // Citizen user IDs who voted as fixed/resolved
  communityMarkedFixed?: boolean; // Checked by system if community fixed votes weight >= 3
}

export interface IssueEvent {
  id: string;
  issueId: string;
  userId: string;
  userName: string;
  userRole: UserRole;
  type: "CREATED" | "STATUS_CHANGED" | "COMMENTED" | "UPVOTED" | "LINKED" | "VERIFIED" | "SPAM_MARKED";
  description: string;
  payload?: any; // Stores e.g. { fromStatus: "OPEN", toStatus: "ASSIGNED" } or { commentId: "..." }
  createdAt: string;
}

export interface Comment {
  id: string;
  issueId: string;
  userId: string;
  userName: string;
  userRole: UserRole;
  content: string;
  mediaUrl?: string;
  isPseudonymous: boolean;
  createdAt: string;
}

export interface Verification {
  id: string;
  issueId: string;
  userId: string;
  userName: string;
  isApproved: boolean; // Yes/No
  comment?: string;
  mediaUrl?: string;
  reputationWeightUsed: number; // Weight based on verifier's XP level
  createdAt: string;
}

export interface Ward {
  id: string;
  name: string;
  totalIssues: number;
  activeIssues: number;
  hotspotScore: number; // calculated density/trend score
  trend: "RISING" | "STABLE" | "FALLING";
  description?: string;
}

export interface AnalyticsSnapshot {
  totalIssues: number;
  activeIssues: number;
  resolvedIssues: number;
  avgResolutionTimeHours: number;
  slaComplianceRate: number; // e.g. 92.5
  reopenRate: number; // percentage
  byCategory: Record<IssueCategory, number>;
  byWard: Record<string, number>;
  hotspots: { wardId: string; wardName: string; score: number; text: string }[];
}
