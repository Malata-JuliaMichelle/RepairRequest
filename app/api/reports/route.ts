import { NextResponse } from "next/server";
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
    action?: "create-report" | "update-status" | "update-profile";
    title?: string;
    location?: string;
    description?: string;
    attachment?: string;
    priority?: string;
    category?: string;
    reportId?: string;
    status?: string;
    reporterName?: string;
    reporterEmail?: string;
    fullName?: string;
    email?: string;
    universityId?: string;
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

          if (body.attachment?.trim()) {
            await supabase.from("report_attachments").insert({
              report_id: reportId,
              file_name: body.attachment.trim(),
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
          const { error } = await supabase
            .from("users")
            .update({
              name: fullName || undefined,
              university_id: universityId || undefined,
            })
            .eq("id", existing.id);
          if (error) throw error;
        } else {
          const newId = `USR-${Date.now().toString(36).toUpperCase().slice(-8)}`;
          const { error } = await supabase.from("users").insert({
            id: newId,
            name: fullName || email,
            initials: "U",
            email: email.toLowerCase(),
            university_id: universityId || null,
            role: "student",
            account_status: "Active",
          });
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

  // Persist the outcome so retries replay the same response
  await supabase
    .from("idempotency_keys")
    .update({
      http_status: httpStatus,
      response_body: responseBody,
    })
    .eq("idempotency_key", idempotencyKey);

  return jsonResponse(responseBody, httpStatus, idempotencyKey, false);
}
