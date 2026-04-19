# Documentación — Trámites ULS (portal web)

Documento de referencia para entender el proyecto, su objetivo, el flujo general y la estructura de datos. Útil para diagramas posteriores (entidad–relación lógico, flujos de autenticación o despliegue).

---

## 1. Visión general del proyecto

### 1.1 De qué se trata

**Trámites ULS** es un **portal web estudiantil** para la Universidad Luterana Salvadoreña (ULS). La aplicación permite:

- Orientación y consultas (incluye interfaz de **asistente IA** en la portada, con contenido estático o preparado para integración futura).
- **Autenticación** de usuarios (correo/contraseña y Google).
- **Perfiles** con rol (estudiante, personal administrativo, superadministrador).
- **Trámites digitales** (páginas de procesos: solvencia, retiro, cambio de carrera, etc.) pensadas para evolucionar con datos en base de datos.
- Paneles por rol: alumno, administrativo, superadministración (gestión de usuarios, etc.).

El código actual es principalmente **frontend estático** generado con **Astro**; la persistencia de usuarios y perfiles usa **Firebase** (no hay servidor Express ni MySQL en este repositorio).

### 1.2 Objetivo

- Centralizar **información**, **orientación** y **acceso a trámites** en un solo sitio.
- Garantizar que solo quien corresponda acceda a cada panel según **rol**.
- Permitir que el **estudiante** complete datos académicos (CUM, carné, carrera, teléfono) para trámites posteriores.
- Que un **superadministrador** pueda administrar perfiles y dar de alta cuentas **administrativas** sin cerrar sesión (segunda app secundaria de Firebase Auth).

### 1.3 Stack técnico

| Capa | Tecnología |
|------|------------|
| Framework | Astro 5 (salida estática `static`) |
| Estilos | Tailwind CSS 4 |
| Autenticación | Firebase Authentication (email/contraseña, Google, verificación de correo) |
| Base de datos | Cloud Firestore (Firestore) |
| Analytics (opcional) | Firebase Analytics |
| Configuración | Variables `PUBLIC_*` en `.env` (ver `.env.example`) |

### 1.4 Cómo funciona (flujo resumido)

1. **Usuario visita el sitio** (HTML estático servido desde `dist/` o `astro dev`).
2. **Firebase** se inicializa en el navegador con la configuración del proyecto (`src/lib/firebase.ts`).
3. **Inicio de sesión / registro** (`login`, `registro`): se crea o recupera el usuario en **Firebase Auth**; el **documento de perfil** en Firestore se crea o lee según el caso.
4. **Rol** (`alumno`, `administrativo`, `superadmin`): se guarda en Firestore **`perfiles/{uid}`**, donde `uid` es el mismo identificador que en Firebase Auth.
5. Tras login, la app redirige al **panel** correspondiente (`/alumno`, `/administrativo`, `/superadmin`) según `redirect.ts` y el perfil.
6. **Reglas de seguridad** de Firestore (`firestore.rules`) controlan quién puede leer, crear o actualizar cada documento.
7. **Correo no verificado**: usuarios con contraseña deben verificar email antes de usar paneles; flujo en `/verificar-correo`.
8. **Superadmin inicial**: si no existe ningún superadmin en Firestore y el correo coincide con `PUBLIC_SUPERADMIN_EMAIL`, el cliente puede promover de `alumno` a `superadmin` (una sola vez, acorde a las reglas).

### 1.5 Roles

| Rol | Descripción breve | Rutas típicas |
|-----|-------------------|---------------|
| `alumno` | Estudiante; registro público siempre crea este rol. | `/alumno`, `/alumno/datos` |
| `administrativo` | Personal de gestión. Solo lo crea el superadmin (segunda app Auth). | `/administrativo` |
| `superadmin` | Administración total de perfiles; solo uno “designado” por bootstrap + reglas. | `/superadmin`, `/superadmin/usuarios` |

Nota: datos legacy `personal` en Firestore se interpretan como `administrativo` en código (`parseRol`).

### 1.6 Firebase Auth: dos apps en el cliente

- **App principal**: sesión del usuario (login, registro, Google, navegación).
- **App secundaria** (`UserCreationAux`): solo para **crear** otra cuenta de correo/contraseña (administrativo) y cerrar sesión en esa app enseguida, sin desloguear al superadmin.

### 1.7 Qué no incluye este repositorio (a día de documentación)

- API REST propia en servidor.
- Base de datos relacional (MySQL, PostgreSQL, etc.) para trámites.
- Colecciones Firestore para **expedientes** o **solicitudes** de trámites: las páginas de procesos existen pero el **modelo de datos de trámites** puede añadirse después.

---

## 2. Estructura de “base de datos” (Firestore + Auth)

Para diagramar: piensa en **dos sistemas enlazados**:

1. **Firebase Authentication** — usuarios de login (email, UID, proveedores).
2. **Cloud Firestore** — documento de perfil por usuario.

No hay tablas SQL; la colección principal es **`perfiles`**.

### 2.1 Firebase Authentication (metadatos relevantes)

| Concepto | Descripción |
|----------|-------------|
| `uid` | Identificador único del usuario; **clave de enlace** con Firestore. |
| Email / contraseña | Proveedor `password`; requiere verificación según la app. |
| Google | Proveedor Google; perfil puede crearse al primer login. |
| Email verificado | Flag en Auth; la app usa `requiereVerificarCorreo` para usuarios password. |

**Relación lógica:** un usuario Auth **1 — 1** un documento `perfiles/{uid}` (cuando el flujo está completo).

### 2.2 Colección `perfiles`

**Ruta:** `perfiles/{userId}`

- **ID del documento (`userId`)** = `uid` del usuario en Firebase Authentication.

#### Campos usados en código (tipo lógico)

| Campo | Tipo lógico | Obligatorio | Notas |
|-------|-------------|-------------|--------|
| `email` | string | Sí | Minúsculas en creación/actualización. |
| `nombre` | string | Sí | |
| `rol` | string | Sí | Valores: `alumno`, `administrativo`, `superadmin`. |
| `cum` | string | No | Alumno: datos académicos. |
| `carnet` | string | No | |
| `carrera` | string | No | |
| `telefono` | string | No | |
| `creadoEn` | timestamp | Condicional | `serverTimestamp()` al crear. |
| `proveedor` | string | No | Ej.: `google` en primer login Google. |
| `creadoPor` | string | No | Ej.: `superadmin` al crear administrativo. |
| `promovidoEn` | timestamp | No | Ascenso a superadmin inicial. |
| `datosActualizadosEn` | timestamp | No | Alumno actualiza datos personales. |
| `actualizadoEn` | timestamp | No | Edición por superadmin. |

**Reglas de negocio (resumen):**

- Creación por el propio usuario: solo **`rol == "alumno"`** y `userId == auth.uid`.
- Creación por superadmin: **`rol == "administrativo"`** para el UID del nuevo usuario.
- Actualización: dueño sin cambiar `rol`, o superadmin; ascenso especial `alumno` → `superadmin` solo si el email del token coincide con el del documento (ver `firestore.rules`).

### 2.3 Diagrama textual (ER lógico)

```
┌─────────────────────────┐         ┌──────────────────────────────────┐
│  Firebase Authentication   │         │  Firestore: perfiles/{uid}          │
├─────────────────────────┤         ├──────────────────────────────────┤
│  PK: uid                │◄───────►│  PK: uid (= document id)        │
│  email, emailVerified   │    1:1  │  email, nombre, rol, …         │
│  providers (password,   │         │  cum, carnet, carrera, telefono │
│   google, …)           │         │  creadoEn, actualizadoEn, …    │
└─────────────────────────┘         └──────────────────────────────────┘
```

Para **diagrama ER** clásico: una entidad **UsuarioAuth** (externa a Firestore) y una **Perfil** con PK `uid` FK implícita a Auth.

### 2.4 Colecciones futuras (sugerencia para diagramas)

Para trámites y expedientes, un diseño típico podría añadir (no implementado aún en este repo):

- `solicitudes` o `tramites` con campos `usuarioId`, `tipo`, `estado`, `fecha`, etc.
- Subcolecciones `adjuntos` o referencias a `storage`.

Esto quedaría **relacionado** con `perfiles` por `uid` o por email según decisión de diseño.

### 2.5 Despliegue de reglas

Los cambios en `firestore.rules` deben **publicarse** en la consola de Firebase (o Firebase CLI) para que coincidan con el cliente.

---

## 3. Estructura de carpetas del proyecto (referencia rápida)

- `src/pages/` — rutas de la aplicación (Astro file-based routing).
- `src/components/` — componentes reutilizables (cabecera, pie, asistente, etc.).
- `src/lib/` — `firebase.ts`, `auth-helpers.ts`, `config.ts`, `redirect.ts`.
- `src/layouts/` — plantillas HTML base.
- `firestore.rules` — reglas de seguridad Firestore.
- `astro.config.mjs` — configuración Astro (incl. `devToolbar` si aplica).

---

## 4. Comandos útiles

| Comando | Descripción |
|---------|-------------|
| `npm run dev` | Servidor de desarrollo |
| `npm run build` | Genera `dist/` para producción |
| `npm run preview` | Previsualiza el build estático |

---

*Documento generado a partir del estado del código en el repositorio. Actualizar cuando se añadan colecciones nuevas o backend propio.*
