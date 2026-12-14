export type ReportStatus =
  | "Pending"
  | "Approved"
  | "Assigned"
  | "In Progress"
  | "On Hold"
  | "Completed"
  | "Rejected";

export type ReportPriority = "Low" | "Medium" | "High" | "Urgent";

export type NavSection =
  | "dashboard"
  | "submit-report"
  | "my-reports"
  | "notifications"
  | "profile";

export interface ReportItem {
  id: string;
  title: string;
  location: string;
  submittedAt: string;
  description: string;
  attachment?: string;
  attachmentUrl?: string;
  status: ReportStatus;
  priority?: ReportPriority;
  category?: string;
  rejectionReason?: string;
  reporterName: string;
  reporterEmail: string;
}

export interface NotificationItem {
  id: string;
  reportId: string;
  title: string;
  message: string;
  date: string;
  read: boolean;
}

export interface UserProfile {
  fullName: string;
  email: string;
  universityId: string;
  roleTitle: string;
  department: string;
  avatarUrl?: string;
  emailAlerts: boolean;
  smsAlerts: boolean;
  weeklyDigest: boolean;
}

export const CAMPUS_LOCATIONS: { group: string; items: string[] }[] = [
  {
    group: "Audio-Visual, Events & Arts",
    items: ["AVR", "Function Hall", "Dance Room"],
  },
  {
    group: "Dining, Grounds & Athletics",
    items: ["Dining Hall", "Field", "Campus Gymnasium"],
  },
];

export const INITIAL_REPORTS: ReportItem[] = [
  {
    id: "REP-2026-001",
    title: "Broken air conditioning unit",
    location: "AVR",
    submittedAt: "2026-09-20",
    description:
      "The unit is running but is not cooling the Main AVR Theater properly.\n\n- **Observed issue:** Warm air blowing from main vent\n- **Impact:** Affects morning and afternoon presentations in `AVR`\n- **Safety notes:** Thermostat display flickers intermittently",
    attachment: undefined,
    status: "In Progress",
    priority: "High",
    category: "HVAC & Climate",
    reporterName: "Sdhjsdv",
    reporterEmail: "sdhjsdv@gmail.com",
  },
  {
    id: "REP-2026-002",
    title: "Leaking ceiling",
    location: "Function Hall",
    submittedAt: "2026-09-21",
    description:
      "Water is entering near the Mezzanine Balcony after heavy rain.\n\n- **Location detail:** Above seating section `E-04` to `E-06` in `Function Hall`\n- **Action taken:** Temporary bucket placed by events staff\n- **Urgency:** Needs ceiling tile inspection before sound equipment is affected",
    attachment: undefined,
    status: "Pending",
    priority: "Urgent",
    category: "Plumbing & Structural",
    reporterName: "Sdhjsdv",
    reporterEmail: "sdhjsdv@gmail.com",
  },
  {
    id: "REP-2026-003",
    title: "Electrical outlets not working",
    location: "Dining Hall",
    submittedAt: "2026-09-22",
    description:
      "Outlets along the east wall serving counter have no power.\n\n- **Checked:** Circuit breaker in kitchen panel tripped twice\n- **Resolution:** Facilities electrician replaced faulty GFCI module and verified load balance",
    attachment: undefined,
    status: "Completed",
    priority: "High",
    category: "Electrical",
    reporterName: "Sdhjsdv",
    reporterEmail: "sdhjsdv@gmail.com",
  },
];

export const INITIAL_NOTIFICATIONS: NotificationItem[] = [
  {
    id: "NOTIF-001",
    reportId: "REP-2026-001",
    title: "Broken air conditioning unit",
    message: "Your report is now being reviewed.",
    date: "2026-09-20",
    read: false,
  },
  {
    id: "NOTIF-002",
    reportId: "REP-2026-002",
    title: "Leaking ceiling",
    message: "Your report was submitted successfully.",
    date: "2026-09-21",
    read: false,
  },
  {
    id: "NOTIF-003",
    reportId: "REP-2026-003",
    title: "Electrical outlets not working",
    message: "Your report has been marked as completed.",
    date: "2026-09-22",
    read: true,
  },
];

export function getAttachmentPreviewUrl(
  _attachmentName?: string,
  attachmentUrl?: string
): string | null {
  return attachmentUrl || null;
}

/**
 * Deterministic FNV-1a idempotency key generator for any client/server action.
 */
export function createIdempotencyKey(
  scope: string,
  payloadSignature: string,
  cycle: number = 1
): string {
  const raw = `${scope}|${payloadSignature.trim().toLowerCase()}|v:${cycle}`;
  let hash = 2166136261;
  for (let i = 0; i < raw.length; i++) {
    hash ^= raw.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  const hex = (hash >>> 0).toString(16).padStart(8, "0");
  return `jdjs-${scope}-${hex}-c${cycle}`;
}
