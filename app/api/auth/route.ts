import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import crypto from "node:crypto";
import { getSupabaseAdmin } from "@/lib/supabase/admin";
import {
  isSmtpConfigured,
  sendSignupVerificationEmail,
  sendVerificationEmail,
  VerificationPurpose,
} from "@/lib/email/send-verification";
import {
  getJdjsBaseUrl,
  getMaintenanceAdmin,
  JDJS_ADMIN_COOKIE_NAME,
  signInMaintenanceAdmin,
} from "@/lib/jdjs/connected-site";

function hashOtpCode(code: string): string {
  return crypto.createHash("sha256").update(code).digest("hex");
}

function verifyOtpCode(input: string, storedHex: string): boolean {
  const inputBuf = Buffer.from(hashOtpCode(input), "hex");
  const storedBuf = Buffer.from(storedHex, "hex");
  if (inputBuf.length !== storedBuf.length) return false;
  return crypto.timingSafeEqual(inputBuf, storedBuf);
}

function hashPassword(plain: string): string {
  const salt = crypto.randomBytes(16).toString("hex");
  const derived = crypto.scryptSync(plain, salt, 64).toString("hex");
  return `scrypt$${salt}$${derived}`;
}

function verifyPassword(plain: string, stored: string): boolean {
  if (!stored.startsWith("scrypt$")) {
    return stored === plain;
  }
  const parts = stored.split("$");
  if (parts.length !== 3) return false;
  const [, salt, hashHex] = parts;
  const derived = crypto.scryptSync(plain, salt, 64);
  const storedBuf = Buffer.from(hashHex, "hex");
  if (derived.length !== storedBuf.length) return false;
  return crypto.timingSafeEqual(derived, storedBuf);
}

async function issueEmailOtp(
  supabase: Supabase,
  otpKey: string,
  email: string,
  displayName: string,
  purpose: VerificationPurpose
): Promise<{ ok: true } | { ok: false; status: number; error: string }> {
  if (!isSmtpConfigured()) {
    return {
      ok: false,
      status: 503,
      error: "Email verification service is not configured on the server.",
    };
  }

  const { data: existingOtp } = await supabase
    .from("idempotency_keys")
    .select("response_body")
    .eq("idempotency_key", otpKey)
    .maybeSingle();

  const lastSentAt =
    (existingOtp?.response_body as { sentAt?: number } | null)?.sentAt ?? 0;
  const elapsedMs = Date.now() - lastSentAt;

  if (elapsedMs < 45_000) {
    const waitSecs = Math.ceil((45_000 - elapsedMs) / 1000);
    return {
      ok: false,
      status: 429,
      error: `Please wait ${waitSecs}s before requesting another verification code.`,
    };
  }

  const code = crypto.randomInt(100000, 1000000).toString();
  const codeHash = hashOtpCode(code);
  const otpExpiresAt = new Date(Date.now() + 10 * 60 * 1000).toISOString();

  await supabase.from("idempotency_keys").upsert(
    {
      idempotency_key: otpKey,
      fingerprint: purpose,
      http_status: 200,
      response_body: {
        codeHash,
        attempts: 0,
        sentAt: Date.now(),
      },
      expires_at: otpExpiresAt,
    },
    { onConflict: "idempotency_key" }
  );

  try {
    await sendVerificationEmail(email, displayName, code, purpose);
    return { ok: true };
  } catch (mailErr) {
    console.error("SMTP send error:", mailErr);
    await supabase.from("idempotency_keys").delete().eq("idempotency_key", otpKey);
    return {
      ok: false,
      status: 502,
      error:
        "Unable to send verification email. Please check your email address or SMTP settings.",
    };
  }
}

async function verifyStoredEmailOtp(
  supabase: Supabase,
  otpKey: string,
  code: string
): Promise<{ ok: true } | { ok: false; status: number; error: string }> {
  const { data: otpRow } = await supabase
    .from("idempotency_keys")
    .select("response_body, expires_at")
    .eq("idempotency_key", otpKey)
    .maybeSingle();

  const otpBody = (otpRow?.response_body ?? {}) as {
    codeHash?: string;
    attempts?: number;
  };
  const isExpired =
    !otpRow?.expires_at || new Date(otpRow.expires_at).getTime() <= Date.now();

  if (!otpRow || !otpBody.codeHash || isExpired) {
    if (otpRow) {
      await supabase.from("idempotency_keys").delete().eq("idempotency_key", otpKey);
    }
    return {
      ok: false,
      status: 401,
      error:
        "Verification code has expired or was not found. Please request a new code.",
    };
  }

  if ((otpBody.attempts ?? 0) >= 5) {
    await supabase.from("idempotency_keys").delete().eq("idempotency_key", otpKey);
    return {
      ok: false,
      status: 429,
      error: "Too many invalid attempts. Please request a new verification code.",
    };
  }

  if (!verifyOtpCode(code, otpBody.codeHash)) {
    const nextAttempts = (otpBody.attempts ?? 0) + 1;
    if (nextAttempts >= 5) {
      await supabase.from("idempotency_keys").delete().eq("idempotency_key", otpKey);
    } else {
      await supabase
        .from("idempotency_keys")
        .update({ response_body: { ...otpBody, attempts: nextAttempts } })
        .eq("idempotency_key", otpKey);
    }
    return {
      ok: false,
      status: 401,
      error:
        nextAttempts >= 5
          ? "Too many invalid attempts. Please request a new verification code."
          : `Invalid verification code. ${5 - nextAttempts} attempt(s) remaining.`,
    };
  }

  await supabase.from("idempotency_keys").delete().eq("idempotency_key", otpKey);
  return { ok: true };
}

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
  if (typeof existing.http_status === "number" && existing.http_status >= 400) {
    await supabase.from("idempotency_keys").delete().eq("idempotency_key", key);
    return null;
  }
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
    dateOfBirth?: string;
    role?: "student" | "staff" | "admin";
    adminRole?: string;
  }
) {
  const normalized = email.trim().toLowerCase();
  const { data: existing, error: selectError } = await supabase
    .from("users")
    .select("id, role, admin_role, name, password_hash")
    .ilike("email", normalized)
    .maybeSingle();

  if (selectError) {
    throw selectError;
  }

  const hashedPassword =
    fields.passwordHash !== undefined
      ? hashPassword(fields.passwordHash)
      : undefined;

  if (existing) {
    const updates: Record<string, unknown> = {};
    if (fields.name) updates.name = fields.name;
    if (fields.role) updates.role = fields.role;
    if (hashedPassword !== undefined) updates.password_hash = hashedPassword;
    if (fields.dateOfBirth) updates.date_of_birth = fields.dateOfBirth;
    if (Object.keys(updates).length > 0) {
      const { error: updErr } = await supabase
        .from("users")
        .update(updates)
        .eq("id", existing.id);
      if (updErr && fields.dateOfBirth && updErr.message.includes("date_of_birth")) {
        delete updates.date_of_birth;
        if (Object.keys(updates).length > 0) {
          await supabase.from("users").update(updates).eq("id", existing.id);
        }
      }
    }
    return { ...existing, ...updates };
  }

  const effectiveRole = fields.role ?? guessRoleForEmail(normalized);
  const name =
    fields.name ||
    (effectiveRole === "staff" && normalized.includes("juan")
      ? "Juan Dela Cruz"
      : normalized);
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
    role: effectiveRole,
    account_status: "Active",
  };
  if (fields.adminRole) insert.admin_role = fields.adminRole;
  if (hashedPassword !== undefined) insert.password_hash = hashedPassword;
  if (fields.dateOfBirth) insert.date_of_birth = fields.dateOfBirth;

  const { error } = await supabase.from("users").insert(insert);
  if (error) {
    if (fields.dateOfBirth && error.message.includes("date_of_birth")) {
      delete insert.date_of_birth;
      const { error: retryError } = await supabase.from("users").insert(insert);
      if (retryError) throw retryError;
    } else {
      throw error;
    }
  }
  return {
    id: newId,
    role: insert.role,
    admin_role: fields.adminRole ?? null,
    name,
    password_hash: hashedPassword ?? null,
  };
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
    action?:
      | "login"
      | "signup"
      | "send-signup-code"
      | "forgot-password"
      | "reset-password"
      | "change-password";
    email?: string;
    password?: string;
    currentPassword?: string;
    newPassword?: string;
    fullName?: string;
    dateOfBirth?: string;
    verificationCode?: string;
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
  const useIdempotencyCache =
    action !== "login" &&
    action !== "send-signup-code" &&
    action !== "signup" &&
    action !== "forgot-password" &&
    action !== "reset-password";

  if (useIdempotencyCache) {
    const replay = await findIdempotentReplay(
      supabase,
      idempotencyKey,
      fingerprint
    );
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
  }

  supabase
    .from("idempotency_keys")
    .delete()
    .lt("expires_at", new Date().toISOString())
    .then(() => {});

  let responseBody: Record<string, unknown>;
  let httpStatus = 200;
  let pendingJdjsCookie: { token: string; maxAge: number } | null = null;

  try {
    if (!normalizedEmail || !emailRegex.test(normalizedEmail)) {
      httpStatus = 422;
      responseBody = {
        ok: false,
        error: "Please enter a valid registered email address.",
      };
    } else if (action === "send-signup-code") {
      const fullName = (payload.fullName ?? "").trim();
      const dateOfBirth = (payload.dateOfBirth ?? "").trim();
      const password = payload.password ?? "";

      if (!fullName || !dateOfBirth) {
        httpStatus = 422;
        responseBody = {
          ok: false,
          error: "Please enter your full name and date of birth.",
        };
      } else if (password.length < 6) {
        httpStatus = 422;
        responseBody = {
          ok: false,
          error: "Password must be at least 6 characters long.",
        };
      } else if (!isSmtpConfigured()) {
        httpStatus = 503;
        responseBody = {
          ok: false,
          error: "Email verification service is not configured on the server.",
        };
      } else {
        const { data: existingUser } = await supabase
          .from("users")
          .select("id")
          .ilike("email", normalizedEmail)
          .maybeSingle();

        if (existingUser) {
          httpStatus = 409;
          responseBody = {
            ok: false,
            error:
              "An account with this email already exists. Please log in instead.",
          };
        } else {
          const otpKey = `signup-otp:${normalizedEmail}`;
          const { data: existingOtp } = await supabase
            .from("idempotency_keys")
            .select("response_body, expires_at")
            .eq("idempotency_key", otpKey)
            .maybeSingle();

          const lastSentAt =
            (existingOtp?.response_body as { sentAt?: number } | null)
              ?.sentAt ?? 0;
          const elapsedMs = Date.now() - lastSentAt;

          if (elapsedMs < 45_000) {
            const waitSecs = Math.ceil((45_000 - elapsedMs) / 1000);
            httpStatus = 429;
            responseBody = {
              ok: false,
              error: `Please wait ${waitSecs}s before requesting another verification code.`,
            };
          } else {
            const code = crypto.randomInt(100000, 1000000).toString();
            const codeHash = hashOtpCode(code);
            const otpExpiresAt = new Date(
              Date.now() + 10 * 60 * 1000
            ).toISOString();

            await supabase.from("idempotency_keys").upsert(
              {
                idempotency_key: otpKey,
                fingerprint: "signup-otp",
                http_status: 200,
                response_body: {
                  codeHash,
                  attempts: 0,
                  sentAt: Date.now(),
                },
                expires_at: otpExpiresAt,
              },
              { onConflict: "idempotency_key" }
            );

            try {
              await sendSignupVerificationEmail(
                normalizedEmail,
                fullName,
                code
              );
              responseBody = {
                ok: true,
                action,
                message: `Verification code sent to ${normalizedEmail}.`,
              };
            } catch (mailErr) {
              console.error("SMTP send error:", mailErr);
              await supabase
                .from("idempotency_keys")
                .delete()
                .eq("idempotency_key", otpKey);
              httpStatus = 502;
              responseBody = {
                ok: false,
                error:
                  "Unable to send verification email. Please check your email address or SMTP settings.",
              };
            }
          }
        }
      }
    } else if (action === "signup") {
      const fullName = (payload.fullName ?? "").trim();
      const dateOfBirth = (payload.dateOfBirth ?? "").trim();
      const password = payload.password ?? "";
      const verificationCode = (payload.verificationCode ?? "").trim();

      if (!fullName || !dateOfBirth) {
        httpStatus = 422;
        responseBody = {
          ok: false,
          error: "Please enter your full name and date of birth.",
        };
      } else if (password.length < 6) {
        httpStatus = 422;
        responseBody = {
          ok: false,
          error: "Password must be at least 6 characters long.",
        };
      } else if (!/^\d{6}$/.test(verificationCode)) {
        httpStatus = 422;
        responseBody = {
          ok: false,
          error: "Please enter the 6-digit verification code sent to your email.",
        };
      } else {
        const otpKey = `signup-otp:${normalizedEmail}`;
        const { data: otpRow } = await supabase
          .from("idempotency_keys")
          .select("response_body, expires_at")
          .eq("idempotency_key", otpKey)
          .maybeSingle();

        const otpBody = (otpRow?.response_body ?? {}) as {
          codeHash?: string;
          attempts?: number;
        };
        const isExpired =
          !otpRow?.expires_at ||
          new Date(otpRow.expires_at).getTime() <= Date.now();

        if (!otpRow || !otpBody.codeHash || isExpired) {
          if (otpRow) {
            await supabase
              .from("idempotency_keys")
              .delete()
              .eq("idempotency_key", otpKey);
          }
          httpStatus = 401;
          responseBody = {
            ok: false,
            error:
              "Verification code has expired or was not found. Please request a new code.",
          };
        } else if ((otpBody.attempts ?? 0) >= 5) {
          await supabase
            .from("idempotency_keys")
            .delete()
            .eq("idempotency_key", otpKey);
          httpStatus = 429;
          responseBody = {
            ok: false,
            error:
              "Too many invalid attempts. Please request a new verification code.",
          };
        } else if (!verifyOtpCode(verificationCode, otpBody.codeHash)) {
          const nextAttempts = (otpBody.attempts ?? 0) + 1;
          if (nextAttempts >= 5) {
            await supabase
              .from("idempotency_keys")
              .delete()
              .eq("idempotency_key", otpKey);
          } else {
            await supabase
              .from("idempotency_keys")
              .update({
                response_body: { ...otpBody, attempts: nextAttempts },
              })
              .eq("idempotency_key", otpKey);
          }
          httpStatus = 401;
          responseBody = {
            ok: false,
            error:
              nextAttempts >= 5
                ? "Too many invalid attempts. Please request a new verification code."
                : `Invalid verification code. ${5 - nextAttempts} attempt(s) remaining.`,
          };
        } else {
          const { data: existingUser } = await supabase
            .from("users")
            .select("id")
            .ilike("email", normalizedEmail)
            .maybeSingle();

          if (existingUser) {
            httpStatus = 409;
            responseBody = {
              ok: false,
              error:
                "An account with this email already exists. Please log in instead.",
            };
          } else {
            await supabase
              .from("idempotency_keys")
              .delete()
              .eq("idempotency_key", otpKey);

            const created = await upsertUserByEmail(supabase, normalizedEmail, {
              name: fullName,
              passwordHash: password,
              dateOfBirth,
              role: "student",
            });
            responseBody = {
              ok: true,
              action,
              message:
                "Account created successfully! Welcome to JDJS University School Repair System.",
              user: {
                email: normalizedEmail,
                name: created.name,
                dateOfBirth,
                role: "JDJS UNIVERSITY USER",
              },
              sessionToken: `jdjs-srs-${idempotencyKey.slice(0, 12)}`,
              timestamp: new Date().toISOString(),
            };
          }
        }
      }
    } else if (action === "forgot-password") {
      const { data: existingUser } = await supabase
        .from("users")
        .select("id, name")
        .ilike("email", normalizedEmail)
        .maybeSingle();

      if (!existingUser) {
        httpStatus = 404;
        responseBody = {
          ok: false,
          error: "No account found with that email address.",
        };
      } else {
        const issued = await issueEmailOtp(
          supabase,
          `reset-otp:${normalizedEmail}`,
          normalizedEmail,
          existingUser.name ?? "Campus Member",
          "reset-password"
        );
        if (!issued.ok) {
          httpStatus = issued.status;
          responseBody = { ok: false, error: issued.error };
        } else {
          responseBody = {
            ok: true,
            action,
            message: `We sent a 6-digit verification code to ${normalizedEmail}. Enter it below with your new password.`,
            timestamp: new Date().toISOString(),
          };
        }
      }
    } else if (action === "reset-password") {
      const newPassword = payload.newPassword ?? "";
      const verificationCode = (payload.verificationCode ?? "").trim();

      if (!/^\d{6}$/.test(verificationCode)) {
        httpStatus = 422;
        responseBody = {
          ok: false,
          error: "Please enter the 6-digit verification code sent to your email.",
        };
      } else if (newPassword.length < 6) {
        httpStatus = 422;
        responseBody = {
          ok: false,
          error: "New password must be at least 6 characters long.",
        };
      } else {
        const verified = await verifyStoredEmailOtp(
          supabase,
          `reset-otp:${normalizedEmail}`,
          verificationCode
        );
        if (!verified.ok) {
          httpStatus = verified.status;
          responseBody = { ok: false, error: verified.error };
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
        if (
          user.password_hash &&
          !verifyPassword(currentPassword, user.password_hash)
        ) {
          httpStatus = 401;
          responseBody = {
            ok: false,
            error: "Current password does not match our records.",
          };
        } else {
          await supabase
            .from("users")
            .update({ password_hash: hashPassword(newPassword) })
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
      } else if (getJdjsBaseUrl()) {
        const jdjsResult = await signInMaintenanceAdmin(
          normalizedEmail,
          password
        );

        if (jdjsResult.ok) {
          try {
            await upsertUserByEmail(supabase, normalizedEmail, {
              name: jdjsResult.admin.displayName,
              role: "admin",
            });
          } catch (syncErr) {
            console.warn(
              "[JDJS Auth] Local Supabase user sync failed; continuing with JDJS session:",
              syncErr
            );
          }
          pendingJdjsCookie = {
            token: jdjsResult.accessToken,
            maxAge: jdjsResult.expiresIn,
          };
          responseBody = {
            ok: true,
            action: "login",
            message:
              "Successfully authenticated with JDJS Maintenance Admin API.",
            user: {
              id: jdjsResult.admin.id,
              email: normalizedEmail,
              name: jdjsResult.admin.displayName,
              role: "Facilities Administrator",
              portalRole: "admin",
              site: jdjsResult.admin.site,
              department: "JDJS University Campus Operations",
            },
            sessionToken: `jdjs-srs-${idempotencyKey.slice(0, 12)}`,
            timestamp: new Date().toISOString(),
          };
        } else {
          // Allow local Supabase auth for Student/Staff, or for Admin when JDJS maintenance site is not yet registered (UNKNOWN_SITE / AUTH_UNAVAILABLE)
          const { data: localUser, error: localUserError } = await supabase
            .from("users")
            .select("id, password_hash, role, admin_role, name")
            .ilike("email", normalizedEmail)
            .maybeSingle();

          if (localUserError) {
            throw localUserError;
          }

          const canFallbackLocal =
            jdjsResult.code === "UNKNOWN_SITE" ||
            jdjsResult.code === "AUTH_UNAVAILABLE" ||
            (localUser &&
              (localUser.role === "student" || localUser.role === "staff")) ||
            (!localUser && guessRoleForEmail(normalizedEmail) !== "admin");

          if (canFallbackLocal) {
            const targetUser =
              localUser ??
              (await upsertUserByEmail(supabase, normalizedEmail, {
                passwordHash: undefined,
              }));

            if (
              targetUser.password_hash &&
              !verifyPassword(password, targetUser.password_hash)
            ) {
              httpStatus = 401;
              responseBody = {
                ok: false,
                error:
                  "Incorrect password. Use 'Forgot password?' if you need to reset it.",
              };
            } else {
              if (
                !targetUser.password_hash ||
                !targetUser.password_hash.startsWith("scrypt$")
              ) {
                await supabase
                  .from("users")
                  .update({ password_hash: hashPassword(password) })
                  .eq("id", targetUser.id);
              }
              const effectiveRole = (targetUser.role as string) ?? "student";
              responseBody = {
                ok: true,
                action: "login",
                message:
                  "Successfully authenticated with JDJS University School Repair System.",
                user: {
                  email: normalizedEmail,
                  name: targetUser.name ?? normalizedEmail,
                  role: roleLabel(
                    effectiveRole,
                    (targetUser.admin_role as string | null) ?? null
                  ),
                  portalRole:
                    effectiveRole === "admin"
                      ? "admin"
                      : effectiveRole === "staff"
                      ? "crew"
                      : "student",
                  department: "JDJS University Campus Operations",
                },
                sessionToken: `jdjs-srs-${idempotencyKey.slice(0, 12)}`,
                timestamp: new Date().toISOString(),
              };
            }
          } else {
            httpStatus = jdjsResult.status;
            responseBody = {
              ok: false,
              code: jdjsResult.code,
              error: jdjsResult.error,
            };
          }
        }
      } else {
        const existing = await upsertUserByEmail(supabase, normalizedEmail, {
          passwordHash: undefined,
        });

        // Fetch stored hash to verify
        const { data: stored } = await supabase
          .from("users")
          .select("password_hash, role, admin_role, name")
          .eq("id", existing.id)
          .single();

        if (
          stored?.password_hash &&
          !verifyPassword(password, stored.password_hash)
        ) {
          httpStatus = 401;
          responseBody = {
            ok: false,
            error:
              "Incorrect password. Use 'Forgot password?' if you need to reset it.",
          };
        } else {
          if (
            !stored?.password_hash ||
            !stored.password_hash.startsWith("scrypt$")
          ) {
            await supabase
              .from("users")
              .update({ password_hash: hashPassword(password) })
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
              portalRole:
                stored?.role === "admin"
                  ? "admin"
                  : stored?.role === "staff"
                  ? "crew"
                  : "student",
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

  if (useIdempotencyCache) {
    await supabase
      .from("idempotency_keys")
      .update({ http_status: httpStatus, response_body: responseBody })
      .eq("idempotency_key", idempotencyKey);
  }

  const res = jsonResponse(responseBody, httpStatus, idempotencyKey, false);
  if (pendingJdjsCookie) {
    res.cookies.set(JDJS_ADMIN_COOKIE_NAME, pendingJdjsCookie.token, {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: pendingJdjsCookie.maxAge,
    });
  }
  return res;
}

export async function GET() {
  if (!getJdjsBaseUrl()) {
    return NextResponse.json(
      { ok: true, mode: "local" },
      { status: 200, headers: { "Cache-Control": "private, no-store" } }
    );
  }

  const cookieStore = await cookies();
  const token = cookieStore.get(JDJS_ADMIN_COOKIE_NAME)?.value;
  if (!token) {
    return NextResponse.json(
      {
        ok: false,
        code: "TOKEN_REQUIRED",
        error: "Maintenance administrator session token is required.",
      },
      { status: 401, headers: { "Cache-Control": "private, no-store" } }
    );
  }

  const admin = await getMaintenanceAdmin(token);
  if (!admin) {
    const res = NextResponse.json(
      {
        ok: false,
        code: "INVALID_TOKEN",
        error: "Session expired or Maintenance admin access was revoked.",
      },
      { status: 401, headers: { "Cache-Control": "private, no-store" } }
    );
    res.cookies.delete(JDJS_ADMIN_COOKIE_NAME);
    return res;
  }

  return NextResponse.json(
    { ok: true, mode: "jdjs", admin },
    { status: 200, headers: { "Cache-Control": "private, no-store" } }
  );
}

export async function DELETE() {
  const res = NextResponse.json(
    { ok: true },
    { status: 200, headers: { "Cache-Control": "private, no-store" } }
  );
  res.cookies.delete(JDJS_ADMIN_COOKIE_NAME);
  return res;
}
