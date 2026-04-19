import type { RolUsuario } from "./auth-helpers";

/** Evita redirecciones abiertas: solo rutas relativas internas. */
export function getSafeRedirect(search: string): string | null {
  const raw = new URLSearchParams(search).get("redirect");
  if (!raw || !raw.startsWith("/") || raw.startsWith("//")) return null;
  return raw;
}

export function defaultPanelAfterLogin(rol: RolUsuario): string {
  if (rol === "superadmin") return "/superadmin";
  if (rol === "administrativo") return "/administrativo";
  return "/alumno";
}
