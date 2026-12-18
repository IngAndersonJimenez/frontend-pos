import { Injectable } from '@angular/core';
import { Empresa } from '../../empresa/empresa.model';
import { ElectronicDocumentResponse, SaleResponse } from '../models/pos.models';

export interface PrintableReceiptData {
  sale: SaleResponse;
  documentType?: string | null;
  customerName?: string | null;
  customerDocument?: string | null;
  customerEmail?: string | null;
  cashReceived?: number | null;
  changeGiven?: number | null;
  electronicDocument?: ElectronicDocumentResponse | null;
  company?: Empresa | null;
  paperWidthMm?: 58 | 80;
}

@Injectable({ providedIn: 'root' })
export class ThermalReceiptPrinter {
  buildHtml(data: PrintableReceiptData): string {
    const width = data.paperWidthMm === 58 ? 58 : 80;
    const companyName = data.company?.nombreComercial || data.company?.razonSocial || 'Supermarket POS';
    const companyNit = data.company?.numeroDocumento
      ? `${data.company.tipoDocumento || 'NIT'}: ${data.company.numeroDocumento}`
      : '';
    const isFE = data.documentType === 'FACTURA_ELECTRONICA';
    const docLabel = isFE ? 'FACTURA ELECTRÓNICA DE VENTA' : 'TIQUETE DE VENTA POS';
    const docNumber = data.electronicDocument?.numeroDocumentoExterno || data.sale.consecutivo;
    const formattedDate = formatDateTime(data.sale.fechaVenta);

    const rowsHtml = (data.sale.lineas ?? [])
      .map((line) => {
        const desc = escapeHtml(line.descripcion || line.sku);
        const qty = formatQty(line.cantidad);
        const unit = formatMoney(line.precioUnitario);
        const total = formatMoney(line.total);
        const discount = Number(line.descuento || 0);
        const discLine =
          discount > 0
            ? `<div class="sub"><span>Desc: -${escapeHtml(formatMoney(discount))}</span><span></span></div>`
            : '';
        return `
          <div class="item">
            <div class="item-name">${desc}</div>
            <div class="sub">
              <span>${escapeHtml(qty)} x ${escapeHtml(unit)}</span>
              <strong>${escapeHtml(total)}</strong>
            </div>
            ${discLine}
          </div>`;
      })
      .join('');

    const cashHtml =
      data.cashReceived !== undefined && data.cashReceived !== null
        ? `
          <div class="row"><span>Efectivo recibido</span><span>${escapeHtml(formatMoney(data.cashReceived))}</span></div>
          <div class="row"><span>Vueltas</span><span>${escapeHtml(formatMoney(data.changeGiven ?? 0))}</span></div>`
        : '';

    const feHtml = data.electronicDocument
      ? `
        <div class="sep"></div>
        <div class="fe">
          <div><strong>REPRESENTACIÓN GRÁFICA DIAN</strong></div>
          <div>Estado: ${escapeHtml(data.electronicDocument.estado)}</div>
          ${data.electronicDocument.cufe ? `<div class="cufe">CUFE: ${escapeHtml(data.electronicDocument.cufe)}</div>` : ''}
          ${!data.electronicDocument.cufe && data.electronicDocument.tascode ? `<div>Tascode: ${escapeHtml(data.electronicDocument.tascode)}</div>` : ''}
        </div>`
      : '';

    return `<!doctype html>
<html lang="es">
<head>
  <meta charset="utf-8" />
  <title>Tirilla ${escapeHtml(docNumber)}</title>
  <style>
    @page { size: ${width}mm auto; margin: 0; }
    * { box-sizing: border-box; }
    body {
      width: ${width}mm;
      margin: 0 auto;
      padding: 4mm 3mm;
      font-family: 'Courier New', Courier, monospace;
      font-size: ${width === 58 ? '10px' : '11px'};
      line-height: 1.35;
      color: #000;
      background: #fff;
    }
    .center { text-align: center; }
    .title { font-size: ${width === 58 ? '12px' : '14px'}; font-weight: 700; }
    .sep { border-top: 1px dashed #000; margin: 6px 0; }
    .row, .sub { display: flex; justify-content: space-between; gap: 6px; }
    .item { margin-bottom: 4px; }
    .item-name { font-weight: 700; word-break: break-word; }
    .grand { font-size: ${width === 58 ? '12px' : '13px'}; font-weight: 700; margin-top: 4px; }
    .fe { font-size: 9px; word-break: break-all; }
    .cufe { margin-top: 3px; }
    .status-void { text-align: center; font-weight: 700; border: 1px solid #000; padding: 2px; margin: 4px 0; }
  </style>
</head>
<body>
  <div class="center">
    <div class="title">${escapeHtml(companyName)}</div>
    ${companyNit ? `<div>${escapeHtml(companyNit)}</div>` : ''}
    ${data.company?.direccion ? `<div>${escapeHtml(data.company.direccion)}</div>` : ''}
    ${data.company?.telefono ? `<div>Tel: ${escapeHtml(data.company.telefono)}</div>` : ''}
  </div>
  <div class="sep"></div>
  <div class="center">
    <div><strong>${escapeHtml(docLabel)}</strong></div>
    <div>No. ${escapeHtml(docNumber)}</div>
    <div>${escapeHtml(formattedDate)}</div>
  </div>
  ${data.sale.estado === 'ANULADA' ? '<div class="status-void">*** DOCUMENTO ANULADO ***</div>' : ''}
  <div class="sep"></div>
  <div>Cliente: ${escapeHtml(data.customerName || 'Consumidor final')}</div>
  ${data.customerDocument ? `<div>Doc: ${escapeHtml(data.customerDocument)}</div>` : ''}
  ${data.customerEmail ? `<div>Correo: ${escapeHtml(data.customerEmail)}</div>` : ''}
  <div class="sep"></div>
  ${rowsHtml}
  <div class="sep"></div>
  <div class="row"><span>Subtotal</span><span>${escapeHtml(formatMoney(data.sale.subtotal))}</span></div>
  ${Number(data.sale.descuento || 0) > 0 ? `<div class="row"><span>Descuento</span><span>-${escapeHtml(formatMoney(data.sale.descuento))}</span></div>` : ''}
  <div class="row"><span>Impuestos</span><span>${escapeHtml(formatMoney(data.sale.impuesto))}</span></div>
  <div class="row grand"><span>TOTAL</span><span>${escapeHtml(formatMoney(data.sale.total))}</span></div>
  ${cashHtml}
  ${feHtml}
  <div class="sep"></div>
  <div class="center">¡Gracias por su compra!</div>
</body>
</html>`;
  }

  print(data: PrintableReceiptData): boolean {
    if (typeof window === 'undefined') return false;
    const html = this.buildHtml(data);
    const width = data.paperWidthMm === 58 ? 320 : 400;
    const popup = window.open('', '_blank', `width=${width},height=680`);
    if (!popup) return false;
    popup.document.open();
    popup.document.write(html);
    popup.document.close();
    popup.focus();
    setTimeout(() => {
      popup.print();
    }, 120);
    return true;
  }
}

function escapeHtml(value: string | null | undefined): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function formatMoney(value: number | string | null | undefined): string {
  return new Intl.NumberFormat('es-CO', {
    style: 'currency',
    currency: 'COP',
    maximumFractionDigits: 2,
  }).format(Number(value || 0));
}

function formatQty(value: number | string | null | undefined): string {
  const n = Number(value || 0);
  return Number.isInteger(n) ? String(n) : n.toFixed(3).replace(/\.?0+$/, '');
}

function formatDateTime(raw: string | null | undefined): string {
  if (!raw) return '';
  const date = new Date(raw);
  if (Number.isNaN(date.getTime())) return raw;
  return new Intl.DateTimeFormat('es-CO', {
    dateStyle: 'short',
    timeStyle: 'short',
  }).format(date);
}
