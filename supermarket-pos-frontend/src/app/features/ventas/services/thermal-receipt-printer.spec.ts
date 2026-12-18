import { describe, expect, it } from 'vitest';
import { HeldSalesStore } from './held-sales-store';
import { ThermalReceiptPrinter } from './thermal-receipt-printer';

describe('ThermalReceiptPrinter and HeldSalesStore', () => {
  it('renders escaped 80mm thermal HTML including company info, items, totals, and DIAN CUFE', () => {
    const printer = new ThermalReceiptPrinter();
    const html = printer.buildHtml({
      documentType: 'FACTURA_ELECTRONICA',
      customerName: 'Cliente <Prueba>',
      customerDocument: '10203040',
      customerEmail: 'cliente@ejemplo.co',
      cashReceived: 20000,
      changeGiven: 8100,
      paperWidthMm: 80,
      company: {
        id: 1,
        tipoDocumento: 'NIT',
        numeroDocumento: '900111222-1',
        razonSocial: 'Supermercado Central SAS',
        nombreComercial: 'Super Central',
        correo: 'info@super.co',
        telefono: '3001112233',
        direccion: 'Calle 10 # 20-30',
        activo: true,
        creadoEn: null,
        actualizadoEn: null,
      },
      sale: {
        id: 55,
        consecutivo: 'FE-55',
        estado: 'PAGADA',
        fechaVenta: '2026-12-17T17:00:00',
        subtotal: 10000,
        descuento: 0,
        impuesto: 1900,
        total: 11900,
        lineas: [
          {
            id: 1,
            productoId: 10,
            sku: 'SKU-10',
            descripcion: 'Aceite 1L',
            cantidad: 1,
            cantidadBase: 1,
            precioUnitario: 10000,
            descuento: 0,
            impuesto: 1900,
            total: 11900,
          },
        ],
      },
      electronicDocument: {
        id: 9,
        facturaVentaId: 55,
        consecutivoVenta: 'FE-55',
        nombreCliente: 'Cliente <Prueba>',
        documentoCliente: '10203040',
        correoDestino: 'cliente@ejemplo.co',
        tipoDocumentoElectronico: 'FACTURA_ELECTRONICA',
        proveedor: 'LAFACTURA',
        prefijo: 'SETP',
        numeroInterno: '55',
        numeroDocumentoExterno: 'SETP55',
        tascode: 'TAS-55',
        cufe: 'cufe-hash-12345',
        estado: 'ACEPTADA',
        codigoRespuesta: 200,
        mensajeRespuesta: 'OK',
        urlPdf: null,
        urlXml: null,
        intentos: 1,
        ultimoEnvioEn: null,
        aceptadoEn: null,
        creadoEn: '2026-12-17T17:00:01',
      },
    });

    expect(html).toContain('size: 80mm auto');
    expect(html).toContain('Super Central');
    expect(html).toContain('NIT: 900111222-1');
    expect(html).toContain('FACTURA ELECTRÓNICA DE VENTA');
    expect(html).toContain('No. SETP55');
    expect(html).toContain('Cliente &lt;Prueba&gt;');
    expect(html).toContain('CUFE: cufe-hash-12345');
  });

  it('holds, lists, resumes, and removes paused carts cleanly', () => {
    sessionStorage.clear();
    const store = new HeldSalesStore();
    const line = {
      product: {
        id: 1,
        sku: 'SKU-1',
        descripcion: 'Pan',
        nombreFactura: 'Pan',
        precioVenta: 2000,
        permiteFraccion: false,
        activo: true,
      },
      quantity: 2,
      discount: 0,
    };

    const held = store.hold([line], 4000, 'Cliente fila 1');
    expect(store.items()).toHaveLength(1);
    expect(held.unitCount).toBe(2);

    const resumed = store.take(held.id);
    expect(resumed?.lines).toHaveLength(1);
    expect(store.items()).toHaveLength(0);
    sessionStorage.clear();
  });
});
