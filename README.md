# Code Visión POS — Frontend Operativo (`frontend-pos`)

Aplicación web operativa del ecosistema SaaS **Code Visión POS** (`CODE VISION SOLUTIONS S.A.S.`), ubicada en `supermarket-pos-frontend/`. Sirve a supermercados, minimercados, ferreterías, tiendas naturistas, misceláneas y comercios minoristas con caja registradora (POS), facturación electrónica DIAN, catálogo y promociones, compras XML, inventario/lotes FEFO, transferencias entre bodegas, gastos operativos (OPEX), devoluciones, clientes, cuentas por pagar, dashboard analítico y administración SaaS.

> **Reglas de ingeniería:** ver [AGENTS.md](./AGENTS.md) y las reglas globales del workspace en [../AGENTS.md](../AGENTS.md).  
> **Documentación compartida:** [../docs/architecture/system-overview.md](../docs/architecture/system-overview.md) y [../docs/architecture/architecture-decisions.md](../docs/architecture/architecture-decisions.md).

---

## Stack tecnológico

- **Framework:** Angular **22.3** (100% standalone, Signals, `ChangeDetectionStrategy.OnPush`, carga diferida con `loadComponent`)
- **Lenguaje y reactividad:** TypeScript **~6.0.2**, RxJS **~7.8.0**
- **UI y visualización:** SCSS por componente, Angular Material / CDK **22.3**, Tailwind CSS **4.1**, **ECharts 6.1** + `ngx-echarts` **22** (carga diferida con `SVGRenderer`)
- **PWA:** Angular Service Worker (`@angular/service-worker`)
- **Pruebas y formato:** **Vitest 5** (`jsdom 31`), Prettier 3.8

---

## Estructura del repositorio

```text
frontend-pos/
├── AGENTS.md
├── README.md
└── supermarket-pos-frontend/
    ├── angular.json
    ├── package.json
    └── src/
        ├── environments/
        │   ├── environment.development.ts
        │   └── environment.ts
        └── app/
            ├── core/          # AuthApi, AuthSession, AuthTokenService, authInterceptor, authGuard, charts, navigation
            ├── layout/        # MainLayout, Sidebar, Navbar, Breadcrumb
            ├── shared/ui/     # ConfirmDialog, DataTable, PageHeader, SearchInput, StatusBadge, http-error-message
            └── features/      # Módulos funcionales autocontenidos
```

---

## Módulos y rutas implementadas

| Sección | Rutas principales | Funcionalidades clave |
|---|---|---|
| **Acceso y general** | `/login`, `/dashboard`, `/empresa` | Login JWT con renovación silenciosa (`refresh_token`), sincronización de usuario POS, dashboard operativo con KPIs y gráficos ECharts (lazy), perfil de empresa. |
| **Catálogo** | `/productos`, `/productos/marcas`, `/productos/categorias`, `/productos/medidas`, `/productos/impuestos`, `/productos/promociones`, `/proveedores` | Gestión completa de productos (códigos de barras, precios, presentaciones), promociones automáticas (%, valor fijo, precio especial, NxM) y homologaciones XML aprendidas por proveedor. |
| **Operaciones** | `/compras`, `/compras/cuentas-por-pagar`, `/inventario`, `/gastos`, `/ventas`, `/ventas/control-caja`, `/ventas/historial`, `/ventas/devoluciones`, `/clientes` | Importación a pantalla completa de facturas XML/ZIP DIAN con buscador paginado en servidor (`ProductSearchPicker`), cuentas por pagar y abonos, inventario/kardex/lotes FEFO/transferencias entre bodegas, gastos operativos (OPEX) integrados con caja abierta y exportación CSV, caja POS (escáner, control de stock inmediato, cierre diario obligatorio, tirilla térmica imprimible, emisión de Factura Electrónica DIAN), historial/anulación y devoluciones atómicas. |
| **Administración** | `/administracion/cajas`, `/administracion/medios-pago`, `/administracion/bodegas`, `/administracion/sucursales`, `/administracion/facturacion-electronica`, `/administracion/numeracion`, `/administracion/usuarios`, `/administracion/suscripcion` | Configuración de cajas, medios de pago, bodegas/sucursales, parametrización LaFactura.co, resoluciones/consecutivos, gestión de usuarios secundarios/roles/permisos y consulta del plan SaaS. |

---

## Integraciones backend y ambientes

Todas las URLs se centralizan en `supermarket-pos-frontend/src/environments/`:

| Propiedad | Desarrollo (`environment.development.ts`) | Producción (`environment.ts`) | Servicio destino |
|---|---|---|---|
| `apiUrl` | `http://localhost:8094/api` | `/api` | `backend-pos/` (API operativa POS) |
| `authApiUrl` | `http://localhost:9072` | `/auth-api` | `SpringBootKeyCloack/` (login y refresh JWT) |
| `subscriptionApiUrl` | `http://localhost:8095/api` | `/subscription-api` | `pos-subscription-service/` (usuarios secundarios, roles y suscripción) |
| `keycloakUrl` | `http://localhost:8080` | `https://auth.superpos.com` | Keycloak |

- `authInterceptor` adjunta `Authorization: Bearer <token>` a las peticiones dirigidas a `apiUrl` y `subscriptionApiUrl`, y ejecuta renovación silenciosa de token ante expiración para no interrumpir ventas en caja.
- Las guardas de ruta (`authGuard`) y el filtrado de `Sidebar` son controles de UX; la autorización definitiva y el aislamiento multi-tenant residen en el backend.

---

## Ejecución local y pruebas

### Requisitos
- **Node.js 22+** y **npm 10+**
- Servicios backend corriendo en local (`backend-pos` en `8094`, `pos-subscription-service` en `8095`, `SpringBootKeyCloack` en `9072`, Keycloak en `8080`)

### Comandos (desde `supermarket-pos-frontend/`)

```bash
cd supermarket-pos-frontend

# Instalar dependencias
npm ci

# Servidor de desarrollo (http://localhost:4200/)
npm start

# Compilación de producción
npm run build

# Pruebas unitarias (Vitest)
npx ng test --watch=false --include="src/app/features/**/*.spec.ts" --include="src/app/core/services/auth-interceptor.spec.ts" --include="src/app/core/services/auth-token.service.spec.ts" --include="src/app/shared/**/*.spec.ts"
```
