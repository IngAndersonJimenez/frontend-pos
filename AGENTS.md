# Frontend POS (`frontend-pos/supermarket-pos-frontend/`) — Reglas de Ingeniería

Complementa las reglas globales de `../AGENTS.md`. Aplica a la aplicación Angular ubicada en `frontend-pos/supermarket-pos-frontend/` (con repositorio Git propio en `frontend-pos/.git`).

## Alcance y stack vigente

- Consultar `package.json`, `angular.json` y `tsconfig*.json` para versiones y scripts reales (actualmente **Angular 22.3 standalone**, **TypeScript 6.0**, RxJS 7.8, Vitest 5 / jsdom, Prettier y Service Worker).
- Ya existen dependencias instaladas (`@angular/material`, `@angular/cdk`, `echarts`, `ngx-echarts`, `tailwindcss`). No agregar nuevas dependencias UI, gráficas o utilitarias sin justificación explícita; reutilizar lo existente o depurar lo no usado con aprobación.

## Fuentes de contexto y alineación de contratos

- Documentación compartida en `../../docs/` (`architecture/`, `database/`, `modules/`).
- Ante ausencia o desfase de documentación de API, confirmar siempre rutas, query params, payloads y códigos HTTP directamente en los controladores y DTOs de `../../backend-pos/`, `../../pos-subscription-service/` y `../../SpringBootKeyCloack/`. Prohibido inventar endpoints, campos o comportamientos backend.
- Diferenciar claramente módulos implementados conectados a API de pantallas provisionales (`ModulePlaceholder`) o flujos bloqueados.

## Arquitectura y organización (`src/app/`)

Respetar la estructura por capas y funcionalidades:

- `core/`: autenticación (`AuthApi`, `AuthSession`, `AuthTokenService`, `authGuard`, `authInterceptor`), `UsuarioApi`, modelos transversales y navegación (`navigation.config.ts`). No dejar servicios vacíos ni directorios duplicados.
- `layout/`: shell principal (`MainLayout`, `Sidebar`, `Navbar`, `Breadcrumb`).
- `features/`: módulos de negocio autocontenidos con sus propios `*-api.ts`, `*.model.ts`, listados y formularios (`auth`, `dashboard`, `empresa`, `gastos`, `administracion/*`, `catalogos/*`, `ventas/*`, `compras/*`, `inventario/*`, `devoluciones/*`, etc.).
- **Identidad visual oficial:** la marca visible en toda la aplicación es **`Code Visión POS`** (`CODE VISION SOLUTIONS S.A.S.`), con copy neutro multi-giro (*«Todo tu negocio, en un solo lugar.»*), `favicon.ico`, `public/logo.png` y los 8 íconos PWA en `public/icons/`.
- **Facturación electrónica en demo:** respetar `bloqueadoPorDemo` devuelto por `backend-pos` ocultando el formulario de configuración y mostrando el aviso con CTA hacia `/administracion/suscripcion`.
- `shared/ui/`: componentes reutilizables (`PageHeader`, `SearchInput`, `DataTable`, `StatusBadge`, `FormActions`, `ConfirmDialog`, `ModulePlaceholder`) y traducción de errores (`http-error-message.ts`).

## Patrones Angular y TypeScript

- **100% Standalone** con carga diferida (`loadComponent`) en rutas de negocio; prohibido introducir `NgModule`.
- Usar **Signals** (`signal`, `computed`, `effect`), `ChangeDetectionStrategy.OnPush` y sintaxis de control flow moderna (`@if`, `@for`, `@switch`). Evitar introducir nuevos componentes con `ChangeDetectorRef.markForCheck()` manual o propiedades mutables sin reactividad.
- Gestionar el ciclo de vida de toda suscripción RxJS (`takeUntilDestroyed` / `DestroyRef`).
- Tipado estricto en modelos, formularios y servicios HTTP; evitar `any`.
- **Reutilización UI:** usar `<app-confirm-dialog>` en lugar de `window.confirm()`, centralizar errores HTTP mediante `httpErrorMessage` (no duplicar helpers de error por componente) y manejar explícitamente estados de carga, vacío y error.
- **Paginación y búsqueda:** cuando el listado sea paginado en backend, evitar fan-out masivo de páginas con `forkJoin` y no presentar filtros locales de una sola página como búsqueda global.

## Autenticación, sesión y seguridad en cliente

- Centralizar URLs exclusivamente en `src/environments/environment*.ts`; nunca dejar `localhost` en `environment.ts` (producción) ni dispersar URLs en servicios.
- Seguir el flujo de `AuthSession`, `AuthTokenService` y `authInterceptor`. Nunca registrar tokens ni credenciales en consola, logs, reportes ni texto de UI.
- **Identidad POS vs suscripción:** no confundir el `idUser` de suscripción con `empresaId` ni con el `usuario.id` operativo del POS; conservar y utilizar el identificador real devuelto por el backend cuando el contrato lo provea, delegando la autorización definitiva al servidor.
- **Ciclo de vida de sesión:**
  - Evitar persistir `refresh_token` en almacenamiento accesible a scripts cuando se migre el flujo de autenticación, y nunca contradecir la política de seguridad en comentarios o pruebas.
  - Limitar reintentos de renovación de token con backoff y salida limpia ante tokens revocados/expirados (sin loops indefinidos).
  - Al ejecutar logout, limpiar **todo** estado de sesión dependiente del usuario (incluyendo `PosSession` / sesión de caja en `sessionStorage`).
- **Autorización:** las guardas (`authGuard`) y el filtrado de `Sidebar` son controles de UX; asegurar coherencia con rutas hijas operativas (como `/ventas/control-caja`) y filtrar enlaces rápidos (`Dashboard`) por permisos.

## Pruebas y verificación

- Ejecutar `npm test` (Vitest) y `npm run build` después de cada modificación relevante.
- Mantener actualizadas las pruebas existentes (`app.spec.ts`, `auth-session.spec.ts`, `pos-api.spec.ts`, `pos-session.spec.ts`) cada vez que cambien contratos o flujos de autenticación/sesión, y agregar `*.spec.ts` para nuevos servicios API, guards, interceptores y flujos críticos.
- Respetar el formato definido en `.prettierrc` y `.editorconfig`.
- En cada entrega, listar archivos afectados, endpoints consumidos, validaciones ejecutadas (`npm test` / `npm run build`) y limitaciones pendientes.
