import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import {
  getMaintenanceAdmin,
  JDJS_ADMIN_COOKIE_NAME,
} from "@/lib/jdjs/connected-site";
import { getSupabaseAdmin } from "@/lib/supabase/admin";

const IDEMPOTENCY_TTL_MS = 15 * 60 * 1000;

const REPORT_STATUSES = [
  "Pending",
  "Approved",
  "Assigned",
  "In Progress",
  "On Hold",
  "Completed",
  "Rejected",
] as const;

const REPORT_PRIORITIES = ["Low", "Medium", "High", "Urgent"] as const;
const PHOTO_BUCKET = "repair-photos";

async function uploadPhotoToStorage(
  supabase: ReturnType<typeof getSupabaseAdmin>,
  folder: string,
  fileName: string,
  rawUrl?: string | null
): Promise<string | null> {
  const trimmed = rawUrl?.trim();
  if (!trimmed) return null;

  if (
    (trimmed.startsWith("https://") ||
      trimmed.startsWith("http://") ||
      trimmed.startsWith("/")) &&
    trimmed.length <= 500
  ) {
    return trimmed;
  }

  const dataMatch = /^data:([^;]+);base64,(.+)$/i.exec(trimmed);
  if (!dataMatch) {
    return trimmed.length <= 500 ? trimmed : null;
  }

  try {
    const contentType = dataMatch[1].trim() || "image/jpeg";
    const buffer = Buffer.from(dataMatch[2], "base64");

    const { data: bucketData } = await supabase.storage.getBucket(PHOTO_BUCKET);
    if (!bucketData) {
      await supabase.storage.createBucket(PHOTO_BUCKET, {
        public: true,
        fileSizeLimit: 10 * 1024 * 1024,
      });
    }

    const safeBase = (fileName || "photo.jpg")
      .replace(/[^a-zA-Z0-9._-]/g, "_")
      .slice(-80);
    const storagePath = `${folder}/${Date.now()}-${safeBase}`;

    const { error: uploadError } = await supabase.storage
      .from(PHOTO_BUCKET)
      .upload(storagePath, buffer, {
        contentType,
        upsert: true,
      });

    if (uploadError) {
      console.warn("[Storage] Failed to upload photo:", uploadError.message);
      return null;
    }

    const { data: pub } = supabase.storage
      .from(PHOTO_BUCKET)
      .getPublicUrl(storagePath);

    return pub?.publicUrl && pub.publicUrl.length <= 500 ? pub.publicUrl : null;
  } catch (err) {
    console.warn("[Storage] Unexpected photo upload error:", err);
    return null;
  }
}

function jsonResponse(
  body: Record<string, unknown>,
  status: number,
  idempotencyKey: string,
  replayed: boolean
) {
  return NextResponse.json(
    { ...body, idempotencyKey, replayed },
    {
      status,
      headers: {
        "X-Idempotent-Replayed": String(replayed),
        "Idempotency-Key": idempotencyKey,
      },
    }
  );
}

async function findIdempotentReplay(
  supabase: ReturnType<typeof getSupabaseAdmin>,
  key: string,
  fingerprint: string
) {
  const { data: existing } = await supabase
    .from("idempotency_keys")
    .select("fingerprint, http_status, response_body")
    .eq("idempotency_key", key)
    .maybeSingle();

  if (!existing) return null;

  if (existing.fingerprint !== fingerprint) {
    return { conflict: true as const };
  }
  return {
    conflict: false as const,
    status: existing.http_status as number,
    body: (existing.response_body ?? {}) as Record<string, unknown>,
  };
}

async function ensureReporterUser(
  supabase: ReturnType<typeof getSupabaseAdmin>,
  email: string,
  fullName: string
) {
  const normalizedEmail = email.trim().toLowerCase();
  const { data: existing } = await supabase
    .from("users")
    .select("id, name")
    .ilike("email", normalizedEmail)
    .maybeSingle();

  if (existing) {
    if (fullName && existing.name !== fullName) {
      await supabase
        .from("users")
        .update({ name: fullName })
        .eq("id", existing.id);
    }
    return existing.id as string;
  }

  const initials = fullName
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase())
    .join("");
  const newId = `USR-${Date.now().toString(36).toUpperCase().slice(-8)}`;

  const { error } = await supabase.from("users").insert({
    id: newId,
    name: fullName || normalizedEmail,
    initials: initials || "U",
    email: normalizedEmail,
    role: "student",
    account_status: "Active",
  });

  if (error) throw error;
  return newId;
}

async function ensureStaffUser(
  supabase: ReturnType<typeof getSupabaseAdmin>,
  staffName: string
): Promise<string> {
  const trimmedName = staffName.trim();
  const { data: existing } = await supabase
    .from("users")
    .select("id")
    .ilike("name", trimmedName)
    .maybeSingle();

  if (existing?.id) {
    return existing.id as string;
  }

  const initials =
    trimmedName
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((w) => w[0]?.toUpperCase())
      .join("") || "ST";
  const slug = trimmedName
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ".")
    .replace(/^\.|\.$/g, "");
  const newId = `STF-${Date.now().toString(36).toUpperCase().slice(-8)}`;

  const { error } = await supabase.from("users").insert({
    id: newId,
    name: trimmedName,
    initials,
    email: `${slug || "staff"}@jdjs.edu`,
    role: "staff",
    account_status: "Active",
  });
  if (error) throw error;
  return newId;
}

export async function GET() {
  const supabase = getSupabaseAdmin();

  try {
    const [
      { data: reportsRows, error: reportsErr },
      { data: locationsRows },
      { data: usersRows },
      { data: attachmentsRows },
      { data: assignmentsRows },
      { data: updatesRows },
      { data: completionRows },
      { data: completionPhotosRows },
      { data: notificationsRows },
      { data: logsRows },
    ] = await Promise.all([
      supabase
        .from("repair_reports")
        .select("*")
        .order("submitted_at", { ascending: false }),
      supabase.from("campus_locations").select("id, name"),
      supabase.from("users").select("id, university_id, name, email, role"),
      supabase.from("report_attachments").select("*"),
      supabase
        .from("report_assignments")
        .select("*")
        .eq("cancelled", false)
        .order("assigned_at", { ascending: false }),
      supabase
        .from("task_updates")
        .select("*")
        .order("created_at", { ascending: false }),
      supabase.from("completion_reports").select("*"),
      supabase.from("completion_photos").select("*"),
      supabase
        .from("notifications")
        .select("*")
        .order("created_at", { ascending: false })
        .limit(60),
      supabase
        .from("activity_logs")
        .select("*")
        .order("created_at", { ascending: false })
        .limit(60),
    ]);

    if (reportsErr) throw reportsErr;

    const locationById = new Map(
      (locationsRows ?? []).map((l) => [l.id as string, l.name as string])
    );
    const userById = new Map(
      (usersRows ?? []).map((u) => [u.id as string, u])
    );

    const attachmentByReport = new Map<
      string,
      { fileName: string; fileUrl?: string }
    >();
    for (const att of attachmentsRows ?? []) {
      const rid = att.report_id as string;
      const existing = attachmentByReport.get(rid);
      const fileUrl = (att.file_url as string | null) ?? undefined;
      if (!existing || (!existing.fileUrl && fileUrl)) {
        attachmentByReport.set(rid, {
          fileName: att.file_name as string,
          fileUrl,
        });
      }
    }

    const assignmentByReport = new Map<
      string,
      Record<string, unknown>
    >();
    for (const a of assignmentsRows ?? []) {
      const rid = a.report_id as string;
      if (!assignmentByReport.has(rid)) {
        assignmentByReport.set(rid, a);
      }
    }

    const updatesByReport = new Map<string, Record<string, unknown>[]>();
    for (const u of updatesRows ?? []) {
      const rid = u.report_id as string;
      const list = updatesByReport.get(rid) ?? [];
      list.push(u);
      updatesByReport.set(rid, list);
    }

    const photosByCompId = new Map<
      number,
      { name: string; url: string }[]
    >();
    for (const p of completionPhotosRows ?? []) {
      const cid = p.completion_report_id as number;
      const list = photosByCompId.get(cid) ?? [];
      list.push({
        name: p.file_name as string,
        url: (p.file_url as string | null) || "/campus-bg.jpg",
      });
      photosByCompId.set(cid, list);
    }

    const completionByReport = new Map<string, Record<string, unknown>>();
    for (const c of completionRows ?? []) {
      completionByReport.set(c.report_id as string, c);
    }

    const reports = (reportsRows ?? []).map((r) => {
      const id = r.id as string;
      const buildingName =
        (r.building as string | null) ||
        (r.location_id ? locationById.get(r.location_id as string) : null) ||
        (r.location_text as string | null) ||
        "Campus Facility";
      const floor = (r.floor as string | null) || "";
      const room = (r.room_number as string | null) || "";
      const composedLocation =
        (r.location_text as string | null) ||
        [buildingName, [floor, room].filter(Boolean).join(", ")]
          .filter(Boolean)
          .join(" · ");

      const assignment = assignmentByReport.get(id);
      const assignedStaffUser = assignment?.staff_id
        ? userById.get(assignment.staff_id as string)
        : undefined;
      const assignedStaffName =
        (assignedStaffUser?.name as string | undefined) ?? "Unassigned";
      const assignedStaffId =
        (assignedStaffUser?.university_id as string | undefined) ??
        (assignedStaffUser?.id as string | undefined) ??
        "";

      const submittedIso = r.submitted_at
        ? new Date(r.submitted_at as string).toISOString().slice(0, 10)
        : "";
      const submittedDisplay = r.submitted_at
        ? new Date(r.submitted_at as string).toLocaleDateString("en-US", {
            month: "short",
            day: "numeric",
            year: "numeric",
          })
        : "";

      const assignedAtIso = assignment?.assigned_at
        ? new Date(assignment.assigned_at as string).toISOString().slice(0, 10)
        : submittedIso;
      const assignedAtDisplay = assignment?.assigned_at
        ? new Date(assignment.assigned_at as string).toLocaleDateString(
            "en-US",
            { month: "short", day: "numeric", year: "numeric" }
          )
        : submittedDisplay;

      const att = attachmentByReport.get(id);
      const timeline = (updatesByReport.get(id) ?? []).map((u, idx) => ({
        id: `UPD-${id}-${u.id ?? idx}`,
        timestamp: u.created_at
          ? new Date(u.created_at as string).toLocaleString("en-US", {
              month: "short",
              day: "numeric",
              hour: "numeric",
              minute: "2-digit",
            })
          : "",
        updatedBy: (u.updated_by as string) || "System",
        status: u.status as string,
        note: (u.note as string) || "",
      }));

      const comp = completionByReport.get(id);
      const completionReport = comp
        ? {
            workPerformed: (comp.work_performed as string) || "",
            completionDescription:
              (comp.completion_description as string) || "",
            completionDate: (comp.completion_date as string) || "",
            afterPhotos: photosByCompId.get(comp.id as number) ?? [],
            additionalRemarks: (comp.additional_remarks as string) || undefined,
            materialsUsed: (comp.materials_used as string) || undefined,
            equipmentUsed: (comp.equipment_used as string) || undefined,
            submittedBy: (comp.submitted_by as string) || "",
            submittedAt: comp.submitted_at
              ? new Date(comp.submitted_at as string).toLocaleString("en-US")
              : "",
            reviewStatus:
              (comp.review_status as
                | "Pending Review"
                | "Approved"
                | "Rejected") || "Pending Review",
            rejectionReason: (comp.rejection_reason as string) || undefined,
            reviewedBy: (comp.reviewed_by as string) || undefined,
            reviewedAt: comp.reviewed_at
              ? new Date(comp.reviewed_at as string).toLocaleString("en-US")
              : undefined,
          }
        : undefined;

      return {
        id,
        title: r.title as string,
        location: composedLocation,
        building: buildingName,
        floor: floor || "1st Floor",
        roomNumber: room || "Main Area",
        specificLocationDetails:
          (r.specific_location_details as string | null) || undefined,
        submittedAt: submittedDisplay,
        submittedDateIso: submittedIso,
        targetCompletionDate:
          (r.target_completion_date as string | null) || undefined,
        completedAtIso: r.completed_at
          ? new Date(r.completed_at as string).toISOString().slice(0, 10)
          : undefined,
        status: r.status as string,
        priority: (r.priority as string) || "Medium",
        category: (r.category as string | null) || undefined,
        rejectionReason: (r.rejection_reason as string | null) || undefined,
        adminInstructions: (r.admin_instructions as string | null) || undefined,
        onHoldReason: (r.on_hold_reason as string | null) || undefined,
        technicianNotesMarkdown:
          (r.technician_notes_markdown as string | null) || undefined,
        descriptionMarkdown: (r.description_markdown as string) || "",
        reporter: (r.reporter_name as string) || "Campus User",
        reporterEmail: (r.reporter_email as string) || "",
        assignedStaff: assignedStaffName,
        assignedStaffId,
        assignedDate: assignedAtDisplay,
        assignedDateIso: assignedAtIso,
        assignedAdmin:
          (assignment?.assigned_by_name as string | null) || "Maria Lopez",
        acceptedByStaff: Boolean(assignment?.accepted_by_staff),
        archived: Boolean(r.archived),
        attachment: att?.fileUrl ? att.fileName : undefined,
        attachmentUrl: att?.fileUrl,
        updatesTimeline: timeline,
        completionReport,
      };
    });

    const notifications = (notificationsRows ?? []).map((n) => {
      const recipient = userById.get(n.user_id as string);
      return {
        id: `DBNOTIF-${n.id}`,
        userId: n.user_id as string,
        recipientEmail: (recipient?.email as string | undefined)?.toLowerCase(),
        recipientRole: recipient?.role as string | undefined,
        reportId: (n.report_id as string | null) || "",
        title: n.title as string,
        message: n.message as string,
        type: (n.type as string) || "status",
        read: Boolean(n.read),
        date: n.created_at
          ? new Date(n.created_at as string).toISOString().slice(0, 10)
          : "",
        timestamp: n.created_at
          ? new Date(n.created_at as string).toLocaleString("en-US", {
              month: "short",
              day: "numeric",
              hour: "numeric",
              minute: "2-digit",
            })
          : "",
      };
    });

    const activityLogs = (logsRows ?? []).map((l) => ({
      id: `DBLOG-${l.id}`,
      title: l.title as string,
      category: l.category as string,
      actor: l.actor as string,
      userId: (l.user_id as string | null) || undefined,
      userName: (l.user_name as string | null) || undefined,
      relatedRequestId: (l.related_request_id as string | null) || undefined,
      dateTime: l.created_at
        ? new Date(l.created_at as string).toLocaleString("en-US", {
            month: "short",
            day: "numeric",
            hour: "numeric",
            minute: "2-digit",
          })
        : "",
      detailsMarkdown: (l.details_markdown as string | null) || "",
    }));

    return NextResponse.json(
      { ok: true, reports, notifications, activityLogs },
      { status: 200, headers: { "Cache-Control": "private, no-store" } }
    );
  } catch (err) {
    console.error("GET /api/reports error:", err);
    return NextResponse.json(
      { ok: false, error: "Unable to load reports from Supabase." },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  const supabase = getSupabaseAdmin();

  const idempotencyKey = request.headers.get("Idempotency-Key")?.trim();
  if (!idempotencyKey) {
    return NextResponse.json(
      { ok: false, error: "Missing required Idempotency-Key header." },
      { status: 400 }
    );
  }

  let body: {
    action?: "create-report" | "update-status" | "update-profile" | "sync-report";
    title?: string;
    location?: string;
    building?: string;
    floor?: string;
    roomNumber?: string;
    description?: string;
    attachment?: string;
    attachmentUrl?: string;
    priority?: string;
    category?: string;
    reportId?: string;
    status?: string;
    reporterName?: string;
    reporterEmail?: string;
    fullName?: string;
    email?: string;
    universityId?: string;
    rejectionReason?: string;
    adminInstructions?: string;
    onHoldReason?: string;
    technicianNotesMarkdown?: string;
    targetCompletionDate?: string;
    archived?: boolean;
    assignedStaffName?: string;
    assignedAdminName?: string;
    acceptedByStaff?: boolean;
    updatedBy?: string;
    timelineNote?: string;
    activityTitle?: string;
    activityCategory?: string;
    activityDetails?: string;
    completionReport?: {
      workPerformed: string;
      completionDescription: string;
      completionDate: string;
      additionalRemarks?: string;
      materialsUsed?: string;
      equipmentUsed?: string;
      submittedBy: string;
      reviewStatus?: "Pending Review" | "Approved" | "Rejected";
      rejectionReason?: string;
      reviewedBy?: string;
      afterPhotos?: { name: string; url: string }[];
    };
  };

  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { ok: false, error: "Invalid JSON payload." },
      { status: 400 }
    );
  }

  const action = body.action ?? "create-report";
  if (action === "sync-report") {
    const cookieStore = await cookies();
    const jdjsToken = cookieStore.get(JDJS_ADMIN_COOKIE_NAME)?.value;
    if (jdjsToken) {
      const jdjsAdmin = await getMaintenanceAdmin(jdjsToken);
      if (!jdjsAdmin) {
        const res = NextResponse.json(
          {
            ok: false,
            code: "SITE_ACCESS_DENIED",
            error: "JDJS administrator session is expired or revoked.",
          },
          { status: 401 }
        );
        res.cookies.delete(JDJS_ADMIN_COOKIE_NAME);
        return res;
      }
    }
  }
  const skipIdempotency = action === "sync-report";
  const fingerprint = JSON.stringify({
    action,
    title: body.title?.trim(),
    location: body.location?.trim(),
    reportId: body.reportId,
    status: body.status,
    fullName: body.fullName?.trim(),
    email: body.email?.trim().toLowerCase(),
    universityId: body.universityId?.trim(),
    reporterEmail: body.reporterEmail?.trim().toLowerCase(),
  });

  if (!skipIdempotency) {
    // Replay check against persisted idempotency keys
    const replay = await findIdempotentReplay(supabase, idempotencyKey, fingerprint);
    if (replay?.conflict) {
      return jsonResponse(
        {
          ok: false,
          error:
            "Idempotency-Key conflict: key already used for a different payload.",
        },
        409,
        idempotencyKey,
        true
      );
    }
    if (replay) {
      return jsonResponse(replay.body, replay.status, idempotencyKey, true);
    }

    // Reserve the key before doing the work so concurrent retries dedupe
    const expiresAt = new Date(Date.now() + IDEMPOTENCY_TTL_MS).toISOString();
    const { error: reserveError } = await supabase
      .from("idempotency_keys")
      .insert({
        idempotency_key: idempotencyKey,
        fingerprint,
        http_status: 0,
        response_body: {},
        expires_at: expiresAt,
      });

    if (reserveError) {
      const retry = await findIdempotentReplay(
        supabase,
        idempotencyKey,
        fingerprint
      );
      if (retry && !retry.conflict) {
        return jsonResponse(retry.body, retry.status, idempotencyKey, true);
      }
      return NextResponse.json(
        { ok: false, error: "Could not process request. Please retry." },
        { status: 500 }
      );
    }
  }

  // Best-effort cleanup of expired keys
  supabase
    .from("idempotency_keys")
    .delete()
    .lt("expires_at", new Date().toISOString())
    .then(() => {});

  let responseBody: Record<string, unknown>;
  let httpStatus = 200;

  try {
    if (action === "create-report") {
      if (
        !body.title?.trim() ||
        !body.location?.trim() ||
        !body.description?.trim()
      ) {
        httpStatus = 422;
        responseBody = {
          ok: false,
          error:
            "Please fill in the report title, campus location, and description.",
        };
      } else {
        const reporterEmail = (body.reporterEmail ?? "").trim();
        const reporterName = (body.reporterName ?? "").trim();
        if (!reporterEmail) {
          httpStatus = 422;
          responseBody = {
            ok: false,
            error: "Reporter email is required.",
          };
        } else {
          const title = body.title.trim();
          const location = body.location.trim();
          const description = body.description.trim();
          const reporterId = await ensureReporterUser(
            supabase,
            reporterEmail,
            reporterName
          );

          const { count } = await supabase
            .from("repair_reports")
            .select("id", { count: "exact", head: true })
            .like("id", "REP-%");
          const reportId = `REP-${new Date().getFullYear()}-${String(
            (count ?? 0) + 1
          ).padStart(3, "0")}`;

          const priority = REPORT_PRIORITIES.includes(
            body.priority as (typeof REPORT_PRIORITIES)[number]
          )
            ? (body.priority as (typeof REPORT_PRIORITIES)[number])
            : "Medium";

          const { error: insertError } = await supabase
            .from("repair_reports")
            .insert({
              id: reportId,
              title,
              location_text: location,
              description_markdown: description,
              reporter_id: reporterId,
              reporter_name: reporterName || reporterEmail,
              reporter_email: reporterEmail.toLowerCase(),
              status: "Pending",
              priority,
              category: body.category?.trim() || null,
            });

          if (insertError) throw insertError;

          let storedAttachmentUrl: string | null = null;
          if (body.attachment?.trim() || body.attachmentUrl?.trim()) {
            const attachmentName =
              body.attachment?.trim() || "report-photo.jpg";
            storedAttachmentUrl = await uploadPhotoToStorage(
              supabase,
              reportId,
              attachmentName,
              body.attachmentUrl
            );
            await supabase.from("report_attachments").insert({
              report_id: reportId,
              file_name: attachmentName,
              file_url: storedAttachmentUrl,
            });
          }

          await supabase.from("activity_logs").insert({
            title: `Report ${reportId} was submitted`,
            category: "Submitted",
            actor: reporterName || reporterEmail,
            user_name: reporterName || reporterEmail,
            related_request_id: reportId,
            details_markdown: `Repair request \`${reportId}\` submitted for **${location}**.\n\n- **Issue:** ${title}\n- **Initial Status:** \`Pending\``,
          });

          const { data: admins } = await supabase
            .from("users")
            .select("id")
            .eq("role", "admin");
          if (admins && admins.length > 0) {
            await supabase.from("notifications").insert(
              admins.map((a) => ({
                user_id: a.id as string,
                report_id: reportId,
                title: "New Repair Request Submitted",
                message: `${reporterName || reporterEmail} submitted ${reportId} (${title}).`,
                type: "submitted",
                read: false,
              }))
            );
          }

          httpStatus = 201;
          responseBody = {
            ok: true,
            action,
            reportId,
            attachmentUrl: storedAttachmentUrl ?? undefined,
            submittedAt: new Date().toISOString().slice(0, 10),
          };
        }
      }
    } else if (action === "update-status") {
      const reportId = body.reportId?.trim();
      const newStatus = body.status?.trim();

      if (
        !reportId ||
        !newStatus ||
        !REPORT_STATUSES.includes(
          newStatus as (typeof REPORT_STATUSES)[number]
        )
      ) {
        httpStatus = 422;
        responseBody = {
          ok: false,
          error: "A valid reportId and status are required.",
        };
      } else {
        const updates: Record<string, unknown> = { status: newStatus };
        if (newStatus === "Completed") updates.completed_at = new Date().toISOString();
        if (newStatus === "Rejected") updates.rejected_at = new Date().toISOString();

        const { error: updateError } = await supabase
          .from("repair_reports")
          .update(updates)
          .eq("id", reportId);

        if (updateError) throw updateError;

        await supabase.from("task_updates").insert({
          report_id: reportId,
          status: newStatus,
          note: `Status updated to ${newStatus} via portal.`,
          updated_by: "System",
        });

        const { data: report } = await supabase
          .from("repair_reports")
          .select("reporter_id, title")
          .eq("id", reportId)
          .maybeSingle();
        if (report?.reporter_id) {
          await supabase.from("notifications").insert({
            user_id: report.reporter_id as string,
            report_id: reportId,
            title: `Report ${newStatus}`,
            message: `Your report "${report.title}" is now ${newStatus}.`,
            type: "status",
            read: false,
          });
        }

        responseBody = { ok: true, action, reportId, status: newStatus };
      }
    } else if (action === "sync-report") {
      const reportId = body.reportId?.trim();
      if (!reportId) {
        httpStatus = 422;
        responseBody = { ok: false, error: "reportId is required." };
      } else {
        const { data: existingReport } = await supabase
          .from("repair_reports")
          .select("id, title, reporter_id, status")
          .eq("id", reportId)
          .maybeSingle();

        const updates: Record<string, unknown> = {
          updated_at: new Date().toISOString(),
        };
        if (body.title !== undefined) updates.title = body.title.trim();
        if (body.location !== undefined) updates.location_text = body.location.trim();
        if (body.building !== undefined) updates.building = body.building.trim();
        if (body.floor !== undefined) updates.floor = body.floor.trim();
        if (body.roomNumber !== undefined)
          updates.room_number = body.roomNumber.trim();
        if (body.description !== undefined)
          updates.description_markdown = body.description.trim();
        if (body.priority !== undefined) updates.priority = body.priority;
        if (body.category !== undefined) updates.category = body.category;
        if (body.rejectionReason !== undefined)
          updates.rejection_reason = body.rejectionReason;
        if (body.adminInstructions !== undefined)
          updates.admin_instructions = body.adminInstructions;
        if (body.onHoldReason !== undefined)
          updates.on_hold_reason = body.onHoldReason;
        if (body.technicianNotesMarkdown !== undefined)
          updates.technician_notes_markdown = body.technicianNotesMarkdown;
        if (body.targetCompletionDate !== undefined)
          updates.target_completion_date = body.targetCompletionDate || null;
        if (body.archived !== undefined) updates.archived = body.archived;
        if (
          body.status &&
          REPORT_STATUSES.includes(
            body.status as (typeof REPORT_STATUSES)[number]
          )
        ) {
          updates.status = body.status;
          if (body.status === "Completed") {
            updates.completed_at = new Date().toISOString();
          }
          if (body.status === "Rejected") {
            updates.rejected_at = new Date().toISOString();
          }
        }

        if (existingReport) {
          const { error: updErr } = await supabase
            .from("repair_reports")
            .update(updates)
            .eq("id", reportId);
          if (updErr) throw updErr;
        } else {
          const reporterEmail =
            (body.reporterEmail ?? "").trim().toLowerCase() ||
            "student@jdjs.edu";
          const reporterName = (body.reporterName ?? "").trim() || "Campus User";
          const reporterId = await ensureReporterUser(
            supabase,
            reporterEmail,
            reporterName
          );
          const { error: insErr } = await supabase
            .from("repair_reports")
            .insert({
              id: reportId,
              title: body.title?.trim() || "Campus Repair Request",
              location_text: body.location?.trim() || null,
              building: body.building?.trim() || null,
              description_markdown: body.description?.trim() || "",
              reporter_id: reporterId,
              reporter_name: reporterName,
              reporter_email: reporterEmail,
              status: (updates.status as string) || "Pending",
              priority: (updates.priority as string) || "Medium",
              category: (updates.category as string) || null,
              target_completion_date:
                (updates.target_completion_date as string | null) || null,
            });
          if (insErr) throw insErr;
        }

        if (body.attachment !== undefined || body.attachmentUrl !== undefined) {
          const attachmentName = body.attachment?.trim() || "report-photo.jpg";
          const storedAttachmentUrl = await uploadPhotoToStorage(
            supabase,
            reportId,
            attachmentName,
            body.attachmentUrl
          );
          if (body.attachment?.trim() || storedAttachmentUrl) {
            await supabase
              .from("report_attachments")
              .delete()
              .eq("report_id", reportId);
            await supabase.from("report_attachments").insert({
              report_id: reportId,
              file_name: attachmentName,
              file_url: storedAttachmentUrl,
            });
          }
        }

        if (body.assignedStaffName && body.assignedStaffName !== "Unassigned") {
          const staffId = await ensureStaffUser(
            supabase,
            body.assignedStaffName
          );

          const { data: activeAssignment } = await supabase
            .from("report_assignments")
            .select("id, staff_id")
            .eq("report_id", reportId)
            .eq("cancelled", false)
            .maybeSingle();

          if (activeAssignment && activeAssignment.staff_id === staffId) {
            const assignUpdates: Record<string, unknown> = {};
            if (body.assignedAdminName) {
              assignUpdates.assigned_by_name = body.assignedAdminName;
            }
            if (body.targetCompletionDate !== undefined) {
              assignUpdates.expected_completion_date =
                body.targetCompletionDate || null;
            }
            if (body.acceptedByStaff !== undefined) {
              assignUpdates.accepted_by_staff = Boolean(body.acceptedByStaff);
            }
            if (Object.keys(assignUpdates).length > 0) {
              await supabase
                .from("report_assignments")
                .update(assignUpdates)
                .eq("id", activeAssignment.id);
            }
          } else {
            await supabase
              .from("report_assignments")
              .update({
                cancelled: true,
                cancelled_at: new Date().toISOString(),
              })
              .eq("report_id", reportId)
              .eq("cancelled", false);

            await supabase.from("report_assignments").insert({
              report_id: reportId,
              staff_id: staffId,
              assigned_by_name: body.assignedAdminName || "Maria Lopez",
              expected_completion_date: body.targetCompletionDate || null,
              accepted_by_staff: Boolean(body.acceptedByStaff),
              cancelled: false,
            });

            await supabase.from("notifications").insert({
              user_id: staffId,
              report_id: reportId,
              title: `Task Assigned: ${body.title || existingReport?.title || reportId}`,
              message: `Assigned to ${body.assignedStaffName} (${body.location || "Campus"}).`,
              type: "Assignment",
              read: false,
            });
          }
        } else if (body.acceptedByStaff !== undefined) {
          await supabase
            .from("report_assignments")
            .update({ accepted_by_staff: body.acceptedByStaff })
            .eq("report_id", reportId)
            .eq("cancelled", false);
        }

        if (body.timelineNote && body.status) {
          await supabase.from("task_updates").insert({
            report_id: reportId,
            status: body.status,
            note: body.timelineNote,
            updated_by: body.updatedBy || "System",
          });

          const isStaffAction =
            Boolean(body.updatedBy) &&
            !body.updatedBy!.includes("(Admin)") &&
            body.updatedBy !== "System";

          if (isStaffAction) {
            const isProgressNote = Boolean(
              body.activityTitle?.startsWith("Updated progress on")
            );
            const { data: admins } = await supabase
              .from("users")
              .select("id")
              .eq("role", "admin");
            if (admins && admins.length > 0) {
              await supabase.from("notifications").insert(
                admins.map((a) => ({
                  user_id: a.id as string,
                  report_id: reportId,
                  title: isProgressNote
                    ? `Staff Process Note (${reportId})`
                    : body.activityTitle || `Staff Update (${reportId})`,
                  message: body.timelineNote!,
                  type:
                    body.status === "Completed" || body.completionReport
                      ? "completed"
                      : "status",
                  read: false,
                }))
              );
            }
          }
        }

        if (body.completionReport) {
          const cr = body.completionReport;
          const { data: savedComp, error: compErr } = await supabase
            .from("completion_reports")
            .upsert(
              {
                report_id: reportId,
                work_performed: cr.workPerformed,
                completion_description: cr.completionDescription,
                completion_date: cr.completionDate || null,
                additional_remarks: cr.additionalRemarks || null,
                materials_used: cr.materialsUsed || null,
                equipment_used: cr.equipmentUsed || null,
                submitted_by: cr.submittedBy || "Maintenance Staff",
                review_status: cr.reviewStatus || "Pending Review",
                rejection_reason: cr.rejectionReason || null,
                reviewed_by: cr.reviewedBy || null,
                reviewed_at: cr.reviewedBy ? new Date().toISOString() : null,
              },
              { onConflict: "report_id" }
            )
            .select("id")
            .single();

          if (!compErr && savedComp?.id && cr.afterPhotos?.length) {
            await supabase
              .from("completion_photos")
              .delete()
              .eq("completion_report_id", savedComp.id);
            const uploadedAfterPhotos = await Promise.all(
              cr.afterPhotos.map(async (p) => ({
                completion_report_id: savedComp.id as number,
                file_name: p.name,
                file_url:
                  (await uploadPhotoToStorage(
                    supabase,
                    `${reportId}/completion`,
                    p.name,
                    p.url
                  )) || "/campus-bg.jpg",
              }))
            );
            await supabase
              .from("completion_photos")
              .insert(uploadedAfterPhotos);
          }
        }

        if (body.activityTitle) {
          await supabase.from("activity_logs").insert({
            title: body.activityTitle,
            category: body.activityCategory || "Status update",
            actor: body.updatedBy || "System",
            user_name: body.updatedBy || "System",
            related_request_id: reportId,
            details_markdown: body.activityDetails || body.timelineNote || "",
          });
        }

        if (body.status && existingReport?.reporter_id) {
          await supabase.from("notifications").insert({
            user_id: existingReport.reporter_id as string,
            report_id: reportId,
            title: `Report ${body.status}`,
            message: `Your report "${body.title || existingReport.title}" is now ${body.status}.`,
            type: "status",
            read: false,
          });
        }

        responseBody = { ok: true, action, reportId };
      }
    } else {
      // update-profile
      const email = (body.email ?? "").trim();
      const fullName = (body.fullName ?? "").trim();
      const universityId = (body.universityId ?? "").trim();

      if (!email) {
        httpStatus = 422;
        responseBody = { ok: false, error: "Email is required." };
      } else {
        const { data: existing } = await supabase
          .from("users")
          .select("id")
          .ilike("email", email.toLowerCase())
          .maybeSingle();

        if (existing) {
          const userUpdates: Record<string, unknown> = {};
          if (fullName) userUpdates.name = fullName;
          if (universityId) userUpdates.university_id = universityId;
          if (Object.keys(userUpdates).length > 0) {
            const { error } = await supabase
              .from("users")
              .update(userUpdates)
              .eq("id", existing.id);
            if (error) throw error;
          }
        } else {
          const newId = `USR-${Date.now().toString(36).toUpperCase().slice(-8)}`;
          const computedInitials =
            (fullName || email)
              .split(/[\s.@_-]+/)
              .filter(Boolean)
              .slice(0, 2)
              .map((w) => w[0]?.toUpperCase())
              .join("") || "U";
          const insertUser: Record<string, unknown> = {
            id: newId,
            name: fullName || email,
            initials: computedInitials,
            email: email.toLowerCase(),
            role: "student",
            account_status: "Active",
          };
          if (universityId) insertUser.university_id = universityId;
          const { error } = await supabase.from("users").insert(insertUser);
          if (error) throw error;
        }

        responseBody = { ok: true, action, email: email.toLowerCase() };
      }
    }
  } catch (err) {
    console.error("/api/reports error:", err);
    httpStatus = 500;
    responseBody = {
      ok: false,
      error: "Database error while processing request.",
    };
  }

  if (!skipIdempotency) {
    // Persist the outcome so retries replay the same response
    await supabase
      .from("idempotency_keys")
      .update({
        http_status: httpStatus,
        response_body: responseBody,
      })
      .eq("idempotency_key", idempotencyKey);
  }

  return jsonResponse(responseBody, httpStatus, idempotencyKey, false);
}
