const MAINTENANCE_SITE_KEY = "maintenance" as const;

export interface JdjsConnectedAdmin {
  id: string;
  displayName: string;
  role: "admin";
  site: typeof MAINTENANCE_SITE_KEY;
}

export type JdjsSignInResult =
  | {
      ok: true;
      admin: JdjsConnectedAdmin;
      accessToken: string;
      expiresIn: number;
    }
  | {
      ok: false;
      status: number;
      code: string;
      error: string;
    };

export interface JdjsCatalogCourse {
  id: string;
  name: string;
  college: string | null;
}

export interface JdjsPublicCatalog {
  colleges: string[];
  courses: JdjsCatalogCourse[];
}

export const JDJS_ADMIN_COOKIE_NAME = "jdjs_maintenance_token";

export function getJdjsBaseUrl(): string | null {
  const raw = process.env.JDJS_BASE_URL?.trim();
  if (!raw) return null;
  try {
    const parsed = new URL(raw);
    if (parsed.protocol !== "https:") {
      return null;
    }
    return parsed.origin;
  } catch {
    return null;
  }
}

export async function signInMaintenanceAdmin(
  email: string,
  password: string
): Promise<JdjsSignInResult> {
  const baseUrl = getJdjsBaseUrl();
  if (!baseUrl) {
    return {
      ok: false,
      status: 503,
      code: "AUTH_UNAVAILABLE",
      error: "JDJS_BASE_URL must be configured as a valid HTTPS origin.",
    };
  }

  const endpoint = `/api/connected-sites/${MAINTENANCE_SITE_KEY}/auth`;

  try {
    const response = await fetch(new URL(endpoint, baseUrl), {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json",
      },
      body: JSON.stringify({
        email: email.trim().toLowerCase(),
        password,
      }),
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.timeout(8000),
    });

    const data = (await response.json().catch(() => null)) as {
      admin?: Partial<JdjsConnectedAdmin>;
      accessToken?: unknown;
      expiresIn?: unknown;
      error?: unknown;
      code?: unknown;
    } | null;

    if (response.status !== 200 || !data) {
      const code =
        typeof data?.code === "string" ? data.code : "AUTH_UNAVAILABLE";
      console.warn("[JDJS Auth] Sign-in failed", {
        endpoint,
        status: response.status || 503,
        code,
      });
      return {
        ok: false,
        status: response.status || 503,
        code,
        error:
          typeof data?.error === "string"
            ? data.error
            : "Unable to authenticate with JDJS.",
      };
    }

    const admin = data.admin;
    if (
      admin?.role !== "admin" ||
      admin.site !== MAINTENANCE_SITE_KEY ||
      typeof admin.id !== "string" ||
      !admin.id ||
      typeof admin.displayName !== "string" ||
      typeof data.accessToken !== "string" ||
      !data.accessToken ||
      !Number.isInteger(data.expiresIn) ||
      (data.expiresIn as number) <= 0
    ) {
      console.warn("[JDJS Auth] Invalid sign-in response payload", {
        endpoint,
        status: 403,
        code: "SITE_ACCESS_DENIED",
      });
      return {
        ok: false,
        status: 403,
        code: "SITE_ACCESS_DENIED",
        error: "This account has no active admin access for this site.",
      };
    }

    return {
      ok: true,
      admin: {
        id: admin.id,
        displayName: admin.displayName.trim() || email.trim().toLowerCase(),
        role: "admin",
        site: MAINTENANCE_SITE_KEY,
      },
      accessToken: data.accessToken,
      expiresIn: data.expiresIn as number,
    };
  } catch {
    console.warn("[JDJS Auth] Sign-in request failed", {
      endpoint,
      status: 503,
      code: "AUTH_UNAVAILABLE",
    });
    return {
      ok: false,
      status: 503,
      code: "AUTH_UNAVAILABLE",
      error: "JDJS authentication service is currently unavailable.",
    };
  }
}

export async function getMaintenanceAdmin(
  accessToken: string
): Promise<JdjsConnectedAdmin | null> {
  const baseUrl = getJdjsBaseUrl();
  if (!baseUrl || !accessToken) return null;

  try {
    const response = await fetch(
      new URL(`/api/connected-sites/${MAINTENANCE_SITE_KEY}/auth`, baseUrl),
      {
        headers: {
          Authorization: `Bearer ${accessToken}`,
          Accept: "application/json",
        },
        cache: "no-store",
        redirect: "error",
        signal: AbortSignal.timeout(5000),
      }
    );

    if (response.status !== 200) return null;

    const data = (await response.json().catch(() => null)) as {
      admin?: Partial<JdjsConnectedAdmin>;
    } | null;

    const admin = data?.admin;
    return admin?.site === MAINTENANCE_SITE_KEY &&
      admin.role === "admin" &&
      typeof admin.id === "string"
      ? {
          id: admin.id,
          displayName:
            typeof admin.displayName === "string" && admin.displayName.trim()
              ? admin.displayName
              : "Maintenance Administrator",
          role: "admin",
          site: MAINTENANCE_SITE_KEY,
        }
      : null;
  } catch {
    return null;
  }
}

export async function fetchJdjsPublicCatalog(): Promise<
  | { ok: true; data: JdjsPublicCatalog }
  | { ok: false; status: number; code: string; error: string }
> {
  const baseUrl = getJdjsBaseUrl();
  if (!baseUrl) {
    return {
      ok: false,
      status: 503,
      code: "CATALOG_UNAVAILABLE",
      error: "JDJS_BASE_URL is not configured.",
    };
  }

  try {
    const response = await fetch(new URL("/api/public/catalog", baseUrl), {
      headers: { Accept: "application/json" },
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.timeout(5000),
    });

    if (response.status !== 200) {
      const errBody = (await response.json().catch(() => null)) as {
        code?: unknown;
        error?: unknown;
      } | null;
      return {
        ok: false,
        status: response.status === 503 ? 503 : 503,
        code:
          typeof errBody?.code === "string"
            ? errBody.code
            : "CATALOG_UNAVAILABLE",
        error:
          typeof errBody?.error === "string"
            ? errBody.error
            : "Unable to load the JDJS public catalog.",
      };
    }

    const data = (await response.json()) as JdjsPublicCatalog;
    return {
      ok: true,
      data: {
        colleges: Array.isArray(data?.colleges) ? data.colleges : [],
        courses: Array.isArray(data?.courses) ? data.courses : [],
      },
    };
  } catch {
    return {
      ok: false,
      status: 503,
      code: "CATALOG_UNAVAILABLE",
      error: "Unable to load the JDJS public catalog.",
    };
  }
}
