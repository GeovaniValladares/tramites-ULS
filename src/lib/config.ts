/** Email permitido para el primer (y único flujo) ascenso a superadmin. Debe coincidir con firestore.rules (función esEmailSuperAdminInicial). */
export function getSuperAdminEmail(): string {
  const env = import.meta.env as Record<string, string | undefined>;
  return (env.PUBLIC_SUPERADMIN_EMAIL ?? "").trim().toLowerCase();
}

export function getSiteOrigin(): string {
  if (typeof window !== "undefined") return window.location.origin;
  const env = import.meta.env as Record<string, string | undefined>;
  return (env.PUBLIC_SITE_URL ?? "http://localhost:4321").replace(/\/$/, "");
}
