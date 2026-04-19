import {
  createUserWithEmailAndPassword,
  getRedirectResult,
  GoogleAuthProvider,
  onAuthStateChanged,
  sendEmailVerification,
  signInWithEmailAndPassword,
  signInWithRedirect,
  signOut,
  type Auth,
  type User,
} from "firebase/auth";
import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from "firebase/firestore";
import { getSiteOrigin, getSuperAdminEmail } from "./config";
import { auth, db, userCreationAuth } from "./firebase";

export type RolUsuario = "superadmin" | "administrativo" | "alumno";

export type PerfilUsuario = {
  email: string;
  nombre: string;
  rol: RolUsuario;
  cum?: string;
  carnet?: string;
  carrera?: string;
  telefono?: string;
};

const PERFILES = "perfiles";

const googleProvider = new GoogleAuthProvider();

export function esperarAuthEstable(authInstance: Auth): Promise<void> {
  return new Promise((resolve) => {
    const unsub = onAuthStateChanged(authInstance, () => {
      unsub();
      resolve();
    });
  });
}

export function mensajeErrorFirestore(err: unknown): string {
  const code =
    err && typeof err === "object" && "code" in err ? String((err as { code?: string }).code) : "";
  if (code === "unavailable" || code === "deadline-exceeded") {
    return "Firestore no respondió (red o bloqueo). Si usas bloqueador de anuncios, permite este sitio o desactívalo para localhost.";
  }
  if (code === "permission-denied") {
    return "Firestore rechazó la operación (reglas de seguridad).";
  }
  const text = (err instanceof Error ? err.message : String(err)).toLowerCase();
  if (text.includes("blocked") || text.includes("failed to fetch") || text.includes("network")) {
    return "Parece que una extensión bloquea Firebase/Firestore (ERR_BLOCKED_BY_CLIENT). Desactiva el bloqueador para este sitio o permite firestore.googleapis.com y recarga.";
  }
  return err instanceof Error ? err.message : "Error al leer tu perfil en la base de datos.";
}

function parseRol(raw: unknown): RolUsuario {
  const s = String(raw ?? "alumno");
  if (s === "superadmin") return "superadmin";
  if (s === "administrativo" || s === "personal") return "administrativo";
  return "alumno";
}

export async function existeSuperAdminEnFirestore(): Promise<boolean> {
  const q = query(collection(db, PERFILES), where("rol", "==", "superadmin"), limit(1));
  const snap = await getDocs(q);
  return !snap.empty;
}

/** Si el correo coincide con PUBLIC_SUPERADMIN_EMAIL y aún no hay superadmin, asciende a superadmin (único). */
export async function intentarPromoverSuperAdminInicial(user: User): Promise<void> {
  const designated = getSuperAdminEmail();
  if (!designated || user.email?.toLowerCase() !== designated) return;
  if (await existeSuperAdminEnFirestore()) return;
  const ref = doc(db, PERFILES, user.uid);
  const snap = await getDoc(ref);
  if (!snap.exists()) return;
  const data = snap.data() as Record<string, unknown>;
  if (parseRol(data.rol) !== "alumno") return;
  await updateDoc(ref, { rol: "superadmin", promovidoEn: serverTimestamp() });
}

export async function asegurarPerfilDesdeGoogle(user: User): Promise<void> {
  const ref = doc(db, PERFILES, user.uid);
  const snap = await getDoc(ref);
  if (snap.exists()) {
    await intentarPromoverSuperAdminInicial(user);
    return;
  }
  const email = (user.email ?? "").trim().toLowerCase();
  const local = email.split("@")[0] ?? "usuario";
  const nombre =
    user.displayName?.trim() ||
    local.charAt(0).toUpperCase() + local.slice(1).replace(/\./g, " ");
  await setDoc(ref, {
    email,
    nombre,
    rol: "alumno",
    proveedor: "google",
    creadoEn: serverTimestamp(),
  });
  await intentarPromoverSuperAdminInicial(user);
}

export function mensajeErrorAuth(err: unknown): string {
  if (err && typeof err === "object" && "code" in err) {
    const code = String((err as { code?: string }).code ?? "");
    const map: Record<string, string> = {
      "auth/popup-closed-by-user": "Se cerró la ventana de Google. Intenta de nuevo.",
      "auth/popup-blocked": "El navegador bloqueó la ventana.",
      "auth/cancelled-popup-request": "Inicio de sesión cancelado.",
      "auth/unauthorized-domain": "Dominio no autorizado en Firebase.",
      "auth/operation-not-allowed": "Proveedor no habilitado en Firebase Authentication.",
      "auth/account-exists-with-different-credential": "Ya existe una cuenta con este correo con otro método.",
      "auth/network-request-failed": "Sin conexión o error de red.",
      "auth/invalid-credential": "Correo o contraseña incorrectos.",
      "auth/wrong-password": "Contraseña incorrecta.",
      "auth/user-not-found": "No hay cuenta con este correo.",
      "auth/email-already-in-use": "Este correo ya está registrado.",
      "auth/weak-password": "La contraseña es demasiado débil.",
      "auth/invalid-api-key": "Configuración de Firebase incompleta.",
    };
    if (map[code]) return map[code];
  }
  return err instanceof Error ? err.message : "Error de autenticación.";
}

export async function completarGoogleRedirect(): Promise<User | null> {
  const result = await getRedirectResult(auth);
  if (result == null || !result.user) return null;
  try {
    await asegurarPerfilDesdeGoogle(result.user);
  } catch (err) {
    throw new Error(mensajeErrorFirestore(err));
  }
  return result.user;
}

export async function iniciarSesionConGoogle(): Promise<void> {
  await signInWithRedirect(auth, googleProvider);
}

/** Registro público: siempre alumno; correo de verificación; puede ascender a superadmin si aplica. */
export async function registrarUsuarioPublico(
  email: string,
  password: string,
  nombre: string,
): Promise<User> {
  const cred = await createUserWithEmailAndPassword(auth, email.trim(), password);
  await setDoc(doc(db, PERFILES, cred.user.uid), {
    email: email.trim().toLowerCase(),
    nombre: nombre.trim(),
    rol: "alumno",
    creadoEn: serverTimestamp(),
  });
  await intentarPromoverSuperAdminInicial(cred.user);
  const origin = getSiteOrigin();
  await sendEmailVerification(cred.user, {
    url: `${origin}/verificar-correo?ok=1`,
    handleCodeInApp: false,
  });
  return cred.user;
}

/** Solo superadmin (llamar desde UI ya protegida). Crea cuenta Auth + perfil administrativo. */
export async function crearUsuarioAdministrativo(
  email: string,
  password: string,
  nombre: string,
): Promise<{ uid: string }> {
  const cred = await createUserWithEmailAndPassword(userCreationAuth, email.trim(), password);
  const u = cred.user;
  const origin = getSiteOrigin();
  await sendEmailVerification(u, {
    url: `${origin}/verificar-correo?ok=1`,
    handleCodeInApp: false,
  });
  await setDoc(doc(db, PERFILES, u.uid), {
    email: email.trim().toLowerCase(),
    nombre: nombre.trim(),
    rol: "administrativo",
    creadoEn: serverTimestamp(),
    creadoPor: "superadmin",
  });
  await signOut(userCreationAuth);
  return { uid: u.uid };
}

export async function reenviarVerificacionCorreo(user: User): Promise<void> {
  const origin = getSiteOrigin();
  await sendEmailVerification(user, {
    url: `${origin}/verificar-correo?ok=1`,
    handleCodeInApp: false,
  });
}

/** Usuarios con correo/contraseña deben verificar antes de usar paneles (Google suele ir verificado). */
export function requiereVerificarCorreo(user: User): boolean {
  if (user.emailVerified) return false;
  return user.providerData.some((p) => p.providerId === "password");
}

export async function iniciarSesion(email: string, password: string): Promise<User> {
  const cred = await signInWithEmailAndPassword(auth, email.trim(), password);
  await intentarPromoverSuperAdminInicial(cred.user);
  return cred.user;
}

export async function cerrarSesion(): Promise<void> {
  await signOut(auth);
}

export async function obtenerPerfil(uid: string): Promise<PerfilUsuario | null> {
  const snap = await getDoc(doc(db, PERFILES, uid));
  if (!snap.exists()) return null;
  const d = snap.data() as Record<string, unknown>;
  const rol = parseRol(d.rol);
  return {
    email: String(d.email ?? ""),
    nombre: String(d.nombre ?? ""),
    rol,
    cum: d.cum != null && String(d.cum).trim() !== "" ? String(d.cum) : undefined,
    carnet: d.carnet != null && String(d.carnet).trim() !== "" ? String(d.carnet) : undefined,
    carrera: d.carrera != null && String(d.carrera).trim() !== "" ? String(d.carrera) : undefined,
    telefono: d.telefono != null && String(d.telefono).trim() !== "" ? String(d.telefono) : undefined,
  };
}

export async function obtenerPerfilTrasLogin(
  uid: string,
): Promise<{ ok: true; perfil: PerfilUsuario } | { ok: false; mensaje: string }> {
  try {
    const perfil = await obtenerPerfil(uid);
    if (!perfil) {
      return {
        ok: false,
        mensaje:
          "Tu sesión existe pero no hay perfil guardado. Comprueba Firestore o crea la cuenta de nuevo.",
      };
    }
    return { ok: true, perfil };
  } catch (err) {
    return { ok: false, mensaje: mensajeErrorFirestore(err) };
  }
}

export function perfilNecesitaDatosAcademicos(p: PerfilUsuario): boolean {
  if (p.rol !== "alumno") return false;
  return !p.cum?.trim() || !p.carnet?.trim();
}

export async function actualizarDatosPersonales(
  uid: string,
  datos: { cum: string; carnet: string; carrera: string; telefono: string },
): Promise<void> {
  await updateDoc(doc(db, PERFILES, uid), {
    cum: datos.cum.trim(),
    carnet: datos.carnet.trim(),
    carrera: datos.carrera.trim(),
    telefono: datos.telefono.trim(),
    datosActualizadosEn: serverTimestamp(),
  });
}

export type PerfilConId = PerfilUsuario & { _uid: string };

export async function listarPerfilesConId(): Promise<PerfilConId[]> {
  const snap = await getDocs(collection(db, PERFILES));
  const out: PerfilConId[] = [];
  snap.forEach((docSnap) => {
    const d = docSnap.data() as Record<string, unknown>;
    const rol = parseRol(d.rol);
    out.push({
      _uid: docSnap.id,
      email: String(d.email ?? ""),
      nombre: String(d.nombre ?? ""),
      rol,
      cum: d.cum != null && String(d.cum).trim() !== "" ? String(d.cum) : undefined,
      carnet: d.carnet != null && String(d.carnet).trim() !== "" ? String(d.carnet) : undefined,
      carrera: d.carrera != null && String(d.carrera).trim() !== "" ? String(d.carrera) : undefined,
      telefono: d.telefono != null && String(d.telefono).trim() !== "" ? String(d.telefono) : undefined,
    });
  });
  return out;
}

export async function actualizarPerfilUsuarioPorSuperadmin(
  uid: string,
  datos: Partial<Pick<PerfilUsuario, "nombre" | "email" | "rol" | "cum" | "carnet" | "carrera" | "telefono">>,
): Promise<void> {
  const clean: Record<string, unknown> = { actualizadoEn: serverTimestamp() };
  if (datos.nombre != null) clean.nombre = datos.nombre.trim();
  if (datos.email != null) clean.email = datos.email.trim().toLowerCase();
  if (datos.rol != null && datos.rol !== "superadmin") clean.rol = datos.rol;
  if (datos.cum != null) clean.cum = datos.cum.trim();
  if (datos.carnet != null) clean.carnet = datos.carnet.trim();
  if (datos.carrera != null) clean.carrera = datos.carrera.trim();
  if (datos.telefono != null) clean.telefono = datos.telefono.trim();
  await updateDoc(doc(db, PERFILES, uid), clean);
}
