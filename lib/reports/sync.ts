export interface SharedReportRecord {
  id: string;
  title: string;
  location: string;
  building: string;
  floor: string;
  roomNumber: string;
  specificLocationDetails?: string;
  submittedAt: string;
  submittedDateIso: string;
  targetCompletionDate?: string;
  completedAtIso?: string;
  status:
    | "Pending"
    | "Approved"
    | "Assigned"
    | "In Progress"
    | "On Hold"
    | "Completed"
    | "Rejected";
  priority: "Low" | "Medium" | "High" | "Urgent";
  category?: string;
  rejectionReason?: string;
  adminInstructions?: string;
  onHoldReason?: string;
  technicianNotesMarkdown?: string;
  descriptionMarkdown: string;
  reporter: string;
  reporterEmail: string;
  assignedStaff: string;
  assignedStaffId: string;
  assignedDate: string;
  assignedDateIso: string;
  assignedAdmin: string;
  acceptedByStaff: boolean;
  archived: boolean;
  attachment?: string;
  attachmentUrl?: string;
  updatesTimeline: {
    id: string;
    timestamp: string;
    updatedBy: string;
    status:
      | "Pending"
      | "Approved"
      | "Assigned"
      | "In Progress"
      | "On Hold"
      | "Completed"
      | "Rejected";
    note: string;
  }[];
  completionReport?: {
    workPerformed: string;
    completionDescription: string;
    completionDate: string;
    afterPhotos: { name: string; url: string }[];
    additionalRemarks: string;
    materialsUsed?: string;
    equipmentUsed?: string;
    submittedBy: string;
    submittedAt: string;
    reviewStatus: "Pending Review" | "Approved" | "Rejected";
    rejectionReason?: string;
    reviewedBy?: string;
    reviewedAt?: string;
  };
}

export interface SharedNotificationRecord {
  id: string;
  userId: string;
  recipientEmail?: string;
  recipientRole?: string;
  reportId: string;
  title: string;
  message: string;
  type: string;
  read: boolean;
  date: string;
  timestamp: string;
}

export interface SharedActivityLogRecord {
  id: string;
  title: string;
  category: string;
  actor: string;
  userId?: string;
  userName?: string;
  relatedRequestId?: string;
  dateTime: string;
  detailsMarkdown: string;
}

export async function fetchSharedPortalData(): Promise<{
  reports: SharedReportRecord[];
  notifications: SharedNotificationRecord[];
  activityLogs: SharedActivityLogRecord[];
} | null> {
  try {
    const res = await fetch("/api/reports", { cache: "no-store" });
    if (!res.ok) return null;
    const data = await res.json();
    if (!data?.ok) return null;
    return {
      reports: Array.isArray(data.reports) ? data.reports : [],
      notifications: Array.isArray(data.notifications) ? data.notifications : [],
      activityLogs: Array.isArray(data.activityLogs) ? data.activityLogs : [],
    };
  } catch {
    return null;
  }
}

export function syncReportToSupabase(payload: Record<string, unknown>): void {
  const key = `sync-${String(payload.reportId ?? "rep")}-${Date.now()}`;
  fetch("/api/reports", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "Idempotency-Key": key,
    },
    body: JSON.stringify({
      action: "sync-report",
      ...payload,
    }),
  }).catch(() => {});
}
