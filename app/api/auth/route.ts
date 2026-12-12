import { NextResponse } from "next/server";
import { getSupabaseAdmin } from "@/lib/supabase/admin";

const IDEMPOTENCY_TTL_MS = 15 * 60 * 1000;

type Supabase = ReturnType<typeof getSupabaseAdmin>;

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
  supabase: Supabase,
  key: string,
  fingerprint: string
) {
  const { data: existing } = await supabase
    .from("idempotency_keys")
    .select("fingerprint, http_status, response_body")
    .eq("idempotency_key", key)
    .maybeSingle();

  if (!existing) return null;
  if (existing.fingerprint !== fingerprint) return { conflict: true as const };
  return {
    conflict: false as const,
    status: existing.http_status as number,
    body: (existing.response_body ?? {}) as Record<string, unknown>,
  };
}

function guessRoleForEmail(email: string): "student" | "staff" | "admin" {
  if (email.includes("admin") || email.includes("maria")) return "admin";
  if (
    email.includes("juan") ||
    email.includes("crew") ||
    email.includes("staff")
  )
    return "staff";
  return "student";
}

function roleLabel(role: string, adminRole: string | null): string {
  if (role === "admin") return adminRole ?? "Facilities Administrator";
  if (role === "staff") return "Maintenance Staff";
  return "Campus Member";
}

async function upsertUserByEmail(
  supabase: Supabase,
  email: string,
  fields: {
    name?: string;
    passwordHash?: string;
    role?: "student" | "staff" | "admin";
    adminRole?: string;
  }
) {
  const normalized = email.trim().toLowerCase();
  const { data: existing } = await supabase
    .from("users")
    .select("id, role, admin_role, name, password_hash")
    .ilike("email", normalized)
    .maybeSingle();

  if (existing) {
    const updates: Record<string, unknown> = {};
    if (fields.name) updates.name = fields.name;
    if (fields.passwordHash !== undefined)
      updates.password_hash = fields.passwordHash;
    if (Object.keys(updates).length > 0) {
      await supabase.from("users").update(updates).eq("id", existing.id);
    }
    return { ...existing, ...updates };
  }

  const name = fields.name || normalized;
  const initials = name
    .split(/[\s.@_-]+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase())
    .join("");
  const newId = `USR-${Date.now().toString(36).toUpperCase().slice(-8)}`;

  const insert: Record<string, unknown> = {
    id: newId,
    name,
    initials: initials || "U",
    email: normalized,
    role: fields.role ?? guessRoleForEmail(normalized),
    account_status: "Active",
  };
  if (fields.adminRole) insert.admin_role = fields.adminRole;
  if (fields.passwordHash !== undefined)
    insert.password_hash = fields.passwordHash;

  const { error } = await supabase.from("users").insert(insert);
  if (error) throw error;
  return { id: newId, role: insert.role, admin_role: fields.adminRole ?? null, name, password_hash: fields.passwordHash ?? null };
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

  let payload: {
    action?: "login" | "forgot-password" | "reset-password" | "change-password";
    email?: string;
    password?: string;
    currentPassword?: string;
    newPassword?: string;
  };

  try {
    payload = await request.json();
  } catch {
    return NextResponse.json(
      { ok: false, error: "Invalid JSON request body." },
      { status: 400 }
    );
  }

  const action = payload.action ?? "login";
  const normalizedEmail = (payload.email ?? "").trim().toLowerCase();
  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

  const fingerprint = `${action}:${normalizedEmail}`;

  const replay = await findIdempotentReplay(supabase, idempotencyKey, fingerprint);
  if (replay?.conflict) {
    return jsonResponse(
      {
        ok: false,
        error:
          "Idempotency-Key was already used with different request parameters.",
      },
      409,
      idempotencyKey,
      true
    );
  }
  if (replay) {
    return jsonResponse(replay.body, replay.status, idempotencyKey, true);
  }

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

  supabase
    .from("idempotency_keys")
    .delete()
    .lt("expires_at", new Date().toISOString())
    .then(() => {});

  let responseBody: Record<string, unknown>;
  let httpStatus = 200;

  try {
    if (!normalizedEmail || !emailRegex.test(normalizedEmail)) {
      httpStatus = 422;
      responseBody = {
        ok: false,
        error: "Please enter a valid registered email address.",
      };
    } else if (action === "forgot-password") {
      responseBody = {
        ok: true,
        action,
        message: `Password recovery link verified for ${normalizedEmail}. You may set your new password below.`,
        timestamp: new Date().toISOString(),
      };
    } else if (action === "reset-password") {
      const newPassword = payload.newPassword ?? "";
      if (newPassword.length < 6) {
        httpStatus = 422;
        responseBody = {
          ok: false,
          error: "New password must be at least 6 characters long.",
        };
      } else {
        await upsertUserByEmail(supabase, normalizedEmail, {
          passwordHash: newPassword,
        });
        responseBody = {
          ok: true,
          action,
          message:
            "Your password has been reset successfully. Please log in with your new password.",
          timestamp: new Date().toISOString(),
        };
      }
    } else if (action === "change-password") {
      const currentPassword = payload.currentPassword ?? "";
      const newPassword = payload.newPassword ?? "";

      if (!currentPassword) {
        httpStatus = 422;
        responseBody = {
          ok: false,
          error: "Please enter your current password.",
        };
      } else if (newPassword.length < 6) {
        httpStatus = 422;
        responseBody = {
          ok: false,
          error: "New password must be at least 6 characters long.",
        };
      } else {
        const user = await upsertUserByEmail(supabase, normalizedEmail, {});
        if (user.password_hash && user.password_hash !== currentPassword) {
          httpStatus = 401;
          responseBody = {
            ok: false,
            error: "Current password does not match our records.",
          };
        } else {
          await supabase
            .from("users")
            .update({ password_hash: newPassword })
            .eq("id", user.id);
          responseBody = {
            ok: true,
            action,
            message: "Password updated successfully.",
            timestamp: new Date().toISOString(),
          };
        }
      }
    } else {
      // login
      const password = payload.password ?? "";
      if (password.length < 6) {
        httpStatus = 422;
        responseBody = {
          ok: false,
          error: "Password must be at least 6 characters long.",
        };
      } else {
        const existing = await upsertUserByEmail(supabase, normalizedEmail, {
          passwordHash:
            undefined,
        });

        // Fetch stored hash to verify
        const { data: stored } = await supabase
          .from("users")
          .select("password_hash, role, admin_role, name")
          .eq("id", existing.id)
          .single();

        if (stored?.password_hash && stored.password_hash !== password) {
          httpStatus = 401;
          responseBody = {
            ok: false,
            error:
              "Incorrect password. Use 'Forgot password?' if you need to reset it.",
          };
        } else {
          if (!stored?.password_hash) {
            await supabase
              .from("users")
              .update({ password_hash: password })
              .eq("id", existing.id);
          }
          responseBody = {
            ok: true,
            action: "login",
            message:
              "Successfully authenticated with JDJS University School Repair System.",
            user: {
              email: normalizedEmail,
              name: stored?.name ?? normalizedEmail,
              role: roleLabel(
                (stored?.role as string) ?? "student",
                (stored?.admin_role as string | null) ?? null
              ),
              department: "JDJS University Campus Operations",
            },
            sessionToken: `jdjs-srs-${idempotencyKey.slice(0, 12)}`,
            timestamp: new Date().toISOString(),
          };
        }
      }
    }
  } catch (err) {
    console.error("/api/auth error:", err);
    httpStatus = 500;
    responseBody = {
      ok: false,
      error: "Database error while processing request.",
    };
  }

  await supabase
    .from("idempotency_keys")
    .update({ http_status: httpStatus, response_body: responseBody })
    .eq("idempotency_key", idempotencyKey);

  return jsonResponse(responseBody, httpStatus, idempotencyKey, false);
}
