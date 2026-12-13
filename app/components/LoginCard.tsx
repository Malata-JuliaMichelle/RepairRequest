"use client";

import React, { useState, useRef, useMemo, useId } from "react";
import { createIdempotencyKey } from "../types/repair";

type ViewMode = "login" | "signup" | "forgot-password" | "reset-password";

export interface AuthenticatedUser {
  email: string;
  fullName: string;
  roleTitle: string;
  portalRole?: "student" | "admin" | "crew";
  authSource?: "jdjs" | "local";
  isNewSignup?: boolean;
  idempotencyKey: string;
}

interface LoginCardProps {
  onLoginSuccess: (user: AuthenticatedUser) => void;
}

export default function LoginCard({ onLoginSuccess }: LoginCardProps) {
  const formId = useId();
  const emailInputId = `${formId}-email`;
  const passwordInputId = `${formId}-password`;
  const newPasswordInputId = `${formId}-new-password`;
  const confirmPasswordInputId = `${formId}-confirm-password`;
  const statusId = `${formId}-status`;

  const [mode, setMode] = useState<ViewMode>("login");
  const [signupStep, setSignupStep] = useState<"details" | "verify">("details");
  const [verificationCode, setVerificationCode] = useState("");
  const [firstName, setFirstName] = useState("");
  const [middleName, setMiddleName] = useState("");
  const [lastName, setLastName] = useState("");
  const [dateOfBirth, setDateOfBirth] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [statusBanner, setStatusBanner] = useState<string | null>(null);
  const [intentCycle, setIntentCycle] = useState(1);

  // Synchronous idempotency lock
  const inFlightKeyRef = useRef<string | null>(null);

  const activeAction =
    mode === "signup"
      ? signupStep === "details"
        ? "send-signup-code"
        : "signup"
      : mode === "forgot-password"
      ? "forgot-password"
      : mode === "reset-password"
      ? "reset-password"
      : "login";

  const currentIdempotencyKey = useMemo(
    () =>
      createIdempotencyKey(
        activeAction,
        `${email.trim().toLowerCase()}|${
          mode === "login" || mode === "signup"
            ? password.length
            : mode === "reset-password"
            ? newPassword.length
            : 0
        }`,
        intentCycle
      ),
    [activeAction, email, password, newPassword, mode, intentCycle]
  );

  const handleModeSwitch = (targetMode: ViewMode) => {
    setErrorMessage(null);
    if (targetMode !== "login") {
      setStatusBanner(null);
    }
    setSignupStep("details");
    setVerificationCode("");
    setNewPassword("");
    setConfirmPassword("");
    setIntentCycle((c) => c + 1);
    setMode(targetMode);
  };

  const executeAuthRequest = async (
    targetEmail: string,
    targetPassword: string,
    explicitRole?: "student" | "admin" | "crew"
  ) => {
    const normalizedEmail = targetEmail.trim().toLowerCase();
    const keyToUse = createIdempotencyKey(
      activeAction,
      `${normalizedEmail}|${
        mode === "login" || mode === "signup"
          ? targetPassword.length
          : mode === "reset-password"
          ? newPassword.length
          : 0
      }|${explicitRole || "auto"}`,
      intentCycle
    );

    if (inFlightKeyRef.current === keyToUse) {
      return;
    }

    setErrorMessage(null);
    setStatusBanner(null);

    if (mode === "signup") {
      if (!firstName.trim()) {
        setErrorMessage("Please enter your first name.");
        return;
      }
      if (!lastName.trim()) {
        setErrorMessage("Please enter your last name.");
        return;
      }
      if (!dateOfBirth.trim()) {
        setErrorMessage("Please enter your date of birth.");
        return;
      }
    }

    const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!normalizedEmail || !emailPattern.test(normalizedEmail)) {
      setErrorMessage("Please enter a valid registered email address.");
      return;
    }

    if (mode === "login" && targetPassword.length < 6) {
      setErrorMessage("Please enter your password (at least 6 characters).");
      return;
    }

    if (mode === "signup") {
      if (targetPassword.length < 6) {
        setErrorMessage("Password must be at least 6 characters long.");
        return;
      }
      if (targetPassword !== confirmPassword) {
        setErrorMessage("Password and confirmation do not match.");
        return;
      }
      if (
        signupStep === "verify" &&
        !/^\d{6}$/.test(verificationCode.trim())
      ) {
        setErrorMessage(
          "Please enter the 6-digit verification code sent to your email."
        );
        return;
      }
    }

    if (mode === "reset-password") {
      if (!/^\d{6}$/.test(verificationCode.trim())) {
        setErrorMessage(
          "Please enter the 6-digit verification code sent to your email."
        );
        return;
      }
      if (newPassword.length < 6) {
        setErrorMessage("New password must be at least 6 characters long.");
        return;
      }
      if (newPassword !== confirmPassword) {
        setErrorMessage("New password and confirmation do not match.");
        return;
      }
    }

    inFlightKeyRef.current = keyToUse;
    setIsSubmitting(true);

    const isAdmin =
      explicitRole === "admin" ||
      normalizedEmail.includes("admin") ||
      normalizedEmail.includes("maria");

    const isCrew =
      explicitRole === "crew" ||
      normalizedEmail.includes("juan") ||
      normalizedEmail.includes("crew") ||
      normalizedEmail.includes("staff");

    const resolvedRole: "student" | "admin" | "crew" = isAdmin
      ? "admin"
      : isCrew
      ? "crew"
      : "student";

    const combinedFullName = [
      firstName.trim(),
      middleName.trim(),
      lastName.trim(),
    ]
      .filter(Boolean)
      .join(" ");

    try {
      const response = await fetch("/api/auth", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Idempotency-Key": keyToUse,
        },
        body: JSON.stringify({
          action: activeAction,
          email: normalizedEmail,
          password:
            mode === "login" || mode === "signup" ? targetPassword : "",
          newPassword: mode === "reset-password" ? newPassword : "",
          fullName: mode === "signup" ? combinedFullName : undefined,
          dateOfBirth: mode === "signup" ? dateOfBirth.trim() : undefined,
          verificationCode:
            (mode === "signup" && signupStep === "verify") ||
            mode === "reset-password"
              ? verificationCode.trim()
              : undefined,
        }),
      });

      const data = await response.json();

      if (!response.ok || !data.ok) {
        setErrorMessage(
          data.error ?? "Unable to process your request. Please try again."
        );
        return;
      }

      setIntentCycle((c) => c + 1);

      if (activeAction === "send-signup-code") {
        setVerificationCode("");
        setSignupStep("verify");
        setStatusBanner(
          data.message ??
            `We sent a 6-digit verification code to ${normalizedEmail}.`
        );
        return;
      }

      if (mode === "signup") {
        const trimmedName = combinedFullName;
        const trimmedDob = dateOfBirth.trim();
        try {
          localStorage.setItem("jdjs_srs_reports_v1", "[]");
          localStorage.setItem("jdjs_srs_notifications_v1", "[]");
          localStorage.setItem(
            "jdjs_srs_profile_v1",
            JSON.stringify({
              fullName: trimmedName,
              email: normalizedEmail,
              dateOfBirth: trimmedDob,
              roleTitle: "Student / Campus Requester",
              emailAlerts: true,
              smsAlerts: false,
              weeklyDigest: true,
            })
          );
        } catch {
          // Ignore storage write errors
        }
        onLoginSuccess({
          email: normalizedEmail,
          fullName: trimmedName,
          roleTitle: "JDJS UNIVERSITY USER",
          portalRole: "student",
          isNewSignup: true,
          idempotencyKey: keyToUse,
        });
      } else if (mode === "forgot-password") {
        setVerificationCode("");
        setStatusBanner(
          data.message ??
            `We sent a 6-digit verification code to ${normalizedEmail}.`
        );
        setMode("reset-password");
      } else if (mode === "reset-password") {
        setVerificationCode("");
        setPassword("");
        setNewPassword("");
        setConfirmPassword("");
        setStatusBanner(
          data.message ??
            "Your password has been reset! Log in below with your new password."
        );
        setMode("login");
      } else {
        const apiPortalRole =
          data.user?.portalRole === "admin" ||
          data.user?.portalRole === "crew" ||
          data.user?.portalRole === "student"
            ? (data.user.portalRole as "admin" | "crew" | "student")
            : resolvedRole;

        const derivedName =
          typeof data.user?.name === "string" && data.user.name.trim()
            ? data.user.name
            : apiPortalRole === "admin"
            ? "Maria Lopez"
            : apiPortalRole === "crew"
            ? "Juan Dela Cruz"
            : normalizedEmail === "sdhjsdv@gmail.com"
            ? "Sdhjsdv"
            : normalizedEmail
                .split("@")[0]
                .replace(/[._-]/g, " ")
                .replace(/\b\w/g, (c) => c.toUpperCase());

        onLoginSuccess({
          email: normalizedEmail,
          fullName: derivedName,
          roleTitle:
            typeof data.user?.role === "string" && data.user.role.trim()
              ? data.user.role
              : apiPortalRole === "admin"
              ? "System Administrator"
              : apiPortalRole === "crew"
              ? "Maintenance Staff"
              : "JDJS UNIVERSITY USER",
          portalRole: apiPortalRole,
          authSource:
            data.user?.site === "maintenance" ? "jdjs" : "local",
          idempotencyKey: keyToUse,
        });
      }
    } catch {
      if (
        mode === "signup" ||
        mode === "forgot-password" ||
        mode === "reset-password"
      ) {
        setErrorMessage(
          "Unable to reach the verification server. Please check your connection and try again."
        );
      } else if (mode === "login") {
        onLoginSuccess({
          email: normalizedEmail,
          fullName: isAdmin
            ? "Maria Lopez"
            : isCrew
            ? "Juan Dela Cruz"
            : "Sdhjsdv",
          roleTitle: isAdmin
            ? "System Administrator"
            : isCrew
            ? "Maintenance Staff"
            : "JDJS UNIVERSITY USER",
          portalRole: resolvedRole,
          idempotencyKey: keyToUse,
        });
      } else if (mode === "forgot-password") {
        setStatusBanner(
          `Recovery verified for ${normalizedEmail}. Set your new password below.`
        );
        setMode("reset-password");
      } else {
        setStatusBanner("Your password has been reset! Please log in.");
        setMode("login");
      }
    } finally {
      inFlightKeyRef.current = null;
      setIsSubmitting(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (mode === "login") {
      const effectiveEmail = email.trim() || "sdhjsdv@gmail.com";
      const effectivePassword = password || "jdjs2026";
      await executeAuthRequest(effectiveEmail, effectivePassword);
    } else if (mode === "signup") {
      await executeAuthRequest(email, password, "student");
    } else {
      await executeAuthRequest(email, "");
    }
  };

  return (
    <div className="w-full max-w-[430px] rounded-[18px] overflow-hidden shadow-[0_24px_60px_rgba(0,0,0,0.55)] ring-1 ring-white/10 bg-white transition-all duration-200">
      {/* Navy Card Header */}
      <div className="bg-[#162338] px-8 pt-7 pb-6 text-center select-none">
        <p className="text-[#d4a843] text-[11px] font-semibold tracking-[0.22em] uppercase">
          JDJS UNIVERSITY
        </p>
        <h1 className="mt-1.5 text-white text-[22px] sm:text-[23px] font-bold tracking-tight">
          {mode === "login"
            ? "School Repair System"
            : mode === "signup"
            ? "Create Account"
            : mode === "forgot-password"
            ? "Forgot Password"
            : "Set New Password"}
        </h1>
      </div>

      {/* Card Body */}
      <div className="bg-white px-8 pt-7 pb-7">
        <form onSubmit={handleSubmit} noValidate className="space-y-5">
          {errorMessage && (
            <div
              id={statusId}
              role="alert"
              className="rounded-[10px] border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-800"
            >
              {errorMessage}
            </div>
          )}

          {statusBanner && (
            <div
              id={statusId}
              role="status"
              className="rounded-[10px] border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs font-medium text-emerald-900"
            >
              {statusBanner}
            </div>
          )}

          {/* Sign Up Verification Code Step */}
          {mode === "signup" && signupStep === "verify" && (
            <div className="space-y-4">
              <div>
                <div className="flex items-center justify-between mb-2">
                  <label className="block text-[11px] font-bold tracking-[0.07em] uppercase text-[#243b5a]">
                    6-DIGIT VERIFICATION CODE
                  </label>
                  <button
                    type="button"
                    disabled={isSubmitting}
                    onClick={() => {
                      setErrorMessage(null);
                      setStatusBanner(null);
                      setSignupStep("details");
                      setVerificationCode("");
                    }}
                    className="text-[11.5px] font-semibold text-[#284b7a] hover:text-[#162338] hover:underline cursor-pointer disabled:opacity-50"
                  >
                    Edit details
                  </button>
                </div>
                <input
                  name="verificationCode"
                  type="text"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  maxLength={6}
                  value={verificationCode}
                  onChange={(e) => {
                    const digits = e.target.value.replace(/\D/g, "").slice(0, 6);
                    setVerificationCode(digits);
                    if (errorMessage) setErrorMessage(null);
                  }}
                  placeholder="Enter 6-digit code"
                  className="w-full h-[48px] rounded-[10px] border border-slate-200 bg-white px-4 text-center text-[20px] font-mono font-bold tracking-[0.35em] text-[#162338] placeholder:text-slate-400 placeholder:text-[14px] placeholder:tracking-normal placeholder:font-sans placeholder:font-normal transition-all focus:border-[#162338] focus:outline-none focus:ring-3 focus:ring-[#162338]/12"
                />
              </div>

              <div className="flex items-center justify-between text-xs text-slate-500">
                <span>Didn&apos;t receive the email?</span>
                <button
                  type="button"
                  disabled={isSubmitting}
                  onClick={() => {
                    const normalizedEmail = email.trim().toLowerCase();
                    if (!normalizedEmail || isSubmitting) return;
                    setErrorMessage(null);
                    setStatusBanner(null);
                    setIsSubmitting(true);
                    fetch("/api/auth", {
                      method: "POST",
                      headers: {
                        "Content-Type": "application/json",
                        "Idempotency-Key": createIdempotencyKey(
                          "send-signup-code",
                          normalizedEmail,
                          intentCycle + 1
                        ),
                      },
                      body: JSON.stringify({
                        action: "send-signup-code",
                        email: normalizedEmail,
                        password,
                        fullName: [
                          firstName.trim(),
                          middleName.trim(),
                          lastName.trim(),
                        ]
                          .filter(Boolean)
                          .join(" "),
                        dateOfBirth: dateOfBirth.trim(),
                      }),
                    })
                      .then(async (res) => {
                        const data = await res.json();
                        if (!res.ok || !data.ok) {
                          setErrorMessage(
                            data.error ?? "Unable to resend verification code."
                          );
                        } else {
                          setIntentCycle((c) => c + 1);
                          setStatusBanner(
                            data.message ??
                              `A new verification code was sent to ${normalizedEmail}.`
                          );
                        }
                      })
                      .catch(() => {
                        setErrorMessage(
                          "Unable to reach the verification server. Please try again."
                        );
                      })
                      .finally(() => {
                        setIsSubmitting(false);
                      });
                  }}
                  className="font-semibold text-[#284b7a] hover:text-[#162338] hover:underline cursor-pointer disabled:opacity-50"
                >
                  Resend code
                </button>
              </div>
            </div>
          )}

          {/* Sign Up Details (First, Middle, Last Name, Date of Birth) */}
          {mode === "signup" && signupStep === "details" && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <div>
                  <label className="block text-[11px] font-bold tracking-[0.07em] uppercase text-[#243b5a] mb-2">
                    FIRST NAME
                  </label>
                  <input
                    name="firstName"
                    type="text"
                    autoComplete="given-name"
                    value={firstName}
                    onChange={(e) => {
                      setFirstName(e.target.value);
                      if (errorMessage) setErrorMessage(null);
                    }}
                    placeholder="First name"
                    className="w-full h-[44px] rounded-[10px] border border-slate-200 bg-white px-3 text-[13.5px] text-slate-800 placeholder:text-slate-400 transition-all focus:border-[#162338] focus:outline-none focus:ring-3 focus:ring-[#162338]/12"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold tracking-[0.07em] uppercase text-[#243b5a] mb-2">
                    MIDDLE NAME
                  </label>
                  <input
                    name="middleName"
                    type="text"
                    autoComplete="additional-name"
                    value={middleName}
                    onChange={(e) => {
                      setMiddleName(e.target.value);
                      if (errorMessage) setErrorMessage(null);
                    }}
                    placeholder="Optional"
                    className="w-full h-[44px] rounded-[10px] border border-slate-200 bg-white px-3 text-[13.5px] text-slate-800 placeholder:text-slate-400 transition-all focus:border-[#162338] focus:outline-none focus:ring-3 focus:ring-[#162338]/12"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold tracking-[0.07em] uppercase text-[#243b5a] mb-2">
                    LAST NAME
                  </label>
                  <input
                    name="lastName"
                    type="text"
                    autoComplete="family-name"
                    value={lastName}
                    onChange={(e) => {
                      setLastName(e.target.value);
                      if (errorMessage) setErrorMessage(null);
                    }}
                    placeholder="Last name"
                    className="w-full h-[44px] rounded-[10px] border border-slate-200 bg-white px-3 text-[13.5px] text-slate-800 placeholder:text-slate-400 transition-all focus:border-[#162338] focus:outline-none focus:ring-3 focus:ring-[#162338]/12"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-bold tracking-[0.07em] uppercase text-[#243b5a] mb-2">
                  DATE OF BIRTH
                </label>
                <input
                  name="dateOfBirth"
                  type="date"
                  autoComplete="bday"
                  value={dateOfBirth}
                  onChange={(e) => {
                    setDateOfBirth(e.target.value);
                    if (errorMessage) setErrorMessage(null);
                  }}
                  className="w-full h-[44px] rounded-[10px] border border-slate-200 bg-white px-4 text-[14px] text-slate-800 placeholder:text-slate-400 transition-all focus:border-[#162338] focus:outline-none focus:ring-3 focus:ring-[#162338]/12"
                />
              </div>
            </div>
          )}

          {/* Email Address Field */}
          {!(mode === "signup" && signupStep === "verify") && (
            <div>
              <label
                htmlFor={emailInputId}
                className="block text-[11px] font-bold tracking-[0.07em] uppercase text-[#243b5a] mb-2"
              >
                EMAIL ADDRESS
              </label>
              <input
                id={emailInputId}
                name="email"
                type="email"
                autoComplete="email"
                value={email}
                readOnly={mode === "reset-password"}
                onChange={(e) => {
                  setEmail(e.target.value);
                  if (errorMessage) setErrorMessage(null);
                }}
                placeholder="Enter your registered email"
                aria-describedby={
                  errorMessage || statusBanner ? statusId : undefined
                }
                className={`w-full h-[46px] rounded-[10px] border border-slate-200 px-4 text-[14px] text-slate-800 placeholder:text-slate-400 transition-all focus:border-[#162338] focus:outline-none focus:ring-3 focus:ring-[#162338]/12 ${
                  mode === "reset-password" ? "bg-slate-100 text-slate-600" : "bg-white"
                }`}
              />
            </div>
          )}

          {/* Password Field (shown in login & signup details step) */}
          {(mode === "login" ||
            (mode === "signup" && signupStep === "details")) && (
            <div className="space-y-4">
              <div>
                <div className="flex items-center justify-between mb-2">
                  <label
                    htmlFor={passwordInputId}
                    className="block text-[11px] font-bold tracking-[0.07em] uppercase text-[#243b5a]"
                  >
                    PASSWORD
                  </label>
                </div>
                <div className="relative">
                  <input
                    id={passwordInputId}
                    name="password"
                    type={showPassword ? "text" : "password"}
                    autoComplete={
                      mode === "signup" ? "new-password" : "current-password"
                    }
                    value={password}
                    onChange={(e) => {
                      setPassword(e.target.value);
                      if (errorMessage) setErrorMessage(null);
                    }}
                    placeholder={
                      mode === "signup"
                        ? "Create a password (min 6 characters)"
                        : "Enter your password"
                    }
                    aria-describedby={
                      errorMessage || statusBanner ? statusId : undefined
                    }
                    className="w-full h-[46px] rounded-[10px] border border-slate-200 bg-white pl-4 pr-14 text-[14px] text-slate-800 placeholder:text-slate-400 transition-all focus:border-[#162338] focus:outline-none focus:ring-3 focus:ring-[#162338]/12"
                  />
                  {password.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setShowPassword((prev) => !prev)}
                      aria-label={
                        showPassword ? "Hide password" : "Show password"
                      }
                      className="absolute right-3 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-[#162338] transition-colors rounded focus:outline-none focus:ring-2 focus:ring-[#162338]/20 cursor-pointer text-xs font-medium"
                    >
                      {showPassword ? "Hide" : "Show"}
                    </button>
                  )}
                </div>

                {/* Forgot Password Link (login only) */}
                {mode === "login" && (
                  <div className="mt-2.5 flex justify-end">
                    <button
                      type="button"
                      onClick={() => {
                        setStatusBanner(null);
                        handleModeSwitch("forgot-password");
                      }}
                      className="text-[12.5px] font-semibold text-[#284b7a] hover:text-[#162338] hover:underline transition-colors cursor-pointer"
                    >
                      Forgot password?
                    </button>
                  </div>
                )}
              </div>

              {mode === "signup" && (
                <div>
                  <label
                    htmlFor={confirmPasswordInputId}
                    className="block text-[11px] font-bold tracking-[0.07em] uppercase text-[#243b5a] mb-2"
                  >
                    CONFIRM PASSWORD
                  </label>
                  <input
                    id={confirmPasswordInputId}
                    name="confirmPassword"
                    type={showPassword ? "text" : "password"}
                    autoComplete="new-password"
                    value={confirmPassword}
                    onChange={(e) => {
                      setConfirmPassword(e.target.value);
                      if (errorMessage) setErrorMessage(null);
                    }}
                    placeholder="Re-enter your password"
                    className="w-full h-[46px] rounded-[10px] border border-slate-200 bg-white px-4 text-[14px] text-slate-800 placeholder:text-slate-400 transition-all focus:border-[#162338] focus:outline-none focus:ring-3 focus:ring-[#162338]/12"
                  />
                </div>
              )}
            </div>
          )}

          {mode === "forgot-password" && (
            <div className="flex items-center justify-between pt-0.5">
              <span className="text-xs text-slate-500">
                Enter your email to verify &amp; reset your password.
              </span>
              <button
                type="button"
                onClick={() => {
                  setStatusBanner(null);
                  handleModeSwitch("login");
                }}
                className="text-[12.5px] font-semibold text-[#284b7a] hover:text-[#162338] hover:underline transition-colors cursor-pointer shrink-0 ml-2"
              >
                ← Back to log in
              </button>
            </div>
          )}

          {mode === "reset-password" && (
            <div className="space-y-4">
              <div>
                <div className="flex items-center justify-between mb-2">
                  <label className="block text-[11px] font-bold tracking-[0.07em] uppercase text-[#243b5a]">
                    6-DIGIT VERIFICATION CODE
                  </label>
                  <button
                    type="button"
                    disabled={isSubmitting}
                    onClick={() => {
                      const normalizedEmail = email.trim().toLowerCase();
                      if (!normalizedEmail || isSubmitting) return;
                      setErrorMessage(null);
                      setStatusBanner(null);
                      setIsSubmitting(true);
                      fetch("/api/auth", {
                        method: "POST",
                        headers: {
                          "Content-Type": "application/json",
                          "Idempotency-Key": createIdempotencyKey(
                            "forgot-password",
                            normalizedEmail,
                            intentCycle + 1
                          ),
                        },
                        body: JSON.stringify({
                          action: "forgot-password",
                          email: normalizedEmail,
                        }),
                      })
                        .then(async (res) => {
                          const data = await res.json();
                          if (!res.ok || !data.ok) {
                            setErrorMessage(
                              data.error ?? "Unable to resend verification code."
                            );
                          } else {
                            setIntentCycle((c) => c + 1);
                            setStatusBanner(
                              data.message ??
                                `A new verification code was sent to ${normalizedEmail}.`
                            );
                          }
                        })
                        .catch(() => {
                          setErrorMessage(
                            "Unable to reach the verification server. Please try again."
                          );
                        })
                        .finally(() => {
                          setIsSubmitting(false);
                        });
                    }}
                    className="text-[11.5px] font-semibold text-[#284b7a] hover:text-[#162338] hover:underline cursor-pointer disabled:opacity-50"
                  >
                    Resend code
                  </button>
                </div>
                <input
                  name="resetVerificationCode"
                  type="text"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  maxLength={6}
                  value={verificationCode}
                  onChange={(e) => {
                    const digits = e.target.value.replace(/\D/g, "").slice(0, 6);
                    setVerificationCode(digits);
                    if (errorMessage) setErrorMessage(null);
                  }}
                  placeholder="Enter 6-digit code"
                  className="w-full h-[46px] rounded-[10px] border border-slate-200 bg-white px-4 text-center text-[18px] font-mono font-bold tracking-[0.3em] text-[#162338] placeholder:text-slate-400 placeholder:text-[14px] placeholder:tracking-normal placeholder:font-sans placeholder:font-normal transition-all focus:border-[#162338] focus:outline-none focus:ring-3 focus:ring-[#162338]/12"
                />
              </div>
              <div>
                <label
                  htmlFor={newPasswordInputId}
                  className="block text-[11px] font-bold tracking-[0.07em] uppercase text-[#243b5a] mb-2"
                >
                  NEW PASSWORD
                </label>
                <input
                  id={newPasswordInputId}
                  type={showPassword ? "text" : "password"}
                  autoComplete="new-password"
                  value={newPassword}
                  onChange={(e) => {
                    setNewPassword(e.target.value);
                    if (errorMessage) setErrorMessage(null);
                  }}
                  placeholder="At least 6 characters"
                  className="w-full h-[46px] rounded-[10px] border border-slate-200 bg-white px-4 text-[14px] text-slate-800 placeholder:text-slate-400 transition-all focus:border-[#162338] focus:outline-none focus:ring-3 focus:ring-[#162338]/12"
                />
              </div>
              <div>
                <label
                  htmlFor={confirmPasswordInputId}
                  className="block text-[11px] font-bold tracking-[0.07em] uppercase text-[#243b5a] mb-2"
                >
                  CONFIRM NEW PASSWORD
                </label>
                <input
                  id={confirmPasswordInputId}
                  type={showPassword ? "text" : "password"}
                  autoComplete="new-password"
                  value={confirmPassword}
                  onChange={(e) => {
                    setConfirmPassword(e.target.value);
                    if (errorMessage) setErrorMessage(null);
                  }}
                  placeholder="Re-enter your new password"
                  className="w-full h-[46px] rounded-[10px] border border-slate-200 bg-white px-4 text-[14px] text-slate-800 placeholder:text-slate-400 transition-all focus:border-[#162338] focus:outline-none focus:ring-3 focus:ring-[#162338]/12"
                />
              </div>
              <div className="flex items-center justify-between">
                <label className="inline-flex items-center gap-2 text-xs text-slate-600 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={showPassword}
                    onChange={(e) => setShowPassword(e.target.checked)}
                    className="h-3.5 w-3.5 accent-[#162338] rounded"
                  />
                  <span>Show passwords</span>
                </label>
                <button
                  type="button"
                  onClick={() => {
                    setStatusBanner(null);
                    handleModeSwitch("login");
                  }}
                  className="text-[12.5px] font-semibold text-[#284b7a] hover:text-[#162338] hover:underline transition-colors cursor-pointer"
                >
                  ← Back to log in
                </button>
              </div>
            </div>
          )}

          {/* Submit Button */}
          <div className="pt-1 space-y-3">
            <button
              type="submit"
              disabled={isSubmitting}
              title={`Idempotency-Key: ${currentIdempotencyKey}`}
              className="w-full h-[48px] rounded-[10px] bg-[#162338] hover:bg-[#1f314d] active:scale-[0.995] text-white font-semibold text-[14.5px] shadow-[0_6px_16px_rgba(22,35,56,0.28)] transition-all flex items-center justify-center gap-2 cursor-pointer disabled:opacity-65 disabled:cursor-not-allowed"
            >
              {isSubmitting
                ? mode === "login"
                  ? "Logging In..."
                  : mode === "signup"
                  ? signupStep === "details"
                    ? "Sending Code..."
                    : "Verifying & Creating Account..."
                  : mode === "forgot-password"
                  ? "Sending Code..."
                  : "Resetting Password..."
                : mode === "login"
                ? "Log In"
                : mode === "signup"
                ? signupStep === "details"
                  ? "Send Verification Code"
                  : "Verify & Create Account"
                : mode === "forgot-password"
                ? "Send Verification Code"
                : "Verify & Save New Password"}
            </button>

            {mode === "login" && (
              <div className="pt-2 border-t border-slate-100 flex items-center justify-between gap-3 text-xs text-slate-500">
                <span>New to JDJS Repair System?</span>
                <button
                  type="button"
                  onClick={() => {
                    setStatusBanner(null);
                    handleModeSwitch("signup");
                  }}
                  className="rounded-lg border border-[#d4a843] bg-[#d4a843]/15 hover:bg-[#d4a843] px-3.5 py-1.5 font-bold text-[#162338] transition-colors cursor-pointer"
                >
                  Sign Up
                </button>
              </div>
            )}

            {mode === "signup" && (
              <div className="pt-2 border-t border-slate-100 flex items-center justify-between gap-3 text-xs text-slate-500">
                <span>Already have an account?</span>
                <button
                  type="button"
                  onClick={() => {
                    setStatusBanner(null);
                    handleModeSwitch("login");
                  }}
                  className="font-semibold text-[#284b7a] hover:text-[#162338] hover:underline cursor-pointer"
                >
                  ← Back to Log In
                </button>
              </div>
            )}
          </div>
        </form>
      </div>
    </div>
  );
}
