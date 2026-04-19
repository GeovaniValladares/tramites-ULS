# AWES.IO migrado a Astro + Tailwind

Este proyecto fue migrado desde una base Laravel/Vue antigua a una base frontend moderna con:

- `Astro`
- `Tailwind CSS`
- `Vite` (integrado en Astro)

## Scripts

- `npm run dev` - servidor local
- `npm run build` - build de producción
- `npm run preview` - previsualizar build
- `npm run check` - chequeo de tipos Astro

## Estructura principal

- `src/layouts/BaseLayout.astro`
- `src/pages/index.astro`
- `src/styles/global.css`
- `astro.config.mjs`

## Notas de migración

- Se eliminaron archivos legacy de Laravel/Mix/Blade para limpiar el proyecto.
- Se conservó el diseño principal (landing minimalista) y ahora está implementado en Astro con clases utilitarias de Tailwind.
- La nueva base está lista para escalar a un enfoque modular por componentes y páginas.
