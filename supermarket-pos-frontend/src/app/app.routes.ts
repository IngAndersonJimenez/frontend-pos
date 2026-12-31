import { Routes } from '@angular/router';
import { Login } from './features/auth/login/login';
import { authGuard } from './core/services/auth.guard';
import { MainLayout } from './layout/main-layout/main-layout';

export const routes: Routes = [
  {
    path: 'login',
    component: Login,
    title: 'Iniciar sesión | Code Visión POS',
  },
  {
    path: '',
    component: MainLayout,
    canActivateChild: [authGuard],
    children: [
      { path: '', pathMatch: 'full', redirectTo: '/login' },
      {
        path: 'dashboard',
        loadComponent: () => import('./features/dashboard/dashboard').then((module) => module.Dashboard),
        data: {
          title: 'Dashboard',
          description: 'Vista general del sistema',
        },
      },
      {
        path: 'empresa',
        loadComponent: () => import('./features/empresa/empresa-page').then((module) => module.EmpresaPage),
        data: {
          title: 'Datos de la empresa',
          description: 'Administración de los datos de la empresa',
        },
      },
      {
        path: 'administracion/cajas',
        loadComponent: () => import('./features/administracion/cajas/caja-list').then((module) => module.CajaList),
        data: {
          title: 'Cajas registradoras',
          description: 'Administración de cajas registradoras',
        },
      },
      {
        path: 'administracion/medios-pago',
        loadComponent: () =>
          import('./features/administracion/medios-pago/medio-pago-list').then((module) => module.MedioPagoList),
        data: {
          title: 'Medios de pago',
          description: 'Configuración de medios de pago habilitados en caja',
        },
      },
      {
        path: 'administracion/bodegas',
        loadComponent: () => import('./features/administracion/bodegas/bodega-list').then((module) => module.BodegaList),
        data: {
          title: 'Bodegas',
          description: 'Administración de bodegas por sucursal',
        },
      },
      {
        path: 'administracion/sucursales',
        loadComponent: () => import('./features/administracion/sucursales/sucursal-list').then((module) => module.SucursalList),
        data: {
          title: 'Sucursales',
          description: 'Administración de sucursales',
        },
      },
      {
        path: 'administracion/facturacion-electronica',
        loadComponent: () =>
          import('./features/administracion/facturacion-electronica/facturacion-electronica-page').then(
            (module) => module.FacturacionElectronicaPage,
          ),
        data: {
          title: 'Facturación electrónica',
          description: 'Configuración LaFactura.co y documentos DIAN',
        },
      },
      {
        path: 'administracion/numeracion',
        loadComponent: () =>
          import('./features/administracion/numeracion/numeracion-list').then(
            (module) => module.NumeracionList,
          ),
        data: {
          title: 'Numeración y resoluciones',
          description: 'Prefijos, rangos autorizados y vigencias POS y DIAN',
        },
      },
      {
        path: 'administracion/usuarios',
        loadComponent: () =>
          import('./features/administracion/saas/usuarios-roles-page').then(
            (module) => module.UsuariosRolesPage,
          ),
        data: {
          title: 'Usuarios y roles',
          description: 'Gestión de cajeros secundarios, roles y permisos por módulo',
        },
      },
      {
        path: 'administracion/suscripcion',
        loadComponent: () =>
          import('./features/administracion/saas/suscripcion-page').then(
            (module) => module.SuscripcionPage,
          ),
        data: {
          title: 'Plan y suscripción',
          description: 'Estado del plan SaaS, vigencia, módulos y pagos',
        },
      },
      {
        path: 'productos',
        children: [
          {
            path: '',
            pathMatch: 'full',
            loadComponent: () =>
              import('./features/catalogos/productos/producto-list').then((module) => module.ProductoList),
            data: { title: 'Productos', description: 'Catálogo de productos' },
          },
          {
            path: 'marcas',
            loadComponent: () => import('./features/catalogos/marcas/marca-list').then((module) => module.MarcaList),
            data: { title: 'Marcas', description: 'Administración de marcas' },
          },
          {
            path: 'categorias',
            loadComponent: () => import('./features/catalogos/categorias/categoria-list').then((module) => module.CategoriaList),
            data: { title: 'Categorías', description: 'Administración de categorías' },
          },
          {
            path: 'medidas',
            loadComponent: () => import('./features/catalogos/medidas/medida-list').then((module) => module.MedidaList),
            data: { title: 'Unidades de medida', description: 'Administración de unidades de medida' },
          },
          {
            path: 'impuestos',
            loadComponent: () => import('./features/catalogos/impuestos/impuesto-list').then((module) => module.ImpuestoList),
            data: { title: 'Impuestos', description: 'Administración de impuestos' },
          },
          {
            path: 'promociones',
            loadComponent: () =>
              import('./features/catalogos/promociones/promocion-page').then((module) => module.PromocionPage),
            data: { title: 'Promociones', description: 'Campañas y descuentos automáticos en caja' },
          },
        ],
      },
      {
        path: 'proveedores',
        loadComponent: () =>
          import('./features/proveedores/proveedor-list').then((module) => module.ProveedorList),
        data: {
          title: 'Proveedores',
          description: 'Directorio de proveedores y productos asociados',
        },
      },
      {
        path: 'clientes',
        loadComponent: () =>
          import('./features/clientes/cliente-list').then((module) => module.ClienteList),
        data: {
          title: 'Clientes',
          description: 'Directorio de clientes para ventas POS y facturación electrónica',
        },
      },
      {
        path: 'compras',
        children: [
          {
            path: '',
            pathMatch: 'full',
            loadComponent: () =>
              import('./features/compras/compra-page').then((module) => module.CompraPage),
            data: {
              title: 'Compras',
              description: 'Facturas de proveedores, importación XML DIAN y recepción',
            },
          },
          {
            path: 'cuentas-por-pagar',
            loadComponent: () =>
              import('./features/compras/cuentas-por-pagar/cuentas-por-pagar-page').then(
                (module) => module.CuentasPorPagarPage,
              ),
            data: {
              title: 'Cuentas por pagar',
              description: 'Cartera de proveedores, abonos y reversa de pagos',
            },
          },
          {
            path: 'sugerido',
            loadComponent: () =>
              import('./features/compras/sugerido/sugerido-compra-page').then(
                (module) => module.SugeridoCompraPage,
              ),
            data: {
              title: 'Sugerido de compras',
              description: 'Pronóstico de demanda, stock de seguridad estadístico y generación de borradores',
            },
          },
          {
            path: 'ordenes',
            loadComponent: () =>
              import('./features/compras/ordenes/orden-compra-page').then(
                (module) => module.OrdenCompraPage,
              ),
            data: {
              title: 'Órdenes de compra',
              description: 'Planificación, aprobación, recepción parcial/total y conversión a factura',
            },
          },
        ],
      },
      {
        path: 'gastos',
        loadComponent: () =>
          import('./features/gastos/gastos-page').then((module) => module.GastosPage),
        data: {
          title: 'Gastos operativos',
          description: 'Registro, consulta, edición y anulación de gastos OPEX',
        },
      },
      {
        path: 'inventario',
        loadComponent: () =>
          import('./features/inventario/inventario-page').then((module) => module.InventarioPage),
        data: {
          title: 'Inventario',
          description: 'Existencias, ajustes, Kardex y lotes por vencer',
        },
      },
      {
        path: 'ventas',
        children: [
          {
            path: '',
            pathMatch: 'full',
            loadComponent: () =>
              import('./features/ventas/checkout/checkout').then((module) => module.Checkout),
            data: {
              title: 'Ventas',
              description: 'Operación de ventas',
            },
          },
          {
            path: 'control-caja',
            loadComponent: () =>
              import('./features/ventas/cash-control/cash-control-page').then((module) => module.CashControlPage),
            data: {
              title: 'Control de caja',
              description: 'Apertura, movimientos y cierre de sesión de caja',
            },
          },
          {
            path: 'historial',
            loadComponent: () =>
              import('./features/ventas/history/sales-history-page').then((module) => module.SalesHistoryPage),
            data: {
              title: 'Historial de ventas',
              description: 'Consulta, reimpresión y anulación de ventas',
            },
          },
          {
            path: 'devoluciones',
            loadComponent: () =>
              import('./features/devoluciones/devoluciones-page').then((module) => module.DevolucionesPage),
            data: {
              title: 'Devoluciones',
              description: 'Devoluciones de venta y compra con impacto en inventario, caja y CxP',
            },
          },
        ],
      },
    ],
  },
  { path: '**', redirectTo: '/login' },
];
