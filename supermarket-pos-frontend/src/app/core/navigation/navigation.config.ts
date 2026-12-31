export interface NavigationItem {
  label: string;
  path: string;
  iconPath: string;
}

export interface NavigationSection {
  label: string;
  items: NavigationItem[];
}

export const navigationSections: NavigationSection[] = [
  {
    label: 'General',
    items: [
      {
        label: 'Dashboard',
        path: '/dashboard',
        iconPath:
          'M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z',
      },
      {
        label: 'Empresa',
        path: '/empresa',
        iconPath: 'M3 21h18 M5 21V7l7-4 7 4v14 M9 10h.01 M15 10h.01 M9 14h.01 M15 14h.01 M10 21v-3h4v3',
      },
    ],
  },
  {
    label: 'Catálogo',
    items: [
      {
        label: 'Productos',
        path: '/productos',
        iconPath:
          'M12 3 3.5 7.5 12 12l8.5-4.5L12 3z M3.5 12 12 16.5l8.5-4.5 M3.5 16.5 12 21l8.5-4.5',
      },
      {
        label: 'Marcas',
        path: '/productos/marcas',
        iconPath: 'M20.5 13.5 13 21l-9-9 7.5-7.5a2.1 2.1 0 0 1 3 0l6 6a2.1 2.1 0 0 1 0 3z M8 8h.01',
      },
      {
        label: 'Categorías',
        path: '/productos/categorias',
        iconPath: 'M4 5h16 M4 12h10 M4 19h7 M17 10v5 M14.5 12.5h5',
      },
      {
        label: 'Unidades de medida',
        path: '/productos/medidas',
        iconPath: 'M4 7h16v10H4z M8 7v4 M12 7v2 M16 7v4',
      },
      {
        label: 'Impuestos',
        path: '/productos/impuestos',
        iconPath: 'M19 5 5 19 M7 8h.01 M17 16h.01 M5 5h14v14H5z',
      },
      {
        label: 'Promociones',
        path: '/productos/promociones',
        iconPath: 'M9 9h.01 M15 15h.01 M16 8l-8 8 M20.5 13.5 13 21l-9-9 7.5-7.5a2.1 2.1 0 0 1 3 0l6 6a2.1 2.1 0 0 1 0 3z',
      },
      {
        label: 'Proveedores',
        path: '/proveedores',
        iconPath:
          'M3 7h11v11H3z M14 11h4l3 3v4h-7z M7 18a2 2 0 1 0 4 0 M16 18a2 2 0 1 0 4 0',
      },
    ],
  },
  {
    label: 'Operaciones',
    items: [
      {
        label: 'Compras',
        path: '/compras',
        iconPath:
          'M5 3h14v18l-2-1.5L14 21l-2-1.5L10 21l-2-1.5L5 21V3z M8 8h8 M8 12h8 M8 16h5',
      },
      {
        label: 'Sugerido de compras',
        path: '/compras/sugerido',
        iconPath:
          'M3 17l6-6 4 4 8-8 M14 7h7v7',
      },
      {
        label: 'Órdenes de compra',
        path: '/compras/ordenes',
        iconPath:
          'M9 5H7a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2h-2 M9 5a2 2 0 0 0 2 2h2a2 2 0 0 0 2-2 M9 5a2 2 0 0 1 2-2h2a2 2 0 0 1 2 2 M9 14l2 2 4-4',
      },
      {
        label: 'Cuentas por pagar',
        path: '/compras/cuentas-por-pagar',
        iconPath:
          'M3 6h18v12H3z M3 10h18 M7 14h5 M15 14h2',
      },
      {
        label: 'Gastos',
        path: '/gastos',
        iconPath:
          'M12 2v20 M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6',
      },
      {
        label: 'Inventario',
        path: '/inventario',
        iconPath:
          'M4 4h7v7H4z M13 4h7v7h-7z M4 13h7v7H4z M13 13h7v7h-7z',
      },
      {
        label: 'Ventas',
        path: '/ventas',
        iconPath:
          'M3 3v18h18 M7 14l4-4 3 3 6-7 M16 6h4v4',
      },
      {
        label: 'Historial de ventas',
        path: '/ventas/historial',
        iconPath:
          'M6 3h12v18l-2-1.5L14 21l-2-1.5L10 21l-2-1.5L6 21V3z M9 8h6 M9 12h6 M9 16h4',
      },
      {
        label: 'Devoluciones',
        path: '/ventas/devoluciones',
        iconPath:
          'M9 14 4 9l5-5 M4 9h10.5a5.5 5.5 0 0 1 0 11H11',
      },
      {
        label: 'Clientes',
        path: '/clientes',
        iconPath:
          'M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2 M9 7a4 4 0 1 0 0-8 4 4 0 0 0 0 8 M22 21v-2a4 4 0 0 0-3-3.87 M16 3.13a4 4 0 0 1 0 7.75',
      },
    ],
  },
  {
    label: 'Administración',
    items: [
      {
        label: 'Cajas registradoras',
        path: '/administracion/cajas',
        iconPath: 'M3 7h18v13H3z M7 7V4h10v3 M7 12h4 M7 16h10 M15 12h2',
      },
      {
        label: 'Medios de pago',
        path: '/administracion/medios-pago',
        iconPath: 'M2 7h20v12H2z M2 11h20 M6 15h4 M15 15h3',
      },
      {
        label: 'Bodegas',
        path: '/administracion/bodegas',
        iconPath: 'M3 7h18v13H3z M3 7l9-4 9 4 M8 11h8 M8 15h8',
      },
      {
        label: 'Sucursales',
        path: '/administracion/sucursales',
        iconPath: 'M3 21h18 M5 21V7l7-4 7 4v14 M9 10h.01 M15 10h.01 M9 14h.01 M15 14h.01 M10 21v-3h4v3',
      },
      {
        label: 'Facturación electrónica',
        path: '/administracion/facturacion-electronica',
        iconPath: 'M6 3h12v18l-3-2-3 2-3-2-3 2V3z M9 8h6 M9 12h6 M9 16h4',
      },
      {
        label: 'Numeración / Resoluciones',
        path: '/administracion/numeracion',
        iconPath: 'M4 7h16 M4 12h10 M4 17h13 M17 11l2 2 3-4',
      },
      {
        label: 'Usuarios y roles',
        path: '/administracion/usuarios',
        iconPath: 'M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2 M9 7a4 4 0 1 0 0-8 4 4 0 0 0 0 8 M19 8v6 M16 11h6',
      },
      {
        label: 'Plan y suscripción',
        path: '/administracion/suscripcion',
        iconPath: 'M12 2l3 7h7l-5.5 4.2L18.5 21 12 16.5 5.5 21l2-7.8L2 9h7l3-7z',
      },
    ],
  },
];
