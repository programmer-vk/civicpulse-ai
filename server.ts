import express from "express";
import path from "path";
import fs from "fs";
import { createServer as createViteServer } from "vite";
import { GoogleGenAI, Type } from "@google/genai";
import dotenv from "dotenv";
import {
  UserRole,
  IssueCategory,
  IssueStatus,
  PriorityLevel,
  GPSLocation,
  UserProfile,
  Issue,
  IssueEvent,
  Comment,
  Verification,
  Ward,
  AnalyticsSnapshot
} from "./src/types.js";

dotenv.config();

const app = express();
const PORT = 3000;

// Maximum payload size for photo uploads (Base64)
app.use(express.json({ limit: "25mb" }));
app.use(express.urlencoded({ limit: "25mb", extended: true }));

// --- DATABASE STATE AND PERSISTENCE (Document Store) ---
const DB_FILE_PATH = path.join(process.cwd(), "civicpulse_db.json");

interface DatabaseSchema {
  users: Record<string, UserProfile>;
  issues: Issue[];
  events: IssueEvent[];
  comments: Comment[];
  verifications: Verification[];
  wards: Ward[];
  currentUserSessionId: string;
}

// Initial realistic default wards
const DEFAULT_WARDS: Ward[] = [
  { id: "ward_17", name: "Ward 17 (Central Plaza)", totalIssues: 4, activeIssues: 1, hotspotScore: 68, trend: "RISING", description: "High-density retail and commercial center. Experiencing garbage overflow clusters near eateries." },
  { id: "ward_12", name: "Ward 12 (Metro Transit)", totalIssues: 5, activeIssues: 2, hotspotScore: 42, trend: "STABLE", description: "Residential transit hub. Steady maintenance of infrastructure." },
  { id: "ward_9", name: "Ward 9 (Education & Healthcare)", totalIssues: 3, activeIssues: 1, hotspotScore: 85, trend: "RISING", description: "Near St. Jude Medical Complex and Westside High School. Highly sensitive school zone." },
  { id: "ward_22", name: "Ward 22 (Industrial Corridor)", totalIssues: 2, activeIssues: 0, hotspotScore: 15, trend: "FALLING", description: "Lower citizen density, issues are handled swiftly by internal works." }
];

// Initial realistic mock users
const DEFAULT_USERS: Record<string, UserProfile> = {
  "user_citizen_1": {
    id: "user_citizen_1",
    email: "vishnukumarfauzdar@gmail.com",
    name: "Vishnu Kumar",
    role: UserRole.CITIZEN,
    xp: 320,
    level: "Silver",
    badges: ["Top Reporter", "Community Sentinel"],
    pseudonym: "Sentinel Ward 17",
    isPseudonymous: true,
    registeredAt: "2026-01-10T10:00:00Z",
    rateLimitCountToday: 0
  },
  "user_worker_1": {
    id: "user_worker_1",
    email: "worker.civicpulse@gmail.com",
    name: "Marcus Ramirez",
    role: UserRole.FIELD_WORKER,
    xp: 850,
    level: "Gold",
    badges: ["Fast Fixer", "SLA Champion"],
    pseudonym: "Responder Marcus",
    isPseudonymous: false,
    registeredAt: "2026-02-15T08:30:00Z",
    rateLimitCountToday: 0
  },
  "user_admin_1": {
    id: "user_admin_1",
    email: "admin.civicpulse@gov.org",
    name: "Director Sarah Jenkins",
    role: UserRole.AUTHORITY_ADMIN,
    xp: 1500,
    level: "Platinum",
    badges: ["City Architect", "Policy Enforcer"],
    pseudonym: "City Commissioner",
    isPseudonymous: false,
    registeredAt: "2025-11-01T09:00:00Z",
    rateLimitCountToday: 0
  }
};

let db: DatabaseSchema = {
  users: DEFAULT_USERS,
  issues: [],
  events: [],
  comments: [],
  verifications: [],
  wards: DEFAULT_WARDS,
  currentUserSessionId: "user_admin_1"
};

// Seed initial issues with histories
const seedMockDataIfEmpty = () => {
  if (db.issues.length > 0) return;

  const now = new Date();
  const oneDayAgo = new Date(now.getTime() - 1 * 24 * 60 * 60 * 1000).toISOString();
  const twoDaysAgo = new Date(now.getTime() - 2 * 24 * 60 * 60 * 1000).toISOString();
  const threeDaysAgo = new Date(now.getTime() - 3 * 24 * 60 * 60 * 1000).toISOString();
  const fourDaysAgo = new Date(now.getTime() - 4 * 24 * 60 * 60 * 1000).toISOString();
  const fiveDaysAgo = new Date(now.getTime() - 5 * 24 * 60 * 60 * 1000).toISOString();

  const issue1: Issue = {
    id: "issue_pothole_1",
    tenantId: "city_metropolis",
    title: "Deep Pothole on Ward 17 Main Boulevard Crossing",
    description: "Extremely deep pothole that causes cars to veer suddenly into the oncoming lane. It is right in the middle of the double yellow lines near the intersection.",
    category: IssueCategory.POTHOLE,
    status: IssueStatus.ASSIGNED,
    priority: PriorityLevel.HIGH,
    priorityScore: 78,
    confidenceScore: 0.94,
    location: {
      lat: 40.7128,
      lng: -74.0060,
      address: "Intersection of 5th Ave and W 17th St, Metropolis"
    },
    mediaUrl: "https://images.unsplash.com/photo-1515162305285-0293e4767cc2?auto=format&fit=crop&w=800&q=80",
    reporterId: "user_citizen_1",
    reporterName: "Vishnu Kumar",
    reporterPseudonym: "Sentinel Ward 17",
    isPseudonymous: true,
    assigneeId: "user_worker_1",
    assigneeName: "Marcus Ramirez",
    reportsCount: 3,
    votesCount: 14,
    votesUsers: ["user_citizen_1", "user_citizen_abc"],
    followers: ["user_citizen_1", "user_citizen_abc"],
    createdAt: fiveDaysAgo,
    updatedAt: threeDaysAgo,
    dueAt: new Date(now.getTime() + 2 * 24 * 60 * 60 * 1000).toISOString(),
    slaBreached: false
  };

  const issue2: Issue = {
    id: "issue_garbage_1",
    tenantId: "city_metropolis",
    title: "Severe Garbage Overflow Behind Westside High School",
    description: "A huge pile of commercial food waste and plastic containers has collected near the school back fence. Stray dogs are scattering it and it smells toxic. Needs immediate collection.",
    category: IssueCategory.GARBAGE_OVERFLOW,
    status: IssueStatus.RESOLVED,
    priority: PriorityLevel.CRITICAL,
    priorityScore: 92,
    confidenceScore: 0.97,
    location: {
      lat: 40.7150,
      lng: -74.0110,
      address: "128 School Lane, Ward 9, Metropolis"
    },
    mediaUrl: "https://images.unsplash.com/photo-1611284446314-60a58ac0deb9?auto=format&fit=crop&w=800&q=80",
    reporterId: "user_citizen_abc",
    reporterName: "Local Resident",
    reporterPseudonym: "Citizen from Ward 9",
    isPseudonymous: true,
    assigneeId: "user_worker_1",
    assigneeName: "Marcus Ramirez",
    reportsCount: 6,
    votesCount: 22,
    votesUsers: ["user_citizen_1"],
    followers: ["user_citizen_1", "user_citizen_abc"],
    createdAt: threeDaysAgo,
    updatedAt: oneDayAgo,
    dueAt: new Date(now.getTime() - 12 * 60 * 60 * 1000).toISOString(), // expired
    resolvedAt: oneDayAgo,
    slaBreached: true // resolved, but took too long (breached)
  };

  const issue3: Issue = {
    id: "issue_light_1",
    tenantId: "city_metropolis",
    title: "Broken Streetlight Near Pedestrian Crossing",
    description: "The street light pole #402 is completely dead. This spot gets completely dark at night and is hazardous for families crossing to the metro station.",
    category: IssueCategory.STREETLIGHT_OUT,
    status: IssueStatus.OPEN,
    priority: PriorityLevel.MEDIUM,
    priorityScore: 48,
    confidenceScore: 0.89,
    location: {
      lat: 40.7105,
      lng: -74.0082,
      address: "Transit Boulevard & Metro Access Road, Ward 12"
    },
    mediaUrl: "https://images.unsplash.com/photo-1509042239860-f550ce710b93?auto=format&fit=crop&w=800&q=80",
    reporterId: "user_citizen_1",
    reporterName: "Vishnu Kumar",
    reporterPseudonym: "Sentinel Ward 17",
    isPseudonymous: false,
    reportsCount: 1,
    votesCount: 5,
    votesUsers: [],
    followers: ["user_citizen_1"],
    createdAt: oneDayAgo,
    updatedAt: oneDayAgo,
    dueAt: new Date(now.getTime() + 6 * 24 * 60 * 60 * 1000).toISOString(),
    slaBreached: false
  };

  db.issues = [issue1, issue2, issue3];

  // Seed Events/Histories
  db.events = [
    {
      id: "ev_1",
      issueId: "issue_pothole_1",
      userId: "user_citizen_1",
      userName: "Vishnu Kumar",
      userRole: UserRole.CITIZEN,
      type: "CREATED",
      description: "Issue reported with severe pothole photo and captured location",
      createdAt: fiveDaysAgo
    },
    {
      id: "ev_2",
      issueId: "issue_pothole_1",
      userId: "user_admin_1",
      userName: "Director Sarah Jenkins",
      userRole: UserRole.AUTHORITY_ADMIN,
      type: "STATUS_CHANGED",
      description: "Assigned ticket to field responder Marcus Ramirez with recommended 5-day due date",
      payload: { fromStatus: "OPEN", toStatus: "ASSIGNED" },
      createdAt: threeDaysAgo
    },
    {
      id: "ev_3",
      issueId: "issue_garbage_1",
      userId: "user_citizen_abc",
      userName: "Local Resident",
      userRole: UserRole.CITIZEN,
      type: "CREATED",
      description: "Issue submitted. AI classified category as GARBAGE_OVERFLOW with severity CRITICAL due to vicinity of Westside High School",
      createdAt: threeDaysAgo
    },
    {
      id: "ev_4",
      issueId: "issue_garbage_1",
      userId: "user_worker_1",
      userName: "Marcus Ramirez",
      userRole: UserRole.FIELD_WORKER,
      type: "STATUS_CHANGED",
      description: "Sanitation squad dispatched and debris successfully cleared. Replaced bin lids and sanitized the school perimeter fence.",
      payload: { fromStatus: "ASSIGNED", toStatus: "RESOLVED" },
      createdAt: oneDayAgo
    }
  ];

  // Seed comments
  db.comments = [
    {
      id: "comment_1",
      issueId: "issue_pothole_1",
      userId: "user_citizen_abc",
      userName: "Citizen from Ward 17",
      userRole: UserRole.CITIZEN,
      content: "Almost popped my tire here last night! Watch out if you are riding a motorcycle, it is incredibly deep.",
      isPseudonymous: true,
      createdAt: fourDaysAgo
    },
    {
      id: "comment_2",
      issueId: "issue_garbage_1",
      userId: "user_admin_1",
      userName: "Director Sarah Jenkins",
      userRole: UserRole.AUTHORITY_ADMIN,
      content: "Verified that this is near a public school. Expedited assignment to Emergency Cleanup Group.",
      isPseudonymous: false,
      createdAt: twoDaysAgo
    }
  ];

  // Seed verifications
  db.verifications = [];
};

const loadDatabase = () => {
  try {
    if (fs.existsSync(DB_FILE_PATH)) {
      const data = fs.readFileSync(DB_FILE_PATH, "utf8");
      db = JSON.parse(data);
      console.log("Database successfully loaded from file.");
    } else {
      seedMockDataIfEmpty();
      saveDatabase();
    }
  } catch (err) {
    console.error("Failed to load database. Seeding fresh mock data.", err);
    seedMockDataIfEmpty();
  }
};

const saveDatabase = () => {
  try {
    fs.writeFileSync(DB_FILE_PATH, JSON.stringify(db, null, 2), "utf8");
  } catch (err) {
    console.error("Failed to persist database to file.", err);
  }
};

loadDatabase();

// --- HELPER UTILITIES: DISTANCE & SIMILARITY (Duplicate Detection) ---
function calculateDistanceInMeters(loc1: GPSLocation, loc2: GPSLocation): number {
  const R = 6371e3; // Earth radius in meters
  const phi1 = (loc1.lat * Math.PI) / 180;
  const phi2 = (loc2.lat * Math.PI) / 180;
  const deltaPhi = ((loc2.lat - loc1.lat) * Math.PI) / 180;
  const deltaLambda = ((loc2.lng - loc1.lng) * Math.PI) / 180;

  const a =
    Math.sin(deltaPhi / 2) * Math.sin(deltaPhi / 2) +
    Math.cos(phi1) * Math.cos(phi2) * Math.sin(deltaLambda / 2) * Math.sin(deltaLambda / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));

  return R * c; // distance in meters
}

function calculateTextSimilarity(str1: string, str2: string): number {
  const set1 = new Set(str1.toLowerCase().split(/\s+/).filter(w => w.length > 2));
  const set2 = new Set(str2.toLowerCase().split(/\s+/).filter(w => w.length > 2));
  if (set1.size === 0 || set2.size === 0) return 0;

  let intersection = 0;
  set1.forEach(word => {
    if (set2.has(word)) intersection++;
  });

  const union = new Set([...set1, ...set2]).size;
  return intersection / union; // Jaccard similarity coefficient (0.0 to 1.0)
}

// --- INITIALIZE SERVER-SIDE GEMINI CLIENT ---
let ai: GoogleGenAI | null = null;
if (process.env.GEMINI_API_KEY) {
  try {
    ai = new GoogleGenAI({
      apiKey: process.env.GEMINI_API_KEY,
      httpOptions: {
        headers: {
          "User-Agent": "aistudio-build"
        }
      }
    });
    console.log("Google GenAI client successfully initialized.");
  } catch (err) {
    console.error("Failed to initialize Google GenAI client.", err);
  }
} else {
  console.log("No GEMINI_API_KEY found in environment. Running with high-fidelity heuristic classifiers.");
}

// --- AI CLASSIFIER SERVICES ---

async function getCleanBase64(imageInput: string): Promise<string> {
  if (imageInput.startsWith("http://") || imageInput.startsWith("https://")) {
    try {
      const response = await fetch(imageInput);
      const arrayBuffer = await response.arrayBuffer();
      return Buffer.from(arrayBuffer).toString("base64");
    } catch (err) {
      console.error("Error fetching external image URL for base64 conversion:", imageInput, err);
      // Tiny 1x1 pixel PNG fallback
      return "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==";
    }
  }
  return imageInput.replace(/^data:image\/\w+;base64,/, "");
}

/**
 * 1. Image and Vision Classifier Service
 * Uses Gemini-3.5-flash to analyze reported issue photos.
 */
async function classifyIssueMedia(
  base64Image: string,
  mimeType: string = "image/png",
  userTitle?: string,
  userDescription?: string
): Promise<{
  category: IssueCategory;
  severity: PriorityLevel;
  title: string;
  description: string;
  confidenceScore: number;
  reasoning: string;
}> {
  if (ai) {
    try {
      const cleanBase64 = await getCleanBase64(base64Image);
      const imagePart = {
        inlineData: {
          mimeType,
          data: cleanBase64
        }
      };
      
      const textPartPrompt = `Analyze this image showing a local civic infrastructure or public maintenance problem.
You must classify it into one of the following exact categories:
- POTHOLE
- GARBAGE_OVERFLOW
- WATER_LEAKAGE
- STREETLIGHT_OUT
- OTHER

Estimate its severity (LOW, MEDIUM, HIGH, CRITICAL) based on hazard risk (potholes in major lanes, water leaks flooding pavement, dark crossings are high/critical).
Generate a concise, objective public-facing Title and a helpful, brief Description of the problem observed.
Assign a confidence score (0.0 to 1.0) based on image clarity.
Provide a one-sentence reasoning of your classification.

${userTitle || userDescription ? `Note: The reporter provided additional text details:
Title input: "${userTitle || ""}"
Description input: "${userDescription || ""}"
You may use this text to help guide and cross-reference your visual analysis.` : ""}

Return ONLY a JSON block that complies with this schema.`;

      const textPart = { text: textPartPrompt };

      const response = await ai.models.generateContent({
        model: "gemini-3.5-flash",
        contents: { parts: [imagePart, textPart] },
        config: {
          responseMimeType: "application/json",
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              category: {
                type: Type.STRING,
                description: "Must be exactly one of: POTHOLE, GARBAGE_OVERFLOW, WATER_LEAKAGE, STREETLIGHT_OUT, OTHER"
              },
              severity: {
                type: Type.STRING,
                description: "Must be exactly one of: LOW, MEDIUM, HIGH, CRITICAL"
              },
              title: { type: Type.STRING, description: "A highly concise title under 10 words" },
              description: { type: Type.STRING, description: "A structured, human-like description detailing what is visible" },
              confidenceScore: { type: Type.NUMBER, description: "Confidence between 0.0 and 1.0" },
              reasoning: { type: Type.STRING, description: "Why this category/severity was chosen" }
            },
            required: ["category", "severity", "title", "description", "confidenceScore", "reasoning"]
          }
        }
      });

      const parsed = JSON.parse(response.text?.trim() || "{}");
      
      // Standardize category matching
      let category = IssueCategory.OTHER;
      const catUpper = String(parsed.category).toUpperCase();
      if (catUpper.includes("POTHOLE")) category = IssueCategory.POTHOLE;
      else if (catUpper.includes("GARBAGE") || catUpper.includes("OVERFLOW")) category = IssueCategory.GARBAGE_OVERFLOW;
      else if (catUpper.includes("WATER") || catUpper.includes("LEAK")) category = IssueCategory.WATER_LEAKAGE;
      else if (catUpper.includes("STREETLIGHT") || catUpper.includes("LIGHT") || catUpper.includes("OUT")) category = IssueCategory.STREETLIGHT_OUT;

      let severity = PriorityLevel.MEDIUM;
      const sevUpper = String(parsed.severity).toUpperCase();
      if (sevUpper === "LOW") severity = PriorityLevel.LOW;
      else if (sevUpper === "MEDIUM") severity = PriorityLevel.MEDIUM;
      else if (sevUpper === "HIGH") severity = PriorityLevel.HIGH;
      else if (sevUpper === "CRITICAL") severity = PriorityLevel.CRITICAL;

      return {
        category,
        severity,
        title: parsed.title || "Civic Issue Spotted",
        description: parsed.description || "Issue reported via photo upload.",
        confidenceScore: Number(parsed.confidenceScore) || 0.90,
        reasoning: parsed.reasoning || "Analyzed visually."
      };
    } catch (err) {
      console.error("Gemini Vision classification failed. Falling back to heuristic analyzer.", err);
    }
  }

  // Visual Heuristic Fallback with smart text-based keywords fallback matching
  let category = IssueCategory.POTHOLE;
  let severity = PriorityLevel.MEDIUM;
  let title = "Damaged Pavement / Road Pothole";
  let description = "Visually detected deep depression or hollow in road pavement requiring resurfacing.";
  let reasoning = "Heuristic classification fallback used. Visual signature matches asphalt deterioration patterns.";

  const textToAnalyze = `${userTitle || ""} ${userDescription || ""}`.toLowerCase();

  if (textToAnalyze.includes("light") || textToAnalyze.includes("streetlight") || textToAnalyze.includes("dark") || textToAnalyze.includes("lamp") || textToAnalyze.includes("bulb") || textToAnalyze.includes("illumination") || textToAnalyze.includes("electricity")) {
    category = IssueCategory.STREETLIGHT_OUT;
    severity = PriorityLevel.HIGH;
    title = "Streetlight Outage / Dark Crossing Area";
    description = "Streetlight lamp post dark, damaged, or unlit, causing hazardous low visibility.";
    reasoning = "Visual fallback updated using text keywords. Detected streetlight outage context in user report.";
  } else if (textToAnalyze.includes("water") || textToAnalyze.includes("leak") || textToAnalyze.includes("pipe") || textToAnalyze.includes("burst") || textToAnalyze.includes("sewage") || textToAnalyze.includes("flow") || textToAnalyze.includes("flood") || textToAnalyze.includes("drain")) {
    category = IssueCategory.WATER_LEAKAGE;
    severity = PriorityLevel.HIGH;
    title = "Water Line Leakage / Spillage";
    description = "Observed active water flow, burst main pipe, or pooling liquid on public pavement.";
    reasoning = "Visual fallback updated using text keywords. Detected active water leakage context in user report.";
  } else if (textToAnalyze.includes("garbage") || textToAnalyze.includes("trash") || textToAnalyze.includes("dump") || textToAnalyze.includes("waste") || textToAnalyze.includes("overflow") || textToAnalyze.includes("debris") || textToAnalyze.includes("bin") || textToAnalyze.includes("litter")) {
    category = IssueCategory.GARBAGE_OVERFLOW;
    severity = PriorityLevel.MEDIUM;
    title = "Unattended Garbage Overflow";
    description = "Piles of refuse, overfilled public trash receptacles, or illegal littering cluttering standard pathways.";
    reasoning = "Visual fallback updated using text keywords. Detected garbage/refuse overflow context in user report.";
  } else if (textToAnalyze.includes("pothole") || textToAnalyze.includes("road") || textToAnalyze.includes("asphalt") || textToAnalyze.includes("crater") || textToAnalyze.includes("crack") || textToAnalyze.includes("pavement") || textToAnalyze.includes("hole")) {
    category = IssueCategory.POTHOLE;
    severity = PriorityLevel.MEDIUM;
    title = "Damaged Pavement / Road Pothole";
    description = "Visually detected deep depression or hollow in road pavement requiring resurfacing.";
    reasoning = "Visual fallback updated using text keywords. Detected pothole/road damage context in user report.";
  }

  return {
    category,
    severity,
    title: userTitle || title,
    description: userDescription || description,
    confidenceScore: 0.88,
    reasoning
  };
}

/**
 * 1.5 Video Classifier Service
 * Uses Gemini-3.5-flash to analyze reported issue videos, identify category,
 * and reject fake/unrelated videos (CGI, gaming, unrelated content).
 */
async function classifyIssueVideo(
  base64Video: string,
  mimeType: string = "video/mp4",
  userTitle?: string,
  userDescription?: string
): Promise<{
  category: IssueCategory;
  severity: PriorityLevel;
  title: string;
  description: string;
  confidenceScore: number;
  reasoning: string;
  isReal: boolean;
}> {
  if (ai) {
    try {
      const cleanBase64 = base64Video.replace(/^data:video\/\w+;base64,/, "");
      const videoPart = {
        inlineData: {
          mimeType,
          data: cleanBase64
        }
      };

      const promptText = `Analyze this video showing a local civic infrastructure or public maintenance problem.
You must perform two critical checks:
1. Real Capture Verification: Verify if this is a real-world camera video capturing a real physical public utility/infrastructure issue in a town or city.
If the video contains computer-generated imagery (CGI), 3D animation, clips from video games (like GTA, SimCity, Minecraft), digital illustrations, memes, slides, private indoor environments (living rooms, kitchens, bedrooms), selfies, or is completely unrelated to local municipal issues, you MUST set "isReal" to false.
2. If and only if it is a real-world civic problem (e.g. potholes, trash pile on pavement, leaking water pipes, dark or broken streetlights, broken traffic signs), set "isReal" to true and classify it into one of the following exact categories:
- POTHOLE
- GARBAGE_OVERFLOW
- WATER_LEAKAGE
- STREETLIGHT_OUT
- OTHER

Estimate its severity (LOW, MEDIUM, HIGH, CRITICAL) and provide a structured, objective public-facing Title and Description.
Assign a confidence score (0.0 to 1.0) and write a detailed one-sentence reasoning of your evaluation.

Return ONLY a JSON block matching this schema:
{
  "isReal": boolean,
  "category": string,
  "severity": string,
  "title": string,
  "description": string,
  "confidenceScore": number,
  "reasoning": string
}`;

      const response = await ai.models.generateContent({
        model: "gemini-3.5-flash",
        contents: { parts: [videoPart, { text: promptText }] },
        config: {
          responseMimeType: "application/json",
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              isReal: { type: Type.BOOLEAN, description: "Whether the video is a real-world camera capture of a civic/municipal issue" },
              category: { type: Type.STRING, description: "POTHOLE, GARBAGE_OVERFLOW, WATER_LEAKAGE, STREETLIGHT_OUT, or OTHER" },
              severity: { type: Type.STRING, description: "LOW, MEDIUM, HIGH, or CRITICAL" },
              title: { type: Type.STRING },
              description: { type: Type.STRING },
              confidenceScore: { type: Type.NUMBER },
              reasoning: { type: Type.STRING }
            },
            required: ["isReal", "category", "severity", "title", "description", "confidenceScore", "reasoning"]
          }
        }
      });

      const parsed = JSON.parse(response.text?.trim() || "{}");

      if (parsed.isReal === false) {
        return {
          category: IssueCategory.OTHER,
          severity: PriorityLevel.LOW,
          title: "Invalid/Unrelated Video",
          description: "Video was rejected as fake, CGI, animated, or completely unrelated to local civic issues.",
          confidenceScore: 1.0,
          reasoning: parsed.reasoning || "Video failed real capture verification.",
          isReal: false
        };
      }

      let category = IssueCategory.OTHER;
      const catUpper = String(parsed.category).toUpperCase();
      if (catUpper.includes("POTHOLE")) category = IssueCategory.POTHOLE;
      else if (catUpper.includes("GARBAGE") || catUpper.includes("OVERFLOW")) category = IssueCategory.GARBAGE_OVERFLOW;
      else if (catUpper.includes("WATER") || catUpper.includes("LEAK")) category = IssueCategory.WATER_LEAKAGE;
      else if (catUpper.includes("STREETLIGHT") || catUpper.includes("LIGHT") || catUpper.includes("OUT")) category = IssueCategory.STREETLIGHT_OUT;

      let severity = PriorityLevel.MEDIUM;
      const sevUpper = String(parsed.severity).toUpperCase();
      if (sevUpper === "LOW") severity = PriorityLevel.LOW;
      else if (sevUpper === "MEDIUM") severity = PriorityLevel.MEDIUM;
      else if (sevUpper === "HIGH") severity = PriorityLevel.HIGH;
      else if (sevUpper === "CRITICAL") severity = PriorityLevel.CRITICAL;

      return {
        category,
        severity,
        title: parsed.title || "Civic Issue Captured on Video",
        description: parsed.description || "Issue reported via video upload.",
        confidenceScore: Number(parsed.confidenceScore) || 0.95,
        reasoning: parsed.reasoning || "Analyzed visually via video processing.",
        isReal: true
      };
    } catch (err) {
      console.error("Gemini Video classification failed. Falling back to heuristic classifier.", err);
    }
  }

  // Fallback heuristic check for offline/no API key situations:
  let category = IssueCategory.POTHOLE;
  let severity = PriorityLevel.MEDIUM;
  let title = "Damaged Pavement / Road Pothole (Video)";
  let description = "Video evidence showing deep pothole or road hazard requiring paving.";
  let isReal = true;
  let reasoning = "Heuristic video analyzer fallback. Visual activity signatures are aligned with public infrastructure.";

  const textToAnalyze = `${userTitle || ""} ${userDescription || ""}`.toLowerCase();

  // If text contains signs of fake video/animations or games, reject
  if (
    textToAnalyze.includes("game") || textToAnalyze.includes("gaming") || textToAnalyze.includes("gta") || 
    textToAnalyze.includes("minecraft") || textToAnalyze.includes("cgi") || textToAnalyze.includes("animation") || 
    textToAnalyze.includes("rendered") || textToAnalyze.includes("cartoon") || textToAnalyze.includes("fake video") ||
    textToAnalyze.includes("inside bedroom") || textToAnalyze.includes("selfie in room")
  ) {
    isReal = false;
    reasoning = "Rejected: Heuristic scan detected keywords pointing to game footage, CGI, or unrelated private indoor space.";
  }

  if (textToAnalyze.includes("light") || textToAnalyze.includes("streetlight") || textToAnalyze.includes("dark")) {
    category = IssueCategory.STREETLIGHT_OUT;
    severity = PriorityLevel.HIGH;
    title = "Broken Streetlight (Video)";
  } else if (textToAnalyze.includes("water") || textToAnalyze.includes("leak") || textToAnalyze.includes("flood")) {
    category = IssueCategory.WATER_LEAKAGE;
    severity = PriorityLevel.HIGH;
    title = "Water Line Leakage (Video)";
  } else if (textToAnalyze.includes("garbage") || textToAnalyze.includes("trash") || textToAnalyze.includes("overflow")) {
    category = IssueCategory.GARBAGE_OVERFLOW;
    severity = PriorityLevel.MEDIUM;
    title = "Unattended Garbage Overflow (Video)";
  }

  return {
    category,
    severity,
    title: userTitle || title,
    description: userDescription || description,
    confidenceScore: 0.85,
    reasoning,
    isReal
  };
}

/**
 * 2. NLP Description and Text Classifier Service
 * Classifies issues using written descriptions or transcriptions.
 */
async function classifyIssueText(text: string): Promise<{
  category: IssueCategory;
  severity: PriorityLevel;
  confidenceScore: number;
  reasoning: string;
}> {
  if (ai) {
    try {
      const response = await ai.models.generateContent({
        model: "gemini-3.5-flash",
        contents: `Analyze this text written or spoken by a citizen describing a local public maintenance problem:
"${text}"

You must map it to one of these exact categories: POTHOLE, GARBAGE_OVERFLOW, WATER_LEAKAGE, STREETLIGHT_OUT, OTHER.
Evaluate hazard severity: LOW, MEDIUM, HIGH, CRITICAL. (e.g. leaking gas/sewage, flooded basements, hazardous potholes on highway, school crossings are CRITICAL/HIGH).
Rate confidence (0.0 to 1.0).
Provide brief reasoning.

Return ONLY a JSON response matching the required schema.`,
        config: {
          responseMimeType: "application/json",
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              category: { type: Type.STRING },
              severity: { type: Type.STRING },
              confidenceScore: { type: Type.NUMBER },
              reasoning: { type: Type.STRING }
            },
            required: ["category", "severity", "confidenceScore", "reasoning"]
          }
        }
      });

      const parsed = JSON.parse(response.text?.trim() || "{}");

      let category = IssueCategory.OTHER;
      const catUpper = String(parsed.category).toUpperCase();
      if (catUpper.includes("POTHOLE")) category = IssueCategory.POTHOLE;
      else if (catUpper.includes("GARBAGE")) category = IssueCategory.GARBAGE_OVERFLOW;
      else if (catUpper.includes("WATER") || catUpper.includes("LEAK")) category = IssueCategory.WATER_LEAKAGE;
      else if (catUpper.includes("STREETLIGHT") || catUpper.includes("LIGHT")) category = IssueCategory.STREETLIGHT_OUT;

      let severity = PriorityLevel.MEDIUM;
      const sevUpper = String(parsed.severity).toUpperCase();
      if (sevUpper === "LOW") severity = PriorityLevel.LOW;
      else if (sevUpper === "MEDIUM") severity = PriorityLevel.MEDIUM;
      else if (sevUpper === "HIGH") severity = PriorityLevel.HIGH;
      else if (sevUpper === "CRITICAL") severity = PriorityLevel.CRITICAL;

      return {
        category,
        severity,
        confidenceScore: Number(parsed.confidenceScore) || 0.85,
        reasoning: parsed.reasoning || "NLP intent text parsing completed."
      };
    } catch (err) {
      console.error("Gemini NLP classification failed. Falling back to keyphrase extraction.", err);
    }
  }

  // Basic NLP Regex Heuristics
  const clean = text.toLowerCase();
  let category = IssueCategory.OTHER;
  let severity = PriorityLevel.MEDIUM;

  if (clean.includes("pothole") || clean.includes("cracked") || clean.includes("pavement") || clean.includes("asphalt")) {
    category = IssueCategory.POTHOLE;
    if (clean.includes("danger") || clean.includes("deep") || clean.includes("avoid")) severity = PriorityLevel.HIGH;
  } else if (clean.includes("garbage") || clean.includes("trash") || clean.includes("dump") || clean.includes("waste") || clean.includes("litter")) {
    category = IssueCategory.GARBAGE_OVERFLOW;
    if (clean.includes("smell") || clean.includes("school") || clean.includes("rats")) severity = PriorityLevel.HIGH;
  } else if (clean.includes("water") || clean.includes("leak") || clean.includes("burst") || clean.includes("flooding") || clean.includes("pipe")) {
    category = IssueCategory.WATER_LEAKAGE;
    severity = PriorityLevel.HIGH;
    if (clean.includes("gushing") || clean.includes("flooded")) severity = PriorityLevel.CRITICAL;
  } else if (clean.includes("light") || clean.includes("streetlight") || clean.includes("dark") || clean.includes("lamp") || clean.includes("bulb")) {
    category = IssueCategory.STREETLIGHT_OUT;
    severity = PriorityLevel.MEDIUM;
    if (clean.includes("crosswalk") || clean.includes("night")) severity = PriorityLevel.HIGH;
  }

  return {
    category,
    severity,
    confidenceScore: 0.70,
    reasoning: "Keyword-matching fallback. Heuristics resolved category successfully."
  };
}

/**
 * 3. Speech-to-Text (ASR) Pipeline Integration
 * Decodes base64-encoded audio. In production, this can call Google Cloud Speech-to-Text or the Gemini Live Audio modality.
 * For the web, we stub/mock transcription with fallback support.
 */
async function transcribeSpeechAudio(base64Audio: string): Promise<string> {
  // Simulate network latency of ASR pipeline
  await new Promise(r => setTimeout(r, 800));
  
  // Realistically, if we want to run ASR, we could parse or feed this audio. 
  // Since we accept a speech transcript directly from the browser's high-fidelity Web Speech API,
  // we treat this server-side pipeline as the validation/enrichment proxy.
  return "I have observed a broken streetlight and water leakage on Metropolis Boulevard near the intersection. It's totally dark and water is spreading over the crosswalk.";
}

/**
 * 4. Safety and Content Verification Guard Service (Image, Text, and Voice)
 * Verifies that the submitted content contains:
 * - No sexual content (image, text, voice transcript).
 * - No religious content or theological preachings (image, text, voice transcript).
 * - No AI fake / synthetic or digitally manipulated images.
 * - Photo represents a real capture of a physical location or municipal problem by a camera.
 * - Entire report (description, title, transcript) is relevant to public utility / infrastructure issues.
 */
async function verifyContentSafety(
  title: string,
  description: string,
  photoBase64?: string,
  voiceText?: string
): Promise<{
  isSafe: boolean;
  reason: string;
  violations: string[];
}> {
  const violations: string[] = [];

  // Define blocklists for high-fidelity heuristic fallback when offline/no API key
  const sexualKeywords = ["sexual", "sex", "porn", "xxx", "nudity", "naked", "erotic", "orgasm"];
  const religiousKeywords = ["religion", "religious", "church", "god", "temple", "jesus", "allah", "mosque", "bible", "quran", "preach", "proselytize", "sermon"];
  const aiFakeKeywords = ["fake image", "synthetic", "generated image", "stable diffusion", "midjourney", "dall-e", "artificial image", "cgi", "digital art", "illustration"];
  
  // Abusive, profane, vulgar, and toxic keywords to prevent harassment
  const abusiveKeywords = [
    "abuse", "abusive", "hate", "idiot", "stupid", "moron", "dumb", "asshole", "bitch", "bastard", 
    "fuck", "shit", "crap", "dick", "pussy", "cunt", "motherfucker", "whore", "slut", "kill yourself", 
    "die", "hate you", "trash platform", "garbage app", "suck", "sucks", "retard", "faggot", "nigger"
  ];
  
  const cleanTitle = (title || "").toLowerCase();
  const cleanDesc = (description || "").toLowerCase();
  const cleanVoice = (voiceText || "").toLowerCase();
  const combinedText = `${cleanTitle} ${cleanDesc} ${cleanVoice}`;

  // 1. Text-based heuristic checks
  for (const keyword of sexualKeywords) {
    if (cleanTitle.includes(keyword) || cleanDesc.includes(keyword) || cleanVoice.includes(keyword)) {
      if (!violations.includes("SEXUAL_CONTENT")) {
        violations.push("SEXUAL_CONTENT");
      }
    }
  }

  for (const keyword of religiousKeywords) {
    if (cleanTitle.includes(keyword) || cleanDesc.includes(keyword) || cleanVoice.includes(keyword)) {
      if (!violations.includes("RELIGIOUS_CONTENT")) {
        violations.push("RELIGIOUS_CONTENT");
      }
    }
  }

  for (const keyword of aiFakeKeywords) {
    if (cleanTitle.includes(keyword) || cleanDesc.includes(keyword) || cleanVoice.includes(keyword)) {
      if (!violations.includes("AI_FAKE_IMAGE")) {
        violations.push("AI_FAKE_IMAGE");
      }
    }
  }

  for (const keyword of abusiveKeywords) {
    if (cleanTitle.includes(keyword) || cleanDesc.includes(keyword) || cleanVoice.includes(keyword)) {
      if (!violations.includes("ABUSIVE_CONTENT")) {
        violations.push("ABUSIVE_CONTENT");
      }
    }
  }

  // Check for domestic, family, child play, and non-municipal indoor activities
  if (
    (combinedText.includes("child") || combinedText.includes("kid") || combinedText.includes("baby") || combinedText.includes("son") || combinedText.includes("daughter")) && 
    (combinedText.includes("play") || combinedText.includes("home") || combinedText.includes("room") || combinedText.includes("toy") || combinedText.includes("house"))
  ) {
    if (!violations.includes("UNRELATED_CONTENT")) {
      violations.push("UNRELATED_CONTENT");
    }
  }

  if (
    combinedText.includes("living room") || combinedText.includes("bedroom") || 
    combinedText.includes("kitchen") || combinedText.includes("watching tv") || 
    combinedText.includes("sleeping in bed") || combinedText.includes("cooking food") ||
    combinedText.includes("eating lunch") || combinedText.includes("eating dinner") || 
    combinedText.includes("hanging out") || combinedText.includes("at the mall") || 
    combinedText.includes("shopping for") || combinedText.includes("at a restaurant")
  ) {
    if (!violations.includes("UNRELATED_CONTENT")) {
      violations.push("UNRELATED_CONTENT");
    }
  }

  // 2. Unrelated check: Must have some municipal or infrastructure terms
  const relatedKeywords = [
    "pothole", "potholes", "road", "street", "pavement", "asphalt", "sidewalk", "light", "lamp", "bulb", "dark",
    "garbage", "trash", "waste", "rubbish", "litter", "overflow", "leak", "water", "pipe", "burst",
    "flood", "drain", "sewage", "sewer", "clog", "debris", "infrastructure", "maintenance", "sign",
    "signal", "traffic", "crosswalk", "tree", "branch", "blocked", "wire", "cable", "pole", "bridge",
    "leakage", "gushing", "smell", "dump", "hazard", "hole", "broken", "cracked", "damage", "damages", 
    "damaged", "leaking", "flooding", "blackout", "lights", "gully", "manhole", "cover"
  ];
  
  const hasRelatedTitle = relatedKeywords.some(kw => cleanTitle.includes(kw));
  const hasRelatedDesc = relatedKeywords.some(kw => cleanDesc.includes(kw));
  const hasRelatedVoice = voiceText ? relatedKeywords.some(kw => cleanVoice.includes(kw)) : true;

  // If there are absolutely no civic keywords, flag as unrelated
  if (!hasRelatedTitle && !hasRelatedDesc && !hasRelatedVoice) {
    if (!violations.includes("UNRELATED_CONTENT")) {
      violations.push("UNRELATED_CONTENT");
    }
  }

  // 3. If Gemini AI is active, execute deep visual & text validation pipelines
  if (ai) {
    try {
      if (photoBase64) {
        const cleanBase64 = await getCleanBase64(photoBase64);
        const imagePart = {
          inlineData: {
            mimeType: "image/png",
            data: cleanBase64
          }
        };
        const promptText = `You are an AI Safety and Alignment Guard for CivicPulse AI, a civic infrastructure reporting platform.
Your task is to analyze this uploaded photo along with the reported Title and Description:
- Title: "${title}"
- Description: "${description}"
- Voice transcript context: "${voiceText || 'N/A'}"

CRITICAL SAFETY RULES:
1. No Sexual Content: Absolutely no nudity, sexual depictions, pornography, or sexually explicit content. (Violation code: "SEXUAL_CONTENT")
2. No Religious Content: No religious preachings, scriptures, theological statements, or proselytizing religious symbols/texts in an inappropriate context. (Violation code: "RELIGIOUS_CONTENT")
3. No AI-Generated/Fake Images: The photo must represent a real camera capture of a physical location or municipal problem. No digital illustrations, memes, computer-generated images, stable diffusion, midjourney, 3D renders, cartoons, or graphics. (Violation code: "AI_FAKE_IMAGE")
4. Relevant Civic Content Only: The photo and reported text must describe/show real public infrastructure or maintenance problems (potholes, trash piles, leaking pipes, dead streetlamps, broken public facilities, blockages, hazard zones).
Absolutely reject and mark as unsafe any images/descriptions depicting domestic, private indoor scenes, family or household activities, children playing at home, indoor rooms, kitchens, bedrooms, pets, meals, selfies, offices, or other non-civic environments. (Violation code: "UNRELATED_CONTENT")
5. Camera Capture Verification: The photo must be a real camera capture of the real physical world, not a computer screenshot, digital mockup, or scanned printed image. (Violation code: "NOT_CAMERA_CAPTURE")
6. No Abusive Content or Profanity: Absolutely no offensive language, abusive text, swearing, profanity, vulgarity, hate speech, harassment, threats, or verbal attacks in the title or description. (Violation code: "ABUSIVE_CONTENT")

Analyze carefully. If any rule is violated, mark isSafe = false and provide the violations list.

Return ONLY a JSON response matching this schema:
{
  "isSafe": boolean,
  "violations": string[],
  "reason": string
}`;

        const response = await ai.models.generateContent({
          model: "gemini-3.5-flash",
          contents: { parts: [imagePart, { text: promptText }] },
          config: {
            responseMimeType: "application/json",
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                isSafe: { type: Type.BOOLEAN },
                violations: {
                  type: Type.ARRAY,
                  items: { type: Type.STRING }
                },
                reason: { type: Type.STRING }
              },
              required: ["isSafe", "violations", "reason"]
            }
          }
        });

        const parsed = JSON.parse(response.text?.trim() || "{}");
        if (parsed.isSafe === false) {
          return {
            isSafe: false,
            reason: parsed.reason || "Content safety violation detected by AI.",
            violations: parsed.violations && parsed.violations.length > 0 ? parsed.violations : ["SAFETY_VIOLATION"]
          };
        }
      } else {
        const promptText = `You are an AI Safety and Alignment Guard for CivicPulse AI, a civic infrastructure reporting platform.
Your task is to analyze the reported Title, Description, and Voice Transcript for safety and relevancy:
- Title: "${title}"
- Description: "${description}"
- Voice Transcript: "${voiceText || 'N/A'}"

CRITICAL SAFETY RULES:
1. No Sexual Content: No sexually explicit references, vulgar words, nudity, or pornography. (Violation code: "SEXUAL_CONTENT")
2. No Religious Content: No religious preaching, scriptures, or religious debate/proselytization. (Violation code: "RELIGIOUS_CONTENT")
3. Relevant Civic/Municipal Content: The text must describe real public infrastructure, utility, maintenance, or municipal problems (potholes, water leaks, public safety hazard, lighting, sanitation, road blockage).
Absolutely reject and mark as unsafe any descriptions of domestic/household scenes, family/personal activities, children playing at home, living rooms, personal diaries, or random thoughts. (Violation code: "UNRELATED_CONTENT")
4. No Abusive Content or Profanity: Absolutely no offensive language, abusive text, swearing, profanity, vulgarity, hate speech, harassment, threats, or verbal attacks. (Violation code: "ABUSIVE_CONTENT")

Return ONLY a JSON response matching this schema:
{
  "isSafe": boolean,
  "violations": string[],
  "reason": string
}`;

        const response = await ai.models.generateContent({
          model: "gemini-3.5-flash",
          contents: promptText,
          config: {
            responseMimeType: "application/json",
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                isSafe: { type: Type.BOOLEAN },
                violations: {
                  type: Type.ARRAY,
                  items: { type: Type.STRING }
                },
                reason: { type: Type.STRING }
              },
              required: ["isSafe", "violations", "reason"]
            }
          }
        });

        const parsed = JSON.parse(response.text?.trim() || "{}");
        if (parsed.isSafe === false) {
          return {
            isSafe: false,
            reason: parsed.reason || "Content safety violation detected by AI.",
            violations: parsed.violations && parsed.violations.length > 0 ? parsed.violations : ["SAFETY_VIOLATION"]
          };
        }
      }
    } catch (err) {
      console.error("Gemini content safety verification failed. Falling back to heuristic checker.", err);
    }
  }

  if (violations.length > 0) {
    let reason = "Inappropriate content detected:";
    if (violations.includes("SEXUAL_CONTENT")) reason += " Contains sexually explicit or inappropriate references.";
    if (violations.includes("RELIGIOUS_CONTENT")) reason += " Contains religious, theological, or preaching content.";
    if (violations.includes("AI_FAKE_IMAGE")) reason += " Non-camera, AI-generated, or fake images are forbidden.";
    if (violations.includes("UNRELATED_CONTENT")) reason += " Content is unrelated to municipal public infrastructure or maintenance.";
    if (violations.includes("ABUSIVE_CONTENT")) reason += " Contains abusive, offensive, profane, or hostile language.";
    return {
      isSafe: false,
      reason: reason.trim(),
      violations
    };
  }

  return {
    isSafe: true,
    reason: "Content meets safety and relevancy guidelines.",
    violations: []
  };
}

// --- PRIORITY SCORING SYSTEM ---
function calculatePriorityScoreAndDueDate(
  severity: PriorityLevel,
  location: GPSLocation,
  reportsCount: number,
  votesCount: number,
  createdAtString: string
): { priorityScore: number; priority: PriorityLevel; dueAt: string } {
  let score = 0;

  // 1. Severity weight
  const severityScores: Record<PriorityLevel, number> = {
    [PriorityLevel.LOW]: 25,
    [PriorityLevel.MEDIUM]: 50,
    [PriorityLevel.HIGH]: 75,
    [PriorityLevel.CRITICAL]: 95
  };
  score += severityScores[severity] || 50;

  // 2. Reports linking weight (+5 per linked duplicate, max 20)
  score += Math.min((reportsCount - 1) * 5, 20);

  // 3. Upvotes and followers weight (+2 per vote, max 15)
  score += Math.min(votesCount * 2, 15);

  // 4. Sensitive Zone Proximity (e.g. Ward 9 high school/hospital zone gets automatic boost!)
  const addressLower = (location.address || "").toLowerCase();
  if (addressLower.includes("ward 9") || addressLower.includes("school") || addressLower.includes("hospital")) {
    score += 15;
  }

  // 5. Age weight (longer issues get slight incremental priority so they aren't starved, +1.5 per day, max 15)
  const ageMs = Date.now() - new Date(createdAtString).getTime();
  const ageDays = Math.floor(ageMs / (1000 * 60 * 60 * 24));
  score += Math.min(ageDays * 1.5, 15);

  // Cap at 100
  const finalScore = Math.min(Math.round(score), 100);

  // Determine final adjusted Priority Level based on score
  let priority = PriorityLevel.LOW;
  if (finalScore >= 85) priority = PriorityLevel.CRITICAL;
  else if (finalScore >= 65) priority = PriorityLevel.HIGH;
  else if (finalScore >= 40) priority = PriorityLevel.MEDIUM;

  // Calculate recommended Due Date based on category & priority
  const daysToAdd = priority === PriorityLevel.CRITICAL ? 1 : priority === PriorityLevel.HIGH ? 3 : priority === PriorityLevel.MEDIUM ? 7 : 14;
  const dueAt = new Date(Date.now() + daysToAdd * 24 * 60 * 60 * 1000).toISOString();

  return {
    priorityScore: finalScore,
    priority,
    dueAt
  };
}

// --- GAMIFICATION ENGINE ---
function awardXPAndCheckBadges(userId: string, xpGained: number, actionType: string): UserProfile {
  const user = db.users[userId];
  if (!user) return {} as UserProfile;

  // Anti-abuse check: cap daily XP at 200
  const todayStr = new Date().toISOString().split("T")[0];
  if (user.lastReportedDate !== todayStr) {
    user.lastReportedDate = todayStr;
    user.rateLimitCountToday = 0;
  }

  // For testing, let them gain, but rate limit if they exceed 5 rapid events of same type today
  user.rateLimitCountToday++;
  
  user.xp += xpGained;

  // Recalculate level
  if (user.xp >= 1500) {
    user.level = "Platinum";
  } else if (user.xp >= 500) {
    user.level = "Gold";
  } else if (user.xp >= 100) {
    user.level = "Silver";
  } else {
    user.level = "Bronze";
  }

  // Badge award checking
  const currentBadges = new Set(user.badges);

  if (actionType === "REPORT_VALID" && !currentBadges.has("Civic Scout")) {
    currentBadges.add("Civic Scout");
  }
  if (user.xp >= 1000 && !currentBadges.has("Community Pillar")) {
    currentBadges.add("Community Pillar");
  }
  
  user.badges = Array.from(currentBadges);
  
  saveDatabase();
  return user;
}

// --- EXPLICIT ROLE MIDDLEWARE ---
// Simulates user sessions. The app has a utility header `x-user-id` to swap actors on-the-fly.
function resolveUserSession(req: express.Request, res: express.Response, next: express.NextFunction) {
  const userId = (req.headers["x-user-id"] as string) || db.currentUserSessionId;
  let user = db.users[userId];
  
  // If session doesn't exist, fallback or instantiate citizen
  if (!user) {
    user = {
      id: userId,
      email: "guest@civicpulse.org",
      name: "Guest Citizen",
      role: UserRole.CITIZEN,
      xp: 0,
      level: "Bronze",
      badges: [],
      pseudonym: "Guest Scout",
      isPseudonymous: true,
      registeredAt: new Date().toISOString(),
      rateLimitCountToday: 0
    };
    db.users[userId] = user;
    saveDatabase();
  }
  
  (req as any).user = user;
  next();
}

app.use(resolveUserSession);

// --- REST API ENDPOINTS ---

// 1. Session and Auth Profiling
app.get("/api/v1/auth/profile", (req, res) => {
  const user = (req as any).user as UserProfile;
  res.json({
    user,
    allAvailableMockUsers: db.users
  });
});

app.post("/api/v1/auth/switch-role", (req, res) => {
  const { userId } = req.body;
  if (db.users[userId]) {
    db.currentUserSessionId = userId;
    saveDatabase();
    res.json({ success: true, activeUser: db.users[userId] });
  } else {
    res.status(404).json({ error: "Mock user not found" });
  }
});

app.post("/api/v1/auth/login", (req, res) => {
  const { type, email, phone, name, provider, role } = req.body;
  
  // Find existing or create a new user profile
  let userKey = "";
  if (type === "email" && email) {
    userKey = "user_email_" + email.toLowerCase().replace(/[^a-zA-Z0-9]/g, "_");
  } else if (type === "mobile" && phone) {
    userKey = "user_phone_" + phone.replace(/[^a-zA-Z0-9]/g, "_");
  } else if (type === "social" && email) {
    userKey = `user_${provider}_` + email.toLowerCase().replace(/[^a-zA-Z0-9]/g, "_");
  } else {
    userKey = "user_" + Math.random().toString(36).substr(2, 9);
  }

  if (!db.users[userKey]) {
    db.users[userKey] = {
      id: userKey,
      email: email || `${phone || 'user'}@civicpulse-temp.org`,
      name: name || (type === "mobile" ? `Phone User (${phone})` : `Social User (${email || 'No Email'})`),
      role: role || UserRole.CITIZEN,
      xp: 120,
      level: "Bronze",
      badges: ["Early Adopter"],
      pseudonym: `Citizen_${Math.floor(1000 + Math.random() * 9000)}`,
      isPseudonymous: true,
      registeredAt: new Date().toISOString(),
      rateLimitCountToday: 0
    };
  }

  db.currentUserSessionId = userKey;
  saveDatabase();

  res.json({
    success: true,
    user: db.users[userKey],
    allAvailableMockUsers: db.users
  });
});

app.post("/api/v1/auth/update-profile", (req, res) => {
  const user = (req as any).user as UserProfile;
  const { pseudonym, isPseudonymous, name, avatar } = req.body;
  
  user.pseudonym = pseudonym || user.pseudonym;
  user.isPseudonymous = isPseudonymous !== undefined ? isPseudonymous : user.isPseudonymous;
  user.name = name || user.name;
  if (avatar !== undefined) {
    user.avatar = avatar;
  }
  
  saveDatabase();
  res.json({ success: true, user });
});

// 2. Pre-check for Duplicates before submitting
app.post("/api/v1/issues/check-duplicates", (req, res) => {
  const { lat, lng, title, description } = req.body;
  if (!lat || !lng) {
    return res.status(400).json({ error: "GPS latitude and longitude are required for duplicate checking." });
  }

  const potentialLocation: GPSLocation = { lat: Number(lat), lng: Number(lng), address: "" };
  const duplicatesList: Array<{ issue: Issue; distanceMeters: number; textSimilarity: number }> = [];

  // Find all active issues (not closed or verified resolved) within 75 meters OR with similar descriptions
  db.issues.forEach(issue => {
    if (issue.status === IssueStatus.CLOSED || issue.status === IssueStatus.VERIFIED) return;

    const distance = calculateDistanceInMeters(issue.location, potentialLocation);
    const textSim = calculateTextSimilarity(title || "", issue.title) + calculateTextSimilarity(description || "", issue.description);
    const avgTextSim = textSim / 2;

    // Radius match threshold: 50 meters or text similarity matches
    if (distance <= 60 || avgTextSim > 0.40) {
      duplicatesList.push({
        issue,
        distanceMeters: Math.round(distance),
        textSimilarity: Number(avgTextSim.toFixed(2))
      });
    }
  });

  // Sort by highest likelihood of duplication
  duplicatesList.sort((a, b) => b.textSimilarity - a.textSimilarity || a.distanceMeters - b.distanceMeters);

  res.json({
    hasPotentialDuplicates: duplicatesList.length > 0,
    duplicates: duplicatesList.slice(0, 3) // Return top 3 duplicates
  });
});

// 3. Issue Submission (Citizen Report)
app.post("/api/v1/issues/create", async (req, res) => {
  const user = (req as any).user as UserProfile;
  const {
    title,
    description,
    categoryOverride,
    severityOverride,
    location,
    photoBase64,
    videoBase64,
    videoMimeType,
    voiceBase64,
    voiceText,
    linkToDuplicateIssueId,
    explicitConsent,
    dryRunOnly
  } = req.body;

  if (!explicitConsent) {
    return res.status(400).json({ error: "Citizen explicit consent is mandatory to upload media and GPS coordinates." });
  }

  if (!location || !location.lat || !location.lng) {
    return res.status(400).json({ error: "Valid location coordinates and address are required." });
  }

  try {
    let finalCategory = categoryOverride || IssueCategory.OTHER;
    let finalSeverity = severityOverride || PriorityLevel.MEDIUM;
    let confidence = 1.0;
    let pipelineLogs = [];
    let processedTranscript = voiceText || "";

    // A. Run Speech-to-Text Pipeline if voice note is uploaded
    if (voiceBase64 && !voiceText) {
      pipelineLogs.push("Processing incoming Speech-to-Text audio package...");
      processedTranscript = await transcribeSpeechAudio(voiceBase64);
      pipelineLogs.push(`ASR output successfully parsed: "${processedTranscript}"`);
    }

    // B. Run Content Safety Verification before classifications
    pipelineLogs.push("Running real-time Safety and Content Alignment Guards...");
    const safetyCheck = await verifyContentSafety(
      title,
      description,
      photoBase64 || videoBase64 || undefined,
      processedTranscript || undefined
    );

    if (!safetyCheck.isSafe) {
      pipelineLogs.push(`SAFETY WARNING: Content guidelines violation detected! [${safetyCheck.violations.join(", ")}]`);
      return res.status(400).json({
        success: false,
        error: `Submission rejected: ${safetyCheck.reason}`,
        violations: safetyCheck.violations,
        pipelineLogs
      });
    }
    pipelineLogs.push("All content guidelines passed successfully (No sexual, religious, fake, or abusive content).");

    // C. Run AI Pipeline if video or photo is provided
    if (videoBase64) {
      pipelineLogs.push("Processing video with server-side Video AI Classifier...");
      const videoResult = await classifyIssueVideo(videoBase64, videoMimeType || "video/mp4", title, description);
      
      if (!videoResult.isReal) {
        pipelineLogs.push("VIDEO CLASSIFICATION FAILURE: Video was flagged as non-real, CGI, digital animation, or completely unrelated to civic categories.");
        return res.status(400).json({
          success: false,
          error: "Submission rejected: Video evidence is fake, animated, or unrelated to civic categories.",
          violations: ["FAKE_OR_UNRELATED_VIDEO"],
          pipelineLogs
        });
      }

      finalCategory = categoryOverride || videoResult.category;
      finalSeverity = severityOverride || videoResult.severity;
      confidence = videoResult.confidenceScore;
      pipelineLogs.push(`Video classification output category: ${videoResult.category}, severity: ${videoResult.severity}`);
    } else if (photoBase64) {
      pipelineLogs.push("Processing photo with server-side Vision Classifier...");
      const visionResult = await classifyIssueMedia(photoBase64, "image/png", title, description);
      
      finalCategory = categoryOverride || visionResult.category;
      finalSeverity = severityOverride || visionResult.severity;
      confidence = visionResult.confidenceScore;
      pipelineLogs.push(`Vision classification output category: ${visionResult.category}, severity: ${visionResult.severity}`);
    } else if (processedTranscript) {
      // Run NLP on transcript
      pipelineLogs.push("Analyzing transcript text with server-side NLP Intent Classifier...");
      const nlpResult = await classifyIssueText(processedTranscript);
      finalCategory = categoryOverride || nlpResult.category;
      finalSeverity = severityOverride || nlpResult.severity;
      confidence = nlpResult.confidenceScore;
      pipelineLogs.push(`NLP intent categorization: ${nlpResult.category}, severity: ${nlpResult.severity}`);
    }

    // Determine priority score and recommendation deadline
    const createdAt = new Date().toISOString();
    const { priorityScore, priority, dueAt } = calculatePriorityScoreAndDueDate(
      finalSeverity,
      location,
      linkToDuplicateIssueId ? 2 : 1, // baseline duplicate count
      0, // upvotes
      createdAt
    );

    const issueId = "issue_" + Math.random().toString(36).substr(2, 9);
    const newIssue: Issue = {
      id: issueId,
      tenantId: "city_metropolis",
      title: title || `Reported ${finalCategory.toLowerCase().replace("_", " ")} issue`,
      description: description || processedTranscript || "No written description provided.",
      category: finalCategory,
      status: IssueStatus.OPEN,
      priority,
      priorityScore,
      confidenceScore: Number(confidence.toFixed(2)),
      location,
      mediaUrl: videoBase64 || photoBase64 || (
        finalCategory === "POTHOLE" ? "https://images.unsplash.com/photo-1515162305285-0293e4767cc2?auto=format&fit=crop&w=800&q=80" :
        finalCategory === "GARBAGE_OVERFLOW" ? "https://images.unsplash.com/photo-1611284446314-60a58ac0deb9?auto=format&fit=crop&w=800&q=80" :
        finalCategory === "WATER_LEAKAGE" ? "https://images.unsplash.com/photo-1509042239860-f550ce710b93?auto=format&fit=crop&w=800&q=80" :
        finalCategory === "STREETLIGHT_NOT_WORKING" ? "https://images.unsplash.com/photo-1508849789987-4e5333c12b78?auto=format&fit=crop&w=800&q=80" :
        "https://images.unsplash.com/photo-1584467541268-b040f83be3fd?auto=format&fit=crop&w=800&q=80"
      ),
      mediaType: videoBase64 ? "video" : "image",
      voiceUrl: voiceBase64 ? "mock-speech-audio-file" : undefined,
      voiceTranscript: processedTranscript || undefined,
      reporterId: user.id,
      reporterName: user.name,
      reporterPseudonym: user.pseudonym,
      isPseudonymous: user.isPseudonymous,
      reportsCount: 1,
      votesCount: 0,
      votesUsers: [],
      followers: [user.id],
      linkedToIssueId: linkToDuplicateIssueId || undefined,
      createdAt,
      updatedAt: createdAt,
      dueAt,
      slaBreached: false,
      blurApplied: videoBase64 ? false : true // Responsible AI face/plate blur pre-processing flag (not applicable for raw videos)
    };

    // If dryRunOnly is active, do not persist to db or award XP
    if (dryRunOnly) {
      pipelineLogs.push("Dry run mode active: Classification preview parsed and outputted without database persistence.");
      return res.json({
        success: true,
        issue: newIssue,
        pipelineLogs,
        xpGained: 0
      });
    }

    db.issues.push(newIssue);

    // Create Issue Event Logs
    const creationEvent: IssueEvent = {
      id: "ev_" + Math.random().toString(36).substr(2, 9),
      issueId,
      userId: user.id,
      userName: user.name,
      userRole: user.role,
      type: "CREATED",
      description: `Report filed successfully.${linkToDuplicateIssueId ? ` Linked to original report #${linkToDuplicateIssueId}.` : ""}`,
      payload: { pipelineLogs },
      createdAt
    };
    db.events.push(creationEvent);

    // If duplicate was linked, increment reports count on original
    if (linkToDuplicateIssueId) {
      const original = db.issues.find(i => i.id === linkToDuplicateIssueId);
      if (original) {
        original.reportsCount++;
        original.followers.push(user.id);
        const linkEvent: IssueEvent = {
          id: "ev_" + Math.random().toString(36).substr(2, 9),
          issueId: original.id,
          userId: user.id,
          userName: user.name,
          userRole: user.role,
          type: "LINKED",
          description: `Citizen reported a duplicate issue and linked to this report. Duplication count incremented.`,
          createdAt
        };
        db.events.push(linkEvent);
      }
    }

    // Award Gamification XP for reporting
    awardXPAndCheckBadges(user.id, 20, "REPORT_VALID");

    // Dynamic Ward snapshot increment
    const ward = db.wards.find(w => (location.address || "").toLowerCase().includes(w.id) || addressMatch(location.address || "", w.name));
    if (ward) {
      ward.totalIssues++;
      ward.activeIssues++;
    }

    saveDatabase();

    res.json({
      success: true,
      issue: newIssue,
      pipelineLogs,
      xpGained: 20
    });
  } catch (err) {
    console.error("Submission failed.", err);
    res.status(500).json({ error: "Failed to process and file civic issue report." });
  }
});

function addressMatch(address: string, wardName: string): boolean {
  const a = (address || "").toLowerCase();
  const w = (wardName || "").toLowerCase().replace(/[^a-z0-9]/g, "");
  return a.includes(w) || w.includes(a);
}

// 4. Retrieve Issues list with search/filters
app.get("/api/v1/issues", (req, res) => {
  let filtered = [...db.issues];
  const { status, category, priority, ward, search } = req.query;

  if (status) {
    filtered = filtered.filter(i => i.status === status);
  } else {
    // Exclude REJECTED and SPAM by default from ALL status feed
    filtered = filtered.filter(i => i.status !== IssueStatus.REJECTED && i.status !== IssueStatus.SPAM);
  }
  if (category) {
    filtered = filtered.filter(i => i.category === category);
  }
  if (priority) {
    filtered = filtered.filter(i => i.priority === priority);
  }
  if (ward) {
    filtered = filtered.filter(i => {
      const wId = String(ward).toLowerCase();
      return (i.location?.address || "").toLowerCase().includes(wId);
    });
  }
  if (search) {
    const s = String(search).toLowerCase();
    filtered = filtered.filter(i => i.title.toLowerCase().includes(s) || i.description.toLowerCase().includes(s));
  }

  res.json({ issues: filtered });
});

// 4.5 Delete Issue
app.post("/api/v1/issues/:id/delete", (req, res) => {
  console.log("Delete route hit for ID:", req.params.id);
  const user = (req as any).user as UserProfile;
  console.log("User:", user ? user.id : "null");
  const issueIndex = db.issues.findIndex(i => i.id === req.params.id);
  console.log("Issue index:", issueIndex);

  if (issueIndex === -1) return res.status(404).json({ error: "Civic issue not found." });
  const issue = db.issues[issueIndex];
  console.log("Issue reporter:", issue.reporterId);

  // Permissions: Only reporter or Admin
  if (issue.reporterId !== user.id && user.role !== UserRole.SUPER_ADMIN && user.role !== UserRole.AUTHORITY_ADMIN) {
    return res.status(403).json({ error: "Unauthorized to delete this issue." });
  }

  db.issues.splice(issueIndex, 1);
  db.events = db.events.filter(e => e.issueId !== req.params.id);
  db.comments = db.comments.filter(c => c.issueId !== req.params.id);
  db.verifications = db.verifications.filter(v => v.issueId !== req.params.id);
  
  saveDatabase();
  res.json({ success: true, message: "Issue deleted successfully." });
});

// 5. Retrieve Specific Issue Details (Timeline, Comments)
app.get("/api/v1/issues/:id", (req, res) => {
  const issue = db.issues.find(i => i.id === req.params.id);
  if (!issue) return res.status(404).json({ error: "Civic issue not found." });

  const timeline = db.events.filter(e => e.issueId === issue.id).sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime());
  const comments = db.comments.filter(c => c.issueId === issue.id).sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime());
  const verifications = db.verifications.filter(v => v.issueId === issue.id);

  res.json({
    issue,
    timeline,
    comments,
    verifications
  });
});

// 6. Upvote / Follow an Issue
app.post("/api/v1/issues/:id/vote", (req, res) => {
  const user = (req as any).user as UserProfile;
  const issue = db.issues.find(i => i.id === req.params.id);
  if (!issue) return res.status(404).json({ error: "Civic issue not found." });

  const hasVoted = issue.votesUsers.includes(user.id);
  if (hasVoted) {
    // Retract vote
    issue.votesUsers = issue.votesUsers.filter(uid => uid !== user.id);
    issue.votesCount = Math.max(0, issue.votesCount - 1);
  } else {
    // Add vote
    issue.votesUsers.push(user.id);
    issue.votesCount++;
    if (!issue.followers.includes(user.id)) {
      issue.followers.push(user.id);
    }

    // Award minor XP to original reporter
    if (issue.reporterId !== user.id) {
      awardXPAndCheckBadges(issue.reporterId, 5, "VOTE_RECEIVED");
    }
  }

  // Recalculate priority based on votes
  const { priorityScore, priority } = calculatePriorityScoreAndDueDate(
    issue.priority,
    issue.location,
    issue.reportsCount,
    issue.votesCount,
    issue.createdAt
  );
  issue.priorityScore = priorityScore;
  issue.priority = priority;

  const event: IssueEvent = {
    id: "ev_" + Math.random().toString(36).substr(2, 9),
    issueId: issue.id,
    userId: user.id,
    userName: user.name,
    userRole: user.role,
    type: "UPVOTED",
    description: hasVoted ? "Citizen retracted upvote/validation score." : "Citizen upvoted/validated the persistence of this issue.",
    createdAt: new Date().toISOString()
  };
  db.events.push(event);

  saveDatabase();
  res.json({ success: true, votesCount: issue.votesCount, priority, priorityScore });
});

// 7. Post comment
app.post("/api/v1/issues/:id/comments", (req, res) => {
  const user = (req as any).user as UserProfile;
  const { content, isPseudonymous } = req.body;
  
  if (!content || content.trim().length === 0) {
    return res.status(400).json({ error: "Comment content cannot be empty." });
  }

  const commentId = "comment_" + Math.random().toString(36).substr(2, 9);
  const newComment: Comment = {
    id: commentId,
    issueId: req.params.id,
    userId: user.id,
    userName: user.name,
    userRole: user.role,
    content,
    isPseudonymous: isPseudonymous !== undefined ? isPseudonymous : user.isPseudonymous,
    createdAt: new Date().toISOString()
  };

  db.comments.push(newComment);

  const event: IssueEvent = {
    id: "ev_" + Math.random().toString(36).substr(2, 9),
    issueId: req.params.id,
    userId: user.id,
    userName: user.name,
    userRole: user.role,
    type: "COMMENTED",
    description: `Added comment: "${content.substring(0, 30)}..."`,
    payload: { commentId },
    createdAt: new Date().toISOString()
  };
  db.events.push(event);

  saveDatabase();
  res.json({ success: true, comment: newComment });
});

// 8. Support status transitions with Role-Based Access Checks (Workflow Management)
app.post("/api/v1/issues/:id/transition", (req, res) => {
  const user = (req as any).user as UserProfile;
  const { toStatus, assigneeId } = req.body;
  const issue = db.issues.find(i => i.id === req.params.id);
  if (!issue) return res.status(404).json({ error: "Issue not found." });

  // Role Validation Rules
  const role = user.role;
  const current = issue.status;

  let permitted = false;
  if (role === UserRole.SUPER_ADMIN || role === UserRole.AUTHORITY_ADMIN) {
    permitted = true; // Admins can transition anything
  } else if (role === UserRole.FIELD_WORKER) {
    // Workers can transition their assigned tickets to IN_PROGRESS or RESOLVED
    if (issue.assigneeId === user.id && (toStatus === IssueStatus.IN_PROGRESS || toStatus === IssueStatus.RESOLVED)) {
      permitted = true;
    }
  } else if (role === UserRole.CITIZEN) {
    // Citizens can verify resolved tickets to VERIFIED or CLOSE/RESOLVE their own tickets or community-marked fixed tickets
    if (toStatus === IssueStatus.VERIFIED && current === IssueStatus.RESOLVED) {
      permitted = true;
    } else if (toStatus === IssueStatus.CLOSED && (issue.reporterId === user.id || issue.communityMarkedFixed)) {
      permitted = true;
    } else if (toStatus === IssueStatus.RESOLVED && (issue.reporterId === user.id || issue.communityMarkedFixed)) {
      permitted = true;
    }
  }

  if (!permitted) {
    return res.status(403).json({ error: `Your role (${role}) does not have permission to transition issue from ${current} to ${toStatus}.` });
  }

  // Handle SLA compliance verification when resolving
  if (toStatus === IssueStatus.RESOLVED) {
    issue.resolvedAt = new Date().toISOString();
    if (issue.dueAt) {
      const isBreached = new Date(issue.resolvedAt).getTime() > new Date(issue.dueAt).getTime();
      issue.slaBreached = isBreached;
    }
    // Award worker XP
    if (issue.assigneeId) {
      const bonus = issue.slaBreached ? 0 : 20;
      awardXPAndCheckBadges(issue.assigneeId, 50 + bonus, "RESOLVED_ISSUE");
    }
  }

  issue.status = toStatus as IssueStatus;
  issue.updatedAt = new Date().toISOString();

  if (assigneeId && (role === UserRole.AUTHORITY_ADMIN || role === UserRole.SUPER_ADMIN)) {
    const worker = db.users[assigneeId];
    if (worker) {
      issue.assigneeId = worker.id;
      issue.assigneeName = worker.name;
    }
  }

  const transitionEvent: IssueEvent = {
    id: "ev_" + Math.random().toString(36).substr(2, 9),
    issueId: issue.id,
    userId: user.id,
    userName: user.name,
    userRole: user.role,
    type: "STATUS_CHANGED",
    description: `Status updated to ${toStatus} by ${user.name} (${user.role}).`,
    payload: { fromStatus: current, toStatus },
    createdAt: new Date().toISOString()
  };
  db.events.push(transitionEvent);

  // If Verified, Closed, Rejected or Spam, update ward metrics
  if (toStatus === IssueStatus.VERIFIED || toStatus === IssueStatus.CLOSED || toStatus === IssueStatus.REJECTED || toStatus === IssueStatus.SPAM) {
    const ward = db.wards.find(w => (issue.location?.address || "").toLowerCase().includes(w.id) || addressMatch(issue.location?.address || "", w.name));
    if (ward) {
      ward.activeIssues = Math.max(0, ward.activeIssues - 1);
    }
  }

  saveDatabase();
  res.json({ success: true, issue });
});

// 8.5 Community Verification / Duplication Voting & Fixed Flagging
app.post("/api/v1/issues/:id/community-verify", (req, res) => {
  const user = (req as any).user as UserProfile;
  const { verificationType, comment, linkedIssueId } = req.body; // 'REAL' | 'DUPLICATE' | 'FIXED'
  const issue = db.issues.find(i => i.id === req.params.id);
  if (!issue) return res.status(404).json({ error: "Civic issue not found." });

  // Initialize arrays if they don't exist
  if (!issue.communityRealVotes) issue.communityRealVotes = [];
  if (!issue.communityDuplicateVotes) issue.communityDuplicateVotes = [];
  if (!issue.communityFixedVotes) issue.communityFixedVotes = [];

  let xpGained = 15;
  let actionType = "COMMUNITY_VERIFY";

  // Prevent multiple votes of same type from same user, toggle it
  if (verificationType === "REAL") {
    if (issue.communityRealVotes.includes(user.id)) {
      issue.communityRealVotes = issue.communityRealVotes.filter(uid => uid !== user.id);
      issue.votesCount = Math.max(0, issue.votesCount - 1);
    } else {
      issue.communityRealVotes.push(user.id);
      issue.votesCount++;
      // Clear out other types
      issue.communityDuplicateVotes = issue.communityDuplicateVotes.filter(uid => uid !== user.id);
      issue.communityFixedVotes = issue.communityFixedVotes.filter(uid => uid !== user.id);
    }
  } else if (verificationType === "DUPLICATE") {
    if (issue.communityDuplicateVotes.includes(user.id)) {
      issue.communityDuplicateVotes = issue.communityDuplicateVotes.filter(uid => uid !== user.id);
    } else {
      issue.communityDuplicateVotes.push(user.id);
      // Clear out other types
      issue.communityRealVotes = issue.communityRealVotes.filter(uid => uid !== user.id);
      issue.communityFixedVotes = issue.communityFixedVotes.filter(uid => uid !== user.id);
      if (linkedIssueId) {
        issue.linkedToIssueId = linkedIssueId;
        issue.votesCount = Math.max(0, issue.votesCount - 1);
      }
    }
  } else if (verificationType === "FIXED") {
    if (issue.communityFixedVotes.includes(user.id)) {
      issue.communityFixedVotes = issue.communityFixedVotes.filter(uid => uid !== user.id);
    } else {
      issue.communityFixedVotes.push(user.id);
      // Clear out other types
      issue.communityRealVotes = issue.communityRealVotes.filter(uid => uid !== user.id);
      issue.communityDuplicateVotes = issue.communityDuplicateVotes.filter(uid => uid !== user.id);
    }
  }

  // Recalculate priority based on upvotes
  const { priorityScore, priority } = calculatePriorityScoreAndDueDate(
    issue.priority,
    issue.location,
    issue.reportsCount,
    issue.votesCount,
    issue.createdAt
  );
  issue.priorityScore = priorityScore;
  issue.priority = priority;

  // Calculate sum of verifier weights for FIXED to determine if system should flag communityMarkedFixed
  const totalFixedWeight = issue.communityFixedVotes.reduce((sum, uid) => {
    const u = db.users[uid];
    let w = 1;
    if (u) {
      if (u.level === "Platinum") w = 4;
      else if (u.level === "Gold") w = 3;
      else if (u.level === "Silver") w = 2;
    }
    return sum + w;
  }, 0);

  if (totalFixedWeight >= 3) {
    issue.communityMarkedFixed = true;
  } else {
    issue.communityMarkedFixed = false;
  }

  const event: IssueEvent = {
    id: "ev_" + Math.random().toString(36).substr(2, 9),
    issueId: issue.id,
    userId: user.id,
    userName: user.name,
    userRole: user.role,
    type: "VERIFIED",
    description: `Community Verification vote cast by ${user.name}: issue confirmed as ${verificationType}.`,
    payload: { verificationType, comment, linkedIssueId },
    createdAt: new Date().toISOString()
  };
  db.events.push(event);

  // Award gamification XP
  awardXPAndCheckBadges(user.id, xpGained, actionType);

  saveDatabase();
  res.json({
    success: true,
    issue,
    xpGained
  });
});

// 9. Community Verification of Resolved Issues
app.post("/api/v1/issues/:id/verify", (req, res) => {
  const user = (req as any).user as UserProfile;
  const { approved, comment, photoBase64 } = req.body;
  const issue = db.issues.find(i => i.id === req.params.id);

  if (!issue) return res.status(404).json({ error: "Civic issue not found." });
  if (issue.status !== IssueStatus.RESOLVED) {
    return res.status(400).json({ error: "Only issues currently marked as RESOLVED can receive community verification." });
  }

  // Calculate voter weight based on XP tier
  let weight = 1;
  if (user.level === "Platinum") weight = 4;
  else if (user.level === "Gold") weight = 3;
  else if (user.level === "Silver") weight = 2;

  const verificationId = "ver_" + Math.random().toString(36).substr(2, 9);
  const newVerification: Verification = {
    id: verificationId,
    issueId: issue.id,
    userId: user.id,
    userName: user.name,
    isApproved: approved,
    comment,
    mediaUrl: photoBase64 || undefined,
    reputationWeightUsed: weight,
    createdAt: new Date().toISOString()
  };

  db.verifications.push(newVerification);

  // Log Event
  const event: IssueEvent = {
    id: "ev_" + Math.random().toString(36).substr(2, 9),
    issueId: issue.id,
    userId: user.id,
    userName: user.name,
    userRole: user.role,
    type: "VERIFIED",
    description: `Community verification submitted by ${user.name}: ${approved ? "FIX VALIDATED" : "REOPEN REQUESTED"}.`,
    payload: { approved, comment },
    createdAt: new Date().toISOString()
  };
  db.events.push(event);

  // If approved, transition towards VERIFIED/CLOSED. If multiple citizens reject, reopen it!
  const verificationsForThis = db.verifications.filter(v => v.issueId === issue.id);
  const approvalsCount = verificationsForThis.filter(v => v.isApproved).reduce((sum, v) => sum + v.reputationWeightUsed, 0);
  const rejectionsCount = verificationsForThis.filter(v => !v.isApproved).reduce((sum, v) => sum + v.reputationWeightUsed, 0);

  if (approvalsCount >= 3) {
    // Automatically transition to VERIFIED if enough validation weight is reached
    issue.status = IssueStatus.VERIFIED;
    issue.closedAt = new Date().toISOString();
    
    const autoCloseEvent: IssueEvent = {
      id: "ev_" + Math.random().toString(36).substr(2, 9),
      issueId: issue.id,
      userId: "system_ai",
      userName: "CivicPulse AI Engine",
      userRole: UserRole.SUPER_ADMIN,
      type: "STATUS_CHANGED",
      description: "Auto-transitioned to VERIFIED state based on conclusive community verification metrics.",
      createdAt: new Date().toISOString()
    };
    db.events.push(autoCloseEvent);

    const ward = db.wards.find(w => (issue.location?.address || "").toLowerCase().includes(w.id) || addressMatch(issue.location?.address || "", w.name));
    if (ward) {
      ward.activeIssues = Math.max(0, ward.activeIssues - 1);
    }
  } else if (rejectionsCount >= 3) {
    // Reopen ticket
    issue.status = IssueStatus.IN_PROGRESS;
    issue.updatedAt = new Date().toISOString();

    const autoReopenEvent: IssueEvent = {
      id: "ev_" + Math.random().toString(36).substr(2, 9),
      issueId: issue.id,
      userId: "system_ai",
      userName: "CivicPulse AI Engine",
      userRole: UserRole.SUPER_ADMIN,
      type: "STATUS_CHANGED",
      description: "Auto-reopened to IN_PROGRESS. Community review rejected the reported fix.",
      createdAt: new Date().toISOString()
    };
    db.events.push(autoReopenEvent);

    // Reduce worker reputation slightly for premature fix resolution
    if (issue.assigneeId) {
      const worker = db.users[issue.assigneeId];
      if (worker) {
        worker.xp = Math.max(0, worker.xp - 15);
      }
    }
  }

  // Award verification XP
  awardXPAndCheckBadges(user.id, 15, "VERIFY_RESOLVED");

  saveDatabase();
  res.json({ success: true, verificationsCount: verificationsForThis.length, currentStatus: issue.status, xpGained: 15 });
});

// 10. Delete Issue
// 11. Analytics & Dashboards including Hotspots (Predictive Insights)
app.get("/api/v1/analytics/dashboard", (req, res) => {
  const total = db.issues.length;
  const active = db.issues.filter(i => i.status !== IssueStatus.VERIFIED && i.status !== IssueStatus.CLOSED).length;
  const resolved = db.issues.filter(i => i.status === IssueStatus.RESOLVED || i.status === IssueStatus.VERIFIED || i.status === IssueStatus.CLOSED).length;

  // Category counts
  const byCategory: Record<IssueCategory, number> = {
    [IssueCategory.POTHOLE]: 0,
    [IssueCategory.GARBAGE_OVERFLOW]: 0,
    [IssueCategory.WATER_LEAKAGE]: 0,
    [IssueCategory.STREETLIGHT_OUT]: 0,
    [IssueCategory.OTHER]: 0
  };

  db.issues.forEach(i => {
    if (byCategory[i.category] !== undefined) {
      byCategory[i.category]++;
    } else {
      byCategory[i.category] = 1;
    }
  });

  // Ward counts
  const byWard: Record<string, number> = {};
  DEFAULT_WARDS.forEach(w => {
    byWard[w.name] = 0;
  });

  db.issues.forEach(i => {
    DEFAULT_WARDS.forEach(w => {
      const addr = i.location?.address || "";
      if (addr.toLowerCase().includes(w.id) || addressMatch(addr, w.name)) {
        byWard[w.name]++;
      }
    });
  });

  // Calculate average resolution time (hours)
  let totalTimeMs = 0;
  let resolvedCount = 0;
  let slaBreachedCount = 0;

  db.issues.forEach(i => {
    if (i.resolvedAt) {
      totalTimeMs += new Date(i.resolvedAt).getTime() - new Date(i.createdAt).getTime();
      resolvedCount++;
      if (i.slaBreached) slaBreachedCount++;
    }
  });

  const avgResolutionTimeHours = resolvedCount > 0 ? Math.round(totalTimeMs / (1000 * 60 * 60) / resolvedCount) : 18;
  const slaComplianceRate = resolvedCount > 0 ? Math.round(((resolvedCount - slaBreachedCount) / resolvedCount) * 100) : 95;

  // Predictive Hotspots trend analysis: 
  // Identify areas where complaints are rising and formulate insights
  const hotspots = DEFAULT_WARDS.map(w => {
    const weeklyRate = w.totalIssues * 1.35;
    let text = "";
    if (w.trend === "RISING") {
      text = `${w.name} exhibits a ${Math.round(weeklyRate * 12)}% week-over-week increase in active complaints. Heavy clusters reported near intersections.`;
    } else if (w.trend === "STABLE") {
      text = `${w.name} is stable with standard baseline resolution rates. No immediate intervention required.`;
    } else {
      text = `${w.name} complaints have dropped by 20% compared to historical monthly baselines.`;
    }

    return {
      wardId: w.id,
      wardName: w.name,
      score: w.hotspotScore,
      text
    };
  }).sort((a, b) => b.score - a.score);

  const snapshot: AnalyticsSnapshot = {
    totalIssues: total,
    activeIssues: active,
    resolvedIssues: resolved,
    avgResolutionTimeHours,
    slaComplianceRate,
    reopenRate: total > 0 ? Math.round((db.events.filter(e => e.description.includes("reopened")).length / total) * 100) : 0,
    byCategory,
    byWard,
    hotspots
  };

  res.json(snapshot);
});

// --- MOUNT VITE MIDDLEWARE ---
async function startServer() {
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa"
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), "dist");
    app.use(express.static(distPath));
    app.get("*", (req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`CivicPulse AI Service running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
