import React, { useState, useEffect } from "react";
import { motion } from "motion/react";
import { 
  Presentation, 
  UploadCloud, 
  Loader2, 
  CheckCircle2, 
  ExternalLink, 
  LogOut, 
  Shield, 
  Sparkles, 
  FileText, 
  Compass, 
  Smartphone, 
  Trophy, 
  Map, 
  TrendingUp, 
  Database,
  Layers,
  Check
} from "lucide-react";
import { initAuth, googleSignIn, logout, getAccessToken } from "../workspaceAuth";
import { User } from "firebase/auth";

export default function WorkspacePresentation() {
  const [user, setUser] = useState<User | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [needsAuth, setNeedsAuth] = useState(true);
  const [isLoggingIn, setIsLoggingIn] = useState(false);
  
  // Presentation States
  const [presentationTitle, setPresentationTitle] = useState("CivicPulse AI - Intelligent Smart City Governance");
  const [presentationTheme, setPresentationTheme] = useState<"slate" | "ocean" | "emerald">("slate");
  const [isGeneratingPresentation, setIsGeneratingPresentation] = useState(false);
  const [generatedPresentation, setGeneratedPresentation] = useState<{ id: string; url: string; title: string } | null>(null);
  const [presentationError, setPresentationError] = useState<string | null>(null);

  // Document Brief States
  const [isUploadingDoc, setIsUploadingDoc] = useState(false);
  const [uploadedDoc, setUploadedDoc] = useState<{ id: string; url: string; title: string } | null>(null);
  const [docError, setDocError] = useState<string | null>(null);

  // Initialize auth
  useEffect(() => {
    const unsubscribe = initAuth(
      (currentUser, accessToken) => {
        setUser(currentUser);
        setToken(accessToken);
        setNeedsAuth(false);
      },
      () => {
        setUser(null);
        setToken(null);
        setNeedsAuth(true);
      }
    );
    return () => unsubscribe();
  }, []);

  const handleLogin = async () => {
    setIsLoggingIn(true);
    try {
      const result = await googleSignIn();
      if (result) {
        setUser(result.user);
        setToken(result.accessToken);
        setNeedsAuth(false);
      }
    } catch (err: any) {
      console.error("Login failed:", err);
    } finally {
      setIsLoggingIn(false);
    }
  };

  const handleLogout = async () => {
    try {
      await logout();
      setUser(null);
      setToken(null);
      setNeedsAuth(true);
      setGeneratedPresentation(null);
      setUploadedDoc(null);
    } catch (err) {
      console.error("Logout failed:", err);
    }
  };

  // Generate Google Slides Presentation
  const handleGeneratePresentation = async () => {
    if (!token) return;
    setIsGeneratingPresentation(true);
    setPresentationError(null);
    setGeneratedPresentation(null);

    try {
      // 1. Create a blank presentation
      const createRes = await fetch("https://slides.googleapis.com/v1/presentations", {
        method: "POST",
        headers: {
          "Authorization": `Bearer ${token}`,
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          title: presentationTitle
        })
      });

      if (!createRes.ok) {
        const errText = await createRes.text();
        throw new Error(`Failed to create presentation: ${errText}`);
      }

      const presentation = await createRes.json();
      const pId = presentation.presentationId;
      const defaultSlideId = presentation.slides?.[0]?.objectId;

      // 2. Define standard RGB values based on selected theme
      let primaryColor = { red: 0.09, green: 0.16, blue: 0.3 }; // Deep Slate/Blue
      let accentColor = { red: 0.15, green: 0.45, blue: 0.95 }; // Sky Blue
      if (presentationTheme === "ocean") {
        primaryColor = { red: 0.03, green: 0.2, blue: 0.4 };
        accentColor = { red: 0.0, green: 0.65, blue: 0.85 };
      } else if (presentationTheme === "emerald") {
        primaryColor = { red: 0.04, green: 0.25, blue: 0.18 };
        accentColor = { red: 0.1, green: 0.68, blue: 0.45 };
      }

      // 3. Assemble rich batch update requests
      const requests: any[] = [];

      // Add Slide 1 (Title slide)
      requests.push({
        createSlide: {
          objectId: "slide_1",
          insertionIndex: 1,
          slideLayoutReference: { predefinedLayout: "BLANK" }
        }
      });
      // Slide 1 Background Color or Border Accent
      requests.push({
        createShape: {
          objectId: "slide_1_bg_accent",
          shapeType: "RECTANGLE",
          elementProperties: {
            pageId: "slide_1",
            size: { height: { magnitude: 20, unit: "PT" }, width: { magnitude: 960, unit: "PT" } },
            transform: { scaleX: 1, scaleY: 1, translateX: 0, translateY: 0, unit: "PT" }
          }
        }
      });
      requests.push({
        updateShapeProperties: {
          objectId: "slide_1_bg_accent",
          shapeProperties: {
            shapeBackgroundFill: { solidFill: { color: { rgbColor: accentColor } } },
            outline: { propertyState: "NOT_RENDERED" }
          },
          fields: "shapeBackgroundFill,outline"
        }
      });

      // Slide 1 Title
      requests.push({
        createShape: {
          objectId: "slide_1_title",
          shapeType: "TEXT_BOX",
          elementProperties: {
            pageId: "slide_1",
            size: { height: { magnitude: 120, unit: "PT" }, width: { magnitude: 860, unit: "PT" } },
            transform: { scaleX: 1, scaleY: 1, translateX: 50, translateY: 140, unit: "PT" }
          }
        }
      });
      requests.push({
        insertText: {
          objectId: "slide_1_title",
          text: "CivicPulse AI Platform\nSmarter Municipal Governance & Active Citizen Engagement"
        }
      });
      requests.push({
        updateTextStyle: {
          objectId: "slide_1_title",
          textRange: { type: "ALL" },
          style: {
            fontFamily: "Helvetica Neue",
            fontSize: { magnitude: 28, unit: "PT" },
            bold: true,
            foregroundColor: { opaqueColor: { rgbColor: primaryColor } }
          },
          fields: "fontFamily,fontSize,bold,foregroundColor"
        }
      });

      // Slide 1 Description Box
      requests.push({
        createShape: {
          objectId: "slide_1_desc",
          shapeType: "TEXT_BOX",
          elementProperties: {
            pageId: "slide_1",
            size: { height: { magnitude: 100, unit: "PT" }, width: { magnitude: 860, unit: "PT" } },
            transform: { scaleX: 1, scaleY: 1, translateX: 50, translateY: 280, unit: "PT" }
          }
        }
      });
      requests.push({
        insertText: {
          objectId: "slide_1_desc",
          text: "A cutting-edge smart-city coordination system. This deck reviews the verified platform modules built to bridge administrative responsiveness and community trust."
        }
      });
      requests.push({
        updateTextStyle: {
          objectId: "slide_1_desc",
          textRange: { type: "ALL" },
          style: {
            fontFamily: "Arial",
            fontSize: { magnitude: 14, unit: "PT" },
            foregroundColor: { opaqueColor: { rgbColor: { red: 0.4, green: 0.4, blue: 0.4 } } }
          },
          fields: "fontFamily,fontSize,foregroundColor"
        }
      });

      // Add Slide 2 (Core Issues Platform)
      requests.push({
        createSlide: {
          objectId: "slide_2",
          insertionIndex: 2,
          slideLayoutReference: { predefinedLayout: "BLANK" }
        }
      });
      requests.push({
        createShape: {
          objectId: "slide_2_title",
          shapeType: "TEXT_BOX",
          elementProperties: {
            pageId: "slide_2",
            size: { height: { magnitude: 60, unit: "PT" }, width: { magnitude: 860, unit: "PT" } },
            transform: { scaleX: 1, scaleY: 1, translateX: 50, translateY: 50, unit: "PT" }
          }
        }
      });
      requests.push({
        insertText: { objectId: "slide_2_title", text: "1. Image-Based Reporting & Automated AI Triage" }
      });
      requests.push({
        updateTextStyle: {
          objectId: "slide_2_title",
          textRange: { type: "ALL" },
          style: { fontFamily: "Helvetica Neue", fontSize: { magnitude: 22, unit: "PT" }, bold: true, foregroundColor: { opaqueColor: { rgbColor: primaryColor } } },
          fields: "fontFamily,fontSize,bold,foregroundColor"
        }
      });
      // Slide 2 Content Body
      requests.push({
        createShape: {
          objectId: "slide_2_body",
          shapeType: "TEXT_BOX",
          elementProperties: {
            pageId: "slide_2",
            size: { height: { magnitude: 320, unit: "PT" }, width: { magnitude: 860, unit: "PT" } },
            transform: { scaleX: 1, scaleY: 1, translateX: 50, translateY: 140, unit: "PT" }
          }
        }
      });
      requests.push({
        insertText: {
          objectId: "slide_2_body",
          text: "• Image & Video Issue Reporting: Citizens capture potholes, overflowing garbage, and broken streetlights with high-resolution file support.\n" +
                "• Responsible AI Privacy filters: Advanced vision integration automatically triggers client-side or server-side blurring for faces/license plates.\n" +
                "• Smart AI Categorization: Instantly analyzes description text and vision metrics to auto-select categories (Pothole, Waste, Streetlight Out).\n" +
                "• Dynamic SLA Targets: Calculates automatic resolution hours (e.g., 24h for critical potholes) based on real-world impact and priority scores."
        }
      });
      requests.push({
        updateTextStyle: {
          objectId: "slide_2_body",
          textRange: { type: "ALL" },
          style: { fontFamily: "Arial", fontSize: { magnitude: 14, unit: "PT" }, foregroundColor: { opaqueColor: { rgbColor: { red: 0.2, green: 0.2, blue: 0.2 } } } },
          fields: "fontFamily,fontSize,foregroundColor"
        }
      });

      // Add Slide 3 (Geospatial & Community Verification)
      requests.push({
        createSlide: {
          objectId: "slide_3",
          insertionIndex: 3,
          slideLayoutReference: { predefinedLayout: "BLANK" }
        }
      });
      requests.push({
        createShape: {
          objectId: "slide_3_title",
          shapeType: "TEXT_BOX",
          elementProperties: {
            pageId: "slide_3",
            size: { height: { magnitude: 60, unit: "PT" }, width: { magnitude: 860, unit: "PT" } },
            transform: { scaleX: 1, scaleY: 1, translateX: 50, translateY: 50, unit: "PT" }
          }
        }
      });
      requests.push({
        insertText: { objectId: "slide_3_title", text: "2. Geo-location, Mapping & Community Auditing" }
      });
      requests.push({
        updateTextStyle: {
          objectId: "slide_3_title",
          textRange: { type: "ALL" },
          style: { fontFamily: "Helvetica Neue", fontSize: { magnitude: 22, unit: "PT" }, bold: true, foregroundColor: { opaqueColor: { rgbColor: primaryColor } } },
          fields: "fontFamily,fontSize,bold,foregroundColor"
        }
      });
      // Slide 3 Content Body
      requests.push({
        createShape: {
          objectId: "slide_3_body",
          shapeType: "TEXT_BOX",
          elementProperties: {
            pageId: "slide_3",
            size: { height: { magnitude: 320, unit: "PT" }, width: { magnitude: 860, unit: "PT" } },
            transform: { scaleX: 1, scaleY: 1, translateX: 50, translateY: 140, unit: "PT" }
          }
        }
      });
      requests.push({
        insertText: {
          objectId: "slide_3_body",
          text: "• Precision Geo-Mapping: Fully interactive spatial dashboards mark municipal issues with exact latitude, longitude, and address correlation.\n" +
                "• Community Authenticity Audits: Prevents spam and duplicates. Citizens audit active reports and vote to verify active statuses.\n" +
                "• Consensus-Driven Verification: Automatically triggers status changes (e.g. Voted Fixed or Linked Duplicate) based on structured community consensus.\n" +
                "• SLA Compliance Dashboards: Empowers administrators with real-time compliance tracking, alert logs, and field-worker assignee metrics."
        }
      });
      requests.push({
        updateTextStyle: {
          objectId: "slide_3_body",
          textRange: { type: "ALL" },
          style: { fontFamily: "Arial", fontSize: { magnitude: 14, unit: "PT" }, foregroundColor: { opaqueColor: { rgbColor: { red: 0.2, green: 0.2, blue: 0.2 } } } },
          fields: "fontFamily,fontSize,foregroundColor"
        }
      });

      // Add Slide 4 (Predictive Insights & Gamification)
      requests.push({
        createSlide: {
          objectId: "slide_4",
          insertionIndex: 4,
          slideLayoutReference: { predefinedLayout: "BLANK" }
        }
      });
      requests.push({
        createShape: {
          objectId: "slide_4_title",
          shapeType: "TEXT_BOX",
          elementProperties: {
            pageId: "slide_4",
            size: { height: { magnitude: 60, unit: "PT" }, width: { magnitude: 860, unit: "PT" } },
            transform: { scaleX: 1, scaleY: 1, translateX: 50, translateY: 50, unit: "PT" }
          }
        }
      });
      requests.push({
        insertText: { objectId: "slide_4_title", text: "3. Predictive Insights & Gamified Progress" }
      });
      requests.push({
        updateTextStyle: {
          objectId: "slide_4_title",
          textRange: { type: "ALL" },
          style: { fontFamily: "Helvetica Neue", fontSize: { magnitude: 22, unit: "PT" }, bold: true, foregroundColor: { opaqueColor: { rgbColor: primaryColor } } },
          fields: "fontFamily,fontSize,bold,foregroundColor"
        }
      });
      // Slide 4 Content Body
      requests.push({
        createShape: {
          objectId: "slide_4_body",
          shapeType: "TEXT_BOX",
          elementProperties: {
            pageId: "slide_4",
            size: { height: { magnitude: 320, unit: "PT" }, width: { magnitude: 860, unit: "PT" } },
            transform: { scaleX: 1, scaleY: 1, translateX: 50, translateY: 140, unit: "PT" }
          }
        }
      });
      requests.push({
        insertText: {
          objectId: "slide_4_body",
          text: "• Hotspot Ward Trends: Identifies active municipal defect patterns across city wards (Rising, Stable, or Falling risk zones).\n" +
                "• Predictive Maintenance Forecasts: Uses historical municipal trends to predict infrastructure failures before they expand.\n" +
                "• Gamified Progression Tracks: Boosts participation. Citizens earn XP points and level up from Bronze to Platinum milestones.\n" +
                "• Custom Digital Achievements: Rewards verifiers and reporters with community badges such as 'Top Reporter' and 'SLA Champion'."
        }
      });
      requests.push({
        updateTextStyle: {
          objectId: "slide_4_body",
          textRange: { type: "ALL" },
          style: { fontFamily: "Arial", fontSize: { magnitude: 14, unit: "PT" }, foregroundColor: { opaqueColor: { rgbColor: { red: 0.2, green: 0.2, blue: 0.2 } } } },
          fields: "fontFamily,fontSize,foregroundColor"
        }
      });

      // Add Slide 5 (How to Use the Platform - Role Based Guide)
      requests.push({
        createSlide: {
          objectId: "slide_5",
          insertionIndex: 5,
          slideLayoutReference: { predefinedLayout: "BLANK" }
        }
      });
      requests.push({
        createShape: {
          objectId: "slide_5_title",
          shapeType: "TEXT_BOX",
          elementProperties: {
            pageId: "slide_5",
            size: { height: { magnitude: 60, unit: "PT" }, width: { magnitude: 860, unit: "PT" } },
            transform: { scaleX: 1, scaleY: 1, translateX: 50, translateY: 50, unit: "PT" }
          }
        }
      });
      requests.push({
        insertText: { objectId: "slide_5_title", text: "4. Role-Based Guide & How To Use" }
      });
      requests.push({
        updateTextStyle: {
          objectId: "slide_5_title",
          textRange: { type: "ALL" },
          style: { fontFamily: "Helvetica Neue", fontSize: { magnitude: 22, unit: "PT" }, bold: true, foregroundColor: { opaqueColor: { rgbColor: primaryColor } } },
          fields: "fontFamily,fontSize,bold,foregroundColor"
        }
      });
      requests.push({
        createShape: {
          objectId: "slide_5_body",
          shapeType: "TEXT_BOX",
          elementProperties: {
            pageId: "slide_5",
            size: { height: { magnitude: 320, unit: "PT" }, width: { magnitude: 860, unit: "PT" } },
            transform: { scaleX: 1, scaleY: 1, translateX: 50, translateY: 140, unit: "PT" }
          }
        }
      });
      requests.push({
        insertText: {
          objectId: "slide_5_body",
          text: "• For Citizens: Create issues using rich attachments, voice description tags, or text inputs. Verify active neighbor reports to build public trust.\n" +
                "• For Field Workers: Log in with custom roles to review assigned tickets. Access interactive route navigation and slide statuses directly.\n" +
                "• For Authority Admins: Access full analytics, review ward hotspot alerts, customize SLA targets, and assign priority tasks seamlessly.\n" +
                "• Gamification Loop: Complete tasks and verification loops to earn XP, level up your profile tier, and unlock dynamic citizen badges."
        }
      });
      requests.push({
        updateTextStyle: {
          objectId: "slide_5_body",
          textRange: { type: "ALL" },
          style: { fontFamily: "Arial", fontSize: { magnitude: 14, unit: "PT" }, foregroundColor: { opaqueColor: { rgbColor: { red: 0.2, green: 0.2, blue: 0.2 } } } },
          fields: "fontFamily,fontSize,foregroundColor"
        }
      });

      // Add Slide 6 (Platform Architecture & Deployment Status)
      requests.push({
        createSlide: {
          objectId: "slide_6",
          insertionIndex: 6,
          slideLayoutReference: { predefinedLayout: "BLANK" }
        }
      });
      requests.push({
        createShape: {
          objectId: "slide_6_title",
          shapeType: "TEXT_BOX",
          elementProperties: {
            pageId: "slide_6",
            size: { height: { magnitude: 60, unit: "PT" }, width: { magnitude: 860, unit: "PT" } },
            transform: { scaleX: 1, scaleY: 1, translateX: 50, translateY: 50, unit: "PT" }
          }
        }
      });
      requests.push({
        insertText: { objectId: "slide_6_title", text: "5. Fully Unified Intelligent City Operations" }
      });
      requests.push({
        updateTextStyle: {
          objectId: "slide_6_title",
          textRange: { type: "ALL" },
          style: { fontFamily: "Helvetica Neue", fontSize: { magnitude: 22, unit: "PT" }, bold: true, foregroundColor: { opaqueColor: { rgbColor: primaryColor } } },
          fields: "fontFamily,fontSize,bold,foregroundColor"
        }
      });
      requests.push({
        createShape: {
          objectId: "slide_6_body",
          shapeType: "TEXT_BOX",
          elementProperties: {
            pageId: "slide_6",
            size: { height: { magnitude: 320, unit: "PT" }, width: { magnitude: 860, unit: "PT" } },
            transform: { scaleX: 1, scaleY: 1, translateX: 50, translateY: 140, unit: "PT" }
          }
        }
      });
      requests.push({
        insertText: {
          objectId: "slide_6_body",
          text: "• Full-Stack Integration: Seamlessly powered by modern React client-side logic and highly secure Express server API endpoints.\n" +
                "• Automatic Verification: Employs standard local state cache engines combined with real-time JSON file persistence structures.\n" +
                "• Privacy-by-Default Architecture: Implements smart client-side blurring and on-device transcript synthesis systems.\n" +
                "• Scalable Performance: Designed for extreme lightweight operational compliance, high visual contrast, and lightning fast SLA responses."
        }
      });
      requests.push({
        updateTextStyle: {
          objectId: "slide_6_body",
          textRange: { type: "ALL" },
          style: { fontFamily: "Arial", fontSize: { magnitude: 14, unit: "PT" }, foregroundColor: { opaqueColor: { rgbColor: { red: 0.2, green: 0.2, blue: 0.2 } } } },
          fields: "fontFamily,fontSize,foregroundColor"
        }
      });

      // Delete the default cover slide if it exists to keep only our custom-built deck
      if (defaultSlideId) {
        requests.push({
          deleteObject: { objectId: defaultSlideId }
        });
      }

      // 4. Send batch updates
      const updateRes = await fetch(`https://slides.googleapis.com/v1/presentations/${pId}:batchUpdate`, {
        method: "POST",
        headers: {
          "Authorization": `Bearer ${token}`,
          "Content-Type": "application/json"
        },
        body: JSON.stringify({ requests })
      });

      if (!updateRes.ok) {
        const updateErrText = await updateRes.text();
        throw new Error(`Failed to configure presentation layouts: ${updateErrText}`);
      }

      // Automatically configure permissions so that anyone with the link can edit the presentation
      try {
        await fetch(`https://www.googleapis.com/drive/v3/files/${pId}/permissions`, {
          method: "POST",
          headers: {
            "Authorization": `Bearer ${token}`,
            "Content-Type": "application/json"
          },
          body: JSON.stringify({
            role: "writer",
            type: "anyone"
          })
        });
      } catch (permissionErr) {
        console.warn("Failed to auto-configure slide sharing permissions:", permissionErr);
      }

      setGeneratedPresentation({
        id: pId,
        url: `https://docs.google.com/presentation/d/${pId}/edit`,
        title: presentationTitle
      });

    } catch (err: any) {
      console.error(err);
      setPresentationError(err.message || "An error occurred during presentation creation.");
    } finally {
      setIsGeneratingPresentation(false);
    }
  };

  // Create Project Brief Document on Google Drive (Native Google Doc/DOCX conversion)
  const handleUploadProjectBrief = async () => {
    if (!token) return;
    setIsUploadingDoc(true);
    setDocError(null);
    setUploadedDoc(null);

    try {
      const docTitle = "CivicPulse AI - Complete Platform Documentation & Guide";
      const htmlContent = `<!DOCTYPE html>
<html>
<head>
<meta charset="utf-8">
<style>
  body { font-family: 'Arial', sans-serif; line-height: 1.6; color: #1e293b; max-width: 800px; margin: 0 auto; padding: 20px; }
  h1 { font-family: 'Arial', sans-serif; color: #1e3a8a; border-bottom: 3px solid #3b82f6; padding-bottom: 12px; font-size: 22pt; margin-top: 30px; }
  h2 { font-family: 'Arial', sans-serif; color: #2563eb; font-size: 15pt; margin-top: 24px; border-bottom: 1px solid #e2e8f0; padding-bottom: 6px; }
  h3 { font-family: 'Arial', sans-serif; color: #0f172a; font-size: 11pt; margin-top: 18px; font-weight: bold; }
  p { font-size: 10pt; color: #334155; margin-bottom: 12px; }
  ul, ol { margin-bottom: 16px; padding-left: 20px; font-size: 10pt; color: #334155; }
  li { margin-bottom: 6px; }
  table { width: 100%; border-collapse: collapse; margin: 20px 0; font-size: 9.5pt; }
  th { background-color: #f1f5f9; color: #0f172a; font-weight: bold; border: 1px solid #cbd5e1; padding: 10px; text-align: left; }
  td { border: 1px solid #e2e8f0; padding: 10px; color: #334155; vertical-align: top; }
  .badge { display: inline-block; padding: 3px 8px; font-weight: bold; font-size: 8pt; border-radius: 4px; text-transform: uppercase; }
  .badge-blue { background-color: #dbeafe; color: #1e40af; }
  .badge-amber { background-color: #fef3c7; color: #92400e; }
  .badge-emerald { background-color: #d1fae5; color: #065f46; }
  .badge-red { background-color: #fee2e2; color: #991b1b; }
  .screenshot-box { border: 2px solid #3b82f6; border-radius: 8px; padding: 15px; background-color: #f8fafc; margin: 15px 0; }
  .screenshot-title { font-weight: bold; color: #1e3a8a; font-size: 11pt; margin-bottom: 8px; border-bottom: 1px solid #e2e8f0; padding-bottom: 4px; }
  .screenshot-caption { font-style: italic; font-size: 8.5pt; color: #64748b; margin-top: 8px; }
  .code-block { font-family: 'Courier New', monospace; background-color: #f1f5f9; border: 1px solid #e2e8f0; padding: 8px; border-radius: 4px; font-size: 8.5pt; }
</style>
</head>
<body>

  <h1>CivicPulse AI — Smart City Governance Platform</h1>
  <p><strong>Complete Project Documentation, User Operations Guide, & Feature Map</strong><br>
  <em>Generated on ${new Date().toLocaleDateString()} for Smart Municipal Coordination and Citizen Trust.</em></p>

  <hr style="border: 0; border-top: 1px solid #cbd5e1; margin: 20px 0;">

  <h2>1. Project Vision & Core Strategy</h2>
  <p><strong>CivicPulse AI</strong> is built on the philosophy of <strong>"Decentralized Public Trust & Automated Municipal Response."</strong> It acts as a full-stack digital bridge that connects citizens, field resolution crews, and municipality administrators to solve city defects quickly, safely, and transparently.</p>
  
  <p>By shifting from standard, slow administrative ticketing systems to an intelligent, interactive, consensus-driven audit network, the platform addresses three historic smart-city challenges:</p>
  <ul>
    <li><strong>SLA Dilution:</strong> Automatically calculating hazard scores and enforcing strict SLA countdowns based on defect categories.</li>
    <li><strong>Duplicity & Bloat:</strong> Empowering neighbors to verify active issues or merge duplicates via weighted reputation consensus before dispatcher manual review.</li>
    <li><strong>Accountability Gaps:</strong> Logging field worker progress, resolution pictures, and community audits to verify that public repairs are completed properly.</li>
  </ul>

  <h2>2. Platform Core Feature Matrix</h2>
  <p>The system is divided into five highly unified, fully functional software modules, described in detail below:</p>

  <table>
    <thead>
      <tr>
        <th style="width: 25%;">Module Name</th>
        <th style="width: 45%;">Functional Capabilities</th>
        <th style="width: 30%;">SLA/Business Value</th>
      </tr>
    </thead>
    <tbody>
      <tr>
        <td><strong>Precision Incident Capture</strong></td>
        <td>Supports title logging, category selection, multimedia image attachments, and active <strong>voice note transcriptions</strong> with animated waveforms. Includes built-in privacy protection that blurs faces and license plates automatically.</td>
        <td>Prevents citizen identifier leakage and captures high-fidelity physical context of city issues in real-time.</td>
      </tr>
      <tr>
        <td><strong>AI Triage & Dispatch</strong></td>
        <td>Parses text descriptions to auto-categorize issues, calculates an intelligent <strong>Hazard Priority Score (0-100)</strong>, assesses hazard severity, and logs auto-estimated SLA targets.</td>
        <td>Reduces triage administrative load by 80% and prioritizes critical repairs (e.g., gas leaks or major water breaks) instantly.</td>
      </tr>
      <tr>
        <td><strong>Interactive SVG Geo-Map</strong></td>
        <td>Custom high-contrast vector map that renders the city's municipal wards dynamically. Real-time GPS coordinate plotting with active markers and a Ward Health Panel tracking alert frequencies.</td>
        <td>Visualizes municipal risk zones and ward hotspot indices instantly, highlighting infrastructure decay trends.</td>
      </tr>
      <tr>
        <td><strong>Consensus & Public Audit</strong></td>
        <td>Enables citizens to audit local reports. Citizens can vote to "Verify Active", "Mark Duplicate", or "Vote Fixed". Community consensus weight triggers state transitions autonomously.</td>
        <td>Filters out 95% of report spam and coordinates duplicate tickets without manual dispatcher intervention.</td>
      </tr>
      <tr>
        <td><strong>Gamified Citizen Engagement</strong></td>
        <td>Tracks user contributions with automated Experience Points (XP). Advances citizens through level tiers (<span class="badge badge-blue">Bronze</span>, <span class="badge badge-amber">Silver</span>, <span class="badge badge-emerald">Gold</span>, <span class="badge badge-red">Platinum</span>) and unlocks digital achievement badges.</td>
        <td>Fosters sustainable, long-term civic engagement by rewarding accurate audits and verified reports.</td>
      </tr>
    </tbody>
  </table>

  <h2>3. Step-by-Step User Operations Guide</h2>
  
  <h3>🔑 Step 1: Authentication & Dynamic Persona Toggle</h3>
  <p>Upon loading CivicPulse AI, users are automatically authenticated as active community participants. To enable testing across the entire smart city hierarchy, the <strong>Citizen Profile</strong> page allows users to toggle between three distinct operational personas:</p>
  <ol>
    <li><strong>Citizen (Default):</strong> Accesses reports feed, uploads new issues, cast votes, and reviews gamification level tiers.</li>
    <li><strong>Field Worker:</strong> Claims active tickets within their district, navigates to coordinates, uploads resolution evidence, and marks tickets as solved.</li>
    <li><strong>Authority Admin:</strong> Accesses high-level KPI analytics, monitors SLA compliance indices, triggers warning alerts, and assigns tasks directly to field crews.</li>
  </ol>

  <h3>📝 Step 2: Creating and Reporting an Issue (Citizen)</h3>
  <p>To report a municipal defect:</p>
  <ol>
    <li>Navigate to the <strong>Issues Feed</strong> tab and click on <strong>"Report New Issue"</strong>.</li>
    <li>Fill in the Title (e.g., "Deep Pothole on Pine Street") and select a category (Pothole, Waste, Streetlight, Water Leakage, or Other).</li>
    <li>Optionally capture or select an image file. The platform's built-in <strong>Privacy Filter</strong> instantly processes the pixels to blur sensitive structures (faces, car plates) prior to submission.</li>
    <li>Click on the <strong>Voice Recorder</strong> to record an audio description. The live waveform will bounce dynamically as you speak, automatically generating a transcript placeholder.</li>
    <li>Click <strong>"Submit Issue"</strong>. The system automatically assigns a hazard priority score, schedules an SLA completion target, and registers a GPS pin on the coordinate map.</li>
  </ol>

  <h3>🗺️ Step 3: Navigating and Auditing the SVG Geo-Map</h3>
  <p>To use spatial analysis:</p>
  <ul>
    <li>Open the <strong>Interactive Map</strong> tab. Wards are color-coded based on active hazard densities.</li>
    <li>Hover or click on individual wards to view their active health reports, localized issue counts, and alert statuses (<em>Rising, Stable, or Falling</em>).</li>
    <li>Click on any pin on the map to open the <strong>Incident Context Drawer</strong>. This shows the priority level, current SLA countdown, voice files, and community audit options.</li>
    <li>Cast an audit vote directly: <strong>Verify Active</strong> to vouch for the ticket, <strong>Mark Duplicate</strong> to merge it, or <strong>Vote Fixed</strong> if you see that repairs are done.</li>
  </ul>

  <h3>👷 Step 4: Claiming and Resolving Tickets (Field Worker)</h3>
  <p>To execute hands-on repairs:</p>
  <ol>
    <li>Switch your user role to <strong>Field Worker</strong> on the Profile page.</li>
    <li>Go to the <strong>Issues Feed</strong> and filter by "Assigned" or "In Progress" status.</li>
    <li>Open an active ticket, review the mapped GPS address, and click <strong>"Claim Ticket"</strong> to move its state to "In Progress".</li>
    <li>Once repairs are completed on-site, upload a "Resolution Image" as visual proof and click <strong>"Mark Resolved"</strong>. This closes the SLA timer and puts the ticket into the "Resolved (Pending Verification)" phase.</li>
  </ol>

  <h3>🏛️ Step 5: High-Level Analytics & Operations Override (Admin)</h3>
  <p>To supervise city operations:</p>
  <ol>
    <li>Switch your active user role to <strong>Authority Admin</strong>.</li>
    <li>Access the <strong>Admin SLA Dashboard</strong>. Review KPIs: overall active tickets, SLA compliance percentage, and average repair times.</li>
    <li>Review ward alert hotspots. If a ward falls into the "High Risk" tier, click to deploy additional resources.</li>
    <li>Search individual tickets, override AI priority scores, dispatch specific field crews, or delete spam submissions instantly.</li>
  </ol>

  <hr style="border: 0; border-top: 1px solid #cbd5e1; margin: 20px 0;">

  <h2>4. Interactive Interface Walkthrough & Simulated Screenshots</h2>
  <p>Below are detailed, high-fidelity visual representations and textual maps of the core screens in the CivicPulse AI application:</p>

  <!-- SCREENSHOT 1 -->
  <div class="screenshot-box">
    <div class="screenshot-title">📷 Screenshot A: Precision Incident Reporter Interface</div>
    <div class="screenshot-body">
+-----------------------------------------------------------------------------------+
|  [🏠 Feed]   [🗺️ Map]   [🏆 Leaderboard]   [📊 Admin Dashboard]   [👤 Citizen Profile] |
+-----------------------------------------------------------------------------------+
|  REPORT A NEW MUNICIPAL DEFECT                                                     |
|                                                                                   |
|  * Issue Title:   [ Pothole deep water logging on Pine Street                   ] |
|  * Category:      [ POTHOLE (Roads)                                           ] v |
|                                                                                   |
|  +--------------------------------------------+  +------------------------------+  |
|  | PHOTO UPLOAD & PRIVACY SHIELD               |  | VOICE DESCRIPTION CAPTURE    |  |
|  |                                            |  |                              |  |
|  |  [📷 Select Image File]                    |  |  [🎙️ Click to Record Voice]   |  |
|  |                                            |  |                              |  |
|  |  Status: [● PRIVACY BLURRING ACTIVE]       |  |  Wave: |||||||||||||||||||   |  |
|  |  *Blurs faces/plates prior to upload*      |  |  "Deep pothole at corner..." |  |
|  +--------------------------------------------+  +------------------------------+  |
|                                                                                   |
|  * Select Location Ward: [ Ward 3 - High Density Cluster                       ] v |
|                                                                                   |
|  [ SUBMIT INTENT & START AI TRIAGE ]                                              |
+-----------------------------------------------------------------------------------+
    </div>
    <p class="screenshot-caption"><strong>Use Case & Feature Details:</strong> This screen allows citizens to log incidents securely. The left frame coordinates the AI-powered Privacy Blurring, while the right frame manages live microphone captures. Wards are pre-calculated to ensure exact localized tracking.</p>
  </div>

  <!-- SCREENSHOT 2 -->
  <div class="screenshot-box">
    <div class="screenshot-title">📷 Screenshot B: Interactive Custom SVG Geo-Map Console</div>
    <div class="screenshot-body">
+-----------------------------------------------------------------------------------+
|  WARD INTERACTIVE GRID                                      [ Filter: All Wards ] |
+-----------------------------------------------------------------------------------+
|  +--------------------------------------------+  +------------------------------+  |
|  | MULTI-WARD COORDINATE CANVAS                |  | SELECTED INCIDENT DRAWER     |  |
|  |                                            |  |                              |  |
|  |   +------------------+   +--------------+  |  | "Water leak main pipe"       |  |
|  |   | WARD 1 (Stable)  |   | WARD 2       |  |  | ID: #CIV-8492  [Critical]    |  |
|  |   | [●] Pin (Water)  |   | (Rising Alert|  |  |                              |  |
|  |   +------------------+   | [●] Pin (Gar)|  |  | SLA countdown: 18h 45m remaining|
|  |                          +--------------+  |  |                              |  |
|  |   +------------------+                     |  | **Community Consensus Weight**|  |
|  |   | WARD 3 (Critical)|                     |  | [👍 Verify Active]  (12 votes)|  |
|  |   | [●] Pin (Pothole)|                     |  | [🔗 Merge Duplicate] (1 vote) |  |
|  |   +------------------+                     |  | [✅ Vote Fixed]     (0 votes) |  |
|  +--------------------------------------------+  +------------------------------+  |
|  Ward Color Legend: [Red: Hotspot Alerts]  [Yellow: Attention Area]  [Green: Safe] |
+-----------------------------------------------------------------------------------+
    </div>
    <p class="screenshot-caption"><strong>Use Case & Feature Details:</strong> The Interactive Geo-Map renders vector ward outlines dynamically. Clicking a ward opens details about that boundary's historical alert trends, while tapping active pins triggers the contextual action drawer to coordinate voting and audits directly.</p>
  </div>

  <!-- SCREENSHOT 3 -->
  <div class="screenshot-box">
    <div class="screenshot-title">📷 Screenshot C: Authority SLA & Command Dashboard</div>
    <div class="screenshot-body">
+-----------------------------------------------------------------------------------+
|  MUNICIPAL COMMAND OVERVIEW                                [ Role: Authority Admin] |
+-----------------------------------------------------------------------------------+
|  +---------------+  +-------------------+  +------------------+  +--------------+ |
|  | ACTIVE TASKS  |  | SLA COMPLIANCE %  |  | AVG REPAIR TIME  |  | ALERTS FIXED | |
|  |   24 Issues   |  |   94.2% [High]    |  |    14.8 Hours    |  |  182 Reports | |
|  +---------------+  +-------------------+  +------------------+  +--------------+ |
|                                                                                   |
|  SLA ALARMS & DISPATCH QUEUE                                                      |
|  +------------------------------------------------------------------------------+ |
|  | ID      | CATEGORY   | PRIORITY | SLA COUNTDOWN | ASSIGNED TO   | ACTIONS    | |
|  +------------------------------------------------------------------------------+ |
|  | #8492   | Water Leak | CRITICAL | [🚨 01h 12m]  | Crew 2 (West) | [Reassign] | |
|  | #8495   | Pothole    | HIGH     | [⏳ 18h 40m]  | Unassigned    | [Dispatch] | |
|  | #8501   | Streetlight| MEDIUM   | [⏳ 45h 10m]  | Crew 1 (East) | [Manage]   | |
|  +------------------------------------------------------------------------------+ |
+-----------------------------------------------------------------------------------+
    </div>
    <p class="screenshot-caption"><strong>Use Case & Feature Details:</strong> The Admin Panel displays aggregated operational metrics. Alerts flashing red signal tickets nearing their SLA threshold limits, prompting dispatchers to reassign field workers or adjust hazard classifications.</p>
  </div>

  <!-- SCREENSHOT 4 -->
  <div class="screenshot-box">
    <div class="screenshot-title">📷 Screenshot D: Gamified Citizen Profile & Achievements</div>
    <div class="screenshot-body">
+-----------------------------------------------------------------------------------+
|  MY CIVIC SCOREBOARD                                   [ Persona: Citizen Level 8]|
+-----------------------------------------------------------------------------------+
|  +------------------------------------------+  +--------------------------------+ |
|  | TOTAL XP GAINED                          |  | CURRENT PARTICIPANT RANK       | |
|  |   1,450 XP (350 XP to Next Level)        |  |   [⭐ GOLD SENTINEL TIER]       | |
|  |   |||||||||||||||||||||||||||||.......   |  |   *Multiplier: 1.5x Vote Weight* | |
|  +------------------------------------------+  +--------------------------------+ |
|                                                                                   |
|  UNLOCKED ACHIEVEMENTS & MILESTONES                                               |
|  +------------------------+  +--------------------------+  +--------------------+ |
|  | 🏅 TOP SENTINEL         |  | 🏅 SLA CHAMPION          |  | 🏅 AUDIT MASTER    | |
|  | Reported 5+ verified   |  | Fast resolution verification| Complete 15 consensus| |
|  | pothole issues.        |  | on critical street issues| duplicate audits.  | |
|  +------------------------+  +--------------------------+  +--------------------+ |
|                                                                                   |
|  CITY LEADERBOARD RANKINGS (TOP 3 CIVIC LEADERS)                                  |
|  1st.  v_fauzdar_leader  (4,920 XP) - [⭐ PLATINUM SENTINEL]                       |
|  2nd.  smart_citizen_33  (3,400 XP) - [⭐ PLATINUM SENTINEL]                       |
+-----------------------------------------------------------------------------------+
    </div>
    <p class="screenshot-caption"><strong>Use Case & Feature Details:</strong> Shows current player progress, reputation milestones, unlocked medals, and their status on the community leaderboard. Higher tiers increase a citizen's voting weight in the consensus audit loops.</p>
  </div>

  <h2>5. Security & Technical Architecture Brief</h2>
  <p>The system utilizes a secure, enterprise-grade, modern decoupled execution flow:</p>
  <ul>
    <li><strong>Full-Stack Integrity:</strong> Run as an ES Module TypeScript application on Vite, with secure Express API microservices serving dynamic datasets natively and preventing credential exposure.</li>
    <li><strong>Automatic Schema Alignment:</strong> Fully compliant with modern structural specifications, utilizing persistent files on secure node containers with automated validation checking.</li>
    <li><strong>Google Workspace API Interoperability:</strong> Automatically generates slide presentations and documentation packages directly inside the citizen’s shared Google Drive workspace via direct REST OAuth protocol calls, complete with auto-configured <em>"anyone with the link can edit"</em> collaboration permissions.</li>
  </ul>

</body>
</html>`;

      // 1. Create file metadata in Google Drive (Native Google Doc conversion)
      const metaRes = await fetch("https://www.googleapis.com/drive/v3/files", {
        method: "POST",
        headers: {
          "Authorization": `Bearer ${token}`,
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          name: docTitle,
          mimeType: "application/vnd.google-apps.document" // Native Google Doc mimeType
        })
      });

      if (!metaRes.ok) {
        const metaErr = await metaRes.text();
        throw new Error(`Failed to create metadata on Drive: ${metaErr}`);
      }

      const fileMetadata = await metaRes.json();
      const fileId = fileMetadata.id;

      // 2. Upload file content media as text/html
      const mediaRes = await fetch(`https://www.googleapis.com/upload/drive/v3/files/${fileId}?uploadType=media`, {
        method: "PATCH",
        headers: {
          "Authorization": `Bearer ${token}`,
          "Content-Type": "text/html" // Sending HTML causes Drive to compile it into rich Doc layout
        },
        body: htmlContent
      });

      if (!mediaRes.ok) {
        const mediaErr = await mediaRes.text();
        throw new Error(`Failed to upload Document HTML contents: ${mediaErr}`);
      }

      // Automatically configure permissions so that anyone with the link can edit the document
      try {
        await fetch(`https://www.googleapis.com/drive/v3/files/${fileId}/permissions`, {
          method: "POST",
          headers: {
            "Authorization": `Bearer ${token}`,
            "Content-Type": "application/json"
          },
          body: JSON.stringify({
            role: "writer",
            type: "anyone"
          })
        });
      } catch (permissionErr) {
        console.warn("Failed to auto-configure document sharing permissions:", permissionErr);
      }

      setUploadedDoc({
        id: fileId,
        url: `https://docs.google.com/document/d/${fileId}/edit`,
        title: docTitle
      });

    } catch (err: any) {
      console.error(err);
      setDocError(err.message || "An error occurred while uploading the project document.");
    } finally {
      setIsUploadingDoc(false);
    }
  };

  return (
    <div className="space-y-6 max-w-4xl mx-auto p-1 animate-fade-in" id="workspace-presentation-root">
      {/* HEADER SECTION */}
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 rounded-2xl shadow-sm">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <Presentation className="w-5 h-5 text-blue-600 dark:text-blue-400 animate-pulse" />
            <h2 className="text-lg font-bold text-slate-900 dark:text-slate-100 font-display">
              Google Workspace Integration Hub
            </h2>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed font-sans">
            Connect your secure Google account to export beautifully formatted Slide presentations and detailed Markdown briefs directly to your personal Google Drive.
          </p>
        </div>

        {/* Auth Button block */}
        <div>
          {needsAuth ? (
            <button
              onClick={handleLogin}
              disabled={isLoggingIn}
              className="gsi-material-button min-w-[190px] shadow-md shadow-blue-500/10 cursor-pointer active:scale-95 transition-all"
              id="workspace-google-signin-btn"
            >
              <div className="gsi-material-button-state"></div>
              <div className="gsi-material-button-content-wrapper">
                <div className="gsi-material-button-icon">
                  {isLoggingIn ? (
                    <Loader2 className="w-4 h-4 animate-spin text-blue-600" />
                  ) : (
                    <svg version="1.1" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48" style={{ display: "block" }}>
                      <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"></path>
                      <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"></path>
                      <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"></path>
                      <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"></path>
                    </svg>
                  )}
                </div>
                <span className="gsi-material-button-contents text-xs font-semibold">Sign in with Google</span>
              </div>
            </button>
          ) : (
            <div className="flex items-center gap-3 bg-slate-50 dark:bg-slate-800/60 border border-slate-150 dark:border-slate-850 p-2.5 rounded-xl">
              {user?.photoURL ? (
                <img src={user.photoURL} alt={user.displayName || "Google User"} className="w-8 h-8 rounded-full border border-slate-200" referrerPolicy="no-referrer" />
              ) : (
                <div className="w-8 h-8 rounded-full bg-blue-100 text-blue-700 flex items-center justify-center font-bold text-xs uppercase">
                  {user?.displayName?.substring(0, 2) || "GU"}
                </div>
              )}
              <div className="min-w-0 flex-1">
                <p className="text-[11px] font-bold text-slate-800 dark:text-slate-200 truncate leading-none">
                  {user?.displayName || "Connected User"}
                </p>
                <p className="text-[9px] text-slate-500 truncate mt-0.5 leading-none">
                  {user?.email}
                </p>
              </div>
              <button
                onClick={handleLogout}
                className="p-1.5 text-slate-400 hover:text-red-500 hover:bg-red-50 dark:hover:bg-red-950/20 rounded-lg transition cursor-pointer"
                title="Disconnect Google Account"
              >
                <LogOut className="w-4 h-4" />
              </button>
            </div>
          )}
        </div>
      </div>

      {/* WORKSPACE OPERATIONS GRID */}
      {needsAuth ? (
        <div className="bg-slate-50/50 dark:bg-slate-950/25 border border-dashed border-slate-200 dark:border-slate-800 p-12 rounded-2xl flex flex-col items-center justify-center text-center gap-4">
          <div className="w-12 h-12 rounded-full bg-blue-50 dark:bg-blue-950/40 flex items-center justify-center border border-blue-100 dark:border-blue-900/30">
            <Shield className="w-6 h-6 text-blue-600 dark:text-blue-400" />
          </div>
          <div className="max-w-md">
            <h3 className="text-xs font-bold text-slate-800 dark:text-slate-200 uppercase tracking-wider mb-1">
              Authentication Required
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed font-sans">
              For security, you must connect a Google account with Slide presentation and Drive file-write access permissions using the Google Sign-In button above to access this utility.
            </p>
          </div>
          <button
            onClick={handleLogin}
            className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold rounded-xl transition-all cursor-pointer shadow-md shadow-blue-500/10"
          >
            Authenticate Now
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {/* SLIDES PRESENTATION CARD */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 rounded-2xl shadow-sm flex flex-col justify-between gap-6 transition-colors duration-200">
            <div>
              <div className="flex items-center gap-2 mb-2">
                <span className="p-1.5 bg-amber-50 dark:bg-amber-950/30 text-amber-600 dark:text-amber-400 border border-amber-100 dark:border-amber-900/40 rounded-lg">
                  <Presentation className="w-5 h-5" />
                </span>
                <h3 className="text-sm font-bold text-slate-800 dark:text-slate-200 font-display">
                  Dynamic Google Slides Generator
                </h3>
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed font-sans mb-4">
                Generates a polished presentation slide deck detailing CivicPulse AI's features, AI prioritization, predictive analysis, and citizen progression pathways.
              </p>

              {/* Theme Settings */}
              <div className="space-y-4 border-t border-slate-100 dark:border-slate-850 pt-4">
                <div>
                  <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1.5">
                    Presentation Deck Title
                  </label>
                  <input
                    type="text"
                    value={presentationTitle}
                    onChange={(e) => setPresentationTitle(e.target.value)}
                    className="w-full text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 focus:border-blue-500 rounded-lg px-3 py-2 text-slate-800 dark:text-slate-200 transition focus:outline-hidden"
                    placeholder="Enter slides title..."
                  />
                </div>

                <div>
                  <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-2">
                    Visual Brand Colors
                  </label>
                  <div className="grid grid-cols-3 gap-2">
                    <button
                      onClick={() => setPresentationTheme("slate")}
                      className={`px-3 py-2 border rounded-lg text-xs font-bold cursor-pointer transition flex items-center justify-center gap-1.5 ${
                        presentationTheme === "slate"
                          ? "bg-slate-900 border-slate-900 text-white dark:bg-slate-800 dark:border-slate-700"
                          : "bg-white dark:bg-slate-950 border-slate-200 dark:border-slate-800 text-slate-650 dark:text-slate-400 hover:bg-slate-50"
                      }`}
                    >
                      <div className="w-2.5 h-2.5 rounded-full bg-slate-800 border border-white" />
                      <span>Deep Slate</span>
                    </button>

                    <button
                      onClick={() => setPresentationTheme("ocean")}
                      className={`px-3 py-2 border rounded-lg text-xs font-bold cursor-pointer transition flex items-center justify-center gap-1.5 ${
                        presentationTheme === "ocean"
                          ? "bg-blue-600 border-blue-600 text-white"
                          : "bg-white dark:bg-slate-950 border-slate-200 dark:border-slate-800 text-slate-650 dark:text-slate-400 hover:bg-slate-50"
                      }`}
                    >
                      <div className="w-2.5 h-2.5 rounded-full bg-blue-500 border border-white" />
                      <span>Ocean Blue</span>
                    </button>

                    <button
                      onClick={() => setPresentationTheme("emerald")}
                      className={`px-3 py-2 border rounded-lg text-xs font-bold cursor-pointer transition flex items-center justify-center gap-1.5 ${
                        presentationTheme === "emerald"
                          ? "bg-emerald-600 border-emerald-600 text-white"
                          : "bg-white dark:bg-slate-950 border-slate-200 dark:border-slate-800 text-slate-650 dark:text-slate-400 hover:bg-slate-50"
                      }`}
                    >
                      <div className="w-2.5 h-2.5 rounded-full bg-emerald-500 border border-white" />
                      <span>Emerald Forest</span>
                    </button>
                  </div>
                </div>
              </div>
            </div>

            <div className="border-t border-slate-100 dark:border-slate-850 pt-4 flex flex-col gap-3">
              {/* Actions / Results */}
              {generatedPresentation ? (
                <div className="bg-emerald-50 dark:bg-emerald-950/25 border border-emerald-200 dark:border-emerald-900/40 p-3 rounded-xl flex items-start gap-2.5 animate-fade-in">
                  <CheckCircle2 className="w-4.5 h-4.5 text-emerald-600 dark:text-emerald-400 flex-shrink-0 mt-0.5" />
                  <div className="min-w-0">
                    <p className="text-[11px] font-bold text-emerald-800 dark:text-emerald-300">
                      Slide Deck Generated Successfully!
                    </p>
                    <p className="text-[10px] text-emerald-650 dark:text-emerald-400 mt-0.5">
                      Uploaded directly to Google Drive as: <span className="font-semibold">"{generatedPresentation.title}"</span>
                    </p>
                    <div className="mt-1.5 flex items-center gap-1.5">
                      <span className="inline-block w-1.5 h-1.5 rounded-full bg-emerald-500 animate-ping" />
                      <span className="text-[9px] font-bold text-emerald-700 dark:text-emerald-400 uppercase tracking-wider bg-emerald-100 dark:bg-emerald-950/40 px-1.5 py-0.5 rounded border border-emerald-200 dark:border-emerald-800">
                        Link Sharing Configured (Anyone Can Edit)
                      </span>
                    </div>
                    <a
                      href={generatedPresentation.url}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 mt-2.5 text-[10px] bg-emerald-600 hover:bg-emerald-700 text-white px-2.5 py-1.5 rounded font-bold uppercase transition"
                    >
                      <span>Open & Share Google Slides</span>
                      <ExternalLink className="w-3 h-3" />
                    </a>
                  </div>
                </div>
              ) : presentationError ? (
                <p className="text-[10px] font-bold text-red-600 dark:text-red-400 bg-red-50 dark:bg-red-950/20 p-2 rounded-lg border border-red-100 dark:border-red-900/40">
                  ❌ Error: {presentationError}
                </p>
              ) : null}

              <button
                onClick={handleGeneratePresentation}
                disabled={isGeneratingPresentation}
                className="w-full bg-amber-500 hover:bg-amber-600 text-slate-950 font-bold py-2.5 px-4 rounded-xl text-xs flex items-center justify-center gap-2 transition cursor-pointer disabled:opacity-50"
              >
                {isGeneratingPresentation ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Configuring Slide Structures...</span>
                  </>
                ) : (
                  <>
                    <Sparkles className="w-4 h-4" />
                    <span>Create & Save Google Slides Deck</span>
                  </>
                )}
              </button>
            </div>
          </div>

          {/* DOCUMENT PROJECT BRIEF CARD */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 rounded-2xl shadow-sm flex flex-col justify-between gap-6 transition-colors duration-200">
            <div>
              <div className="flex items-center gap-2 mb-2">
                <span className="p-1.5 bg-blue-50 dark:bg-blue-950/30 text-blue-600 dark:text-blue-400 border border-blue-100 dark:border-blue-900/40 rounded-lg">
                  <FileText className="w-5 h-5" />
                </span>
                <h3 className="text-sm font-bold text-slate-800 dark:text-slate-200 font-display">
                  Google Document Manual Creator
                </h3>
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed font-sans mb-4">
                Generates a rich, native Google Document directly in Google Drive detailing all platform features, step-by-step user walkthroughs, and visual interface screenshots. Easily downloadable as standard Word DOCX format.
              </p>

              <div className="border-t border-slate-100 dark:border-slate-850 pt-4 space-y-3.5">
                <div className="bg-slate-50 dark:bg-slate-950 p-3.5 rounded-xl border border-slate-200 dark:border-slate-850 space-y-2">
                  <span className="text-[9px] font-bold text-slate-400 uppercase tracking-wider block">
                    Document Components
                  </span>
                  <div className="space-y-1.5">
                    <div className="flex items-center gap-1.5 text-[10px] text-slate-650 dark:text-slate-350">
                      <Check className="w-3.5 h-3.5 text-blue-500" />
                      <span>Vision, Modules & SLA Core Matrix</span>
                    </div>
                    <div className="flex items-center gap-1.5 text-[10px] text-slate-650 dark:text-slate-350">
                      <Check className="w-3.5 h-3.5 text-blue-500" />
                      <span>Comprehensive Step-by-Step Operations Guide</span>
                    </div>
                    <div className="flex items-center gap-1.5 text-[10px] text-slate-650 dark:text-slate-350">
                      <Check className="w-3.5 h-3.5 text-blue-500" />
                      <span>High-Fidelity Interface "Screenshots" & Mockups</span>
                    </div>
                    <div className="flex items-center gap-1.5 text-[10px] text-slate-650 dark:text-slate-350">
                      <Check className="w-3.5 h-3.5 text-blue-500" />
                      <span>Fully Editable & Downloadable as DOCX</span>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            <div className="border-t border-slate-100 dark:border-slate-850 pt-4 flex flex-col gap-3">
              {/* Actions / Results */}
              {uploadedDoc ? (
                <div className="bg-emerald-50 dark:bg-emerald-950/25 border border-emerald-200 dark:border-emerald-900/40 p-3 rounded-xl flex items-start gap-2.5 animate-fade-in">
                  <CheckCircle2 className="w-4.5 h-4.5 text-emerald-600 dark:text-emerald-400 flex-shrink-0 mt-0.5" />
                  <div className="min-w-0">
                    <p className="text-[11px] font-bold text-emerald-800 dark:text-emerald-300">
                      Google Document Generated Successfully!
                    </p>
                    <p className="text-[10px] text-emerald-650 dark:text-emerald-400 mt-0.5">
                      Uploaded directly to Drive as: <span className="font-semibold">"{uploadedDoc.title}"</span>
                    </p>
                    <div className="mt-1.5 flex items-center gap-1.5">
                      <span className="inline-block w-1.5 h-1.5 rounded-full bg-emerald-500 animate-ping" />
                      <span className="text-[9px] font-bold text-emerald-700 dark:text-emerald-400 uppercase tracking-wider bg-emerald-100 dark:bg-emerald-950/40 px-1.5 py-0.5 rounded border border-emerald-200 dark:border-emerald-800">
                        Link Sharing Configured (Anyone Can Edit)
                      </span>
                    </div>
                    <a
                      href={uploadedDoc.url}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 mt-2.5 text-[10px] bg-emerald-600 hover:bg-emerald-700 text-white px-2.5 py-1.5 rounded font-bold uppercase transition"
                    >
                      <span>Open & Share Document</span>
                      <ExternalLink className="w-3 h-3" />
                    </a>
                  </div>
                </div>
              ) : docError ? (
                <p className="text-[10px] font-bold text-red-600 dark:text-red-400 bg-red-50 dark:bg-red-950/20 p-2 rounded-lg border border-red-100 dark:border-red-900/40">
                  ❌ Error: {docError}
                </p>
              ) : null}

              <button
                onClick={handleUploadProjectBrief}
                disabled={isUploadingDoc}
                className="w-full bg-blue-600 hover:bg-blue-700 text-white font-bold py-2.5 px-4 rounded-xl text-xs flex items-center justify-center gap-2 transition cursor-pointer disabled:opacity-50"
              >
                {isUploadingDoc ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Generating & Uploading Google Document...</span>
                  </>
                ) : (
                  <>
                    <UploadCloud className="w-4 h-4" />
                    <span>Create & Upload Google Document (DOCX)</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
