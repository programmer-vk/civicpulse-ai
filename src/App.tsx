import React, { useState, useEffect, useRef } from "react";
import { motion, AnimatePresence } from "motion/react";
import {
  MapPin,
  Camera,
  Video,
  Mic,
  MicOff,
  AlertTriangle,
  CheckCircle,
  Clock,
  ThumbsUp,
  Send,
  User,
  ChevronRight,
  BarChart3,
  Filter,
  MessageSquare,
  Award,
  RefreshCw,
  Layers,
  Sparkles,
  Shield,
  EyeOff,
  UserCheck,
  Check,
  Plus,
  Minus,
  AlertCircle,
  FileText,
  Presentation,
  Volume2,
  Phone,
  Mail,
  Facebook,
  ArrowRight,
  ArrowLeft,
  ArrowUp,
  ArrowDown,
  ListFilter,
  Lock,
  X,
  Menu,
  Sun,
  Moon,
  Globe,
  Map,
  Navigation
} from "lucide-react";
import {
  UserRole,
  IssueCategory,
  IssueStatus,
  PriorityLevel,
  UserProfile,
  Issue,
  IssueEvent,
  Comment,
  Verification,
  Ward,
  AnalyticsSnapshot
} from "./types.js";
import WorkspacePresentation from "./components/WorkspacePresentation";

// Distance from a point to a line segment helper (planar approximation in meters)
const getDistanceToSegment = (
  p: { lat: number; lng: number },
  a: { lat: number; lng: number },
  b: { lat: number; lng: number }
) => {
  const x = p.lng;
  const y = p.lat;
  const x1 = a.lng;
  const y1 = a.lat;
  const x2 = b.lng;
  const y2 = b.lat;

  const A = x - x1;
  const B = y - y1;
  const C = x2 - x1;
  const D = y2 - y1;

  const dot = A * C + B * D;
  const lenSq = C * C + D * D;
  let param = -1;
  if (lenSq !== 0) {
    param = dot / lenSq;
  }

  let xx, yy;

  if (param < 0) {
    xx = x1;
    yy = y1;
  } else if (param > 1) {
    xx = x2;
    yy = y2;
  } else {
    xx = x1 + param * C;
    yy = y1 + param * D;
  }

  const dx = x - xx;
  const dy = y - yy;
  // approximate standard meters: 1 degree latitude ~ 111,000 meters.
  // 1 degree longitude ~ 85,000 meters at 40 degrees North.
  const distanceMeters = Math.sqrt((dx * 85000) ** 2 + (dy * 111000) ** 2);
  return distanceMeters;
};

export default function App() {
  // --- STATE ---
  const [showWorkspaceTab] = useState<boolean>(() => {
    try {
      return new URLSearchParams(window.location.search).get("workspace") === "true";
    } catch {
      return false;
    }
  });
  const [activeTab, setActiveTab] = useState<"feed" | "map" | "profile" | "dashboard" | "workspace">("dashboard");
  const [darkMode, setDarkMode] = useState<boolean>(() => {
    try {
      return localStorage.getItem("civicpulse_dark") === "true";
    } catch {
      return false;
    }
  });
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  useEffect(() => {
    try {
      localStorage.setItem("civicpulse_dark", String(darkMode));
      if (darkMode) {
        document.documentElement.classList.add("dark");
      } else {
        document.documentElement.classList.remove("dark");
      }
    } catch (e) {
      console.warn("Storage access not available", e);
    }
  }, [darkMode]);
  const [currentUser, setCurrentUser] = useState<UserProfile | null>(null);
  const [allUsers, setAllUsers] = useState<Record<string, UserProfile>>({});
  
  // Custom Auth Modal States
  const [showAuthModal, setShowAuthModal] = useState(false);
  const [authTab, setAuthTab] = useState<"email" | "mobile" | "social">("email");
  const [authEmail, setAuthEmail] = useState("");
  const [authPassword, setAuthPassword] = useState("");
  const [authPhone, setAuthPhone] = useState("");
  const [authOtp, setAuthOtp] = useState("");
  const [authName, setAuthName] = useState("");
  const [authRole, setAuthRole] = useState<UserRole>(UserRole.CITIZEN);
  const [otpSent, setOtpSent] = useState(false);
  const [isAuthing, setIsAuthing] = useState(false);
  const [authError, setAuthError] = useState("");
  const [issues, setIssues] = useState<Issue[]>([]);
  const [selectedIssue, setSelectedIssue] = useState<Issue | null>(null);
  const [selectedIssueDetails, setSelectedIssueDetails] = useState<{
    timeline: IssueEvent[];
    comments: Comment[];
    verifications: Verification[];
  } | null>(null);

  // Custom confirmation and alert modal states
  const [showDeleteConfirm, setShowDeleteConfirm] = useState<string | null>(null);
  const [customAlert, setCustomAlert] = useState<{ title: string; message: string } | null>(null);

  const triggerAlert = (title: string, message: string) => {
    setCustomAlert({ title, message });
  };

  // Filters
  const [categoryFilter, setCategoryFilter] = useState<string>("ALL");
  const [statusFilter, setStatusFilter] = useState<string>("ALL");
  const [priorityFilter, setPriorityFilter] = useState<string>("ALL");
  const [searchQuery, setSearchQuery] = useState<string>("");

  // Report Flow Dialog
  const [showReportModal, setShowReportModal] = useState(false);
  const [isDetectingGPS, setIsDetectingGPS] = useState(false);
  const [gpsAutoDetected, setGpsAutoDetected] = useState(false);
  
  // Interactive Map Controls
  const [mapMode, setMapMode] = useState<"vector" | "satellite">("vector");
  const [mapZoom, setMapZoom] = useState<number>(1);
  const [mapPanX, setMapPanX] = useState<number>(0);
  const [mapPanY, setMapPanY] = useState<number>(0);

  // Safe Journey Route Planner State
  const [routePlannerActive, setRoutePlannerActive] = useState(false);
  const [routeStartCoord, setRouteStartCoord] = useState<{ lat: number; lng: number } | null>(null);
  const [routeEndCoord, setRouteEndCoord] = useState<{ lat: number; lng: number } | null>(null);
  const [selectingRoutePoint, setSelectingRoutePoint] = useState<"start" | "end" | null>(null);

  const routePlannerMetrics = React.useMemo(() => {
    if (!routeStartCoord || !routeEndCoord) return null;
    
    // Find active issues (not RESOLVED, VERIFIED or CLOSED)
    const activeIssues = issues.filter(i => 
      i.status !== IssueStatus.RESOLVED && 
      i.status !== IssueStatus.VERIFIED && 
      i.status !== IssueStatus.CLOSED
    );

    // Filter issues along the route (within 120 meters buffer zone)
    const issuesOnRoute = activeIssues.filter(issue => {
      const dist = getDistanceToSegment(issue.location, routeStartCoord, routeEndCoord);
      return dist <= 120;
    });

    // Calculate score
    let score = 100;
    issuesOnRoute.forEach(issue => {
      if (issue.priority === PriorityLevel.CRITICAL) score -= 25;
      else if (issue.priority === PriorityLevel.HIGH) score -= 15;
      else if (issue.priority === PriorityLevel.MEDIUM) score -= 8;
      else score -= 4;
    });
    score = Math.max(0, score);

    return {
      issuesOnRoute,
      score,
      criticalCount: issuesOnRoute.filter(i => i.priority === PriorityLevel.CRITICAL).length,
      highCount: issuesOnRoute.filter(i => i.priority === PriorityLevel.HIGH).length,
      otherCount: issuesOnRoute.filter(i => i.priority !== PriorityLevel.CRITICAL && i.priority !== PriorityLevel.HIGH).length
    };
  }, [issues, routeStartCoord, routeEndCoord]);

  const [reportStep, setReportStep] = useState(1);
  const [reportForm, setReportForm] = useState({
    title: "",
    description: "",
    category: IssueCategory.OTHER,
    severity: PriorityLevel.MEDIUM,
    lat: 40.7128,
    lng: -74.0060,
    address: "Intersection of 5th Ave and W 17th St, Ward 17",
    photo: "" as string,
    video: "" as string,
    videoMimeType: "" as string,
    voice: "" as string,
    voiceText: "",
    explicitConsent: false,
    usePseudonym: true
  });

  // Duplicate Check Dialog
  const [duplicateWarning, setDuplicateWarning] = useState<{
    hasPotentialDuplicates: boolean;
    duplicates: Array<{ issue: Issue; distanceMeters: number; textSimilarity: number }>;
  } | null>(null);

  // AI Classification Preview
  const [aiPreview, setAiPreview] = useState<{
    category: IssueCategory;
    severity: PriorityLevel;
    confidenceScore: number;
    reasoning: string;
    pipelineLogs: string[];
  } | null>(null);

  // Interactive comments & verifications states
  const [newCommentText, setNewCommentText] = useState("");
  const [isCommentPseudonymous, setIsCommentPseudonymous] = useState(true);
  const [verifyApproved, setVerifyApproved] = useState<boolean | null>(null);
  const [verifyComment, setVerifyComment] = useState("");
  const [verifyPhoto, setVerifyPhoto] = useState("");

  // Speech Recognition State
  const [isRecording, setIsRecording] = useState(false);
  const recognitionRef = useRef<any>(null);

  // Loading indicator for API calls
  const [isSubmittingReport, setIsSubmittingReport] = useState(false);
  const [isClassifying, setIsClassifying] = useState(false);
  const [safetyViolation, setSafetyViolation] = useState<{ message: string; violations: string[] } | null>(null);
  const [analytics, setAnalytics] = useState<AnalyticsSnapshot | null>(null);

  // Profile editing states
  const [isEditingProfile, setIsEditingProfile] = useState(false);
  const [profileForm, setProfileForm] = useState({
    name: "",
    pseudonym: "",
    isPseudonymous: false,
    avatar: ""
  });
  const [isSavingProfile, setIsSavingProfile] = useState(false);
  const [profileSuccessMessage, setProfileSuccessMessage] = useState("");
  const [showSandbox, setShowSandbox] = useState(false);

  // Sync profileForm state when currentUser changes
  useEffect(() => {
    if (currentUser) {
      setProfileForm({
        name: currentUser.name || "",
        pseudonym: currentUser.pseudonym || "",
        isPseudonymous: !!currentUser.isPseudonymous,
        avatar: currentUser.avatar || ""
      });
    }
  }, [currentUser]);

  // --- API TRIGGER EFFECTS ---
  useEffect(() => {
    fetchProfile();
    fetchIssues();
    fetchAnalytics();
  }, []);

  // Sync specific issue detail view when selected or updated
  useEffect(() => {
    if (selectedIssue) {
      fetchIssueDetails(selectedIssue.id);
    }
  }, [selectedIssue]);

  // Auto detect GPS when reporting modal opens
  useEffect(() => {
    if (showReportModal) {
      captureCurrentGPS();
    }
  }, [showReportModal]);

  const fetchProfile = async (specificUserId?: string) => {
    try {
      const headers: Record<string, string> = {};
      if (specificUserId) headers["x-user-id"] = specificUserId;

      const res = await fetch("/api/v1/auth/profile", { headers });
      const data = await res.json();
      setCurrentUser(data.user);
      setAllUsers(data.allAvailableMockUsers);
    } catch (err) {
      console.error("Failed to fetch profiles:", err);
    }
  };

  const switchActor = async (userId: string) => {
    try {
      const res = await fetch("/api/v1/auth/switch-role", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ userId })
      });
      const data = await res.json();
      if (data.success) {
        setCurrentUser(data.activeUser);
        fetchIssues();
        fetchAnalytics();
        setSelectedIssue(null);
        setIsEditingProfile(false);
        setProfileSuccessMessage("");
      }
    } catch (err) {
      console.error("Failed to switch actor:", err);
    }
  };

  const saveProfileUpdates = async () => {
    if (!currentUser) return;
    setIsSavingProfile(true);
    setProfileSuccessMessage("");
    try {
      const headers: Record<string, string> = {
        "Content-Type": "application/json",
        "x-user-id": currentUser.id
      };
      const res = await fetch("/api/v1/auth/update-profile", {
        method: "POST",
        headers,
        body: JSON.stringify(profileForm)
      });
      const data = await res.json();
      if (data.success) {
        setCurrentUser(data.user);
        
        // Refresh allAvailableMockUsers as well
        const profileRes = await fetch("/api/v1/auth/profile", { headers });
        const profileData = await profileRes.json();
        setAllUsers(profileData.allAvailableMockUsers);
        
        setProfileSuccessMessage("Profile details updated successfully!");
        setIsEditingProfile(false);
        setTimeout(() => setProfileSuccessMessage(""), 4000);
      }
    } catch (err) {
      console.error("Error saving profile details:", err);
    } finally {
      setIsSavingProfile(false);
    }
  };

  const handleAuthSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError("");
    setIsAuthing(true);

    try {
      let payload: any = { type: authTab, role: authRole };

      if (authTab === "email") {
        if (!authEmail || !authPassword) {
          setAuthError("Please provide both email and password.");
          setIsAuthing(false);
          return;
        }
        if (!authName) {
          setAuthError("Please enter your name.");
          setIsAuthing(false);
          return;
        }
        payload.email = authEmail;
        payload.name = authName;
      } else if (authTab === "mobile") {
        if (!authPhone) {
          setAuthError("Please provide a valid phone number.");
          setIsAuthing(false);
          return;
        }
        if (!otpSent) {
          // Send simulated SMS
          setOtpSent(true);
          setIsAuthing(false);
          return;
        }
        if (!authOtp || authOtp !== "123456") {
          setAuthError("Invalid OTP. Use the sandbox default '123456' to log in.");
          setIsAuthing(false);
          return;
        }
        payload.phone = authPhone;
        payload.name = authName || `Citizen (${authPhone})`;
      } else if (authTab === "social") {
        return;
      }

      const res = await fetch("/api/v1/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload)
      });
      const data = await res.json();
      if (data.success) {
        setCurrentUser(data.user);
        setAllUsers(data.allAvailableMockUsers);
        fetchIssues();
        fetchAnalytics();
        setShowAuthModal(false);
        // Reset state
        setAuthEmail("");
        setAuthPassword("");
        setAuthPhone("");
        setAuthOtp("");
        setAuthName("");
        setOtpSent(false);
      } else {
        setAuthError(data.error || "Authentication failed.");
      }
    } catch (err) {
      console.error("Auth failed:", err);
      setAuthError("Network error. Please try again.");
    } finally {
      setIsAuthing(false);
    }
  };

  const handleSocialLogin = async (provider: "google" | "facebook") => {
    setAuthError("");
    setIsAuthing(true);
    try {
      const email = provider === "google" ? "vishnukumarfauzdar@gmail.com" : "fb.citizen@facebook.com";
      const name = provider === "google" ? "Vishnu Kumar" : "Facebook Citizen";
      
      const res = await fetch("/api/v1/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          type: "social",
          provider,
          email,
          name,
          role: UserRole.CITIZEN
        })
      });
      const data = await res.json();
      if (data.success) {
        setCurrentUser(data.user);
        setAllUsers(data.allAvailableMockUsers);
        fetchIssues();
        fetchAnalytics();
        setShowAuthModal(false);
      } else {
        setAuthError("Social login failed.");
      }
    } catch (err) {
      console.error("Social login error:", err);
      setAuthError("Social login failed.");
    } finally {
      setIsAuthing(false);
    }
  };

  const fetchIssues = async () => {
    try {
      let url = "/api/v1/issues?";
      if (categoryFilter !== "ALL") url += `category=${categoryFilter}&`;
      if (statusFilter !== "ALL") url += `status=${statusFilter}&`;
      if (priorityFilter !== "ALL") url += `priority=${priorityFilter}&`;
      if (searchQuery) url += `search=${encodeURIComponent(searchQuery)}&`;

      const res = await fetch(url, {
        headers: currentUser ? { "x-user-id": currentUser.id } : {}
      });
      const data = await res.json();
      setIssues(data.issues);
    } catch (err) {
      console.error("Failed to fetch issues:", err);
    }
  };

  const fetchIssueDetails = async (id: string) => {
    try {
      const res = await fetch(`/api/v1/issues/${id}`, {
        headers: currentUser ? { "x-user-id": currentUser.id } : {}
      });
      const data = await res.json();
      setSelectedIssueDetails({
        timeline: data.timeline,
        comments: data.comments,
        verifications: data.verifications
      });
      // Refresh selectedIssue from list
      const updatedIssue = dbIssueFind(data.issue.id, data.issue);
      if (updatedIssue) {
        setSelectedIssue(prev => {
          if (prev && prev.id === id) {
            return updatedIssue;
          }
          return prev;
        });
      }
    } catch (err) {
      console.error("Failed to fetch issue details:", err);
    }
  };

  const dbIssueFind = (id: string, fallback: Issue) => {
    const found = issues.find(i => i.id === id);
    return found || fallback;
  };

  const fetchAnalytics = async () => {
    try {
      const res = await fetch("/api/v1/analytics/dashboard", {
        headers: currentUser ? { "x-user-id": currentUser.id } : {}
      });
      const data = await res.json();
      setAnalytics(data);
    } catch (err) {
      console.error("Failed to fetch analytics:", err);
    }
  };

  // Re-fetch issues when filters modify
  useEffect(() => {
    fetchIssues();
  }, [categoryFilter, statusFilter, priorityFilter, searchQuery]);

  // --- ACTIONS ---

  // Upvote/follow
  const handleVote = async (issueId: string) => {
    if (!currentUser) return;
    try {
      const res = await fetch(`/api/v1/issues/${issueId}/vote`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-user-id": currentUser.id
        }
      });
      const data = await res.json();
      if (data.success) {
        fetchIssues();
        fetchAnalytics();
        if (selectedIssue && selectedIssue.id === issueId) {
          fetchIssueDetails(issueId);
        }
      }
    } catch (err) {
      console.error("Upvote failed:", err);
    }
  };

  // Status transition (Authority admin assigning or field worker resolving)
  const handleTransition = async (issueId: string, toStatus: IssueStatus, assigneeId?: string) => {
    if (!currentUser) return;
    try {
      const res = await fetch(`/api/v1/issues/${issueId}/transition`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-user-id": currentUser.id
        },
        body: JSON.stringify({ toStatus, assigneeId })
      });
      const data = await res.json();
      if (data.success) {
        fetchIssues();
        fetchAnalytics();
        fetchIssueDetails(issueId);
      } else {
        triggerAlert("Transition failed", data.error || "Transition failed");
      }
    } catch (err) {
      console.error("Transition failed:", err);
    }
  };

  const handleDeleteIssue = async (issueId: string, forceConfirm = false) => {
    console.log("handleDeleteIssue called for:", issueId, "currentUser:", currentUser, "forceConfirm:", forceConfirm);
    if (!currentUser) {
      console.log("handleDeleteIssue: currentUser is null");
      return;
    }
    
    if (!forceConfirm) {
      setShowDeleteConfirm(issueId);
      return;
    }

    try {
      const res = await fetch(`/api/v1/issues/${issueId}/delete`, {
        method: "POST",
        headers: {
          "x-user-id": currentUser.id
        }
      });
      const data = await res.json();
      if (data.success) {
        fetchIssues();
        fetchAnalytics();
        setSelectedIssue(null);
        setSelectedIssueDetails(null);
        setShowDeleteConfirm(null);
      } else {
        triggerAlert("Deletion Error", data.error || "Failed to delete issue.");
      }
    } catch (err) {
      console.error("Deletion failed:", err);
    }
  };
  // Post comment
  const handlePostComment = async () => {
    if (!currentUser || !selectedIssue || !newCommentText.trim()) return;
    try {
      const res = await fetch(`/api/v1/issues/${selectedIssue.id}/comments`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-user-id": currentUser.id
        },
        body: JSON.stringify({
          content: newCommentText,
          isPseudonymous: isCommentPseudonymous
        })
      });
      const data = await res.json();
      if (data.success) {
        setNewCommentText("");
        fetchIssueDetails(selectedIssue.id);
      }
    } catch (err) {
      console.error("Failed to post comment:", err);
    }
  };

  // Submit community verification
  const handleSubmitVerification = async () => {
    if (!currentUser || !selectedIssue || verifyApproved === null) return;
    try {
      const res = await fetch(`/api/v1/issues/${selectedIssue.id}/verify`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-user-id": currentUser.id
        },
        body: JSON.stringify({
          approved: verifyApproved,
          comment: verifyComment,
          photoBase64: verifyPhoto || undefined
        })
      });
      const data = await res.json();
      if (data.success) {
        setVerifyApproved(null);
        setVerifyComment("");
        setVerifyPhoto("");
        fetchIssues();
        fetchAnalytics();
        fetchIssueDetails(selectedIssue.id);
        fetchProfile(); // update XP points
      }
    } catch (err) {
      console.error("Verification failed:", err);
    }
  };

  // Cast a Community Audit / Duplicate / Fixed Verification Vote
  const handleCommunityVerifyVote = async (verificationType: "REAL" | "DUPLICATE" | "FIXED", comment?: string, linkedIssueId?: string) => {
    if (!currentUser || !selectedIssue) return;
    try {
      const res = await fetch(`/api/v1/issues/${selectedIssue.id}/community-verify`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-user-id": currentUser.id
        },
        body: JSON.stringify({
          verificationType,
          comment: comment || "",
          linkedIssueId: linkedIssueId || undefined
        })
      });
      const data = await res.json();
      if (data.success) {
        fetchIssues();
        fetchAnalytics();
        fetchIssueDetails(selectedIssue.id);
        fetchProfile(); // update XP points
        if (verificationType === "DUPLICATE") {
          triggerAlert("Duplicate Linked", "Duplicate vote counted. Thank you for maintaining accuracy!");
        } else if (verificationType === "FIXED") {
          triggerAlert("Fixed Vote Cast", "Your community vote marking this issue as FIXED has been registered.");
        } else {
          triggerAlert("Audit Verified", "Civic authenticity confirmation vote registered.");
        }
      } else {
        triggerAlert("Audit Voting Failed", data.error || "Could not register your community vote.");
      }
    } catch (err) {
      console.error("Community verification vote failed:", err);
    }
  };

  // Speech Recognition (HTML5 Browser ASR pipeline)
  const toggleSpeechRecognition = () => {
    const SpeechRecognition = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!SpeechRecognition) {
      triggerAlert("Not Supported", "Speech recognition is not supported in this browser. Please type the description.");
      return;
    }

    if (isRecording) {
      recognitionRef.current?.stop();
      setIsRecording(false);
    } else {
      const rec = new SpeechRecognition();
      rec.continuous = false;
      rec.interimResults = false;
      rec.lang = "en-US";

      rec.onstart = () => {
        setIsRecording(true);
      };

      rec.onresult = (event: any) => {
        const resultText = event.results[0][0].transcript;
        setReportForm(prev => ({
          ...prev,
          description: prev.description ? prev.description + " " + resultText : resultText,
          voiceText: resultText
        }));
      };

      rec.onerror = (e: any) => {
        console.error("Speech recognition error:", e);
        setIsRecording(false);
      };

      rec.onend = () => {
        setIsRecording(false);
      };

      recognitionRef.current = rec;
      rec.start();
    }
  };

  // Geolocation trigger
  const captureCurrentGPS = () => {
    if (navigator.geolocation) {
      setIsDetectingGPS(true);
      navigator.geolocation.getCurrentPosition(
        (position) => {
          // Predefined ward resolver based on simulated grids
          let address = "402 Grand Ave, Ward 12, Metropolis";
          if (position.coords.latitude > 40.714) {
            address = "School District High Street, Ward 9, Metropolis";
          } else if (position.coords.latitude < 40.711) {
            address = "Central Boulevard Retail crossing, Ward 17, Metropolis";
          }
          setReportForm(prev => ({
            ...prev,
            lat: Number(position.coords.latitude.toFixed(4)),
            lng: Number(position.coords.longitude.toFixed(4)),
            address
          }));
          setIsDetectingGPS(false);
          setGpsAutoDetected(true);
        },
        (err) => {
          console.warn("Geolocation permission blocked or timed out. Falling back to default center.", err);
          setReportForm(prev => ({
            ...prev,
            lat: 40.7128,
            lng: -74.0060,
            address: "Central Crossing intersection, Ward 17, Metropolis"
          }));
          setIsDetectingGPS(false);
          setGpsAutoDetected(false);
        }
      );
    } else {
      triggerAlert("Not Supported", "Geolocation is not supported by your browser.");
    }
  };

  // Landmark definitions for the route safety planner
  const LANDMARKS = [
    { id: "landmark_central", name: "Central Station Plaza", lat: 40.7112, lng: -74.0110 },
    { id: "landmark_hospital", name: "St. Jude Memorial Hospital", lat: 40.7152, lng: -74.0062 },
    { id: "landmark_metro", name: "Metro Hub Terminal", lat: 40.7126, lng: -74.0098 },
    { id: "landmark_school", name: "Science Academy School", lat: 40.7144, lng: -74.0078 },
    { id: "landmark_industrial", name: "Industrial Complex West", lat: 40.7118, lng: -74.0052 },
    { id: "landmark_park", name: "East Ward Recreational Park", lat: 40.7132, lng: -74.0046 },
    { id: "landmark_north", name: "North Gate Crossing", lat: 40.7156, lng: -74.0112 },
    { id: "landmark_commercial", name: "Commercial High Street", lat: 40.7138, lng: -74.0092 }
  ];

  // Convert SVG coordinates from visual map back to simulated GPS coordinates
  const getSimulatedLocationFromSVG = (clickX: number, clickY: number) => {
    // Clamp coordinates to interactive grid bounds
    const clampedX = Math.max(100, Math.min(700, clickX));
    const clampedY = Math.max(100, Math.min(400, clickY));

    const lngFactor = (clampedX - 100) / 600;
    const latFactor = (400 - clampedY) / 300;

    const lat = 40.7100 + latFactor * 0.0060;
    const lng = -74.0120 + lngFactor * 0.0080;

    // Determine Ward & address based on approximate grid coordinates
    let ward = "Ward 17";
    let addressName = "Main St Transit intersection";
    
    if (clampedX > 400 && clampedY < 250) {
      ward = "Ward 9";
      addressName = "School District Avenue & 12th St";
    } else if (clampedX <= 380 && clampedY >= 250) {
      ward = "Ward 12";
      addressName = "Metro Center Transit Platform and Loop road";
    } else if (clampedX > 380 && clampedY >= 250) {
      ward = "Ward 22";
      addressName = "Industrial Highway and Depot Road";
    } else {
      ward = "Ward 17";
      addressName = "Central Plaza crossing on W 17th St";
    }

    return {
      lat: Number(lat.toFixed(4)),
      lng: Number(lng.toFixed(4)),
      address: `${addressName}, ${ward}, Metropolis`
    };
  };

  const viewWidth = 800 / mapZoom;
  const viewHeight = 500 / mapZoom;
  const baseViewX = (800 - viewWidth) / 2 + mapPanX;
  const baseViewY = (500 - viewHeight) / 2 + mapPanY;

  const handleZoomIn = () => {
    setMapZoom(prev => Math.min(4, prev + 0.5));
  };

  const handleZoomOut = () => {
    setMapZoom(prev => {
      const next = Math.max(1, prev - 0.5);
      if (next === 1) {
        setMapPanX(0);
        setMapPanY(0);
      }
      return next;
    });
  };

  const handlePan = (direction: "up" | "down" | "left" | "right") => {
    const step = 60 / mapZoom;
    if (direction === "up") setMapPanY(prev => prev - step);
    if (direction === "down") setMapPanY(prev => prev + step);
    if (direction === "left") setMapPanX(prev => prev - step);
    if (direction === "right") setMapPanX(prev => prev + step);
  };

  const resetMap = () => {
    setMapZoom(1);
    setMapPanX(0);
    setMapPanY(0);
  };

  // Click on main map to start a localized issue report
  const onMapSvgClick = (e: React.MouseEvent<SVGSVGElement>) => {
    const svg = e.currentTarget;
    const rect = svg.getBoundingClientRect();
    
    // Relative coordinates on screen (0 to 1)
    const relX = (e.clientX - rect.left) / rect.width;
    const relY = (e.clientY - rect.top) / rect.height;

    // Convert screen coordinates back to local SVG viewBox space
    const clickX = baseViewX + relX * viewWidth;
    const clickY = baseViewY + relY * viewHeight;

    const loc = getSimulatedLocationFromSVG(clickX, clickY);

    if (routePlannerActive && selectingRoutePoint) {
      if (selectingRoutePoint === "start") {
        setRouteStartCoord({ lat: loc.lat, lng: loc.lng });
      } else {
        setRouteEndCoord({ lat: loc.lat, lng: loc.lng });
      }
      setSelectingRoutePoint(null);
      return;
    }

    setReportForm(prev => ({
      ...prev,
      lat: loc.lat,
      lng: loc.lng,
      address: loc.address
    }));

    setDuplicateWarning(null);
    setAiPreview(null);
    setSafetyViolation(null);
    setReportStep(1);
    setGpsAutoDetected(true);
    setShowReportModal(true);
  };

  // Run Duplicate pre-check & Vision AI Classification simulation
  const proceedToClassification = async () => {
    if (!reportForm.title || !reportForm.description) {
      triggerAlert("Missing Information", "Please provide a Title and Description first.");
      return;
    }

    setIsClassifying(true);
    setSafetyViolation(null);
    setReportStep(2);

    try {
      // 1. Trigger Duplicate check
      let dupData = null;
      try {
        const dupRes = await fetch("/api/v1/issues/check-duplicates", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            lat: reportForm.lat,
            lng: reportForm.lng,
            title: reportForm.title,
            description: reportForm.description
          })
        });
        if (dupRes.ok) {
          dupData = await dupRes.json();
          setDuplicateWarning(dupData);
        }
      } catch (dupErr) {
        console.warn("Failed to check duplicate issues:", dupErr);
      }

      // 2. Trigger AI preview (Visually classified if photo/video exists, else Text intent classified)
      const submitPayload = {
        title: reportForm.title,
        description: reportForm.description,
        location: { lat: reportForm.lat, lng: reportForm.lng, address: reportForm.address },
        photoBase64: reportForm.photo || undefined,
        videoBase64: reportForm.video || undefined,
        videoMimeType: reportForm.videoMimeType || undefined,
        voiceBase64: reportForm.voice || undefined,
        voiceText: reportForm.voiceText || undefined,
        explicitConsent: true
      };

      // Call AI endpoint simulation
      const res = await fetch("/api/v1/issues/create", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-user-id": currentUser?.id || "user_citizen_1"
        },
        body: JSON.stringify({ ...submitPayload, dryRunOnly: true, explicitConsent: true })
      });
      
      const data = await res.json();
      
      if (!res.ok) {
        if (res.status === 400 || data.success === false) {
          setSafetyViolation({
            message: data.error || "Content safety violation detected. Please correct your inputs.",
            violations: data.violations || ["SAFETY_VIOLATION"]
          });
        } else {
          triggerAlert("Classification Error", data.error || "Failed to process AI classification pre-check. Please verify your connection and try again.");
        }
        setReportStep(1); // revert back to file details to correct errors
        return;
      }

      if (data.issue) {
        setAiPreview({
          category: data.issue.category,
          severity: data.issue.priority,
          confidenceScore: data.issue.confidenceScore,
          reasoning: data.issue.description,
          pipelineLogs: data.pipelineLogs || ["AI analysis complete."]
        });
        // Prefill AI overrides
        setReportForm(prev => ({
          ...prev,
          category: data.issue.category,
          severity: data.issue.priority
        }));
      }
    } catch (err) {
      console.error("AI Pre-check failed:", err);
    } finally {
      setIsClassifying(false);
    }
  };

  // Submit report to server
  const submitFinalReport = async (linkedIssueId?: string) => {
    setIsSubmittingReport(true);
    setSafetyViolation(null);
    try {
      const payload = {
        title: reportForm.title,
        description: reportForm.description,
        categoryOverride: reportForm.category,
        severityOverride: reportForm.severity,
        location: { lat: reportForm.lat, lng: reportForm.lng, address: reportForm.address },
        photoBase64: reportForm.photo || undefined,
        videoBase64: reportForm.video || undefined,
        videoMimeType: reportForm.videoMimeType || undefined,
        voiceBase64: reportForm.voice || undefined,
        voiceText: reportForm.voiceText || undefined,
        linkToDuplicateIssueId: linkedIssueId || undefined,
        explicitConsent: reportForm.explicitConsent
      };

      const res = await fetch("/api/v1/issues/create", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-user-id": currentUser?.id || "user_citizen_1"
        },
        body: JSON.stringify(payload)
      });

      const data = await res.json();
      if (res.status === 400 || data.success === false) {
        setSafetyViolation({
          message: data.error || "Content safety violation detected. Please correct your inputs.",
          violations: data.violations || ["SAFETY_VIOLATION"]
        });
        setReportStep(1); // revert to let them correct it
        return;
      }

      if (data.success) {
        setShowReportModal(false);
        resetReportForm();
        fetchIssues();
        fetchAnalytics();
        fetchProfile(); // refresh points
        if (data.issue) {
          setSelectedIssue(data.issue);
        }
      } else {
        triggerAlert("Submission Error", data.error || "Submission error");
      }
    } catch (err) {
      console.error("Filing report failed:", err);
    } finally {
      setIsSubmittingReport(false);
    }
  };

  const resetReportForm = () => {
    setReportForm({
      title: "",
      description: "",
      category: IssueCategory.OTHER,
      severity: PriorityLevel.MEDIUM,
      lat: 40.7128,
      lng: -74.0060,
      address: "Intersection of 5th Ave and W 17th St, Ward 17",
      photo: "",
      video: "",
      videoMimeType: "",
      voice: "",
      voiceText: "",
      explicitConsent: false,
      usePseudonym: true
    });
    setDuplicateWarning(null);
    setAiPreview(null);
    setSafetyViolation(null);
    setReportStep(1);
    setIsDetectingGPS(false);
    setGpsAutoDetected(false);
  };

  // Simulating Photo capture file upload
  const handlePhotoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      const reader = new FileReader();
      reader.onloadend = () => {
        setReportForm(prev => ({ ...prev, photo: reader.result as string, video: "", videoMimeType: "" }));
      };
      reader.readAsDataURL(file);
    }
  };

  // Video capture file upload
  const handleVideoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      const reader = new FileReader();
      reader.onloadend = () => {
        setReportForm(prev => ({
          ...prev,
          photo: "",
          video: reader.result as string,
          videoMimeType: file.type
        }));
      };
      reader.readAsDataURL(file);
    }
  };

  const handleAvatarUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      const reader = new FileReader();
      reader.onloadend = () => {
        setProfileForm(prev => ({ ...prev, avatar: reader.result as string }));
      };
      reader.readAsDataURL(file);
    }
  };

  const selectPreloadedImage = (imageUrl: string) => {
    let title = "";
    let description = "";
    let category = IssueCategory.OTHER;
    let severity = PriorityLevel.MEDIUM;

    if (imageUrl.includes("photo-1515162305285-0293e4767cc2")) {
      title = "Deep Street Pothole on Main Road";
      description = "A very large and dangerous pothole in the middle of the road causing cars to swerve.";
      category = IssueCategory.POTHOLE;
      severity = PriorityLevel.HIGH;
    } else if (imageUrl.includes("photo-1611284446314-60a58ac0deb9")) {
      title = "Overflowing Garbage Container";
      description = "Public trash bin hasn't been emptied for days. Garbage is spreading on the pavement.";
      category = IssueCategory.GARBAGE_OVERFLOW;
      severity = PriorityLevel.MEDIUM;
    } else if (imageUrl.includes("photo-1509042239860-f550ce710b93")) {
      title = "Broken Streetlight on Dark Lane";
      description = "The primary streetlight on this corner is completely dead, making the lane completely dark at night.";
      category = IssueCategory.STREETLIGHT_OUT;
      severity = PriorityLevel.MEDIUM;
    }

    setReportForm(prev => ({
      ...prev,
      photo: imageUrl,
      video: "",
      videoMimeType: "",
      title: title || prev.title,
      description: description || prev.description,
      category: category || prev.category,
      severity: severity || prev.severity
    }));
  };

  const selectPreloadedVideo = (videoUrl: string, mimeType = "video/mp4") => {
    let title = "";
    let description = "";
    let category = IssueCategory.OTHER;
    let severity = PriorityLevel.MEDIUM;

    if (videoUrl.includes("mov_bbb.mp4")) {
      title = "Active Road Pothole Traffic Hazard (Video)";
      description = "Video showing cars swerving around a deep road fracture/pothole near the main street intersection.";
      category = IssueCategory.POTHOLE;
      severity = PriorityLevel.HIGH;
    } else if (videoUrl.includes("cc0-videos/flower.mp4")) {
      title = "Water Line Pipe Leak (Video)";
      description = "Clean high-pressure water spraying from a damaged public pipe onto the pavement lane.";
      category = IssueCategory.WATER_LEAKAGE;
      severity = PriorityLevel.HIGH;
    } else if (videoUrl.includes("game-footage-cgi-unrelated")) {
      title = "Minecraft Pavement Block Build (Video Game Clip)";
      description = "This is a computer game footage animation clip showing simulated paving blocks inside bedroom environment.";
      category = IssueCategory.OTHER;
      severity = PriorityLevel.LOW;
    }

    setReportForm(prev => ({
      ...prev,
      photo: "",
      video: videoUrl,
      videoMimeType: mimeType,
      title: title || prev.title,
      description: description || prev.description,
      category: category || prev.category,
      severity: severity || prev.severity
    }));
  };

  return (
    <div className={`min-h-screen flex flex-col font-sans transition-colors duration-200 ${darkMode ? "dark bg-slate-950 text-slate-100" : "bg-slate-50 text-slate-900"}`}>
      
      {/* 1. TOP ACTOR CONTROL STRIP */}
      {showSandbox && (
        <div className={`border-b text-xs py-2.5 px-6 flex flex-wrap justify-between items-center gap-3 animate-fade-in ${darkMode ? "bg-slate-900/90 border-slate-800 text-slate-300" : "bg-slate-100 border-slate-200 text-slate-600"}`}>
          <div className="flex items-center gap-2">
            <Shield className="w-4 h-4 text-blue-500 flex-shrink-0" />
            <span className="font-medium">
              <strong className={darkMode ? "text-slate-100" : "text-slate-800"}>Role Sandbox:</strong> Swap user identities below to test distinct role workflows (Citizen features vs. Field worker updates vs. Authority admin graphs).
            </span>
          </div>
          <div className="flex items-center gap-2 flex-wrap">
            {(Object.values(allUsers) as UserProfile[]).map((u: UserProfile) => (
              <button
                key={u.id}
                onClick={() => switchActor(u.id)}
                className={`px-3 py-1 rounded transition-all flex items-center gap-1.5 cursor-pointer text-[11px] ${
                  currentUser?.id === u.id
                    ? "bg-blue-600 text-white shadow-sm font-semibold"
                    : darkMode
                      ? "bg-slate-800 text-slate-300 hover:bg-slate-700 hover:text-white border border-slate-700"
                      : "bg-white text-slate-700 hover:bg-slate-50 hover:text-slate-900 border border-slate-200"
                }`}
              >
                <User className="w-3.5 h-3.5" />
                <span>{u.name} ({u.role.replace("_", " ")})</span>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* MOBILE HEADER (md:hidden) */}
      <header className="md:hidden flex justify-between items-center px-4 py-3 bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 sticky top-0 z-40 shadow-sm transition-colors duration-200">
        <div className="flex items-center gap-2">
          <button
            onClick={() => setMobileMenuOpen(true)}
            className="p-1.5 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg cursor-pointer transition"
            title="Open Menu"
          >
            <Menu className="w-5 h-5" />
          </button>
          <div className="flex items-center gap-2">
            <div className="w-7 h-7 bg-blue-600 rounded-lg flex items-center justify-center text-white font-bold text-lg font-display">C</div>
            <h1 className="text-base font-bold tracking-tight text-slate-800 dark:text-slate-100 font-display leading-none">
              CivicPulse <span className="text-blue-600 dark:text-blue-400">AI</span>
            </h1>
          </div>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            onClick={() => setDarkMode(!darkMode)}
            className="p-2 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg cursor-pointer transition"
            title="Toggle Dark Mode"
          >
            {darkMode ? <Sun className="w-4 h-4 text-amber-500 animate-pulse" /> : <Moon className="w-4 h-4 text-blue-500" />}
          </button>
          <button
            onClick={() => {
              resetReportForm();
              setShowReportModal(true);
            }}
            className="bg-blue-600 hover:bg-blue-700 text-white font-bold px-3 py-1.5 rounded-lg text-xs flex items-center gap-1 transition cursor-pointer shadow-sm shadow-blue-600/15"
          >
            <Plus className="w-3 h-3" />
            <span>Report</span>
          </button>
        </div>
      </header>

      {/* MOBILE DRAWER (Hamburger Slide-Over Menu) */}
      <AnimatePresence>
        {mobileMenuOpen && (
          <>
            {/* Backdrop */}
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setMobileMenuOpen(false)}
              className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs z-50 md:hidden"
            />
            {/* Slide menu */}
            <motion.div
              initial={{ x: "-100%" }}
              animate={{ x: 0 }}
              exit={{ x: "-100%" }}
              transition={{ type: "spring", damping: 25, stiffness: 220 }}
              className="fixed inset-y-0 left-0 w-72 max-w-[85vw] bg-white dark:bg-slate-900 z-55 p-5 flex flex-col justify-between shadow-2xl md:hidden border-r border-slate-200 dark:border-slate-800 transition-colors duration-200"
            >
              {/* Drawer Content */}
              <div>
                <div className="flex justify-between items-center mb-6">
                  <div className="flex items-center gap-2">
                    <div className="w-7 h-7 bg-blue-600 rounded-lg flex items-center justify-center text-white font-bold text-lg font-display">C</div>
                    <span className="font-bold text-sm tracking-tight text-slate-800 dark:text-slate-100 font-display">CivicPulse AI</span>
                  </div>
                  <button
                    onClick={() => setMobileMenuOpen(false)}
                    className="p-1 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg cursor-pointer transition"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>

                {/* USER PROFILE CARD */}
                {!currentUser ? (
                  <div className="bg-slate-50 dark:bg-slate-800/50 p-4 rounded-xl border border-slate-150 dark:border-slate-800 mb-6 flex flex-col items-center text-center gap-2 transition-colors duration-200">
                    <User className="w-8 h-8 text-slate-400 dark:text-slate-500 bg-slate-100 dark:bg-slate-800 p-1.5 rounded-full" />
                    <div>
                      <h4 className="text-xs font-bold text-slate-700 dark:text-slate-200">Anonymous Citizen</h4>
                      <p className="text-[10px] text-slate-500 dark:text-slate-400">Sign in to earn XP & track issues</p>
                    </div>
                    <button
                      onClick={() => {
                        setMobileMenuOpen(false);
                        setAuthError("");
                        setShowAuthModal(true);
                      }}
                      className="w-full bg-blue-600 hover:bg-blue-700 text-white font-semibold py-1.5 rounded-lg text-xs flex items-center justify-center gap-1 transition cursor-pointer shadow-sm"
                    >
                      <User className="w-3.5 h-3.5" />
                      <span>Sign In / Register</span>
                    </button>
                  </div>
                ) : (
                  <div className="bg-slate-50 dark:bg-slate-800/50 p-4 rounded-xl border border-slate-150 dark:border-slate-800 mb-6 flex flex-col gap-3 transition-colors duration-200">
                    <div className="flex items-center gap-2.5">
                      <div className="w-9 h-9 rounded-full bg-slate-200 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 shadow-sm overflow-hidden flex items-center justify-center font-bold text-slate-600 dark:text-slate-300 text-xs flex-shrink-0">
                        {currentUser.avatar ? (
                          <img src={currentUser.avatar} alt={currentUser.name} className="w-full h-full object-cover" />
                        ) : (
                          currentUser.name.substring(0, 2).toUpperCase()
                        )}
                      </div>
                      <div className="min-w-0">
                        <div className="text-xs font-bold text-slate-800 dark:text-slate-100 truncate flex items-center gap-1.5">
                          <span>{currentUser.name}</span>
                        </div>
                        <span className="inline-block mt-0.5 px-1.5 py-0.2 text-[9px] bg-blue-50 dark:bg-blue-900/30 text-blue-700 dark:text-blue-300 border border-blue-100 dark:border-blue-800/50 rounded font-medium">
                          {currentUser.role.replace("_", " ")}
                        </span>
                      </div>
                    </div>
                    <div className="border-t border-slate-150 dark:border-slate-800 pt-2 flex justify-between items-center text-[10px] text-slate-500 dark:text-slate-400">
                      <span>Level {currentUser.level}</span>
                      <span className="font-bold text-slate-700 dark:text-slate-350">{currentUser.xp} XP</span>
                    </div>
                    <div className="w-full bg-slate-200 dark:bg-slate-800 h-1.5 rounded-full overflow-hidden">
                      <div className="bg-blue-600 h-full rounded-full transition-all duration-300" style={{ width: `${Math.min(100, (currentUser.xp % 100))}%` }}></div>
                    </div>
                  </div>
                )}

                {/* NAV MENU */}
                <nav className="flex flex-col gap-1">
                  <button
                    onClick={() => {
                      setActiveTab("dashboard");
                      setMobileMenuOpen(false);
                    }}
                    className={`w-full px-3.5 py-2.5 rounded-lg text-xs font-medium transition-all cursor-pointer flex items-center gap-2.5 border ${
                      activeTab === "dashboard"
                        ? "bg-blue-50 dark:bg-blue-950/40 text-blue-600 dark:text-blue-400 border-blue-100 dark:border-blue-900/50 font-bold"
                        : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-800 border-transparent"
                    }`}
                  >
                    <BarChart3 className="w-4 h-4" />
                    <span>Admin Center</span>
                  </button>
                  <button
                    onClick={() => {
                      setActiveTab("feed");
                      setMobileMenuOpen(false);
                    }}
                    className={`w-full px-3.5 py-2.5 rounded-lg text-xs font-medium transition-all cursor-pointer flex items-center gap-2.5 border ${
                      activeTab === "feed"
                        ? "bg-blue-50 dark:bg-blue-950/40 text-blue-600 dark:text-blue-400 border-blue-100 dark:border-blue-900/50 font-bold"
                        : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-800 border-transparent"
                    }`}
                  >
                    <ListFilter className="w-4 h-4" />
                    <span>Issues Feed</span>
                  </button>
                  <button
                    onClick={() => {
                      setActiveTab("map");
                      setMobileMenuOpen(false);
                    }}
                    className={`w-full px-3.5 py-2.5 rounded-lg text-xs font-medium transition-all cursor-pointer flex items-center gap-2.5 border ${
                      activeTab === "map"
                        ? "bg-blue-50 dark:bg-blue-950/40 text-blue-600 dark:text-blue-400 border-blue-100 dark:border-blue-900/50 font-bold"
                        : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-800 border-transparent"
                    }`}
                  >
                    <MapPin className="w-4 h-4" />
                    <span>Interactive Map</span>
                  </button>
                  <button
                    onClick={() => {
                      setActiveTab("profile");
                      setMobileMenuOpen(false);
                    }}
                    className={`w-full px-3.5 py-2.5 rounded-lg text-xs font-medium transition-all cursor-pointer flex items-center gap-2.5 border ${
                      activeTab === "profile"
                        ? "bg-blue-50 dark:bg-blue-950/40 text-blue-600 dark:text-blue-400 border-blue-100 dark:border-blue-900/50 font-bold"
                        : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-800 border-transparent"
                    }`}
                  >
                    <User className="w-4 h-4" />
                    <span>Citizen Profile</span>
                  </button>
                  {showWorkspaceTab && (
                    <button
                      onClick={() => {
                        setActiveTab("workspace");
                        setMobileMenuOpen(false);
                      }}
                      className={`w-full px-3.5 py-2.5 rounded-lg text-xs font-medium transition-all cursor-pointer flex items-center gap-2.5 border ${
                        activeTab === "workspace"
                          ? "bg-blue-50 dark:bg-blue-950/40 text-blue-600 dark:text-blue-400 border-blue-100 dark:border-blue-900/50 font-bold"
                          : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-800 border-transparent"
                      }`}
                    >
                      <Presentation className="w-4 h-4" />
                      <span>Workspace Hub</span>
                    </button>
                  )}

                  <button
                    onClick={() => {
                      setMobileMenuOpen(false);
                      resetReportForm();
                      setShowReportModal(true);
                    }}
                    className="mt-6 bg-blue-600 hover:bg-blue-700 text-white font-bold w-full py-2.5 rounded-xl text-xs flex items-center justify-center gap-2 transition-all cursor-pointer shadow-md shadow-blue-600/15"
                  >
                    <Plus className="w-4 h-4" />
                    <span>Report New Issue</span>
                  </button>
                </nav>
              </div>

              {/* Drawer Footer controls */}
              <div className="border-t border-slate-150 dark:border-slate-800 pt-4 flex flex-col gap-2">
                <button
                  onClick={() => setDarkMode(!darkMode)}
                  className="w-full flex items-center justify-between px-3.5 py-2 rounded-lg text-xs text-slate-650 dark:text-slate-350 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer transition"
                >
                  <span className="flex items-center gap-2.5">
                    {darkMode ? <Sun className="w-4 h-4 text-amber-500" /> : <Moon className="w-4 h-4 text-blue-500" />}
                    <span>{darkMode ? "Light Mode" : "Dark Mode"}</span>
                  </span>
                  <span className={`w-8 h-4 rounded-full p-0.5 transition-colors ${darkMode ? "bg-blue-600" : "bg-slate-300"}`}>
                    <span className={`block w-3 h-3 rounded-full bg-white transition-transform ${darkMode ? "translate-x-4" : ""}`} />
                  </span>
                </button>

                <button
                  onClick={() => setShowSandbox(!showSandbox)}
                  className={`w-full flex items-center gap-2.5 px-3.5 py-2 rounded-lg text-xs cursor-pointer transition ${showSandbox ? "text-blue-600 dark:text-blue-400 font-bold bg-blue-50/50 dark:bg-blue-950/20" : "text-slate-650 dark:text-slate-350 hover:bg-slate-50 dark:hover:bg-slate-800"}`}
                >
                  <Shield className="w-4 h-4" />
                  <span>Sandbox Controls</span>
                </button>

                {currentUser && (
                  <button
                    onClick={() => {
                      setMobileMenuOpen(false);
                      setCurrentUser(null);
                      setActiveTab("dashboard");
                    }}
                    className="w-full flex items-center gap-2.5 px-3.5 py-2 rounded-lg text-xs text-red-500 hover:bg-red-50 dark:hover:bg-red-950/20 cursor-pointer transition font-medium"
                  >
                    <X className="w-4 h-4" />
                    <span>Sign Out</span>
                  </button>
                )}
              </div>
            </motion.div>
          </>
        )}
      </AnimatePresence>

      {/* MASTER SIDEBAR & PAGE CONTENT AREA CONTAINER */}
      <div className="flex flex-1 flex-col md:flex-row min-h-0">
        
        {/* PERSISTENT DESKTOP SIDEBAR (md:flex) */}
        <aside className="hidden md:flex flex-col w-64 bg-white dark:bg-slate-900 border-r border-slate-200 dark:border-slate-800 p-5 sticky top-0 h-screen justify-between z-30 shadow-xs transition-colors duration-200">
          <div>
            {/* Logo */}
            <div className="flex items-center gap-2.5 mb-6">
              <div className="w-8 h-8 bg-blue-600 rounded-lg flex items-center justify-center text-white font-bold text-xl font-display shadow-md shadow-blue-500/20">C</div>
              <div>
                <h1 className="text-lg font-bold tracking-tight text-slate-800 dark:text-slate-100 font-display leading-none">
                  CivicPulse <span className="text-blue-600 dark:text-blue-400">AI</span>
                </h1>
                <p className="text-[10px] text-slate-500 dark:text-slate-400 mt-1 font-sans">Civic Maintenance Portal</p>
              </div>
            </div>

            {/* USER CARD */}
            {!currentUser ? (
              <div className="bg-slate-50 dark:bg-slate-800/40 p-4 rounded-xl border border-slate-150 dark:border-slate-800 mb-6 flex flex-col items-center text-center gap-2 transition-colors duration-200">
                <User className="w-8 h-8 text-slate-400 dark:text-slate-500 bg-slate-100 dark:bg-slate-800 p-1.5 rounded-full" />
                <div>
                  <h4 className="text-xs font-bold text-slate-700 dark:text-slate-200">Anonymous Citizen</h4>
                  <p className="text-[10px] text-slate-500 dark:text-slate-400">Sign in to earn XP & track issues</p>
                </div>
                <button
                  onClick={() => {
                    setAuthError("");
                    setShowAuthModal(true);
                  }}
                  className="w-full bg-blue-600 hover:bg-blue-700 text-white font-semibold py-1.5 rounded-lg text-xs flex items-center justify-center gap-1 transition cursor-pointer shadow-sm"
                >
                  <User className="w-3.5 h-3.5" />
                  <span>Sign In / Register</span>
                </button>
              </div>
            ) : (
              <div className="bg-slate-50 dark:bg-slate-800/40 p-4 rounded-xl border border-slate-150 dark:border-slate-800 mb-6 flex flex-col gap-3 transition-colors duration-200">
                <div className="flex items-center gap-2.5">
                  <div className="w-9 h-9 rounded-full bg-slate-200 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 shadow-sm overflow-hidden flex items-center justify-center font-bold text-slate-600 dark:text-slate-300 text-xs flex-shrink-0">
                    {currentUser.avatar ? (
                      <img src={currentUser.avatar} alt={currentUser.name} className="w-full h-full object-cover" />
                    ) : (
                      currentUser.name.substring(0, 2).toUpperCase()
                    )}
                  </div>
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-slate-800 dark:text-slate-100 truncate flex items-center gap-1.5">
                      <span>{currentUser.name}</span>
                    </div>
                    <span className="inline-block mt-0.5 px-1.5 py-0.2 text-[9px] bg-blue-50 dark:bg-blue-900/30 text-blue-700 dark:text-blue-300 border border-blue-100 dark:border-blue-800/50 rounded font-medium">
                      {currentUser.role.replace("_", " ")}
                    </span>
                  </div>
                </div>
                <div className="border-t border-slate-150 dark:border-slate-800 pt-2 flex justify-between items-center text-[10px] text-slate-500 dark:text-slate-400">
                  <span>Level {currentUser.level}</span>
                  <span className="font-bold text-slate-700 dark:text-slate-350">{currentUser.xp} XP</span>
                </div>
                <div className="w-full bg-slate-200 dark:bg-slate-800 h-1.5 rounded-full overflow-hidden">
                  <div className="bg-blue-600 h-full rounded-full transition-all duration-300" style={{ width: `${Math.min(100, (currentUser.xp % 100))}%` }}></div>
                </div>
              </div>
            )}

            {/* NAV MENU */}
            <nav className="flex flex-col gap-1">
              <button
                onClick={() => setActiveTab("dashboard")}
                className={`w-full px-3.5 py-2.5 rounded-lg text-xs font-semibold transition-all cursor-pointer flex items-center gap-2.5 border ${
                  activeTab === "dashboard"
                    ? "bg-blue-50 dark:bg-blue-950/40 text-blue-600 dark:text-blue-400 border-blue-100 dark:border-blue-900/50"
                    : "text-slate-650 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-800 border-transparent"
                }`}
              >
                <BarChart3 className="w-4 h-4" />
                <span>Admin Center</span>
              </button>
              <button
                onClick={() => setActiveTab("feed")}
                className={`w-full px-3.5 py-2.5 rounded-lg text-xs font-semibold transition-all cursor-pointer flex items-center gap-2.5 border ${
                  activeTab === "feed"
                    ? "bg-blue-50 dark:bg-blue-950/40 text-blue-600 dark:text-blue-400 border-blue-100 dark:border-blue-900/50"
                    : "text-slate-650 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-800 border-transparent"
                }`}
              >
                <ListFilter className="w-4 h-4" />
                <span>Issues Feed</span>
              </button>
              <button
                onClick={() => setActiveTab("map")}
                className={`w-full px-3.5 py-2.5 rounded-lg text-xs font-semibold transition-all cursor-pointer flex items-center gap-2.5 border ${
                  activeTab === "map"
                    ? "bg-blue-50 dark:bg-blue-950/40 text-blue-600 dark:text-blue-400 border-blue-100 dark:border-blue-900/50"
                    : "text-slate-650 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-800 border-transparent"
                }`}
              >
                <MapPin className="w-4 h-4" />
                <span>Interactive Map</span>
              </button>
              <button
                onClick={() => setActiveTab("profile")}
                className={`w-full px-3.5 py-2.5 rounded-lg text-xs font-semibold transition-all cursor-pointer flex items-center gap-2.5 border ${
                  activeTab === "profile"
                    ? "bg-blue-50 dark:bg-blue-950/40 text-blue-600 dark:text-blue-400 border-blue-100 dark:border-blue-900/50"
                    : "text-slate-650 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-800 border-transparent"
                }`}
              >
                <User className="w-4 h-4" />
                <span>Citizen Profile</span>
              </button>
              {showWorkspaceTab && (
                <button
                  onClick={() => setActiveTab("workspace")}
                  className={`w-full px-3.5 py-2.5 rounded-lg text-xs font-semibold transition-all cursor-pointer flex items-center gap-2.5 border ${
                    activeTab === "workspace"
                      ? "bg-blue-50 dark:bg-blue-950/40 text-blue-600 dark:text-blue-400 border-blue-100 dark:border-blue-900/50"
                      : "text-slate-650 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-800 border-transparent"
                  }`}
                >
                  <Presentation className="w-4 h-4" />
                  <span>Workspace Hub</span>
                </button>
              )}

              <button
                onClick={() => {
                  resetReportForm();
                  setShowReportModal(true);
                }}
                className="mt-6 bg-blue-600 hover:bg-blue-700 text-white font-bold w-full py-2.5 rounded-xl text-xs flex items-center justify-center gap-2 transition-all cursor-pointer shadow-md shadow-blue-600/15 active:scale-95"
              >
                <Plus className="w-4 h-4" />
                <span>Report New Issue</span>
              </button>
            </nav>
          </div>

          {/* Desktop Sidebar Footer */}
          <div className="border-t border-slate-150 dark:border-slate-800 pt-4 flex flex-col gap-1.5">
            <button
              onClick={() => setDarkMode(!darkMode)}
              className="w-full flex items-center justify-between px-3 py-1.5 rounded-lg text-xs text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer transition"
            >
              <span className="flex items-center gap-2">
                {darkMode ? <Sun className="w-3.5 h-3.5 text-amber-500" /> : <Moon className="w-3.5 h-3.5 text-blue-500" />}
                <span>{darkMode ? "Light Mode" : "Dark Mode"}</span>
              </span>
              <span className={`w-7 h-4 rounded-full p-0.5 transition-colors ${darkMode ? "bg-blue-600" : "bg-slate-300"}`}>
                <span className={`block w-3 h-3 rounded-full bg-white transition-transform ${darkMode ? "translate-x-3" : ""}`} />
              </span>
            </button>

            <button
              onClick={() => setShowSandbox(!showSandbox)}
              className={`w-full flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs cursor-pointer transition ${showSandbox ? "text-blue-600 dark:text-blue-400 font-bold bg-blue-50/50 dark:bg-blue-950/10" : "text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800"}`}
            >
              <Shield className="w-3.5 h-3.5" />
              <span>Sandbox Controls</span>
            </button>

            {currentUser && (
              <button
                onClick={() => {
                  setCurrentUser(null);
                  setActiveTab("dashboard");
                }}
                className="w-full flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs text-red-500 hover:bg-red-50 dark:hover:bg-red-950/10 cursor-pointer transition font-semibold"
              >
                <X className="w-3.5 h-3.5" />
                <span>Sign Out</span>
              </button>
            )}
          </div>
        </aside>

        {/* WORKSPACE AREA (SCROLLABLE RIGHT/MAIN CONTENT) */}
        <div className="flex-1 min-w-0 flex flex-col min-h-0">
          <main className="flex-1 max-w-7xl w-full mx-auto p-4 md:p-6 grid grid-cols-1 lg:grid-cols-12 gap-6">
        
        {/* LEFT COLUMN: PRIMARY WORKSPACES */}
        <div className="lg:col-span-8 flex flex-col gap-6">
          
          {/* TAB 1: ISSUES FEED */}
          {activeTab === "feed" && (
            <div className="flex flex-col gap-4">
              
              {/* FEED SEARCH & FILTERS CONTROLS */}
              <div className="bg-white border border-slate-200 p-4 rounded-xl flex flex-col gap-3 shadow-sm">
                <div className="flex gap-2">
                  <div className="relative flex-1">
                    <span className="absolute inset-y-0 left-3 flex items-center text-slate-400">
                      <Filter className="w-4 h-4" />
                    </span>
                    <input
                      type="text"
                      placeholder="Search active potholes, leakages, streetlight outages..."
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      className="w-full bg-slate-50 border border-slate-200 rounded-lg pl-9 pr-4 py-2 text-sm text-slate-800 placeholder-slate-400 focus:outline-none focus:border-blue-500"
                    />
                  </div>
                  <button
                    onClick={() => {
                      resetReportForm();
                      setShowReportModal(true);
                    }}
                    className="bg-blue-600 hover:bg-blue-700 text-white font-semibold px-4 py-2 rounded-lg text-sm flex items-center gap-1.5 transition shadow-lg shadow-blue-600/10 cursor-pointer animate-fade-in"
                  >
                    <Plus className="w-4 h-4" />
                    <span>Report Issue</span>
                  </button>
                </div>

                <div className="flex flex-wrap gap-2 text-xs text-slate-700">
                  <div className="flex items-center gap-1.5 bg-slate-50 px-2.5 py-1.5 rounded-md border border-slate-200">
                    <span className="text-slate-500">Category:</span>
                    <select
                      value={categoryFilter}
                      onChange={(e) => setCategoryFilter(e.target.value)}
                      className="bg-transparent border-none text-slate-800 focus:outline-none cursor-pointer"
                    >
                      <option value="ALL" className="bg-white text-slate-800">All Categories</option>
                      {Object.values(IssueCategory).map((cat) => (
                        <option key={cat} value={cat} className="bg-white text-slate-800">{cat.replace("_", " ")}</option>
                      ))}
                    </select>
                  </div>

                  <div className="flex items-center gap-1.5 bg-slate-50 px-2.5 py-1.5 rounded-md border border-slate-200">
                    <span className="text-slate-500">Status:</span>
                    <select
                      value={statusFilter}
                      onChange={(e) => setStatusFilter(e.target.value)}
                      className="bg-transparent border-none text-slate-800 focus:outline-none cursor-pointer"
                    >
                      <option value="ALL" className="bg-white text-slate-800">All Statuses</option>
                      {Object.values(IssueStatus).map((st) => (
                        <option key={st} value={st} className="bg-white text-slate-800">{st}</option>
                      ))}
                    </select>
                  </div>

                  <div className="flex items-center gap-1.5 bg-slate-50 px-2.5 py-1.5 rounded-md border border-slate-200">
                    <span className="text-slate-500">Priority:</span>
                    <select
                      value={priorityFilter}
                      onChange={(e) => setPriorityFilter(e.target.value)}
                      className="bg-transparent border-none text-slate-800 focus:outline-none cursor-pointer"
                    >
                      <option value="ALL" className="bg-white text-slate-800">All Priorities</option>
                      {Object.values(PriorityLevel).map((p) => (
                        <option key={p} value={p} className="bg-white text-slate-800">{p}</option>
                      ))}
                    </select>
                  </div>
                </div>
              </div>

              {/* ISSUES LIST GRID */}
              <div className="flex flex-col gap-4">
                {issues.length === 0 ? (
                  <div className="bg-white border border-dashed border-slate-300 py-12 text-center rounded-xl shadow-sm">
                    <AlertTriangle className="w-10 h-10 text-slate-400 mx-auto mb-2" />
                    <p className="text-slate-700 font-semibold text-sm">No reported civic issues found</p>
                    <p className="text-slate-500 text-xs mt-1">Adjust filters or create a new issue to test classification.</p>
                  </div>
                ) : (
                  issues.map((issue) => {
                    const isVoted = currentUser && issue.votesUsers.includes(currentUser.id);
                    return (
                      <motion.div
                        key={issue.id}
                        layout
                        initial={{ opacity: 0, y: 10 }}
                        animate={{ opacity: 1, y: 0 }}
                        onClick={() => setSelectedIssue(issue)}
                        className={`p-4 bg-white rounded-xl border transition-all hover:border-slate-300 cursor-pointer flex flex-col sm:flex-row gap-4 shadow-sm ${
                          selectedIssue?.id === issue.id ? "border-blue-600 shadow-md ring-1 ring-blue-500/30" : "border-slate-200"
                        }`}
                      >
                        {/* Image Preview thumbnail with Face Blurring indicator */}
                        <div className="w-full sm:w-36 h-24 bg-slate-100 rounded-lg overflow-hidden border border-slate-200 relative flex-shrink-0">
                          <img
                            src={issue.mediaUrl}
                            alt={issue.title}
                            className="w-full h-full object-cover"
                            referrerPolicy="no-referrer"
                          />
                          {issue.blurApplied && (
                            <div className="absolute top-1.5 left-1.5 bg-white/90 backdrop-blur px-1.5 py-0.5 rounded text-[8px] text-blue-600 border border-blue-200 flex items-center gap-0.5 font-mono">
                              <EyeOff className="w-2.5 h-2.5" />
                              <span>FACE BLURRED</span>
                            </div>
                          )}
                          <div className="absolute bottom-1.5 left-1.5 bg-slate-900/70 backdrop-blur px-1.5 py-0.5 rounded text-[8px] text-white font-medium">
                            Confidence {Math.round(issue.confidenceScore * 100)}%
                          </div>
                        </div>

                        {/* Issue Details summary */}
                        <div className="flex-1 flex flex-col justify-between">
                          <div>
                            <div className="flex flex-wrap justify-between items-start gap-2 mb-1">
                              <span className={`px-1.5 py-0.5 rounded text-[10px] font-bold uppercase ${
                                issue.priority === PriorityLevel.CRITICAL
                                  ? "bg-red-100 text-red-600"
                                  : issue.priority === PriorityLevel.HIGH
                                  ? "bg-amber-100 text-amber-600"
                                  : "bg-slate-100 text-slate-600"
                              }`}>
                                {issue.priority} Priority
                              </span>
                              <div className="text-slate-500 text-xs flex items-center gap-1 font-mono">
                                <Clock className="w-3.5 h-3.5 text-slate-400" />
                                <span>{new Date(issue.createdAt).toLocaleDateString()}</span>
                              </div>
                            </div>

                            <h3 className="text-sm font-bold text-slate-800 hover:text-blue-600 transition-colors line-clamp-1 font-display">
                              {issue.title}
                            </h3>
                            <p className="text-xs text-slate-500 line-clamp-2 mt-1">
                              {issue.description}
                            </p>
                          </div>

                          {/* Footers */}
                          <div className="flex flex-wrap justify-between items-center gap-2 mt-3 pt-2 border-t border-slate-100 text-xs text-slate-500">
                            <div className="flex items-center gap-1.5">
                              <MapPin className="w-3.5 h-3.5 text-slate-400" />
                              <span className="line-clamp-1 max-w-[180px]">{issue.location.address}</span>
                            </div>

                            <div className="flex items-center gap-3">
                              {/* Status color coded tag */}
                              <span className={`text-[10px] uppercase font-bold tracking-wider px-2 py-0.5 rounded-full ${
                                issue.status === IssueStatus.OPEN
                                  ? "bg-blue-100 text-blue-700 border border-blue-200"
                                  : issue.status === IssueStatus.ASSIGNED
                                  ? "bg-purple-100 text-purple-700 border border-purple-200"
                                  : issue.status === IssueStatus.IN_PROGRESS
                                  ? "bg-amber-100 text-amber-700 border border-amber-200"
                                  : issue.status === IssueStatus.RESOLVED
                                  ? "bg-emerald-100 text-emerald-700 border border-emerald-200"
                                  : issue.status === IssueStatus.VERIFIED
                                  ? "bg-green-100 text-green-700 border border-green-200"
                                  : issue.status === IssueStatus.REJECTED
                                  ? "bg-red-100 text-red-700 border border-red-200"
                                  : issue.status === IssueStatus.SPAM
                                  ? "bg-rose-100 text-rose-800 border border-rose-200"
                                  : "bg-slate-100 text-slate-700 border border-slate-200"
                              }`}>
                                {issue.status}
                              </span>

                              {/* Upvotes counter indicator */}
                              <button
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleVote(issue.id);
                                }}
                                className={`flex items-center gap-1 px-2 py-1 rounded transition cursor-pointer ${
                                  isVoted ? "bg-blue-100 text-blue-700 font-bold" : "hover:bg-slate-100 text-slate-500 hover:text-slate-800"
                                }`}
                              >
                                <ThumbsUp className="w-3.5 h-3.5" />
                                <span>{issue.votesCount}</span>
                              </button>
                            </div>
                          </div>
                        </div>
                      </motion.div>
                    );
                  })
                )}
              </div>
            </div>
          )}

          {/* TAB 2: INTERACTIVE CUSTOM SVG VECTOR MAP */}
          {activeTab === "map" && (
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 rounded-xl flex flex-col gap-4 shadow-sm">
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
                <div>
                  <h3 className="text-sm font-bold text-slate-800 dark:text-slate-100 font-display">Interactive Metropolis Geographical Grid</h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">Click on highlight zones to view complaints, select markers, or click anywhere to report at that spot.</p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    onClick={() => {
                      setRoutePlannerActive(prev => !prev);
                      if (!routePlannerActive) {
                        setRouteStartCoord({ lat: 40.7112, lng: -74.0110 }); // Central Station
                        setRouteEndCoord({ lat: 40.7152, lng: -74.0062 }); // General Hospital
                        setSelectingRoutePoint(null);
                      }
                    }}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold transition flex items-center gap-1.5 border cursor-pointer ${
                      routePlannerActive 
                        ? "bg-blue-600 border-blue-600 text-white shadow-xs hover:bg-blue-700" 
                        : "bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700"
                    }`}
                  >
                    <Navigation className={`w-3.5 h-3.5 ${routePlannerActive ? "animate-pulse" : ""}`} />
                    <span>{routePlannerActive ? "Disable Route Planner" : "Route Journey Safety Planner"}</span>
                  </button>
                  
                  <div className="bg-blue-50 dark:bg-blue-950/40 border border-blue-100 dark:border-blue-900/40 px-3 py-1.5 rounded-lg text-[11px] text-blue-700 dark:text-blue-300 font-semibold flex items-center gap-1.5 shadow-xs animate-pulse">
                    <MapPin className="w-3.5 h-3.5 text-blue-500 flex-shrink-0" />
                    <span>Click grid to pin/report!</span>
                  </div>
                </div>
              </div>

              {/* Grid split layout if route planner is active */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
                {/* Map Panel Column */}
                <div className={`flex flex-col gap-3 ${routePlannerActive ? "lg:col-span-8" : "lg:col-span-12"}`}>
                  
                  {/* Map Mode & Zoom/Pan Controls Toolbar */}
                  <div className="flex flex-wrap items-center justify-between gap-3 bg-slate-50 dark:bg-slate-950 p-3 rounded-xl border border-slate-200 dark:border-slate-800">
                    {/* Left: Map Mode Toggle */}
                    <div className="flex items-center gap-2">
                      <span className="text-[10px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider">Map Style:</span>
                      <div className="inline-flex rounded-lg bg-slate-250 dark:bg-slate-800 p-0.5 border border-slate-200 dark:border-slate-700">
                        <button
                          onClick={() => setMapMode("vector")}
                          className={`px-3 py-1.5 rounded-md text-[11px] font-bold transition flex items-center gap-1.5 cursor-pointer ${
                            mapMode === "vector"
                              ? "bg-white dark:bg-slate-700 text-blue-600 dark:text-blue-400 shadow-xs"
                              : "text-slate-600 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200"
                          }`}
                        >
                          <Map className="w-3.5 h-3.5" />
                          <span>Vector Grid</span>
                        </button>
                        <button
                          onClick={() => setMapMode("satellite")}
                          className={`px-3 py-1.5 rounded-md text-[11px] font-bold transition flex items-center gap-1.5 cursor-pointer ${
                            mapMode === "satellite"
                              ? "bg-white dark:bg-slate-700 text-blue-600 dark:text-blue-400 shadow-xs"
                              : "text-slate-600 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200"
                          }`}
                        >
                          <Globe className="w-3.5 h-3.5" />
                          <span>Satellite View</span>
                        </button>
                      </div>
                    </div>

                    {/* Right: Zoom & Pan Controls */}
                    <div className="flex flex-wrap items-center gap-3">
                      {/* Panning Controls */}
                      <div className="flex items-center gap-1 bg-slate-200 dark:bg-slate-800 rounded-lg p-0.5 border border-slate-200 dark:border-slate-700">
                        <button
                          onClick={() => handlePan("left")}
                          disabled={mapZoom === 1}
                          className="p-1.5 rounded hover:bg-white dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 disabled:opacity-40 transition cursor-pointer"
                          title="Pan Left"
                        >
                          <ArrowLeft className="w-3.5 h-3.5" />
                        </button>
                        <button
                          onClick={() => handlePan("up")}
                          disabled={mapZoom === 1}
                          className="p-1.5 rounded hover:bg-white dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 disabled:opacity-40 transition cursor-pointer"
                          title="Pan Up"
                        >
                          <ArrowUp className="w-3.5 h-3.5" />
                        </button>
                        <button
                          onClick={() => handlePan("down")}
                          disabled={mapZoom === 1}
                          className="p-1.5 rounded hover:bg-white dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 disabled:opacity-40 transition cursor-pointer"
                          title="Pan Down"
                        >
                          <ArrowDown className="w-3.5 h-3.5" />
                        </button>
                        <button
                          onClick={() => handlePan("right")}
                          disabled={mapZoom === 1}
                          className="p-1.5 rounded hover:bg-white dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 disabled:opacity-40 transition cursor-pointer"
                          title="Pan Right"
                        >
                          <ArrowRight className="w-3.5 h-3.5" />
                        </button>
                      </div>

                      {/* Zoom Controls */}
                      <div className="flex items-center gap-1 bg-slate-200 dark:bg-slate-800 rounded-lg p-0.5 border border-slate-200 dark:border-slate-700">
                        <button
                          onClick={handleZoomOut}
                          disabled={mapZoom <= 1}
                          className="px-2.5 py-1.5 rounded hover:bg-white dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 disabled:opacity-40 transition font-bold text-[10px] cursor-pointer flex items-center gap-1"
                          title="Zoom Out"
                        >
                          <Minus className="w-3.5 h-3.5" />
                          <span>{Math.round(mapZoom * 100)}%</span>
                        </button>
                        <button
                          onClick={handleZoomIn}
                          disabled={mapZoom >= 4}
                          className="px-2 py-1.5 rounded hover:bg-white dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 disabled:opacity-40 transition font-bold text-xs cursor-pointer flex items-center gap-1"
                          title="Zoom In"
                        >
                          <Plus className="w-3.5 h-3.5" />
                        </button>
                      </div>

                      {/* Reset/Center Button */}
                      {(mapZoom > 1 || mapPanX !== 0 || mapPanY !== 0) && (
                        <button
                          onClick={resetMap}
                          className="px-2.5 py-1.5 rounded-lg text-[10px] font-bold bg-slate-200 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-red-50 dark:hover:bg-red-950 hover:text-red-600 dark:hover:text-red-400 transition cursor-pointer flex items-center gap-1 shadow-xs"
                        >
                          <RefreshCw className="w-3 h-3" />
                          <span>Center</span>
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Visual custom vector SVG mapping frame */}
                  <div className={`relative border rounded-xl overflow-hidden aspect-[16/10] flex items-center justify-center p-0 shadow-lg ${
                    mapMode === "satellite" 
                      ? "bg-[#0b101c] border-slate-800 shadow-slate-950/40" 
                      : "bg-[#e5e3df] border-slate-200"
                  }`}>
                    <svg 
                      viewBox={`${baseViewX} ${baseViewY} ${viewWidth} ${viewHeight}`}
                      className="w-full h-full text-slate-400 cursor-crosshair select-none transition-all duration-300 ease-out"
                      onClick={onMapSvgClick}
                    >
                      <defs>
                        {/* Grid Pattern */}
                        <pattern id="gridPattern" width="40" height="40" patternUnits="userSpaceOnUse">
                          <path 
                            d="M 40 0 L 0 0 0 40" 
                            fill="none" 
                            stroke={mapMode === "satellite" ? "rgba(56,189,248,0.06)" : "rgba(148,163,184,0.15)"} 
                            strokeWidth="1" 
                          />
                        </pattern>
                      </defs>

                      {/* Satellite background layers */}
                      {mapMode === "satellite" ? (
                        <>
                          {/* Satellite Void/Ocean base texture */}
                          <rect width="800" height="500" fill="#090e1a" />
                          <rect width="800" height="500" fill="url(#gridPattern)" />

                          {/* River / Water Canal */}
                          <path 
                            d="M -50 400 Q 200 440 500 340 T 850 300 L 850 550 L -50 550 Z" 
                            fill="#0b2447" 
                            opacity="0.9" 
                          />
                          <path 
                            d="M -50 400 Q 200 440 500 340 T 850 300" 
                            fill="none" 
                            stroke="#1d4ed8" 
                            strokeWidth="4" 
                            opacity="0.5" 
                          />
                          <path 
                            d="M -50 405 Q 200 445 500 345 T 850 305" 
                            fill="none" 
                            stroke="#0ea5e9" 
                            strokeWidth="1" 
                            opacity="0.3" 
                            strokeDasharray="4,8"
                          />

                          {/* Green Canopy / Forestation Zones */}
                          <path 
                            d="M 120 70 Q 200 40 280 100 T 420 90 L 320 210 Z" 
                            fill="#143c22" 
                            opacity="0.65" 
                          />
                          <path 
                            d="M 580 390 Q 660 330 730 410 T 850 430 L 720 495 Z" 
                            fill="#11321c" 
                            opacity="0.6" 
                          />

                          {/* Digital Scanning Grid Radar overlay */}
                          <circle cx="400" cy="250" r="220" fill="none" stroke="rgba(14,165,233,0.03)" strokeWidth="1" />
                          <circle cx="400" cy="250" r="140" fill="none" stroke="rgba(14,165,233,0.04)" strokeWidth="1" strokeDasharray="3,6" />
                          
                          {/* Major Roads / Expressway Grid Line overlay */}
                          <path d="M 50 0 L 50 500" stroke="rgba(245,158,11,0.22)" strokeWidth="2.5" fill="none" />
                          <path d="M 350 0 L 300 500" stroke="rgba(245,158,11,0.2)" strokeWidth="2" fill="none" />
                          <path d="M 700 0 L 750 500" stroke="rgba(245,158,11,0.18)" strokeWidth="2" fill="none" />
                          <path d="M 0 250 L 800 300" stroke="rgba(245,158,11,0.26)" strokeWidth="3.5" strokeDasharray="6,4" fill="none" />
                          <path d="M 0 450 L 800 450" stroke="rgba(56,189,248,0.25)" strokeWidth="2" fill="none" />

                          {/* HUD Border markings */}
                          <text x="12" y="24" className="fill-slate-600 font-mono text-[8px] font-bold">LAT: 40.7128° N</text>
                          <text x="12" y="488" className="fill-slate-600 font-mono text-[8px] font-bold">LNG: -74.0060° W</text>
                          <text x="710" y="24" className="fill-sky-500/40 font-mono text-[8px] font-bold">SATELLITE_LINK</text>
                        </>
                      ) : (
                        <>
                          {/* Standard Clean Vector Grid */}
                          <rect width="100%" height="100%" fill="url(#gridPattern)" />
                        </>
                      )}

                      {/* Ward 17 - Central Plaza (Polygon) */}
                      <path
                        d="M 50 50 L 350 50 L 300 300 L 50 250 Z"
                        fill={mapMode === "satellite" ? "rgba(6,182,212,0.11)" : "rgba(59,130,246,0.08)"}
                        stroke={mapMode === "satellite" ? "rgba(6,182,212,0.5)" : "rgba(59,130,246,0.4)"}
                        strokeWidth={mapMode === "satellite" ? "1.5" : "2"}
                        className="hover:fill-blue-500/15 transition-colors duration-200 cursor-pointer"
                      />
                      <text 
                        x="140" 
                        y="120" 
                        className={`text-xs font-bold font-display pointer-events-none ${
                          mapMode === "satellite" ? "fill-cyan-400 opacity-90" : "fill-blue-700"
                        }`}
                      >
                        Ward 17 (Central Plaza)
                      </text>
                      <circle cx="160" cy="140" r="28" fill={mapMode === "satellite" ? "rgba(6,182,212,0.12)" : "rgba(59,130,246,0.15)"} className="animate-pulse pointer-events-none" />

                      {/* Ward 9 - Sensitive District (Polygon) */}
                      <path
                        d="M 350 50 L 750 100 L 700 350 L 300 300 Z"
                        fill={mapMode === "satellite" ? "rgba(244,63,94,0.11)" : "rgba(239, 68, 68, 0.08)"}
                        stroke={mapMode === "satellite" ? "rgba(244,63,94,0.5)" : "rgba(239, 68, 68, 0.4)"}
                        strokeWidth={mapMode === "satellite" ? "1.5" : "2"}
                        className="hover:fill-red-500/15 transition-colors duration-200 cursor-pointer"
                      />
                      <text 
                        x="510" 
                        y="160" 
                        className={`text-xs font-bold font-display pointer-events-none ${
                          mapMode === "satellite" ? "fill-rose-400 opacity-90" : "fill-red-700"
                        }`}
                      >
                        Ward 9 (Hospital & Schools)
                      </text>
                      <circle cx="530" cy="180" r="42" fill={mapMode === "satellite" ? "rgba(244,63,94,0.08)" : "rgba(239, 68, 68, 0.1)"} className="animate-pulse pointer-events-none" />

                      {/* Ward 12 - Metro Transit (Polygon) */}
                      <path
                        d="M 50 250 L 300 300 L 400 450 L 50 450 Z"
                        fill={mapMode === "satellite" ? "rgba(168,85,247,0.11)" : "rgba(168, 85, 247, 0.08)"}
                        stroke={mapMode === "satellite" ? "rgba(168,85,247,0.5)" : "rgba(168, 85, 247, 0.4)"}
                        strokeWidth={mapMode === "satellite" ? "1.5" : "2"}
                        className="hover:fill-purple-500/15 transition-colors duration-200 cursor-pointer"
                      />
                      <text 
                        x="130" 
                        y="370" 
                        className={`text-xs font-bold font-display pointer-events-none ${
                          mapMode === "satellite" ? "fill-purple-400 opacity-90" : "fill-purple-750"
                        }`}
                      >
                        Ward 12 (Metro Hub)
                      </text>

                      {/* Ward 22 - Industrial (Polygon) */}
                      <path
                        d="M 300 300 L 700 350 L 750 450 L 400 450 Z"
                        fill={mapMode === "satellite" ? "rgba(16,185,129,0.06)" : "rgba(100, 116, 139, 0.05)"}
                        stroke={mapMode === "satellite" ? "rgba(16,185,129,0.4)" : "rgba(100, 116, 139, 0.3)"}
                        strokeWidth="1.5"
                        className="hover:fill-slate-500/10 transition-colors duration-200 cursor-pointer"
                      />
                      <text 
                        x="520" 
                        y="410" 
                        className={`text-xs font-bold font-display pointer-events-none ${
                          mapMode === "satellite" ? "fill-emerald-400 opacity-90" : "fill-slate-600"
                        }`}
                      >
                        Ward 22 (Industrial Corridor)
                      </text>

                      {/* Safe Journey Path Overlay inside the SVG Map */}
                      {routePlannerActive && routeStartCoord && routeEndCoord && (() => {
                        const sLatF = (routeStartCoord.lat - 40.7100) / 0.0060;
                        const sLngF = (routeStartCoord.lng - (-74.0120)) / 0.0080;
                        const sX = 100 + sLngF * 600;
                        const sY = 400 - sLatF * 300;

                        const eLatF = (routeEndCoord.lat - 40.7100) / 0.0060;
                        const eLngF = (routeEndCoord.lng - (-74.0120)) / 0.0080;
                        const eX = 100 + eLngF * 600;
                        const eY = 400 - eLatF * 300;

                        return (
                          <>
                            {/* Route corridor translucent glow */}
                            <line 
                              x1={sX} y1={sY} x2={eX} y2={eY} 
                              stroke="rgba(59, 130, 246, 0.15)" 
                              strokeWidth="35" 
                              strokeLinecap="round" 
                              className="pointer-events-none"
                            />
                            {/* Pulse background route line */}
                            <line 
                              x1={sX} y1={sY} x2={eX} y2={eY} 
                              stroke="#3b82f6" 
                              strokeWidth="8" 
                              strokeLinecap="round" 
                              opacity="0.35" 
                              className="pointer-events-none animate-pulse"
                            />
                            {/* Core routing vector line */}
                            <line 
                              x1={sX} y1={sY} x2={eX} y2={eY} 
                              stroke="#2563eb" 
                              strokeWidth="3.5" 
                              strokeLinecap="round" 
                              strokeDasharray="8,6" 
                              className="pointer-events-none"
                            />

                            {/* Start Point Pin */}
                            <g className="pointer-events-none">
                              <circle cx={sX} cy={sY} r="14" fill="none" stroke="#10b981" strokeWidth="1.5" className="animate-ping" />
                              <circle cx={sX} cy={sY} r="7" fill="#10b981" stroke="#ffffff" strokeWidth="2" />
                              <rect x={sX - 18} y={sY - 26} width="36" height="13" rx="3" fill="#10b981" stroke="#ffffff" strokeWidth="1" />
                              <text x={sX} y={sY - 17} textAnchor="middle" className="text-[8px] font-black fill-white uppercase font-sans">START</text>
                            </g>

                            {/* End Point Pin */}
                            <g className="pointer-events-none">
                              <circle cx={eX} cy={eY} r="14" fill="none" stroke="#a855f7" strokeWidth="1.5" className="animate-ping" />
                              <circle cx={eX} cy={eY} r="7" fill="#a855f7" stroke="#ffffff" strokeWidth="2" />
                              <rect x={eX - 16} y={eY - 26} width="32" height="13" rx="3" fill="#a855f7" stroke="#ffffff" strokeWidth="1" />
                              <text x={eX} y={eY - 17} textAnchor="middle" className="text-[8px] font-black fill-white uppercase font-sans">END</text>
                            </g>
                          </>
                        );
                      })()}

                      {/* Issue Map Pins (Dynamic plotted pins based on latitude/longitude simulations) */}
                      {issues.map((issue, idx) => {
                        const latFactor = (issue.location.lat - 40.7100) / 0.0060;
                        const lngFactor = (issue.location.lng - (-74.0120)) / 0.0080;
                        
                        const x = 100 + lngFactor * 600;
                        const y = 400 - latFactor * 300;

                        const isSelected = selectedIssue?.id === issue.id;

                        // Check if this specific issue lies along the planned route
                        const isDangerOnRoute = routePlannerActive && routeStartCoord && routeEndCoord && 
                          (getDistanceToSegment(issue.location, routeStartCoord, routeEndCoord) <= 120) &&
                          issue.status !== IssueStatus.RESOLVED && issue.status !== IssueStatus.VERIFIED && issue.status !== IssueStatus.CLOSED;

                        return (
                          <g
                            key={issue.id}
                            className="cursor-pointer"
                            onClick={(e) => {
                              e.stopPropagation();
                              setSelectedIssue(issue);
                            }}
                          >
                            {/* Danger halo warning ring for active route planner safety hazards */}
                            {isDangerOnRoute && (
                              <circle 
                                cx={x} 
                                cy={y} 
                                r="18" 
                                fill="none" 
                                stroke="#f59e0b" 
                                strokeWidth="2" 
                                strokeDasharray="4,3" 
                                className="animate-spin" 
                              />
                            )}

                            {/* Glow halo for high priority */}
                            {issue.priority === PriorityLevel.CRITICAL && (
                              <circle cx={x} cy={y} r="15" fill="rgba(239, 68, 68, 0.35)" className="animate-ping" />
                            )}
                            {/* Pin base */}
                            <circle
                              cx={x}
                              cy={y}
                              r={isSelected ? 10 : 7}
                              fill={
                                issue.status === IssueStatus.RESOLVED || issue.status === IssueStatus.VERIFIED
                                  ? "#10b981"
                                  : issue.priority === PriorityLevel.CRITICAL
                                  ? "#ef4444"
                                  : issue.priority === PriorityLevel.HIGH
                                  ? "#f59e0b"
                                  : "#3b82f6"
                              }
                              stroke="#ffffff"
                              strokeWidth="2.5"
                            />
                            {/* Category label indicator abbreviation */}
                            <text 
                              x={x} 
                              y={y - 12} 
                              textAnchor="middle" 
                              className={`text-[9px] font-bold px-1.5 py-0.5 rounded shadow border font-sans ${
                                mapMode === "satellite"
                                  ? "fill-slate-100 bg-slate-900 border-slate-700"
                                  : "fill-slate-800 bg-white border-slate-200"
                              }`}
                            >
                              {issue.category.substring(0, 4).toUpperCase()}
                            </text>
                          </g>
                        );
                      })}
                    </svg>

                    {/* Floating Navigation Compass Indicator for style */}
                    <div className="absolute top-3 right-3 flex flex-col items-center justify-center p-2 rounded-full border border-slate-200 dark:border-slate-800 bg-white/90 dark:bg-slate-950/90 shadow-md backdrop-blur select-none pointer-events-none">
                      <div className="text-[8px] font-bold text-slate-500 font-mono tracking-wider mb-0.5">N</div>
                      <div className="w-3.5 h-3.5 border-t border-slate-400 relative">
                        <span className="absolute left-[3px] top-0 w-[1px] h-3.5 bg-red-500" />
                      </div>
                    </div>

                    {/* Legend panel */}
                    <div className="absolute bottom-3 left-3 bg-white/95 dark:bg-slate-950/95 backdrop-blur shadow-md p-3 rounded-lg border border-slate-200 dark:border-slate-800 text-[10px] flex flex-col gap-1.5 font-sans">
                      <div className="text-slate-500 dark:text-slate-400 font-bold border-b border-slate-100 dark:border-slate-800 pb-1 mb-1 font-display tracking-wider">LEGEND</div>
                      <div className="flex items-center gap-2">
                        <span className="w-2.5 h-2.5 bg-red-500 rounded-full"></span>
                        <span className="text-slate-700 dark:text-slate-300 font-medium">Critical Priority</span>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="w-2.5 h-2.5 bg-amber-500 rounded-full"></span>
                        <span className="text-slate-700 dark:text-slate-300 font-medium">High Priority</span>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="w-2.5 h-2.5 bg-blue-500 rounded-full"></span>
                        <span className="text-slate-700 dark:text-slate-300 font-medium">Medium/Low Priority</span>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="w-2.5 h-2.5 bg-emerald-500 rounded-full"></span>
                        <span className="text-slate-700 dark:text-slate-300 font-medium">Resolved / Closed</span>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Right: Route Journey Planner Panel */}
                {routePlannerActive && (
                  <div className="lg:col-span-4 flex flex-col gap-4 bg-slate-50/50 dark:bg-slate-950/20 p-4 rounded-xl border border-slate-200 dark:border-slate-800 h-fit">
                    <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-2">
                      <div className="flex items-center gap-1.5 text-blue-600 dark:text-blue-400">
                        <Navigation className="w-4 h-4" />
                        <h4 className="font-bold text-xs uppercase tracking-wider font-display">Route Safety Auditor</h4>
                      </div>
                      <button 
                        onClick={() => {
                          setRoutePlannerActive(false);
                          setRouteStartCoord(null);
                          setRouteEndCoord(null);
                          setSelectingRoutePoint(null);
                        }}
                        className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 p-1 rounded-md transition cursor-pointer"
                        title="Close Planner"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>

                    <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
                      Select landmarks or click directly on the map grid to set your start and end coordinates. The auditor will plot your path and flag active civic defects along the route.
                    </p>

                    {/* Start & End Controls */}
                    <div className="flex flex-col gap-2.5 bg-white dark:bg-slate-900 p-3 rounded-xl border border-slate-200 dark:border-slate-800">
                      {/* START POINT */}
                      <div className="flex flex-col gap-1">
                        <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Start Location</label>
                        <div className="flex gap-1.5 items-center">
                          <span className="w-2 h-2 rounded-full bg-emerald-500 shrink-0" />
                          <select
                            value={
                              LANDMARKS.find(l => Math.abs(l.lat - (routeStartCoord?.lat || 0)) < 0.0001 && Math.abs(l.lng - (routeStartCoord?.lng || 0)) < 0.0001)?.id || "custom"
                            }
                            onChange={(e) => {
                              const val = e.target.value;
                              if (val === "custom") {
                                setSelectingRoutePoint("start");
                              } else {
                                const selected = LANDMARKS.find(l => l.id === val);
                                if (selected) {
                                  setRouteStartCoord({ lat: selected.lat, lng: selected.lng });
                                  setSelectingRoutePoint(null);
                                }
                              }
                            }}
                            className="bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-xs p-1.5 w-full text-slate-700 dark:text-slate-250 focus:ring-1 focus:ring-blue-500 focus:outline-none"
                          >
                            <option value="custom">📍 Set Custom Coordinate</option>
                            {LANDMARKS.map(l => (
                              <option key={l.id} value={l.id}>{l.name}</option>
                            ))}
                          </select>
                          <button
                            onClick={() => setSelectingRoutePoint(selectingRoutePoint === "start" ? null : "start")}
                            className={`p-1.5 rounded-lg border text-xs shrink-0 transition cursor-pointer ${
                              selectingRoutePoint === "start"
                                ? "bg-emerald-600 border-emerald-600 text-white"
                                : "bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300"
                            }`}
                            title="Click on Map to set Start"
                          >
                            <MapPin className="w-3.5 h-3.5" />
                          </button>
                        </div>
                        {routeStartCoord && (
                          <div className="text-[10px] text-slate-400 font-mono pl-3.5">
                            Lat: {routeStartCoord.lat.toFixed(4)}, Lng: {routeStartCoord.lng.toFixed(4)}
                          </div>
                        )}
                      </div>

                      {/* END POINT */}
                      <div className="flex flex-col gap-1 mt-1">
                        <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Destination Point</label>
                        <div className="flex gap-1.5 items-center">
                          <span className="w-2 h-2 rounded-full bg-purple-500 shrink-0" />
                          <select
                            value={
                              LANDMARKS.find(l => Math.abs(l.lat - (routeEndCoord?.lat || 0)) < 0.0001 && Math.abs(l.lng - (routeEndCoord?.lng || 0)) < 0.0001)?.id || "custom"
                            }
                            onChange={(e) => {
                              const val = e.target.value;
                              if (val === "custom") {
                                setSelectingRoutePoint("end");
                              } else {
                                const selected = LANDMARKS.find(l => l.id === val);
                                if (selected) {
                                  setRouteEndCoord({ lat: selected.lat, lng: selected.lng });
                                  setSelectingRoutePoint(null);
                                }
                              }
                            }}
                            className="bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-xs p-1.5 w-full text-slate-700 dark:text-slate-250 focus:ring-1 focus:ring-blue-500 focus:outline-none"
                          >
                            <option value="custom">🏁 Set Custom Coordinate</option>
                            {LANDMARKS.map(l => (
                              <option key={l.id} value={l.id}>{l.name}</option>
                            ))}
                          </select>
                          <button
                            onClick={() => setSelectingRoutePoint(selectingRoutePoint === "end" ? null : "end")}
                            className={`p-1.5 rounded-lg border text-xs shrink-0 transition cursor-pointer ${
                              selectingRoutePoint === "end"
                                ? "bg-purple-600 border-purple-600 text-white"
                                : "bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300"
                            }`}
                            title="Click on Map to set Destination"
                          >
                            <MapPin className="w-3.5 h-3.5" />
                          </button>
                        </div>
                        {routeEndCoord && (
                          <div className="text-[10px] text-slate-400 font-mono pl-3.5">
                            Lat: {routeEndCoord.lat.toFixed(4)}, Lng: {routeEndCoord.lng.toFixed(4)}
                          </div>
                        )}
                      </div>

                      {selectingRoutePoint && (
                        <div className="text-[10px] bg-amber-50 dark:bg-amber-950/20 border border-amber-200 dark:border-amber-900/40 text-amber-800 dark:text-amber-250 p-2 rounded-lg mt-1 font-sans text-center animate-pulse">
                          👉 Tap on the map grid to lock your <strong>{selectingRoutePoint.toUpperCase()}</strong> location.
                        </div>
                      )}
                    </div>

                    {/* Journey Safety Report Card */}
                    {routeStartCoord && routeEndCoord && routePlannerMetrics && (
                      <div className="flex flex-col gap-3">
                        {/* Score Indicator */}
                        <div className="bg-white dark:bg-slate-900 p-3 rounded-xl border border-slate-200 dark:border-slate-800 shadow-xs flex items-center justify-between gap-4 animate-fade-in">
                          <div className="flex flex-col">
                            <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Route Safety Index</span>
                            <span className={`text-2xl font-black ${
                              routePlannerMetrics.score >= 80 
                                ? "text-emerald-500" 
                                : routePlannerMetrics.score >= 50 
                                ? "text-amber-500" 
                                : "text-red-500"
                            }`}>
                              {routePlannerMetrics.score}%
                            </span>
                            <span className="text-[10px] text-slate-500 dark:text-slate-400 font-semibold mt-0.5 leading-tight">
                              {routePlannerMetrics.score >= 80 
                                ? "Safe Route - Highly Recommended" 
                                : routePlannerMetrics.score >= 50 
                                ? "Caution - Minor Hazards Detected" 
                                : "High Danger - Extreme defect density"}
                            </span>
                          </div>

                          {/* SVG Radial Progress */}
                          <div className="relative w-12 h-12 shrink-0">
                            <svg className="w-full h-full transform -rotate-90" viewBox="0 0 36 36">
                              <circle cx="18" cy="18" r="16" fill="none" stroke="#f1f5f9" strokeWidth="3" className="dark:stroke-slate-850" />
                              <circle 
                                cx="18" cy="18" r="16" fill="none" 
                                stroke={
                                  routePlannerMetrics.score >= 80 
                                    ? "#10b981" 
                                    : routePlannerMetrics.score >= 50 
                                    ? "#f59e0b" 
                                    : "#ef4444"
                                } 
                                strokeWidth="3" 
                                strokeDasharray="100" 
                                strokeDashoffset={100 - routePlannerMetrics.score}
                                strokeLinecap="round"
                                className="transition-all duration-1000 ease-out"
                              />
                            </svg>
                            <div className="absolute inset-0 flex items-center justify-center text-[10px] font-black text-slate-700 dark:text-slate-300">
                              {routePlannerMetrics.score}%
                            </div>
                          </div>
                        </div>

                        {/* Defect Count Breakdown */}
                        <div className="grid grid-cols-3 gap-2 text-center">
                          <div className="bg-red-50 dark:bg-red-950/20 p-2 rounded-lg border border-red-100 dark:border-red-900/40">
                            <div className="text-red-600 dark:text-red-400 font-black text-sm">{routePlannerMetrics.criticalCount}</div>
                            <div className="text-[9px] text-red-500 dark:text-red-400/80 font-bold uppercase tracking-wider">Critical</div>
                          </div>
                          <div className="bg-amber-50 dark:bg-amber-950/20 p-2 rounded-lg border border-amber-100 dark:border-amber-900/40">
                            <div className="text-amber-600 dark:text-amber-400 font-black text-sm">{routePlannerMetrics.highCount}</div>
                            <div className="text-[9px] text-amber-500 dark:text-amber-400/80 font-bold uppercase tracking-wider">High</div>
                          </div>
                          <div className="bg-slate-100 dark:bg-slate-800 p-2 rounded-lg border border-slate-200 dark:border-slate-700">
                            <div className="text-slate-700 dark:text-slate-300 font-black text-sm">{routePlannerMetrics.otherCount}</div>
                            <div className="text-[9px] text-slate-500 dark:text-slate-400 font-bold uppercase tracking-wider">Others</div>
                          </div>
                        </div>

                        {/* Hazards Along Your Path */}
                        <div className="flex flex-col gap-1.5 mt-1">
                          <div className="flex items-center justify-between text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                            <span>Hazards on Route ({routePlannerMetrics.issuesOnRoute.length})</span>
                            <span className="text-[9px] text-slate-400 lowercase italic">120m buffer</span>
                          </div>

                          <div className="max-h-[140px] overflow-y-auto flex flex-col gap-2 pr-1 custom-scrollbar">
                            {routePlannerMetrics.issuesOnRoute.length === 0 ? (
                              <div className="text-center p-4 bg-emerald-50/50 dark:bg-emerald-950/10 rounded-xl border border-emerald-100 dark:border-emerald-900/20 text-xs text-emerald-800 dark:text-emerald-350 font-medium flex flex-col items-center gap-1">
                                <CheckCircle className="w-5 h-5 text-emerald-500" />
                                <span>Clear Route! No hazards reported on this segment.</span>
                              </div>
                            ) : (
                              routePlannerMetrics.issuesOnRoute.map(issue => (
                                <div 
                                  key={issue.id}
                                  onClick={() => setSelectedIssue(issue)}
                                  className="p-2 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800/50 border border-slate-200 dark:border-slate-800 rounded-lg flex items-start gap-2 cursor-pointer transition shadow-xs group"
                                >
                                  <AlertTriangle className={`w-3.5 h-3.5 mt-0.5 shrink-0 ${
                                    issue.priority === PriorityLevel.CRITICAL 
                                      ? "text-red-500 animate-pulse" 
                                      : issue.priority === PriorityLevel.HIGH 
                                      ? "text-amber-500" 
                                      : "text-blue-500"
                                  }`} />
                                  <div className="min-w-0 flex-1">
                                    <div className="flex justify-between items-center gap-1.5">
                                      <span className="font-bold text-slate-700 dark:text-slate-300 text-[11px] truncate group-hover:text-blue-600 dark:group-hover:text-blue-400 transition">{issue.title}</span>
                                      <span className={`text-[8px] font-black px-1 py-0.2 rounded uppercase ${
                                        issue.priority === PriorityLevel.CRITICAL
                                          ? "bg-red-100 text-red-700 dark:bg-red-950/40 dark:text-red-300"
                                          : issue.priority === PriorityLevel.HIGH
                                          ? "bg-amber-100 text-amber-700 dark:bg-amber-950/40 dark:text-amber-300"
                                          : "bg-blue-100 text-blue-700 dark:bg-blue-950/40 dark:text-blue-300"
                                      }`}>
                                        {issue.priority}
                                      </span>
                                    </div>
                                    <div className="text-[10px] text-slate-500 dark:text-slate-400 flex items-center justify-between gap-1 mt-0.5">
                                      <span className="truncate text-[9px]">{issue.category}</span>
                                      <span className="font-mono text-[9px] shrink-0 text-slate-400">#{issue.id.substring(0,4)}</span>
                                    </div>
                                  </div>
                                </div>
                              ))
                            )}
                          </div>
                        </div>

                        {/* Interactive tips */}
                        <div className="bg-blue-50/50 dark:bg-blue-950/20 p-2.5 rounded-lg border border-blue-100 dark:border-blue-900/40 text-[10px] text-blue-800 dark:text-blue-300 flex items-start gap-1.5">
                          <Sparkles className="w-3.5 h-3.5 mt-0.5 text-blue-500 shrink-0" />
                          <div>
                            <span className="font-bold">Journey Audit:</span> {
                              routePlannerMetrics.score >= 80
                                ? "This path is highly rated by citizens. Enjoy your commute!"
                                : routePlannerMetrics.criticalCount > 0
                                ? "Avoid traveling on this segment during night or heavy rains to prevent tire/suspension damage."
                                : "Report new defects directly from the map by clicking anywhere on the grid to keep your neighbors safe!"
                            }
                          </div>
                        </div>
                      </div>
                    )}

                    {!routeStartCoord || !routeEndCoord ? (
                      <div className="bg-slate-100/50 dark:bg-slate-900/50 p-6 rounded-xl border border-slate-200 dark:border-slate-800 text-center text-xs text-slate-500 flex flex-col items-center gap-2">
                        <Map className="w-8 h-8 text-slate-350 dark:text-slate-600 animate-bounce" />
                        <span>Please select both starting and destination locations to view safety routing metrics.</span>
                      </div>
                    ) : null}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* TAB 3: PROFILE AND REPUTATION LEADERBOARD */}
          {activeTab === "profile" && currentUser && (
            <div className="flex flex-col gap-6">
              
              {profileSuccessMessage && (
                <div className="bg-emerald-50 border border-emerald-200 text-emerald-800 px-4 py-3 rounded-xl text-xs font-semibold flex items-center gap-2 shadow-sm animate-fade-in">
                  <CheckCircle className="w-4 h-4 text-emerald-600 flex-shrink-0" />
                  <span>{profileSuccessMessage}</span>
                </div>
              )}

              {/* GAMIFIED USER DETAILS */}
              <div className="bg-white border border-slate-200 p-6 rounded-xl flex flex-col md:flex-row gap-6 items-center md:items-start relative overflow-hidden shadow-sm">
                <div className="absolute top-0 right-0 w-32 h-32 bg-blue-500/5 rounded-full blur-2xl pointer-events-none" />
                
                {/* Edit details trigger button */}
                <button
                  onClick={() => setIsEditingProfile(!isEditingProfile)}
                  className="absolute top-4 right-4 bg-slate-50 hover:bg-slate-100 text-slate-700 border border-slate-200 text-xs px-3 py-1.5 rounded-lg font-bold transition flex items-center gap-1.5 shadow-sm cursor-pointer z-10"
                >
                  <User className="w-3.5 h-3.5 text-blue-600" />
                  <span>{isEditingProfile ? "Hide Form" : "Edit Profile"}</span>
                </button>

                {/* Avatar Badge with Level Ring */}
                <div className="relative flex-shrink-0">
                  <div className={`w-24 h-24 rounded-full flex items-center justify-center border-4 overflow-hidden bg-slate-100 ${
                    currentUser.level === "Platinum" ? "border-blue-500" :
                    currentUser.level === "Gold" ? "border-amber-500" :
                    currentUser.level === "Silver" ? "border-slate-400" : "border-amber-700"
                  }`}>
                    {currentUser.avatar ? (
                      <img src={currentUser.avatar} alt={currentUser.name} className="w-full h-full object-cover" />
                    ) : (
                      <div className="flex flex-col items-center justify-center text-slate-400 font-bold text-xl select-none">
                        {currentUser.name.substring(0, 2).toUpperCase()}
                      </div>
                    )}
                  </div>
                  <span className={`absolute bottom-0 right-0 text-[9px] font-extrabold px-2 py-0.5 rounded-full text-white shadow-sm ${
                    currentUser.level === "Platinum" ? "bg-blue-600" :
                    currentUser.level === "Gold" ? "bg-amber-500" :
                    currentUser.level === "Silver" ? "bg-slate-500" : "bg-amber-700"
                  }`}>
                    {currentUser.level}
                  </span>
                </div>

                <div className="flex-1 flex flex-col gap-3 text-center md:text-left pt-2 md:pt-0">
                  <div>
                    <div className="flex flex-col md:flex-row md:items-center gap-2">
                      <h2 className="text-lg font-bold text-slate-800 font-display">{currentUser.name}</h2>
                      <span className="text-xs bg-slate-50 px-2.5 py-0.5 rounded border border-slate-200 text-blue-600 font-mono w-max mx-auto md:mx-0">
                        Pseudonym: {currentUser.pseudonym}
                      </span>
                      {currentUser.isPseudonymous && (
                        <span className="text-[10px] bg-slate-100 text-slate-600 px-1.5 py-0.5 rounded flex items-center gap-1 w-max mx-auto md:mx-0">
                          <EyeOff className="w-3 h-3" /> Anonymous Mode Active
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-slate-500 mt-1">Verified {currentUser.role.replace("_", " ").toLowerCase()}, registered on {new Date(currentUser.registeredAt).toLocaleDateString()}</p>
                    <p className="text-[11px] text-slate-400 font-mono mt-0.5">Contact: {currentUser.email}</p>
                  </div>

                  {/* XP Bar Progress */}
                  <div>
                    <div className="flex justify-between text-xs text-slate-500 mb-1">
                      <span>XP Points Progress</span>
                      <span className="font-semibold">{currentUser.xp} / 1500 XP to Platinum</span>
                    </div>
                    <div className="w-full bg-slate-100 h-2.5 rounded-full overflow-hidden border border-slate-200">
                      <div
                        className="bg-blue-600 h-full rounded-full transition-all duration-500"
                        style={{ width: `${Math.min((currentUser.xp / 1500) * 100, 100)}%` }}
                      />
                    </div>
                  </div>

                  {/* Badges unlocked */}
                  <div>
                    <h4 className="text-xs font-bold text-slate-500 mb-2 font-display uppercase tracking-wider">UNLOCKED REPUTATION BADGES</h4>
                    <div className="flex flex-wrap gap-2 justify-center md:justify-start">
                      {currentUser.badges.length === 0 ? (
                        <span className="text-slate-400 text-xs italic">Submit reports or complete verifications to unlock badges.</span>
                      ) : (
                        currentUser.badges.map((badge, index) => (
                          <div key={index} className="flex items-center gap-1 bg-slate-50 px-2 py-1 rounded border border-blue-100 text-[10px] font-semibold text-blue-600 font-mono">
                            <Sparkles className="w-3 h-3 text-blue-500" />
                            <span>{badge}</span>
                          </div>
                        ))
                      )}
                    </div>
                  </div>
                </div>
              </div>

              {/* INTERACTIVE EDIT PROFILE FORM */}
              {isEditingProfile && (
                <div className="bg-white border-2 border-blue-500/30 p-6 rounded-xl flex flex-col gap-6 shadow-md relative animate-fade-in">
                  <div className="flex items-center gap-2 border-b border-slate-100 pb-3">
                    <Sparkles className="w-5 h-5 text-blue-600 animate-pulse" />
                    <div>
                      <h3 className="text-sm font-bold text-slate-800">Edit Profile & Civic Avatar</h3>
                      <p className="text-xs text-slate-500">Configure public credentials, pseudonym settings, and identity indicators.</p>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                    {/* Column 1: Personal Details */}
                    <div className="flex flex-col gap-4">
                      <div className="flex flex-col gap-1">
                        <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">Full Display Name</label>
                        <input
                          type="text"
                          value={profileForm.name}
                          onChange={(e) => setProfileForm(prev => ({ ...prev, name: e.target.value }))}
                          placeholder="e.g. Vishnu Kumar"
                          className="bg-white border border-slate-200 rounded-lg p-2.5 text-xs text-slate-855 placeholder-slate-400 focus:outline-none focus:border-blue-500 font-sans focus:ring-1 focus:ring-blue-500/20"
                        />
                      </div>

                      <div className="flex flex-col gap-1">
                        <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">Democracy Pseudonym</label>
                        <input
                          type="text"
                          value={profileForm.pseudonym}
                          onChange={(e) => setProfileForm(prev => ({ ...prev, pseudonym: e.target.value }))}
                          placeholder="e.g. Sentinel Ward 17"
                          className="bg-white border border-slate-200 rounded-lg p-2.5 text-xs text-slate-855 placeholder-slate-400 focus:outline-none focus:border-blue-500 font-sans focus:ring-1 focus:ring-blue-500/20"
                        />
                      </div>

                      <label className="flex items-start gap-2.5 bg-blue-50/30 p-3 rounded-lg border border-blue-100/40 cursor-pointer select-none mt-2">
                        <input
                          type="checkbox"
                          checked={profileForm.isPseudonymous}
                          onChange={(e) => setProfileForm(prev => ({ ...prev, isPseudonymous: e.target.checked }))}
                          className="mt-0.5"
                        />
                        <div className="text-left text-[10px] text-slate-600 leading-normal">
                          <span className="font-bold text-slate-800 block mb-0.5">Report Pseudonymously by Default</span>
                          When filing issues, hide your real name from the public feed and map. Your reports will display your democracy pseudonym instead.
                        </div>
                      </label>
                    </div>

                    {/* Column 2: Avatar Editor */}
                    <div className="flex flex-col gap-4">
                      <div>
                        <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wider block mb-2">Set Profile Avatar / Photo</span>
                        
                        <div className="flex items-center gap-4">
                          <div className="w-16 h-16 rounded-full border-2 border-slate-200 overflow-hidden bg-slate-100 flex-shrink-0 flex items-center justify-center">
                            {profileForm.avatar ? (
                              <img src={profileForm.avatar} alt="Avatar preview" className="w-full h-full object-cover" />
                            ) : (
                              <User className="w-8 h-8 text-slate-400" />
                            )}
                          </div>
                          
                          <div className="flex-1 flex flex-col gap-1.5">
                            <label className="bg-slate-50 hover:bg-slate-100 text-slate-700 border border-slate-200 px-3 py-1.5 rounded-lg text-[10px] font-bold cursor-pointer transition shadow-sm text-center w-max">
                              <span>Upload Custom Image</span>
                              <input
                                type="file"
                                accept="image/*"
                                onChange={handleAvatarUpload}
                                className="hidden"
                              />
                            </label>
                            <span className="text-[9px] text-slate-400">Accepts PNG, JPG, or GIF files. Max size 2MB.</span>
                          </div>
                        </div>
                      </div>

                      {/* Preset avatars selection */}
                      <div className="border-t border-slate-150 pt-3">
                        <span className="text-[10px] font-semibold text-slate-500 block mb-2">Or select a cool civic avatar preset:</span>
                        <div className="flex flex-wrap gap-2">
                          {[
                            {
                              name: "Citizen Sentinel",
                              url: "https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=150&q=80"
                            },
                            {
                              name: "Civic Guardian",
                              url: "https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?auto=format&fit=crop&w=150&q=80"
                            },
                            {
                              name: "Neighborhood Hero",
                              url: "https://images.unsplash.com/photo-1494790108377-be9c29b29330?auto=format&fit=crop&w=150&q=80"
                            },
                            {
                              name: "City Surveyor",
                              url: "https://images.unsplash.com/photo-1500648767791-00dcc994a43e?auto=format&fit=crop&w=150&q=80"
                            },
                            {
                              name: "Responder",
                              url: "https://images.unsplash.com/photo-1544005313-94ddf0286df2?auto=format&fit=crop&w=150&q=80"
                            }
                          ].map((preset, i) => (
                            <button
                              key={i}
                              type="button"
                              onClick={() => setProfileForm(prev => ({ ...prev, avatar: preset.url }))}
                              className={`w-10 h-10 rounded-full overflow-hidden border-2 transition hover:scale-105 active:scale-95 cursor-pointer ${
                                profileForm.avatar === preset.url ? "border-blue-600 ring-2 ring-blue-500/20" : "border-slate-200"
                              }`}
                              title={preset.name}
                            >
                              <img src={preset.url} alt={preset.name} className="w-full h-full object-cover" />
                            </button>
                          ))}
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Form Footer actions */}
                  <div className="border-t border-slate-100 pt-4 flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setIsEditingProfile(false)}
                      className="bg-slate-50 hover:bg-slate-100 text-slate-700 border border-slate-200 px-4 py-2 rounded-lg text-xs font-bold transition cursor-pointer"
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      onClick={saveProfileUpdates}
                      disabled={isSavingProfile}
                      className="bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white px-5 py-2 rounded-lg text-xs font-bold transition flex items-center gap-1 shadow-sm cursor-pointer"
                    >
                      {isSavingProfile ? (
                        <>
                          <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                          <span>Saving...</span>
                        </>
                      ) : (
                        <>
                          <Check className="w-3.5 h-3.5" />
                          <span>Save Changes</span>
                        </>
                      )}
                    </button>
                  </div>
                </div>
              )}

              {/* GAMIFIED INFO CHEATSHEET CARD */}
              <div className="bg-white border border-slate-200 p-4 rounded-xl flex flex-col gap-3 shadow-sm">
                <h3 className="text-xs font-bold text-slate-500 tracking-wider uppercase font-display">Reputation & Anti-Abuse Economy</h3>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                  <div className="bg-slate-50 p-2.5 rounded border border-slate-200">
                    <span className="text-blue-600 font-bold block">+20 XP</span>
                    <span className="text-slate-600 text-[10px]">Valid Report filed (spam filter validation passed).</span>
                  </div>
                  <div className="bg-slate-50 p-2.5 rounded border border-slate-200">
                    <span className="text-blue-600 font-bold block">+15 XP</span>
                    <span className="text-slate-600 text-[10px]">Verifying resolved fixes (reputation scales verify weight).</span>
                  </div>
                  <div className="bg-slate-50 p-2.5 rounded border border-slate-200">
                    <span className="text-blue-600 font-bold block">XP Caps & limits</span>
                    <span className="text-slate-600 text-[10px]">200 XP maximum daily limit to prevent exploit bots.</span>
                  </div>
                </div>
              </div>
            </div>
          )}

          {activeTab === "profile" && !currentUser && (
            <div className="bg-white border border-slate-200 p-8 rounded-xl text-center shadow-sm flex flex-col items-center gap-5 max-w-lg mx-auto my-6 animate-fade-in">
              <div className="w-16 h-16 bg-blue-50 rounded-full flex items-center justify-center border border-blue-100 text-blue-600">
                <Lock className="w-8 h-8" />
              </div>
              <div>
                <h2 className="text-xl font-bold text-slate-800 font-display">Citizen Gamified Profile</h2>
                <p className="text-xs text-slate-500 mt-2 font-sans leading-relaxed">
                  Join our verified civil guard today. Track defect files end-to-end, unlock rare reputational badges, gain higher democratic verification weight, and monitor community contribution scores.
                </p>
              </div>

              <div className="grid grid-cols-1 gap-3 w-full text-left bg-slate-50 p-4 rounded-lg border border-slate-200 text-xs text-slate-600">
                <div className="flex gap-2.5">
                  <Award className="w-4 h-4 text-blue-600 flex-shrink-0 mt-0.5" />
                  <div>
                    <span className="font-bold block text-slate-750">XP Levels System</span>
                    Progress from Bronze to Silver, Gold, and Platinum. Active status is transparently stored on city ledger databases.
                  </div>
                </div>
                <div className="flex gap-2.5">
                  <Sparkles className="w-4 h-4 text-pink-500 flex-shrink-0 mt-0.5" />
                  <div>
                    <span className="font-bold block text-slate-750">Verification Weights</span>
                    High-ranking citizens carry higher reputational authority. Your confirmation helps resolve issues instantly.
                  </div>
                </div>
              </div>

              <button
                onClick={() => {
                  setAuthError("");
                  setShowAuthModal(true);
                }}
                className="w-full bg-blue-600 hover:bg-blue-700 text-white font-bold py-2.5 rounded-lg text-sm transition shadow-lg shadow-blue-600/10 cursor-pointer"
              >
                Sign In or Register Identity
              </button>
            </div>
          )}

          {/* TAB 5: GOOGLE WORKSPACE HUB */}
          {activeTab === "workspace" && (
            <WorkspacePresentation />
          )}

          {/* TAB 4: AUTHORITY MANAGEMENT ADMIN CENTER */}
          {activeTab === "dashboard" && analytics && (
            <div className="flex flex-col gap-6 animate-fade-in">
              
              {/* METRIC CARD STATS BENTO ROW */}
              <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                <div className="bg-white border border-slate-200 p-4 rounded-xl text-center shadow-sm">
                  <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wider block">Total Filed</span>
                  <span className="text-2xl font-black text-slate-850 font-display">{analytics.totalIssues}</span>
                </div>
                <div className="bg-white border border-slate-200 p-4 rounded-xl text-center shadow-sm">
                  <span className="text-[10px] font-bold text-red-600 uppercase tracking-wider block">Active Open</span>
                  <span className="text-2xl font-black text-red-600 font-display">{analytics.activeIssues}</span>
                </div>
                <div className="bg-white border border-slate-200 p-4 rounded-xl text-center shadow-sm">
                  <span className="text-[10px] font-bold text-blue-600 uppercase tracking-wider block">SLA Compliance</span>
                  <span className="text-2xl font-black text-blue-600 font-display">{analytics.slaComplianceRate}%</span>
                </div>
                <div className="bg-white border border-slate-200 p-4 rounded-xl text-center shadow-sm">
                  <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wider block">Avg Fix Time</span>
                  <span className="text-2xl font-black text-slate-850 font-display">{analytics.avgResolutionTimeHours} hrs</span>
                </div>
              </div>

              {/* DUAL SVG CUSTOM POLISHED CHARTS COLUMN */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {/* 1. Category loads custom SVG Chart */}
                <div className="bg-white border border-slate-200 p-4 rounded-xl shadow-sm">
                  <h4 className="text-xs font-bold text-slate-750 mb-3 tracking-wider uppercase font-display">Active Complaints by Category</h4>
                  <div className="flex items-center justify-center p-2">
                    <svg viewBox="0 0 300 160" className="w-full max-w-[280px]">
                      {Object.entries(analytics.byCategory).map(([cat, val], idx) => {
                        const barWidth = ((val as number) / Math.max(...(Object.values(analytics.byCategory) as number[]), 1)) * 180;
                        const y = 15 + idx * 28;
                        return (
                          <g key={cat}>
                            <text x="5" y={y + 12} className="fill-slate-500 text-[10px] font-bold font-sans">{cat.substring(0, 8).toUpperCase()}</text>
                            <rect x="80" y={y} width="180" height="15" rx="3" fill="#f1f5f9" />
                            <rect x="80" y={y} width={barWidth} height="15" rx="3" fill="#3b82f6" />
                            <text x={85 + barWidth} y={y + 12} className="fill-blue-700 text-[10px] font-bold font-sans">{val}</text>
                          </g>
                        );
                      })}
                    </svg>
                  </div>
                </div>

                {/* 2. Ward densities custom SVG Chart */}
                <div className="bg-white border border-slate-200 p-4 rounded-xl shadow-sm">
                  <h4 className="text-xs font-bold text-slate-750 mb-3 tracking-wider uppercase font-display">Ward Area Distribution</h4>
                  <div className="flex items-center justify-center p-2">
                    <svg viewBox="0 0 300 160" className="w-full max-w-[280px]">
                      {Object.entries(analytics.byWard).map(([ward, val], idx) => {
                        const barWidth = ((val as number) / Math.max(...(Object.values(analytics.byWard) as number[]), 1)) * 180;
                        const y = 15 + idx * 32;
                        return (
                          <g key={ward}>
                            <text x="5" y={y + 12} className="fill-slate-500 text-[10px] font-bold font-sans">{ward.split(" ")[1] || ward.substring(0,6).toUpperCase()}</text>
                            <rect x="80" y={y} width="180" height="15" rx="3" fill="#f1f5f9" />
                            <rect x="80" y={y} width={barWidth} height="15" rx="3" fill="#ec4899" />
                            <text x={85 + barWidth} y={y + 12} className="fill-pink-700 text-[10px] font-bold font-sans">{val}</text>
                          </g>
                        );
                      })}
                    </svg>
                  </div>
                </div>
              </div>

              {/* PREDICTIVE INSIGHTS HOTSPOTS ALERT PANEL */}
              <div className="bg-white border border-slate-200 p-4 rounded-xl flex flex-col gap-3 shadow-sm">
                <h4 className="text-xs font-bold text-slate-750 tracking-wider uppercase flex items-center gap-1 font-display">
                  <Sparkles className="w-4 h-4 text-blue-600" />
                  <span>CivicPulse AI Predictive Hotspot Analysis</span>
                </h4>
                <div className="flex flex-col gap-2">
                  {analytics.hotspots.map((h) => (
                    <div key={h.wardId} className="bg-slate-50 p-3 rounded border border-slate-200 flex items-start gap-2.5">
                      <span className={`w-2 h-2 rounded-full mt-1.5 flex-shrink-0 ${
                        h.score > 70 ? "bg-red-500 animate-pulse" : h.score > 40 ? "bg-amber-500" : "bg-slate-400"
                      }`} />
                      <div>
                        <div className="flex items-center gap-1.5">
                          <span className="text-xs font-bold text-slate-800">{h.wardName}</span>
                          <span className={`text-[9px] px-1.5 py-0.5 rounded font-bold font-mono border ${
                            h.score > 70 ? "bg-red-50 text-red-600 border-red-100" : "bg-slate-100 text-slate-600 border-slate-200"
                          }`}>
                            Density Score {h.score}
                          </span>
                        </div>
                        <p className="text-[11px] text-slate-500 mt-0.5 font-sans">{h.text}</p>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* ADMIN ACTION QUEUE WITH VIEW ALL LINK */}
              <div className="bg-white border border-slate-200 p-4 rounded-xl flex flex-col gap-3 shadow-sm animate-fade-in">
                <div className="flex justify-between items-center pb-2 border-b border-slate-100">
                  <div>
                    <h4 className="text-xs font-bold text-slate-750 tracking-wider uppercase flex items-center gap-1 font-display">
                      <ListFilter className="w-4 h-4 text-blue-600" />
                      <span>Urgent Dispatch & Action Queue</span>
                    </h4>
                    <p className="text-[10px] text-slate-400 mt-0.5">Top prioritized active defects requiring city field attention</p>
                  </div>
                  <button
                    onClick={() => setActiveTab("feed")}
                    className="text-xs font-semibold text-blue-600 hover:text-blue-700 hover:underline flex items-center gap-1 transition cursor-pointer"
                  >
                    <span>View All Issues ({issues.length})</span>
                    <ArrowRight className="w-3 h-3" />
                  </button>
                </div>

                <div className="flex flex-col gap-2">
                  {issues.filter(i => i.status !== "CLOSED").slice(0, 5).map((issue) => (
                    <div 
                      key={issue.id} 
                      onClick={() => setSelectedIssue(issue)}
                      className={`group p-3 rounded-lg border border-slate-200 hover:border-blue-400 bg-slate-50 hover:bg-blue-50/20 transition cursor-pointer flex items-center justify-between gap-3 ${
                        selectedIssue?.id === issue.id ? "ring-2 ring-blue-500/20 border-blue-500 bg-blue-50/20" : ""
                      }`}
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        {/* Status dot */}
                        <span className={`w-2 h-2 rounded-full flex-shrink-0 ${
                          issue.priority === "CRITICAL" ? "bg-red-500 animate-pulse" : issue.priority === "HIGH" ? "bg-amber-500" : "bg-blue-400"
                        }`} />
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span className="text-xs font-bold text-slate-800 truncate">{issue.title}</span>
                            <span className="text-[9px] px-1.5 py-0.2 font-bold font-mono bg-slate-200 text-slate-700 rounded-sm">
                              {issue.category}
                            </span>
                          </div>
                          <div className="text-[10px] text-slate-500 flex items-center gap-2 mt-0.5">
                            <span className="font-semibold text-slate-750">{issue.id}</span>
                            <span>&bull;</span>
                            <span>Due: {new Date(issue.dueAt).toLocaleDateString()}</span>
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 flex-shrink-0">
                        <span className={`text-[9px] px-1.5 py-0.5 font-bold rounded ${
                          issue.priority === "CRITICAL" ? "bg-red-100 text-red-700" : "bg-amber-100 text-amber-700"
                        }`}>
                          Score: {issue.priorityScore}
                        </span>
                        <ChevronRight className="w-4 h-4 text-slate-400 group-hover:text-blue-500 transition-transform group-hover:translate-x-0.5" />
                      </div>
                    </div>
                  ))}
                  {issues.filter(i => i.status !== "CLOSED").length === 0 && (
                    <p className="text-xs text-slate-400 italic text-center py-2">No active pending issues in dispatch queue.</p>
                  )}
                </div>
              </div>
            </div>
          )}
        </div>

        {/* RIGHT COLUMN: AI INSIGHTS & CIVIC CENTER SIDEBAR */}
        <div className="lg:col-span-4 flex flex-col gap-6">
          
          {/* 1. CIVICPULSE AI PREDICTIVE HOTSPOTS */}
          {analytics && (
            <div className="bg-white border border-slate-200 p-4 rounded-xl flex flex-col gap-3 shadow-sm animate-fade-in">
              <h4 className="text-xs font-bold text-slate-700 tracking-wider uppercase flex items-center gap-1.5 font-display">
                <Sparkles className="w-4 h-4 text-blue-600 animate-pulse" />
                <span>AI Predictive Hotspots</span>
              </h4>
              <p className="text-[10px] text-slate-400 -mt-1">Real-time localized hazard densities and trend forecasting</p>
              <div className="flex flex-col gap-2.5">
                {analytics.hotspots.map((h) => (
                  <div key={h.wardId} className="bg-slate-50 hover:bg-slate-100/50 transition duration-150 p-3 rounded-lg border border-slate-200 flex items-start gap-2.5">
                    <span className={`w-2 h-2 rounded-full mt-1.5 flex-shrink-0 ${
                      h.score > 70 ? "bg-red-500 animate-pulse" : h.score > 40 ? "bg-amber-500" : "bg-slate-400"
                    }`} />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-1.5">
                        <span className="text-xs font-bold text-slate-800 truncate">{h.wardName}</span>
                        <span className={`text-[8px] px-1.5 py-0.2 rounded font-bold font-mono border flex-shrink-0 ${
                          h.score > 70 ? "bg-red-50 text-red-600 border-red-100" : "bg-slate-150 text-slate-650 border-slate-200"
                        }`}>
                          Risk Score {h.score}%
                        </span>
                      </div>
                      <p className="text-[10.5px] text-slate-500 mt-0.5 font-sans leading-normal">{h.text}</p>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* 2. REPUTATION & ANTI-ABUSE ENGINE */}
          <div className="bg-white border border-slate-200 p-4 rounded-xl flex flex-col gap-3 shadow-sm">
            <div className="flex items-center gap-1.5">
              <Award className="w-4 h-4 text-amber-500" />
              <h4 className="text-xs font-bold text-slate-700 tracking-wider uppercase font-display">Reputation & Rules Economy</h4>
            </div>
            <p className="text-[10px] text-slate-400 -mt-1">Earn civic authority and boost your validation weight</p>
            <div className="flex flex-col gap-2.5 text-[11px] text-slate-650">
              <div className="bg-slate-50 p-2.5 rounded-lg border border-slate-150 flex items-start gap-2">
                <Check className="w-4 h-4 text-emerald-500 mt-0.5 flex-shrink-0" />
                <div>
                  <span className="font-bold text-slate-800 block">+20 XP &bull; Valid Report</span>
                  <span className="text-[10px] text-slate-500">File standard reports that pass automated AI vision & deduplication checks.</span>
                </div>
              </div>
              <div className="bg-slate-50 p-2.5 rounded-lg border border-slate-150 flex items-start gap-2">
                <Check className="w-4 h-4 text-emerald-500 mt-0.5 flex-shrink-0" />
                <div>
                  <span className="font-bold text-slate-800 block">+15 XP &bull; Verifier Contribution</span>
                  <span className="text-[10px] text-slate-500">Confirm completed repairs in your local ward to scale up weight.</span>
                </div>
              </div>
              <div className="bg-slate-50 p-2.5 rounded-lg border border-slate-150 flex items-start gap-2">
                <Shield className="w-4 h-4 text-blue-500 mt-0.5 flex-shrink-0" />
                <div>
                  <span className="font-bold text-slate-800 block">Anti-Abuse Safeguards</span>
                  <span className="text-[10px] text-slate-500">200 XP maximum daily limit and auto-deduplication checks protect against spam bots.</span>
                </div>
              </div>
            </div>
          </div>

        </div>
      </main>
        </div>
      </div>

      {/* --- 3.5. IMMERSIVE ISSUE DETAILS POPUP OVERLAY MODAL --- */}
      <AnimatePresence>
        {selectedIssue && (
          <div className="fixed inset-0 z-50 overflow-y-auto flex items-center justify-center p-4 sm:p-6 bg-slate-900/60 backdrop-blur-sm animate-fade-in">
            <motion.div
              initial={{ scale: 0.95, opacity: 0, y: 15 }}
              animate={{ scale: 1, opacity: 1, y: 0 }}
              exit={{ scale: 0.95, opacity: 0, y: 15 }}
              transition={{ type: "spring", duration: 0.4 }}
              className="bg-white border border-slate-200 rounded-2xl w-full max-w-4xl max-h-[90vh] overflow-hidden flex flex-col shadow-2xl relative"
            >
              {/* Header */}
              <div className="flex justify-between items-center px-6 py-4 border-b border-slate-100 bg-slate-50">
                <div className="flex items-center gap-2">
                  <span className="text-[10px] font-mono bg-blue-50 text-blue-700 border border-blue-100 px-2 py-0.5 rounded font-bold">{selectedIssue.id}</span>
                  <h3 className="text-sm font-bold text-slate-800 font-display">Civic Defect Detail Console</h3>
                </div>
                <button
                  onClick={() => setSelectedIssue(null)}
                  className="text-slate-400 hover:text-slate-600 hover:bg-slate-100 p-1.5 rounded-lg transition cursor-pointer"
                  title="Close Details"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {/* Scrollable Content Body */}
              <div className="flex-1 overflow-y-auto p-6 grid grid-cols-1 md:grid-cols-2 gap-6">
                
                {/* Left Column: Media display, location details, category info */}
                <div className="flex flex-col gap-4">
                  {/* Media Display (Photo / Video) */}
                  <div className="aspect-[16/10] bg-slate-100 rounded-xl overflow-hidden border border-slate-200 shadow-inner group relative">
                    {selectedIssue.mediaType === "video" || selectedIssue.mediaUrl.startsWith("data:video") || selectedIssue.mediaUrl.endsWith(".mp4") ? (
                      <video
                        src={selectedIssue.mediaUrl}
                        controls
                        className="absolute inset-0 w-full h-full object-cover group-hover:scale-102 transition-transform duration-350"
                      />
                    ) : (
                      <img
                        src={selectedIssue.mediaUrl}
                        alt={selectedIssue.title}
                        className="absolute inset-0 w-full h-full object-cover group-hover:scale-102 transition-transform duration-350"
                        referrerPolicy="no-referrer"
                      />
                    )}
                    <div className="absolute top-3 left-3 flex gap-2 flex-wrap">
                      <span className={`px-2.5 py-0.5 rounded text-[9px] uppercase font-bold tracking-wider border shadow-sm ${
                        selectedIssue.status === IssueStatus.OPEN
                          ? "bg-blue-100 text-blue-700 border-blue-200"
                          : selectedIssue.status === IssueStatus.RESOLVED
                          ? "bg-emerald-100 text-emerald-700 border-emerald-200"
                          : selectedIssue.status === IssueStatus.VERIFIED
                          ? "bg-green-100 text-green-700 border-green-200"
                          : selectedIssue.status === IssueStatus.REJECTED
                          ? "bg-red-100 text-red-700 border-red-200"
                          : selectedIssue.status === IssueStatus.SPAM
                          ? "bg-rose-100 text-rose-800 border-rose-200"
                          : "bg-purple-100 text-purple-700 border-purple-200"
                      }`}>
                        {selectedIssue.status}
                      </span>
                      <span className={`px-2 py-0.5 rounded text-[9px] font-bold border shadow-sm ${
                        selectedIssue.priority === PriorityLevel.CRITICAL
                          ? "bg-red-100 text-red-700 border-red-200"
                          : "bg-slate-100 text-slate-600 border-slate-200"
                      }`}>
                        {selectedIssue.priority} Priority Score ({selectedIssue.priorityScore})
                      </span>
                    </div>
                  </div>

                  {/* Prominent Rejected or Spam Banner */}
                  {(selectedIssue.status === IssueStatus.REJECTED || selectedIssue.status === IssueStatus.SPAM) && (
                    <div className="bg-red-50 dark:bg-red-950/20 border-l-4 border-red-500 p-3 rounded-lg text-xs font-sans text-red-800 dark:text-red-200 flex items-start gap-2.5 shadow-sm animate-pulse">
                      <AlertTriangle className="w-4.5 h-4.5 text-red-600 dark:text-red-400 shrink-0 mt-0.5" />
                      <div>
                        <p className="font-bold">
                          {selectedIssue.status === IssueStatus.REJECTED ? "🚫 Civic Issue Rejected" : "⚠️ Flagged as Spam"}
                        </p>
                        <p className="text-[11px] text-red-700/90 dark:text-red-400/85 mt-0.5">
                          This issue has been moderated and is no longer shown to citizens in the default public feed.
                        </p>
                      </div>
                    </div>
                  )}

                  {/* Title & Description */}
                  <div className="bg-slate-50/50 p-4 rounded-xl border border-slate-200/60">
                    <h4 className="text-xs font-bold text-slate-400 uppercase tracking-wider mb-1.5">Description</h4>
                    <h3 className="text-sm font-bold text-slate-800 font-display">{selectedIssue.title}</h3>
                    <p className="text-xs text-slate-600 mt-1 font-sans leading-relaxed">{selectedIssue.description}</p>
                    {selectedIssue.voiceTranscript && (
                      <div className="bg-blue-50/70 p-3 rounded-lg border border-blue-100/60 mt-3 text-[11px] flex items-start gap-2 text-blue-700 italic font-sans">
                        <Volume2 className="w-4 h-4 text-blue-600 flex-shrink-0 mt-0.5" />
                        <span>&ldquo;{selectedIssue.voiceTranscript}&rdquo;</span>
                      </div>
                    )}
                  </div>

                  {/* SLA Info Block */}
                  <div className="bg-white border border-slate-200 p-4 rounded-xl text-xs flex flex-col gap-2.5 shadow-sm">
                    <h4 className="text-[10px] font-bold text-slate-400 uppercase tracking-wider border-b border-slate-100 pb-1.5 mb-1">Administrative Details</h4>
                    <div className="flex justify-between items-center">
                      <span className="text-slate-500">Reporter:</span>
                      <span className="text-slate-800 font-semibold">{selectedIssue.isPseudonymous ? selectedIssue.reporterPseudonym : selectedIssue.reporterName}</span>
                    </div>
                    <div className="flex justify-between items-start gap-4">
                      <span className="text-slate-500 flex-shrink-0">Location:</span>
                      <span className="text-slate-850 font-semibold text-right leading-tight max-w-[220px] truncate">{selectedIssue.location.address}</span>
                    </div>
                    {selectedIssue.assigneeName && (
                      <div className="flex justify-between items-center">
                        <span className="text-slate-500">Assigned Dispatcher:</span>
                        <span className="text-slate-800 font-semibold flex items-center gap-1">
                          <User className="w-3.5 h-3.5 text-blue-500" />
                          {selectedIssue.assigneeName}
                        </span>
                      </div>
                    )}
                    {selectedIssue.dueAt && (
                      <div className="flex justify-between items-center pt-2.5 border-t border-slate-100 text-[10px]">
                        <span className="text-slate-500">Recommended Resolution SLA:</span>
                        <span className={`font-mono font-bold px-2 py-0.5 rounded ${selectedIssue.slaBreached ? "bg-red-50 text-red-600" : "bg-blue-50 text-blue-600"}`}>
                          {new Date(selectedIssue.dueAt).toLocaleDateString()} {new Date(selectedIssue.dueAt).toLocaleTimeString([], {hour: "2-digit", minute:"2-digit"})}
                        </span>
                      </div>
                    )}
                  </div>
                </div>

                {/* Right Column: Dynamic Workflow Controls, Timeline, Community Feedback */}
                <div className="flex flex-col gap-4 overflow-y-auto pr-1">
                  
                  {/* WORKFLOW ACTIONS FOR ADMINS / WORKERS */}
                  {currentUser && (
                    <div className="bg-slate-50 p-4 rounded-xl border border-slate-200 flex flex-col gap-2.5">
                      <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wider block">Workflow Control Desk</span>
                      
                      {/* Admin actions */}
                      {(currentUser.role === UserRole.AUTHORITY_ADMIN || currentUser.role === UserRole.SUPER_ADMIN) && (
                        <div className="flex flex-col gap-2">
                          {/* If issue is active (OPEN, ASSIGNED, IN_PROGRESS) */}
                          {(selectedIssue.status === IssueStatus.OPEN || selectedIssue.status === IssueStatus.ASSIGNED || selectedIssue.status === IssueStatus.IN_PROGRESS) && (
                            <div className="flex flex-col gap-2">
                              {selectedIssue.status === IssueStatus.OPEN && (
                                <button
                                  type="button"
                                  onClick={() => handleTransition(selectedIssue.id, IssueStatus.ASSIGNED, "user_worker_1")}
                                  className="w-full bg-blue-600 hover:bg-blue-700 text-white font-bold py-2 px-3 rounded-lg text-xs transition-all cursor-pointer shadow-sm active:scale-98"
                                >
                                  Assign to Responder Marcus
                                </button>
                              )}
                              <div className="flex gap-2">
                                <button
                                  type="button"
                                  onClick={() => handleTransition(selectedIssue.id, IssueStatus.REJECTED)}
                                  className="flex-1 bg-red-50 hover:bg-red-100 text-red-700 border border-red-300 font-semibold py-2 px-3 rounded-lg text-xs transition-all cursor-pointer shadow-sm active:scale-98 hover:shadow-md"
                                >
                                  🚫 Reject Issue
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleTransition(selectedIssue.id, IssueStatus.SPAM)}
                                  className="flex-1 bg-rose-50 hover:bg-rose-100 text-rose-800 border border-rose-300 font-semibold py-2 px-3 rounded-lg text-xs transition-all cursor-pointer shadow-sm active:scale-98 hover:shadow-md"
                                >
                                  ⚠️ Mark as Spam
                                </button>
                              </div>
                            </div>
                          )}

                          {/* Highlight if already Rejected or Spam */}
                          {(selectedIssue.status === IssueStatus.REJECTED || selectedIssue.status === IssueStatus.SPAM) && (
                            <div className="bg-red-50 dark:bg-red-950/20 border border-red-200 dark:border-red-900/50 p-3 rounded-lg flex flex-col gap-1">
                              <span className="text-xs font-bold text-red-700 dark:text-red-400 flex items-center gap-1">
                                {selectedIssue.status === IssueStatus.REJECTED ? "🚫 REJECTED ISSUE" : "⚠️ SPAM MARKED"}
                              </span>
                              <span className="text-[10px] text-red-600/80 dark:text-red-400/80">
                                This issue has been moderated and is no longer shown to citizens in the default feed.
                              </span>
                            </div>
                          )}
                        </div>
                      )}

                      {/* Field worker actions */}
                      {currentUser.role === UserRole.FIELD_WORKER && selectedIssue.assigneeId === currentUser.id && (
                        <div className="flex gap-2">
                          {selectedIssue.status === IssueStatus.ASSIGNED && (
                            <button
                              onClick={() => handleTransition(selectedIssue.id, IssueStatus.IN_PROGRESS)}
                              className="flex-1 bg-amber-500 hover:bg-amber-600 text-white font-bold py-2 px-3 rounded-lg text-xs transition-all cursor-pointer shadow-sm active:scale-98"
                            >
                              Mark as IN PROGRESS
                            </button>
                          )}
                          {selectedIssue.status === IssueStatus.IN_PROGRESS && (
                            <button
                              onClick={() => handleTransition(selectedIssue.id, IssueStatus.RESOLVED)}
                              className="flex-1 bg-emerald-600 hover:bg-emerald-700 text-white font-bold py-2 px-3 rounded-lg text-xs transition-all cursor-pointer shadow-sm active:scale-98"
                            >
                              Mark Fix as RESOLVED
                            </button>
                          )}
                        </div>
                      )}

                      {/* Delete Issue button (for reporter/admins) */}
                      {(() => {
                        if (!selectedIssue) return null;
                        const canDelete = currentUser.role === UserRole.SUPER_ADMIN || currentUser.role === UserRole.AUTHORITY_ADMIN || selectedIssue.reporterId === currentUser.id;
                        if (!canDelete) return null;
                        return (
                          <button
                            type="button"
                            onClick={() => {
                              console.log("Delete button clicked, ID:", selectedIssue.id);
                              handleDeleteIssue(selectedIssue.id);
                            }}
                            className="w-full bg-red-50 hover:bg-red-100 text-red-600 border border-red-200 font-bold py-2 px-3 rounded-lg text-xs transition-all cursor-pointer shadow-sm active:scale-98 mt-2"
                          >
                            Delete Issue
                          </button>
                        );
                      })()}
                    </div>
                  )}

                  {/* CITIZEN VERIFICATION PORTAL (RESOLVED issues) */}
                  {selectedIssue.status === IssueStatus.RESOLVED && selectedIssueDetails && (
                    <div className="bg-blue-50/50 border border-blue-200/60 p-4 rounded-xl flex flex-col gap-3 animate-fade-in">
                      <h4 className="text-xs font-bold text-blue-800 flex items-center gap-1.5 font-display">
                        <Sparkles className="w-3.5 h-3.5 text-blue-600" />
                        <span>Community Validation Portal</span>
                      </h4>
                      <p className="text-[11px] text-slate-600 leading-relaxed font-sans">
                        Authority has reported this fix as completed. Community feedback is needed to officially verify the fix quality.
                      </p>

                      <div className="flex gap-2">
                        <button
                          onClick={() => setVerifyApproved(true)}
                          className={`flex-1 py-2 rounded-lg text-xs font-semibold flex items-center justify-center gap-1 cursor-pointer transition-all ${
                            verifyApproved === true ? "bg-emerald-600 text-white shadow-md shadow-emerald-600/10" : "bg-white text-slate-700 border border-slate-200 hover:bg-slate-50"
                          }`}
                        >
                          <Check className="w-3.5 h-3.5" />
                          <span>Verify Fix</span>
                        </button>
                        <button
                          onClick={() => setVerifyApproved(false)}
                          className={`flex-1 py-2 rounded-lg text-xs font-semibold flex items-center justify-center gap-1 cursor-pointer transition-all ${
                            verifyApproved === false ? "bg-red-600 text-white shadow-md shadow-red-600/10" : "bg-white text-slate-700 border border-slate-200 hover:bg-slate-50"
                          }`}
                        >
                          <AlertCircle className="w-3.5 h-3.5" />
                          <span>Incomplete</span>
                        </button>
                      </div>

                      {verifyApproved !== null && (
                        <div className="flex flex-col gap-2 animate-fade-in">
                          <textarea
                            value={verifyComment}
                            onChange={(e) => setVerifyComment(e.target.value)}
                            placeholder="Add details, comments, or observation notes..."
                            className="bg-white border border-slate-200 rounded-lg p-2 text-xs text-slate-800 placeholder-slate-400 focus:outline-none focus:border-blue-500 font-sans focus:ring-1 focus:ring-blue-500/20"
                            rows={2}
                          />
                          <button
                            onClick={handleSubmitVerification}
                            className="bg-blue-600 hover:bg-blue-700 text-white py-2 rounded-lg text-xs font-bold cursor-pointer transition-all shadow-sm active:scale-98"
                          >
                            Submit Community Verification (Weight {currentUser?.level === "Platinum" ? "4x" : currentUser?.level === "Gold" ? "3x" : "1x"})
                          </button>
                        </div>
                      )}
                    </div>
                  )}

                  {/* COMMUNITY AUDIT & DUPLICATE/FIXED VOTING (For active issues: OPEN, ASSIGNED, IN_PROGRESS) */}
                  {selectedIssue.status !== IssueStatus.RESOLVED && selectedIssue.status !== IssueStatus.CLOSED && selectedIssue.status !== IssueStatus.REJECTED && selectedIssue.status !== IssueStatus.SPAM && selectedIssueDetails && (
                    <div className="bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 rounded-xl flex flex-col gap-3 animate-fade-in shadow-sm">
                      <div className="flex justify-between items-start gap-2">
                        <h4 className="text-xs font-bold text-slate-800 dark:text-slate-200 flex items-center gap-1.5 font-display">
                          <Shield className="w-3.5 h-3.5 text-blue-600" />
                          <span>Community Authenticity & Fix Audit</span>
                        </h4>
                        {selectedIssue.communityMarkedFixed && (
                          <span className="bg-emerald-100 dark:bg-emerald-950 text-emerald-800 dark:text-emerald-300 text-[9px] px-2 py-0.5 rounded-full font-bold uppercase border border-emerald-200 animate-pulse">
                            🏆 Voted Fixed!
                          </span>
                        )}
                      </div>

                      <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-normal font-sans">
                        Help verify this civic report. Cast structured votes to prevent duplicates, confirm active issue validity, or signal community-driven fixes.
                      </p>

                      {/* Vote Count Stats Grid */}
                      <div className="grid grid-cols-3 gap-2 bg-white dark:bg-slate-950 p-2.5 rounded-lg border border-slate-150 dark:border-slate-850">
                        <div className="flex flex-col items-center">
                          <span className="text-[10px] font-bold text-blue-600">{(selectedIssue.communityRealVotes || []).length}</span>
                          <span className="text-[8px] text-slate-400 uppercase font-semibold">Active Defect</span>
                        </div>
                        <div className="flex flex-col items-center border-x border-slate-100 dark:border-slate-850">
                          <span className="text-[10px] font-bold text-amber-600 font-sans">{(selectedIssue.communityDuplicateVotes || []).length}</span>
                          <span className="text-[8px] text-slate-400 uppercase font-semibold">Duplicates</span>
                        </div>
                        <div className="flex flex-col items-center">
                          <span className="text-[10px] font-bold text-emerald-600">{(selectedIssue.communityFixedVotes || []).length}</span>
                          <span className="text-[8px] text-slate-400 uppercase font-semibold">Voted Fixed</span>
                        </div>
                      </div>

                      {/* Voting Buttons */}
                      {currentUser && (
                        <div className="flex flex-col gap-2">
                          <div className="flex gap-1.5">
                            {/* Confirm Real */}
                            <button
                              onClick={() => handleCommunityVerifyVote("REAL")}
                              className={`flex-1 py-1.5 rounded-lg text-[10px] font-bold flex items-center justify-center gap-1 cursor-pointer transition-all border ${
                                (selectedIssue.communityRealVotes || []).includes(currentUser.id)
                                  ? "bg-blue-600 border-blue-600 text-white"
                                  : "bg-white dark:bg-slate-950 border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-50"
                              }`}
                            >
                              <Check className="w-3 h-3" />
                              <span>Confirm Real</span>
                            </button>

                            {/* Mark as Fixed */}
                            <button
                              onClick={() => handleCommunityVerifyVote("FIXED")}
                              className={`flex-1 py-1.5 rounded-lg text-[10px] font-bold flex items-center justify-center gap-1 cursor-pointer transition-all border ${
                                (selectedIssue.communityFixedVotes || []).includes(currentUser.id)
                                  ? "bg-emerald-600 border-emerald-600 text-white animate-pulse"
                                  : "bg-white dark:bg-slate-950 border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-50"
                              }`}
                            >
                              <CheckCircle className="w-3 h-3" />
                              <span>Vote: Fixed!</span>
                            </button>
                          </div>

                          {/* Link Duplicate Action */}
                          <div className="flex gap-1.5">
                            <button
                              onClick={() => {
                                const targetId = prompt("Enter the ID of the original active issue to link as duplicate:");
                                if (targetId) {
                                  handleCommunityVerifyVote("DUPLICATE", "Duplicate report correlation.", targetId);
                                }
                              }}
                              className="flex-1 py-1.5 bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 hover:border-amber-400 text-slate-700 dark:text-slate-300 rounded-lg text-[10px] font-bold flex items-center justify-center gap-1 cursor-pointer transition-all"
                            >
                              <AlertTriangle className="w-3 h-3 text-amber-500" />
                              <span>Flag as Duplicate Issue</span>
                            </button>
                          </div>
                        </div>
                      )}

                      {/* Community Mark Fixed alert / transition block */}
                      {selectedIssue.communityMarkedFixed && (
                        <div className="bg-emerald-50 dark:bg-emerald-950/20 border border-emerald-200 dark:border-emerald-900/50 p-2.5 rounded-lg flex flex-col gap-1 text-center animate-fade-in">
                          <span className="text-[10px] font-bold text-emerald-800 dark:text-emerald-300 uppercase">
                            🏆 Consensus: Resolved by Community!
                          </span>
                          <span className="text-[9px] text-emerald-700/90 dark:text-emerald-400/80 leading-normal">
                            High-reputation verifiers have voted that this issue has been successfully resolved.
                          </span>
                          {currentUser && (currentUser.role === UserRole.AUTHORITY_ADMIN || currentUser.role === UserRole.SUPER_ADMIN || currentUser.role === UserRole.CITIZEN) && (
                            <button
                              onClick={() => handleTransition(selectedIssue.id, IssueStatus.RESOLVED)}
                              className="mt-2 w-full bg-emerald-600 hover:bg-emerald-700 text-white font-bold py-1.5 px-2 rounded text-[10px] uppercase cursor-pointer transition-all shadow-sm"
                            >
                              Confirm community fix & mark RESOLVED
                            </button>
                          )}
                        </div>
                      )}

                      {/* Reporter-only direct validation fix bypass */}
                      {currentUser && selectedIssue.reporterId === currentUser.id && !selectedIssue.communityMarkedFixed && (
                        <div className="border-t border-slate-200 dark:border-slate-800 pt-2.5 flex flex-col gap-1.5">
                          <span className="text-[9px] font-bold text-slate-400 uppercase tracking-wide">Reporter Privileges:</span>
                          <button
                            onClick={() => {
                              if (confirm("Are you sure this issue you reported is now resolved?")) {
                                handleTransition(selectedIssue.id, IssueStatus.RESOLVED);
                              }
                            }}
                            className="w-full bg-blue-50 hover:bg-blue-100 text-blue-700 dark:bg-blue-950/20 dark:text-blue-300 font-bold py-1.5 px-2 rounded-lg text-[10px] transition cursor-pointer"
                          >
                            Mark my Reported Issue as Resolved
                          </button>
                        </div>
                      )}
                    </div>
                  )}

                  {/* ASYNCHRONOUS DATA RETRIEVAL HANDLER SKELETON */}
                  {!selectedIssueDetails || selectedIssueDetails.timeline[0]?.issueId !== selectedIssue.id ? (
                    <div className="flex flex-col items-center justify-center py-12 gap-3 text-slate-400 border border-slate-100 rounded-xl bg-slate-50/50">
                      <RefreshCw className="w-7 h-7 text-blue-500 animate-spin" />
                      <p className="text-xs font-semibold text-slate-650">Retrieving city ledger audit trail...</p>
                    </div>
                  ) : (
                    <>
                      {/* TIMELINE OF EVENTS */}
                      <div className="flex flex-col gap-2.5 pt-1 animate-fade-in">
                        <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">Issue Timeline Audit Trail</span>
                        <div className="flex flex-col gap-2 max-h-[160px] overflow-y-auto pr-1 border border-slate-100 rounded-lg p-2 bg-slate-50/50">
                          {selectedIssueDetails.timeline.map((ev) => (
                            <div key={ev.id} className="text-[10px] flex gap-2 items-start bg-white p-2 rounded-lg border border-slate-150 text-slate-700 shadow-sm">
                              <div className="mt-0.5">
                                {ev.type === "CREATED" ? (
                                  <Plus className="w-3 h-3 text-blue-500" />
                                ) : ev.type === "STATUS_CHANGED" ? (
                                  <RefreshCw className="w-3 h-3 text-purple-500" />
                                ) : ev.type === "VERIFIED" ? (
                                  <UserCheck className="w-3 h-3 text-emerald-500" />
                                ) : (
                                  <MessageSquare className="w-3 h-3 text-slate-400" />
                                )}
                              </div>
                              <div className="flex-1">
                                <p className="text-slate-600 leading-tight">
                                  <span className="font-bold text-slate-800">{ev.userName}</span>: {ev.description}
                                </p>
                                <span className="text-[8px] text-slate-400 font-mono block mt-0.5">
                                  {new Date(ev.createdAt).toLocaleDateString()} {new Date(ev.createdAt).toLocaleTimeString([], {hour:"2-digit", minute:"2-digit"})}
                                </span>
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>

                      {/* COMMENTS LOG PANEL */}
                      <div className="flex flex-col gap-2.5 pt-1 animate-fade-in">
                        <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">Community Feedback ({selectedIssueDetails.comments.length})</span>
                        
                        <div className="flex flex-col gap-2 max-h-[160px] overflow-y-auto pr-1 border border-slate-100 rounded-lg p-2 bg-slate-50/50">
                          {selectedIssueDetails.comments.map((comm) => (
                            <div key={comm.id} className="text-[10px] flex flex-col gap-1 bg-white p-2 rounded-lg border border-slate-150 text-slate-750 shadow-sm">
                              <div className="flex justify-between items-center text-slate-500 font-bold mb-0.5">
                                <span>{comm.isPseudonymous ? "Citizen from Ward" : comm.userName}</span>
                                <span className="text-[8px] font-mono font-normal">{new Date(comm.createdAt).toLocaleDateString()}</span>
                              </div>
                              <p className="text-slate-700">{comm.content}</p>
                            </div>
                          ))}
                          {selectedIssueDetails.comments.length === 0 && (
                            <p className="text-[10px] text-slate-400 italic text-center py-4">No comments posted yet. Start the conversation!</p>
                          )}
                        </div>

                        {/* Post Comment Input */}
                        <div className="flex gap-1.5 mt-1.5">
                          <input
                            type="text"
                            placeholder="Ask questions or suggest detail fixes..."
                            value={newCommentText}
                            onChange={(e) => setNewCommentText(e.target.value)}
                            className="flex-1 bg-white border border-slate-200 rounded-lg p-2 text-xs text-slate-800 placeholder-slate-400 focus:outline-none focus:border-blue-500 font-sans focus:ring-1 focus:ring-blue-500/20"
                          />
                          <button
                            onClick={handlePostComment}
                            className="bg-blue-600 hover:bg-blue-700 p-2 rounded-lg text-white flex items-center justify-center cursor-pointer transition-all shadow-sm active:scale-95"
                          >
                            <Send className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    </>
                  )}

                </div>
              </div>

            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* --- 4. MULTI-STEP DIALOG MODAL REPORT FLOW --- */}
      <AnimatePresence>
        {showReportModal && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm">
            <motion.div
              initial={{ scale: 0.95, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.95, opacity: 0 }}
              className="bg-white border border-slate-200 w-full max-w-lg rounded-2xl overflow-hidden shadow-2xl flex flex-col max-h-[90vh]"
            >
              <header className="px-5 py-4 border-b border-slate-100 flex justify-between items-center bg-slate-50">
                <div className="flex items-center gap-2">
                  <Sparkles className="w-5 h-5 text-blue-600" />
                  <h3 className="text-sm font-bold text-slate-800 font-display">Report Civic Infrastructure Defect</h3>
                </div>
                <button
                  onClick={() => setShowReportModal(false)}
                  className="text-slate-500 hover:text-slate-800 text-xs font-bold cursor-pointer"
                >
                  Cancel
                </button>
              </header>

              {/* Progress Steps indicators */}
              <div className="bg-slate-50/50 px-5 py-2.5 flex items-center gap-2 border-b border-slate-200">
                <div className="flex items-center gap-1.5 text-[11px] font-bold">
                  <span className={`w-4 h-4 rounded-full flex items-center justify-center text-[10px] ${reportStep >= 1 ? "bg-blue-600 text-white" : "bg-slate-200 text-slate-500"}`}>1</span>
                  <span className={reportStep >= 1 ? "text-blue-600" : "text-slate-400"}>File Details</span>
                </div>
                <ChevronRight className="w-3 h-3 text-slate-400" />
                <div className="flex items-center gap-1.5 text-[11px] font-bold">
                  <span className={`w-4 h-4 rounded-full flex items-center justify-center text-[10px] ${reportStep >= 2 ? "bg-blue-600 text-white" : "bg-slate-200 text-slate-500"}`}>2</span>
                  <span className={reportStep >= 2 ? "text-blue-600" : "text-slate-400"}>AI Classify</span>
                </div>
              </div>

              {/* Content Form Scroll area */}
              <div className="flex-1 overflow-y-auto p-5 flex flex-col gap-4">
                
                {isSubmittingReport ? (
                  <div className="flex-1 flex flex-col justify-center items-center py-12 px-6 text-center gap-6">
                    {/* Animated Shimmer Circle */}
                    <div className="relative">
                      <div className="w-16 h-16 rounded-full border-4 border-blue-100 border-t-blue-600 animate-spin" />
                      <Sparkles className="w-6 h-6 text-blue-500 absolute inset-0 m-auto animate-pulse" />
                    </div>

                    <div className="flex flex-col gap-2 max-w-sm">
                      <h4 className="text-sm font-bold text-slate-800 animate-pulse">Filing Secure Civic Complaint</h4>
                      <p className="text-xs text-slate-500 leading-relaxed">
                        Encrypting evidence, localizing ward coordinates, and executing smart-prioritization score calculations on CivicPulse nodes...
                      </p>
                    </div>

                    {/* Progress Shimmer Rows */}
                    <div className="w-full bg-slate-100 border border-slate-200 rounded-xl p-4 flex flex-col gap-3">
                      <div className="flex items-center justify-between text-[10px] font-bold text-slate-400">
                        <span>LEDGER SYNC STATUS</span>
                        <span className="text-blue-600 animate-pulse font-mono font-extrabold">UPLOADING & ANALYZING...</span>
                      </div>
                      <div className="h-2 w-full bg-slate-200 rounded-full overflow-hidden relative">
                        <div className="absolute top-0 left-0 h-full bg-blue-600 animate-pulse" style={{ width: "85%" }} />
                      </div>
                      <div className="flex flex-col gap-1.5 text-left font-mono text-[9px] text-slate-500 bg-white p-2.5 rounded border border-slate-100">
                        <div className="flex items-center gap-2">
                          <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-ping" />
                          <span>[OK] Base64 Photo blurs completed</span>
                        </div>
                        <div className="flex items-center gap-2">
                          <span className="w-1.5 h-1.5 rounded-full bg-blue-500 animate-pulse" />
                          <span>[SYNC] Committing to City Ward snapshot</span>
                        </div>
                      </div>
                    </div>
                  </div>
                ) : (
                  <>
                    {safetyViolation && (
                      <div className="bg-rose-50 border border-rose-200 text-rose-800 px-4 py-3 rounded-xl flex flex-col gap-1 shadow-sm">
                        <div className="flex items-center gap-2 font-bold text-xs">
                          <AlertTriangle className="w-4 h-4 text-rose-600 flex-shrink-0" />
                          <span>{safetyViolation.message}</span>
                        </div>
                        {safetyViolation.violations && safetyViolation.violations.length > 0 && (
                          <div className="flex flex-wrap gap-1 mt-1">
                            {safetyViolation.violations.map((v, i) => (
                              <span key={i} className="text-[9px] font-mono font-bold bg-rose-100 text-rose-700 px-1.5 py-0.5 rounded uppercase">
                                Violation: {v.replace("_", " ")}
                              </span>
                            ))}
                          </div>
                        )}
                        <p className="text-[10px] text-rose-600/95 mt-1 leading-normal font-sans">
                          Our alignment model requires genuine, real-world camera photo captures of municipal problems. Under content guidelines, uploads containing sexually explicit, religious/theological, AI-generated/synthetic, or unrelated/spam content are strictly prohibited. Please modify your inputs or attachment to proceed.
                        </p>
                      </div>
                    )}

                    {/* STEP 1: CAPTURE MEDIA, TITLE, SPEECH */}
                    {reportStep === 1 && (
                      <div className="flex flex-col gap-4">
                        
                        {/* Media upload option */}
                        <div>
                          <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wider block mb-1.5">Attach Photo or Video Evidence (Vision classification)</span>
                          
                          {reportForm.photo ? (
                            <div className="relative aspect-[16/9] bg-slate-50 rounded-xl overflow-hidden border border-slate-200 shadow-sm">
                              <img src={reportForm.photo} alt="Report capture preview" className="absolute inset-0 w-full h-full object-cover" />
                              <button
                                onClick={() => setReportForm(prev => ({ ...prev, photo: "" }))}
                                className="absolute top-2 right-2 bg-white/90 hover:bg-white px-2.5 py-1 rounded-md text-xs text-red-600 border border-slate-200 font-bold shadow-sm"
                              >
                                Remove Photo
                              </button>
                            </div>
                          ) : reportForm.video ? (
                            <div className="relative aspect-[16/9] bg-slate-50 rounded-xl overflow-hidden border border-slate-200 shadow-sm">
                              <video src={reportForm.video} controls className="absolute inset-0 w-full h-full object-cover" />
                              <button
                                onClick={() => setReportForm(prev => ({ ...prev, video: "", videoMimeType: "" }))}
                                className="absolute top-2 right-2 bg-white/90 hover:bg-white px-2.5 py-1 rounded-md text-xs text-red-600 border border-slate-200 font-bold shadow-sm z-10"
                              >
                                Remove Video
                              </button>
                            </div>
                          ) : (
                            <div className="grid grid-cols-1 gap-3">
                              <div className="grid grid-cols-2 gap-2">
                                <label className="border border-dashed border-slate-200 hover:border-blue-500/50 rounded-xl aspect-[16/11] bg-slate-50 flex flex-col items-center justify-center text-slate-500 hover:text-slate-800 cursor-pointer transition shadow-sm">
                                  <Camera className="w-6 h-6 mb-1 text-blue-600" />
                                  <span className="text-xs font-semibold text-center px-2">Upload Photo / Snap</span>
                                  <span className="text-[9px] text-slate-400 mt-0.5 text-center px-1">PNG, JPG (Face blurred)</span>
                                  <input
                                    type="file"
                                    accept="image/*"
                                    onChange={handlePhotoUpload}
                                    className="hidden"
                                  />
                                </label>

                                <label className="border border-dashed border-slate-200 hover:border-blue-500/50 rounded-xl aspect-[16/11] bg-slate-50 flex flex-col items-center justify-center text-slate-500 hover:text-slate-800 cursor-pointer transition shadow-sm">
                                  <Video className="w-6 h-6 mb-1 text-purple-600" />
                                  <span className="text-xs font-semibold text-center px-2">Upload Video Evidence</span>
                                  <span className="text-[9px] text-slate-400 mt-0.5 text-center px-1">MP4, MOV (Max 25MB)</span>
                                  <input
                                    type="file"
                                    accept="video/*"
                                    onChange={handleVideoUpload}
                                    className="hidden"
                                  />
                                </label>
                              </div>

                              {/* Preloaded evaluation templates for quick testing */}
                              <div className="border-t border-slate-100 pt-2.5">
                                <span className="text-[10px] text-slate-400 block mb-1.5 font-medium">Or pick a sandbox template (Optional helper for quick testing):</span>
                                
                                <div className="mb-2">
                                  <span className="text-[9px] font-semibold text-slate-500 uppercase block mb-1">Photo Templates:</span>
                                  <div className="grid grid-cols-3 gap-1.5">
                                    <button
                                      onClick={() => selectPreloadedImage("https://images.unsplash.com/photo-1515162305285-0293e4767cc2?auto=format&fit=crop&w=800&q=80")}
                                      className="bg-slate-50 hover:bg-slate-100 p-1.5 rounded border border-slate-200 text-[10px] text-slate-600 cursor-pointer font-medium transition"
                                    >
                                      Deep Pothole
                                    </button>
                                    <button
                                      onClick={() => selectPreloadedImage("https://images.unsplash.com/photo-1611284446314-60a58ac0deb9?auto=format&fit=crop&w=800&q=80")}
                                      className="bg-slate-50 hover:bg-slate-100 p-1.5 rounded border border-slate-200 text-[10px] text-slate-600 cursor-pointer font-medium transition"
                                    >
                                      Waste Overflow
                                    </button>
                                    <button
                                      onClick={() => selectPreloadedImage("https://images.unsplash.com/photo-1509042239860-f550ce710b93?auto=format&fit=crop&w=800&q=80")}
                                      className="bg-slate-50 hover:bg-slate-100 p-1.5 rounded border border-slate-200 text-[10px] text-slate-600 cursor-pointer font-medium transition"
                                    >
                                      Dead Streetlamp
                                    </button>
                                  </div>
                                </div>

                                <div>
                                  <span className="text-[9px] font-semibold text-slate-500 uppercase block mb-1">Video Templates:</span>
                                  <div className="grid grid-cols-3 gap-1.5">
                                    <button
                                      onClick={() => selectPreloadedVideo("https://www.w3schools.com/html/mov_bbb.mp4")}
                                      className="bg-purple-50 hover:bg-purple-100 p-1.5 rounded border border-purple-200 text-[10px] text-purple-700 cursor-pointer font-medium transition"
                                    >
                                      Road Pothole Video
                                    </button>
                                    <button
                                      onClick={() => selectPreloadedVideo("https://interactive-examples.mdn.mozilla.net/media/cc0-videos/flower.mp4")}
                                      className="bg-purple-50 hover:bg-purple-100 p-1.5 rounded border border-purple-200 text-[10px] text-purple-700 cursor-pointer font-medium transition"
                                    >
                                      Water Line Leak Video
                                    </button>
                                    <button
                                      onClick={() => selectPreloadedVideo("game-footage-cgi-unrelated")}
                                      className="bg-rose-50 hover:bg-rose-100 p-1.5 rounded border border-rose-200 text-[10px] text-rose-700 cursor-pointer font-medium transition"
                                    >
                                      Fake/CGI Game (Rejects!)
                                    </button>
                                  </div>
                                </div>
                              </div>
                            </div>
                          )}
                        </div>

                        {/* Coordinates & geolocation block */}
                        <div className="bg-slate-50 dark:bg-slate-900 p-4 rounded-xl border border-slate-200 dark:border-slate-800 flex flex-col gap-3 shadow-sm">
                          <div className="flex justify-between items-center gap-3">
                            <div className="flex items-center gap-2.5">
                              <div className="relative">
                                <MapPin className={`w-5 h-5 ${gpsAutoDetected ? "text-emerald-500" : "text-blue-600"}`} />
                                {isDetectingGPS && (
                                  <span className="absolute -top-1 -right-1 w-2.5 h-2.5 rounded-full bg-blue-600 animate-ping" />
                                )}
                              </div>
                              <div className="text-left">
                                <span className="text-[10px] font-bold text-slate-500 uppercase block tracking-wider">
                                  {isDetectingGPS ? "Detecting GPS Position..." : "GPS Capture Location"}
                                </span>
                                <span className="text-xs text-slate-800 dark:text-slate-200 font-bold line-clamp-1">{reportForm.address}</span>
                                <span className="text-[9px] text-slate-400 dark:text-slate-500 block font-mono font-bold">({reportForm.lat}, {reportForm.lng})</span>
                              </div>
                            </div>
                            <button
                              onClick={captureCurrentGPS}
                              disabled={isDetectingGPS}
                              className={`px-3 py-1.5 rounded-lg border text-[10px] font-bold flex items-center gap-1.5 transition shadow-xs cursor-pointer ${
                                isDetectingGPS 
                                  ? "bg-slate-100 text-slate-400 border-slate-200" 
                                  : "bg-white hover:bg-slate-50 text-slate-700 border-slate-200 dark:bg-slate-800 dark:hover:bg-slate-750 dark:border-slate-700"
                              }`}
                            >
                              <RefreshCw className={`w-3.5 h-3.5 ${isDetectingGPS ? "animate-spin" : ""}`} />
                              <span>{isDetectingGPS ? "Detecting..." : "Re-Grab"}</span>
                            </button>
                          </div>

                          {/* Interactive Mini-Map for pinpointing/adjusting location */}
                          <div className="flex flex-col gap-1.5 border-t border-slate-200/60 dark:border-slate-800/60 pt-2.5">
                            <div className="flex justify-between items-center">
                              <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">Adjust Pin on Grid (Click map directly)</span>
                              {gpsAutoDetected && !isDetectingGPS && (
                                <span className="text-[9px] text-emerald-600 dark:text-emerald-400 font-bold bg-emerald-50 dark:bg-emerald-950/40 px-1.5 py-0.5 rounded">GPS Active</span>
                              )}
                            </div>
                            <div className="relative bg-[#e5e3df] dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden aspect-[16/6] flex items-center justify-center p-1 shadow-inner group">
                              <svg 
                                viewBox="0 0 800 500" 
                                className="w-full h-full text-slate-400 cursor-crosshair select-none"
                                onClick={(e) => {
                                  const svg = e.currentTarget;
                                  const rect = svg.getBoundingClientRect();
                                  const clickX = ((e.clientX - rect.left) / rect.width) * 800;
                                  const clickY = ((e.clientY - rect.top) / rect.height) * 500;
                                  const loc = getSimulatedLocationFromSVG(clickX, clickY);
                                  setReportForm(prev => ({
                                    ...prev,
                                    lat: loc.lat,
                                    lng: loc.lng,
                                    address: loc.address
                                  }));
                                  setGpsAutoDetected(true);
                                }}
                              >
                                {/* Grid background simulation pattern */}
                                <rect width="100%" height="100%" fill="rgba(148, 163, 184, 0.05)" />
                                
                                {/* Ward 17 - Central Plaza */}
                                <path d="M 50 50 L 350 50 L 300 300 L 50 250 Z" fill="rgba(59, 130, 246, 0.05)" stroke="rgba(59, 130, 246, 0.15)" strokeWidth="1" />
                                <text x="140" y="120" className="fill-blue-500/50 text-[10px] font-bold font-display pointer-events-none">Ward 17</text>
                                
                                {/* Ward 9 - Hospital */}
                                <path d="M 350 50 L 750 100 L 700 350 L 300 300 Z" fill="rgba(239, 68, 68, 0.05)" stroke="rgba(239, 68, 68, 0.15)" strokeWidth="1" />
                                <text x="510" y="160" className="fill-red-500/50 text-[10px] font-bold font-display pointer-events-none">Ward 9</text>
                                
                                {/* Ward 12 - Metro Transit */}
                                <path d="M 50 250 L 300 300 L 400 450 L 50 450 Z" fill="rgba(168, 85, 247, 0.05)" stroke="rgba(168, 85, 247, 0.15)" strokeWidth="1" />
                                <text x="130" y="370" className="fill-purple-500/50 text-[10px] font-bold font-display pointer-events-none">Ward 12</text>
                                
                                {/* Ward 22 - Industrial */}
                                <path d="M 300 300 L 700 350 L 750 450 L 400 450 Z" fill="rgba(100, 116, 139, 0.03)" stroke="rgba(100, 116, 139, 0.12)" strokeWidth="1" />
                                <text x="520" y="410" className="fill-slate-500/50 text-[10px] font-bold font-display pointer-events-none">Ward 22</text>

                                {/* Active Pin rendering */}
                                {(() => {
                                  const latFactor = (reportForm.lat - 40.7100) / 0.0060;
                                  const lngFactor = (reportForm.lng - (-74.0120)) / 0.0080;
                                  const x = 100 + lngFactor * 600;
                                  const y = 400 - latFactor * 300;

                                  return (
                                    <g className="transition-all duration-300">
                                      <circle cx={x} cy={y} r="18" fill="rgba(59, 130, 246, 0.25)" className="animate-ping" />
                                      <circle cx={x} cy={y} r="8" fill="#3b82f6" stroke="#ffffff" strokeWidth="2.5" className="shadow-lg" />
                                      <path d={`M ${x} ${y} L ${x - 6} ${y - 14} L ${x + 6} ${y - 14} Z`} fill="#1e3a8a" />
                                    </g>
                                  );
                                })()}
                              </svg>
                              <div className="absolute bottom-1.5 right-1.5 bg-slate-950/80 text-white text-[8px] px-1.5 py-0.5 rounded font-mono pointer-events-none font-bold">
                                Interactive Grid (Click to relocate)
                              </div>
                            </div>
                          </div>
                        </div>

                        {/* Text Inputs */}
                        <div className="flex flex-col gap-1">
                          <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">Issue Title Summary</span>
                          <input
                            type="text"
                            placeholder="e.g. Broken streetlight on school corner crosswalk"
                            value={reportForm.title}
                            onChange={(e) => setReportForm(prev => ({ ...prev, title: e.target.value }))}
                            className="bg-white border border-slate-200 rounded-lg p-2.5 text-xs text-slate-850 placeholder-slate-400 focus:outline-none focus:border-blue-500 font-sans focus:ring-1 focus:ring-blue-500/20"
                          />
                        </div>

                        {/* Text / Speech Description */}
                        <div className="flex flex-col gap-1.5">
                          <div className="flex justify-between items-center">
                            <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">Detailed Description</span>
                            <button
                              onClick={toggleSpeechRecognition}
                              className={`px-2 py-0.5 rounded text-[9px] font-extrabold flex items-center gap-1 transition-all ${
                                isRecording ? "bg-red-600 text-white animate-pulse" : "bg-blue-50 text-blue-600"
                              }`}
                            >
                              {isRecording ? <MicOff className="w-2.5 h-2.5" /> : <Mic className="w-2.5 h-2.5" />}
                              <span>{isRecording ? "Listening (Click Stop)" : "Speech to Text"}</span>
                            </button>
                          </div>
                          <textarea
                            placeholder="Describe the hazard size, vicinity risks, sewage leaks, or context details so NLP pipelines categorize effectively..."
                            value={reportForm.description}
                            onChange={(e) => setReportForm(prev => ({ ...prev, description: e.target.value }))}
                            rows={3}
                            className="bg-white border border-slate-200 rounded-lg p-2.5 text-xs text-slate-850 placeholder-slate-400 focus:outline-none focus:border-blue-500 font-sans focus:ring-1 focus:ring-blue-500/20"
                          />
                        </div>

                        {/* Consent block */}
                        <label className="flex items-start gap-2.5 bg-blue-50/40 p-3 rounded-lg border border-blue-100/60 cursor-pointer select-none">
                          <input
                            type="checkbox"
                            checked={reportForm.explicitConsent}
                            onChange={(e) => setReportForm(prev => ({ ...prev, explicitConsent: e.target.checked }))}
                            className="mt-0.5"
                          />
                          <div className="text-left text-[10px] text-slate-500 leading-relaxed">
                            <span className="font-bold text-slate-800 block mb-0.5">Privacy & Responsible AI Consent</span>
                            Explicitly grant permission to capture browser geolocation coordinates and apply server-side plate/face blurring pre-filters for public displays.
                          </div>
                        </label>

                      </div>
                    )}

                    {/* STEP 2: DUPLICATE DETECTION & AI CATEGORIZATION PREVIEW */}
                    {reportStep === 2 && (
                      <div className="flex flex-col gap-4">
                        
                        {/* Loading or preview logs block */}
                        {isClassifying ? (
                          <div className="flex flex-col gap-4">
                            <div className="bg-blue-50/70 border border-blue-100 p-4 rounded-xl flex items-center gap-3">
                              <Sparkles className="w-5 h-5 text-blue-600 animate-spin" />
                              <div className="text-left">
                                <span className="text-xs font-bold text-blue-800 block">CivicPulse AI &bull; Processing Pipeline</span>
                                <span className="text-[10px] text-blue-600/85 font-mono">Analyzing coordinates, text sentiment, and visual proof...</span>
                              </div>
                            </div>

                            {/* Shimmer skeleton screen */}
                            <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 flex flex-col gap-4 shadow-sm">
                              <div className="flex items-center gap-2 border-b border-slate-200 pb-2.5">
                                <div className="h-4 w-36 bg-slate-200 animate-pulse rounded" />
                              </div>

                              <div className="grid grid-cols-2 gap-3">
                                <div className="flex flex-col gap-1.5">
                                  <div className="h-2 w-16 bg-slate-200 animate-pulse rounded" />
                                  <div className="h-4 w-28 bg-slate-200 animate-pulse rounded" />
                                </div>
                                <div className="flex flex-col gap-1.5">
                                  <div className="h-2 w-16 bg-slate-200 animate-pulse rounded" />
                                  <div className="h-4 w-24 bg-slate-200 animate-pulse rounded" />
                                </div>
                                <div className="flex flex-col gap-1.5">
                                  <div className="h-2 w-20 bg-slate-200 animate-pulse rounded" />
                                  <div className="h-4 w-20 bg-slate-200 animate-pulse rounded" />
                                </div>
                                <div className="flex flex-col gap-1.5">
                                  <div className="h-2 w-14 bg-slate-200 animate-pulse rounded" />
                                  <div className="h-4 w-16 bg-slate-200 animate-pulse rounded" />
                                </div>
                              </div>

                              <div className="border-t border-slate-200 pt-3">
                                <div className="h-3 w-36 bg-slate-200 animate-pulse rounded mb-2.5" />
                                <div className="bg-slate-900 p-3 rounded-lg flex flex-col gap-1.5">
                                  <div className="h-2 w-4/5 bg-slate-700 animate-pulse rounded" />
                                  <div className="h-2 w-2/3 bg-slate-700 animate-pulse rounded" />
                                  <div className="h-2 w-3/4 bg-slate-700 animate-pulse rounded" />
                                </div>
                              </div>
                            </div>
                          </div>
                        ) : (
                          <div className="flex flex-col gap-4">
                            
                            {/* Duplicate warning check block */}
                            {duplicateWarning?.hasPotentialDuplicates && (
                              <div className="bg-red-50 border border-red-200 p-4 rounded-xl flex flex-col gap-2.5">
                                <div className="flex items-center gap-1.5 text-red-700">
                                  <AlertTriangle className="w-4 h-4" />
                                  <span className="text-xs font-bold">Potential Duplicate Complaints Spotted Nearby</span>
                                </div>
                                <p className="text-[10px] text-slate-600 font-sans">
                                  Our duplicate detector identified active issues reported within 50 meters of your coordinates with similar text content:
                                </p>

                                <div className="flex flex-col gap-2 mt-1">
                                  {duplicateWarning.duplicates.map((dup) => (
                                    <div key={dup.issue.id} className="bg-white p-2.5 rounded border border-slate-200 flex justify-between items-center gap-3">
                                      <div>
                                        <span className="text-[9px] font-mono text-blue-600 font-bold block">{dup.issue.id} ({dup.distanceMeters}m away)</span>
                                        <span className="text-xs font-bold text-slate-800 line-clamp-1">{dup.issue.title}</span>
                                      </div>
                                      <button
                                        onClick={() => submitFinalReport(dup.issue.id)}
                                        className="bg-blue-600 hover:bg-blue-700 text-white font-bold px-2.5 py-1 rounded text-[10px] whitespace-nowrap cursor-pointer transition shadow-sm"
                                      >
                                        Link & Upvote Instead
                                      </button>
                                    </div>
                                  ))}
                                </div>
                              </div>
                            )}

                            {/* AI categorization transparent outcome representation */}
                            {aiPreview && (
                              <div className="bg-slate-50 p-4 rounded-xl border border-slate-200 flex flex-col gap-3">
                                <div className="flex items-center gap-1.5 text-blue-700 border-b border-slate-200 pb-2">
                                  <Sparkles className="w-4 h-4" />
                                  <span className="text-xs font-bold">CivicPulse AI Classification Summary</span>
                                </div>

                                <div className="grid grid-cols-2 gap-3 text-xs">
                                  <div>
                                    <span className="text-[9px] font-bold text-slate-400 uppercase block">Category mapped</span>
                                    <span className="text-slate-800 font-bold font-mono">{aiPreview.category.replace("_", " ")}</span>
                                  </div>
                                  <div>
                                    <span className="text-[9px] font-bold text-slate-400 uppercase block">Estimated severity</span>
                                    <span className="text-slate-800 font-bold font-mono">{aiPreview.severity}</span>
                                  </div>
                                  <div>
                                    <span className="text-[9px] font-bold text-slate-400 uppercase block">Model confidence</span>
                                    <span className="text-blue-600 font-bold font-mono">{Math.round(aiPreview.confidenceScore * 100)}%</span>
                                  </div>
                                  <div>
                                    <span className="text-[9px] font-bold text-slate-400 uppercase block">Blur filters</span>
                                    <span className="text-emerald-600 font-bold font-mono">APPLIED</span>
                                  </div>
                                </div>

                                <div className="border-t border-slate-200 pt-2 text-[10px]">
                                  <span className="text-slate-500 font-bold uppercase block mb-1">Pipeline classification steps:</span>
                                  <div className="bg-slate-900 p-2.5 rounded font-mono text-[9px] text-slate-300 flex flex-col gap-1 max-h-[100px] overflow-y-auto border border-slate-850 shadow-inner">
                                    {aiPreview.pipelineLogs.map((log, idx) => (
                                      <div key={idx}>&gt; {log}</div>
                                    ))}
                                  </div>
                                </div>

                                {/* Overrides dropdown allowed for citizen transparency */}
                                <div className="border-t border-slate-200 pt-2 flex flex-col gap-2">
                                  <span className="text-[10px] text-slate-500">
                                    Feel free to override AI classification variables if they are incorrect:
                                  </span>
                                  <div className="grid grid-cols-2 gap-2 text-xs">
                                    <div className="flex flex-col gap-1">
                                      <span className="text-[9px] text-slate-400 uppercase">Category Override:</span>
                                      <select
                                        value={reportForm.category}
                                        onChange={(e) => setReportForm(prev => ({ ...prev, category: e.target.value as IssueCategory }))}
                                        className="bg-white border border-slate-200 rounded p-1.5 text-slate-800 cursor-pointer"
                                      >
                                        {Object.values(IssueCategory).map((cat) => (
                                          <option key={cat} value={cat}>{cat.replace("_", " ")}</option>
                                        ))}
                                      </select>
                                    </div>
                                    <div className="flex flex-col gap-1">
                                      <span className="text-[9px] text-slate-400 uppercase">Severity Override:</span>
                                      <select
                                        value={reportForm.severity}
                                        onChange={(e) => setReportForm(prev => ({ ...prev, severity: e.target.value as PriorityLevel }))}
                                        className="bg-white border border-slate-200 rounded p-1.5 text-slate-800 cursor-pointer"
                                      >
                                        {Object.values(PriorityLevel).map((p) => (
                                          <option key={p} value={p}>{p}</option>
                                        ))}
                                      </select>
                                    </div>
                                  </div>
                                </div>

                              </div>
                            )}

                          </div>
                        )}

                      </div>
                    )}
                  </>
                )}

              </div>

              {/* Footer navigation */}
              {!isSubmittingReport && (
                <footer className="px-5 py-4 border-t border-slate-200 bg-slate-50 flex justify-between gap-3">
                  {reportStep > 1 ? (
                    <button
                      onClick={() => setReportStep(1)}
                      className="bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-200 font-bold px-4 py-2 rounded-lg text-xs cursor-pointer transition shadow-sm"
                    >
                      Back to Details
                    </button>
                  ) : (
                    <div />
                  )}

                  {reportStep === 1 ? (
                    <button
                      onClick={() => {
                        if (!reportForm.explicitConsent) {
                          setReportForm(prev => ({ ...prev, explicitConsent: true }));
                        }
                        proceedToClassification();
                      }}
                      className="bg-blue-600 hover:bg-blue-700 text-white font-bold px-5 py-2 rounded-lg text-xs cursor-pointer transition flex items-center gap-1 shadow-sm hover:scale-[1.02] active:scale-[0.98]"
                    >
                      <span>Run AI Classification & Duplicate Check</span>
                      <ChevronRight className="w-3.5 h-3.5" />
                    </button>
                  ) : (
                    <button
                      onClick={() => submitFinalReport()}
                      disabled={isClassifying || isSubmittingReport}
                      className={`font-bold px-5 py-2 rounded-lg text-xs transition flex items-center gap-1 shadow-sm ${
                        isClassifying || isSubmittingReport
                          ? "bg-slate-300 text-slate-500 cursor-not-allowed"
                          : "bg-blue-600 hover:bg-blue-700 text-white cursor-pointer"
                      }`}
                    >
                      {isClassifying ? (
                        <>
                          <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                          <span>AI Classifying Image...</span>
                        </>
                      ) : (
                        <>
                          <Check className="w-3.5 h-3.5" />
                          <span>Confirm and File Complaint (+20 XP)</span>
                        </>
                      )}
                    </button>
                  )}
                </footer>
              )}

            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* --- MULTI-AUTH REGISTRATION & LOGIN MODAL --- */}
      <AnimatePresence>
        {showAuthModal && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm">
            <motion.div
              initial={{ scale: 0.95, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.95, opacity: 0 }}
              className="bg-white border border-slate-200 w-full max-w-md rounded-2xl overflow-hidden shadow-2xl flex flex-col max-h-[95vh]"
            >
              <header className="px-5 py-4 border-b border-slate-100 flex justify-between items-center bg-slate-50">
                <div className="flex items-center gap-2">
                  <Shield className="w-5 h-5 text-blue-600" />
                  <h3 className="text-sm font-bold text-slate-800 font-display">Secure Citizen Identity Portal</h3>
                </div>
                <button
                  onClick={() => setShowAuthModal(false)}
                  className="text-slate-500 hover:text-slate-800 text-xs font-bold cursor-pointer"
                >
                  Close
                </button>
              </header>

              <div className="p-6 flex flex-col gap-5 overflow-y-auto">
                {/* Method selector tabs */}
                <div className="grid grid-cols-3 gap-1 bg-slate-100 p-1 rounded-lg border border-slate-200">
                  <button
                    type="button"
                    onClick={() => { setAuthTab("email"); setOtpSent(false); }}
                    className={`py-1.5 rounded text-xs font-semibold transition cursor-pointer flex items-center justify-center gap-1 ${
                      authTab === "email" ? "bg-white text-blue-600 shadow-sm" : "text-slate-500 hover:text-slate-800"
                    }`}
                  >
                    <Mail className="w-3.5 h-3.5" />
                    <span>Email</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => { setAuthTab("mobile"); setOtpSent(false); }}
                    className={`py-1.5 rounded text-xs font-semibold transition cursor-pointer flex items-center justify-center gap-1 ${
                      authTab === "mobile" ? "bg-white text-blue-600 shadow-sm" : "text-slate-500 hover:text-slate-800"
                    }`}
                  >
                    <Phone className="w-3.5 h-3.5" />
                    <span>Mobile</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => { setAuthTab("social"); setOtpSent(false); }}
                    className={`py-1.5 rounded text-xs font-semibold transition cursor-pointer flex items-center justify-center gap-1 ${
                      authTab === "social" ? "bg-white text-blue-600 shadow-sm" : "text-slate-500 hover:text-slate-800"
                    }`}
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>Social</span>
                  </button>
                </div>

                {authError && (
                  <div className="bg-rose-50 text-rose-700 p-3 rounded-lg border border-rose-100 text-xs flex gap-2 items-start animate-shake">
                    <AlertCircle className="w-4 h-4 flex-shrink-0 mt-0.5" />
                    <span>{authError}</span>
                  </div>
                )}

                {/* EMAIL METHOD */}
                {authTab === "email" && (
                  <form onSubmit={handleAuthSubmit} className="flex flex-col gap-3">
                    <div className="flex flex-col gap-1">
                      <label className="text-[11px] font-bold text-slate-500 uppercase">Full Name</label>
                      <input
                        type="text"
                        placeholder="e.g. John Doe"
                        value={authName}
                        onChange={(e) => setAuthName(e.target.value)}
                        className="border border-slate-200 rounded-lg p-2.5 text-xs outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500"
                      />
                    </div>
                    <div className="flex flex-col gap-1">
                      <label className="text-[11px] font-bold text-slate-500 uppercase">Email Address</label>
                      <input
                        type="email"
                        placeholder="john@example.com"
                        value={authEmail}
                        onChange={(e) => setAuthEmail(e.target.value)}
                        className="border border-slate-200 rounded-lg p-2.5 text-xs outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500"
                      />
                    </div>
                    <div className="flex flex-col gap-1">
                      <label className="text-[11px] font-bold text-slate-500 uppercase">Password</label>
                      <input
                        type="password"
                        placeholder="••••••••"
                        value={authPassword}
                        onChange={(e) => setAuthPassword(e.target.value)}
                        className="border border-slate-200 rounded-lg p-2.5 text-xs outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500"
                      />
                    </div>

                    <div className="flex flex-col gap-1 mt-1">
                      <label className="text-[11px] font-bold text-slate-500 uppercase">Role Type</label>
                      <select
                        value={authRole}
                        onChange={(e) => setAuthRole(e.target.value as UserRole)}
                        className="border border-slate-200 bg-white rounded-lg p-2.5 text-xs outline-none focus:border-blue-500"
                      >
                        <option value={UserRole.CITIZEN}>Citizen (Reporter / Verifier)</option>
                        <option value={UserRole.AUTHORITY_ADMIN}>Municipal Admin / Authority Dispatcher</option>
                        <option value={UserRole.FIELD_WORKER}>Field Worker (Repair Engineer)</option>
                      </select>
                    </div>

                    <button
                      type="submit"
                      disabled={isAuthing}
                      className="bg-blue-600 hover:bg-blue-700 text-white font-bold py-2.5 rounded-lg text-xs transition mt-2 cursor-pointer shadow-sm"
                    >
                      {isAuthing ? "Authenticating..." : "Sign In & Complete Registration"}
                    </button>
                  </form>
                )}

                {/* MOBILE METHOD */}
                {authTab === "mobile" && (
                  <form onSubmit={handleAuthSubmit} className="flex flex-col gap-3">
                    {!otpSent ? (
                      <>
                        <div className="flex flex-col gap-1">
                          <label className="text-[11px] font-bold text-slate-500 uppercase">Your Mobile Number</label>
                          <div className="flex gap-2">
                            <span className="bg-slate-100 border border-slate-200 rounded-lg px-2.5 py-2.5 text-xs font-mono text-slate-500 flex items-center justify-center">
                              +1
                            </span>
                            <input
                              type="tel"
                              placeholder="(555) 019-2834"
                              value={authPhone}
                              onChange={(e) => setAuthPhone(e.target.value)}
                              className="flex-1 border border-slate-200 rounded-lg p-2.5 text-xs outline-none focus:border-blue-500"
                            />
                          </div>
                        </div>

                        <div className="flex flex-col gap-1">
                          <label className="text-[11px] font-bold text-slate-500 uppercase">Your Full Name (Optional)</label>
                          <input
                            type="text"
                            placeholder="John Doe"
                            value={authName}
                            onChange={(e) => setAuthName(e.target.value)}
                            className="border border-slate-200 rounded-lg p-2.5 text-xs outline-none focus:border-blue-500"
                          />
                        </div>

                        <button
                          type="submit"
                          className="bg-blue-600 hover:bg-blue-700 text-white font-bold py-2.5 rounded-lg text-xs transition mt-2 cursor-pointer"
                        >
                          Request SMS Verification Code
                        </button>
                      </>
                    ) : (
                      <>
                        <div className="bg-blue-50 border border-blue-100 text-blue-700 p-3 rounded-lg text-xs">
                          SMS OTP Sandbox: We sent a simulated OTP code to <strong className="font-mono">{authPhone}</strong>. Use code <strong className="font-mono text-pink-600 bg-pink-50 px-1 rounded">123456</strong> to verify!
                        </div>

                        <div className="flex flex-col gap-1">
                          <label className="text-[11px] font-bold text-slate-500 uppercase">Enter 6-Digit OTP</label>
                          <input
                            type="text"
                            maxLength={6}
                            placeholder="123456"
                            value={authOtp}
                            onChange={(e) => setAuthOtp(e.target.value)}
                            className="border border-slate-200 rounded-lg p-2.5 text-xs text-center font-mono tracking-widest outline-none focus:border-blue-500 text-lg"
                          />
                        </div>

                        <div className="flex gap-2">
                          <button
                            type="button"
                            onClick={() => setOtpSent(false)}
                            className="flex-1 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold py-2.5 rounded-lg text-xs transition cursor-pointer"
                          >
                            Back
                          </button>
                          <button
                            type="submit"
                            disabled={isAuthing}
                            className="flex-1 bg-blue-600 hover:bg-blue-700 text-white font-bold py-2.5 rounded-lg text-xs transition cursor-pointer"
                          >
                            {isAuthing ? "Verifying..." : "Verify & Log In"}
                          </button>
                        </div>
                      </>
                    )}
                  </form>
                )}

                {/* SOCIAL / THIRD-PARTY OAUTH */}
                {authTab === "social" && (
                  <div className="flex flex-col gap-3">
                    <div className="text-center">
                      <p className="text-xs text-slate-500 leading-relaxed">
                        Instantly synchronize your verified personal civic account with official social providers for instant rep tracking.
                      </p>
                    </div>

                    <button
                      type="button"
                      onClick={() => handleSocialLogin("google")}
                      className="w-full border border-slate-200 hover:bg-slate-50 text-slate-700 font-semibold py-2.5 px-4 rounded-xl text-xs flex items-center justify-center gap-2.5 transition cursor-pointer bg-white"
                    >
                      <svg className="w-4 h-4" viewBox="0 0 24 24">
                        <path
                          fill="#EA4335"
                          d="M12 5.04c1.66 0 3.2.57 4.38 1.69l3.27-3.27C17.67 1.47 14.98 1 12 1 7.35 1 3.37 3.65 1.4 7.56l3.87 3C6.24 7.62 8.89 5.04 12 5.04z"
                        />
                        <path
                          fill="#4285F4"
                          d="M23.49 12.27c0-.81-.07-1.59-.2-2.36H12v4.51h6.46c-.29 1.48-1.14 2.73-2.4 3.58l3.73 2.89c2.18-2.01 3.7-4.97 3.7-8.62z"
                        />
                        <path
                          fill="#FBBC05"
                          d="M5.27 14.56c-.25-.76-.39-1.57-.39-2.41s.14-1.65.39-2.41L1.4 6.74C.51 8.52 0 10.51 0 12.56s.51 4.04 1.4 5.82l3.87-3z"
                        />
                        <path
                          fill="#34A853"
                          d="M12 23c3.24 0 5.97-1.07 7.96-2.91l-3.73-2.89c-1.1.74-2.52 1.18-4.23 1.18-3.11 0-5.76-2.58-6.73-5.52l-3.87 3C3.37 20.35 7.35 23 12 23z"
                        />
                      </svg>
                      <span>Connect via Gmail (Google Oauth)</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => handleSocialLogin("facebook")}
                      className="w-full border border-slate-200 hover:bg-slate-50 text-slate-700 font-semibold py-2.5 px-4 rounded-xl text-xs flex items-center justify-center gap-2.5 transition cursor-pointer bg-white"
                    >
                      <Facebook className="w-4 h-4 text-[#1877F2]" />
                      <span>Connect via Facebook</span>
                    </button>

                    <div className="border-t border-slate-100 pt-3 mt-1 text-[10px] text-slate-400 text-center">
                      We secure all OAuth credential exchanges inside sandboxed tokens conforming strictly to Municipal Security Ledger Standards.
                    </div>
                  </div>
                )}
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Custom Delete Confirmation Modal */}
      <AnimatePresence>
        {showDeleteConfirm && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm">
            <motion.div
              initial={{ scale: 0.95, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.95, opacity: 0 }}
              className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 w-full max-w-md rounded-2xl overflow-hidden shadow-2xl p-6"
            >
              <div className="flex items-start gap-4">
                <div className="p-3 bg-red-100 dark:bg-red-950/50 rounded-full text-red-600 dark:text-red-400 shrink-0">
                  <AlertTriangle className="w-6 h-6" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-slate-800 dark:text-slate-100 font-display">Delete Civic Issue</h3>
                  <p className="text-sm text-slate-500 dark:text-slate-400 mt-2">
                    Are you sure you want to delete this issue? This action is permanent and cannot be undone.
                  </p>
                </div>
              </div>
              <div className="flex gap-3 justify-end mt-6">
                <button
                  type="button"
                  onClick={() => setShowDeleteConfirm(null)}
                  className="px-4 py-2 border border-slate-200 dark:border-slate-800 rounded-xl text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800/50 transition cursor-pointer bg-white dark:bg-transparent"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={() => {
                    handleDeleteIssue(showDeleteConfirm, true);
                  }}
                  className="px-4 py-2 bg-red-600 hover:bg-red-700 text-white rounded-xl text-xs font-semibold shadow-md shadow-red-600/25 transition cursor-pointer"
                >
                  Delete Permanently
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Custom Alert Modal */}
      <AnimatePresence>
        {customAlert && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm">
            <motion.div
              initial={{ scale: 0.95, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.95, opacity: 0 }}
              className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 w-full max-w-md rounded-2xl overflow-hidden shadow-2xl p-6"
            >
              <div className="flex items-start gap-4">
                <div className="p-3 bg-blue-100 dark:bg-blue-950/50 rounded-full text-blue-600 dark:text-blue-400 shrink-0">
                  <AlertCircle className="w-6 h-6" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-slate-800 dark:text-slate-100 font-display">{customAlert.title}</h3>
                  <p className="text-sm text-slate-500 dark:text-slate-400 mt-2">
                    {customAlert.message}
                  </p>
                </div>
              </div>
              <div className="flex justify-end mt-6">
                <button
                  type="button"
                  onClick={() => setCustomAlert(null)}
                  className="px-5 py-2.5 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-semibold shadow-md shadow-blue-600/25 transition cursor-pointer"
                >
                  Dismiss
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
      
      {/* 5. GLOBAL FLOATING REPORT FAB */}
      <div className="fixed bottom-6 right-6 z-40 flex flex-col items-end gap-2 animate-bounce-short">
        <button
          onClick={() => {
            resetReportForm();
            setShowReportModal(true);
          }}
          className="bg-blue-600 hover:bg-blue-700 text-white font-bold p-4 sm:px-6 sm:py-4 rounded-full shadow-2xl shadow-blue-600/30 flex items-center gap-2.5 transition-all cursor-pointer hover:scale-105 active:scale-95 group border border-blue-500/10"
          title="File a New Civic Issue"
        >
          <Plus className="w-5 h-5 group-hover:rotate-90 transition-transform duration-200" />
          <span className="hidden sm:inline text-xs tracking-wider uppercase font-extrabold">Report Issue</span>
        </button>
      </div>

    </div>
  );
}
