"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import AdminPortal from "../components/AdminPortal";
import type { AuthenticatedUser } from "../components/LoginCard";

const SESSION_STORAGE_KEY = "jdjs_srs_auth_session_v1";

export default function AdminDashboardRoute() {
  const router = useRouter();
  // "checking" is the initial value on both server and client, so the first
  // render always matches. The saved session is checked after mount.
  const [status, setStatus] = useState<"checking" | "allowed">("checking");
  const [sessionUser, setSessionUser] = useState<AuthenticatedUser | null>(
    null
  );

  useEffect(() => {
    Promise.resolve().then(() => {
      let isAdmin = false;
      let parsedUser: AuthenticatedUser | null = null;
      try {
        const saved = localStorage.getItem(SESSION_STORAGE_KEY);
        if (saved) {
          const parsed = JSON.parse(saved);
          isAdmin =
            !!parsed &&
            typeof parsed.email === "string" &&
            parsed.portalRole === "admin";
          if (isAdmin) {
            parsedUser = parsed as AuthenticatedUser;
          }
        }
      } catch {
        // Unreadable session is treated as signed out
      }
      if (isAdmin) {
        setSessionUser(parsedUser);
        setStatus("allowed");
      } else {
        router.replace("/");
      }
    });
  }, [router]);

  if (status !== "allowed") {
    return <div className="min-h-screen w-full bg-[#0f1a2c]" />;
  }

  return (
    <AdminPortal
      initialUser={sessionUser}
      onSignOut={() => {
        try {
          localStorage.removeItem(SESSION_STORAGE_KEY);
        } catch {
          // Ignore
        }
        router.push("/");
      }}
    />
  );
}
