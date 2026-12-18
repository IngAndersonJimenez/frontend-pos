import { HttpClient, HttpHeaders, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from '../../../../environments/environment';
import {
  CashMovement,
  CashSession,
  CashSessionSummary,
  Customer,
  CustomerRequest,
  ElectronicBillingConfig,
  ElectronicBillingConfigRequest,
  ElectronicDocumentResponse,
  InventoryStock,
  PageResponse,
  PaymentMethod,
  Product,
  ProductSuggestion,
  SaleCheckoutRequest,
  SaleQuoteRequest,
  SaleQuoteResponse,
  SaleResponse,
  SaleSummary,
} from '../models/pos.models';

@Injectable({ providedIn: 'root' })
export class PosApi {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = environment.apiUrl.replace(/\/$/, '');

  findProductByBarcode(code: string): Observable<Product> {
    return this.http.get<Product>(`${this.baseUrl}/v1/productos/codigo-barras/${encodeURIComponent(code)}`);
  }

  findProductBySku(sku: string): Observable<Product> {
    return this.http.get<Product>(`${this.baseUrl}/v1/productos/sku/${encodeURIComponent(sku)}`);
  }

  products(page = 0, size = 100, q?: string, activo?: boolean): Observable<PageResponse<Product>> {
    let params = new HttpParams().set('page', page).set('size', size);
    if (q && q.trim()) params = params.set('q', q.trim());
    if (activo !== undefined) params = params.set('activo', activo);
    return this.http.get<PageResponse<Product>>(`${this.baseUrl}/v1/productos`, { params });
  }

  productSuggestions(query: string): Observable<PageResponse<ProductSuggestion>> {
    const params = new HttpParams().set('q', query.trim());
    return this.http.get<PageResponse<ProductSuggestion>>(`${this.baseUrl}/v1/productos/sugerencias`, { params });
  }

  productStock(productId: number, warehouseId: number): Observable<InventoryStock> {
    return this.http.get<InventoryStock>(
      `${this.baseUrl}/v1/inventario/productos/${productId}/bodegas/${warehouseId}`,
    );
  }

  customers(companyId: number, q?: string, activo?: boolean): Observable<PageResponse<Customer>> {
    let params = new HttpParams().set('empresaId', companyId).set('page', 0).set('size', 100);
    if (q && q.trim()) params = params.set('q', q.trim());
    if (activo !== undefined) params = params.set('activo', activo);
    return this.http.get<PageResponse<Customer>>(`${this.baseUrl}/v1/clientes`, { params });
  }

  createCustomer(request: CustomerRequest): Observable<Customer> {
    return this.http.post<Customer>(`${this.baseUrl}/v1/clientes`, request);
  }

  updateCustomer(id: number, request: CustomerRequest): Observable<Customer> {
    return this.http.put<Customer>(`${this.baseUrl}/v1/clientes/${id}`, request);
  }

  getElectronicBillingConfig(): Observable<ElectronicBillingConfig> {
    return this.http.get<ElectronicBillingConfig>(`${this.baseUrl}/v1/facturacion-electronica/configuracion`);
  }

  saveElectronicBillingConfig(request: ElectronicBillingConfigRequest): Observable<ElectronicBillingConfig> {
    return this.http.put<ElectronicBillingConfig>(`${this.baseUrl}/v1/facturacion-electronica/configuracion`, request);
  }

  emitElectronicInvoice(saleId: number): Observable<ElectronicDocumentResponse> {
    return this.http.post<ElectronicDocumentResponse>(
      `${this.baseUrl}/v1/facturacion-electronica/ventas/${saleId}/emitir`,
      null,
    );
  }

  verifyElectronicDocument(documentId: number): Observable<ElectronicDocumentResponse> {
    return this.http.post<ElectronicDocumentResponse>(
      `${this.baseUrl}/v1/facturacion-electronica/documentos/${documentId}/verificar`,
      null,
    );
  }

  electronicDocumentBySale(saleId: number): Observable<ElectronicDocumentResponse> {
    return this.http.get<ElectronicDocumentResponse>(
      `${this.baseUrl}/v1/facturacion-electronica/ventas/${saleId}`,
    );
  }

  electronicDocuments(filters?: {
    estado?: string;
    q?: string;
    page?: number;
    size?: number;
  }): Observable<PageResponse<ElectronicDocumentResponse>> {
    let params = new HttpParams()
      .set('page', filters?.page ?? 0)
      .set('size', filters?.size ?? 10);
    if (filters?.estado) params = params.set('estado', filters.estado);
    if (filters?.q?.trim()) params = params.set('q', filters.q.trim());
    return this.http.get<PageResponse<ElectronicDocumentResponse>>(
      `${this.baseUrl}/v1/facturacion-electronica/documentos`,
      { params },
    );
  }

  paymentMethods(): Observable<PageResponse<PaymentMethod>> {
    const params = new HttpParams().set('page', 0).set('size', 100);
    return this.http.get<PageResponse<PaymentMethod>>(`${this.baseUrl}/v1/medios-pago`, { params });
  }

  quoteSale(request: SaleQuoteRequest): Observable<SaleQuoteResponse> {
    return this.http.post<SaleQuoteResponse>(`${this.baseUrl}/v1/ventas/cotizar`, request);
  }

  checkout(request: SaleCheckoutRequest): Observable<SaleResponse> {
    let headers = new HttpHeaders();
    if (request.idempotencyKey) {
      headers = headers.set('Idempotency-Key', request.idempotencyKey);
    }
    return this.http.post<SaleResponse>(`${this.baseUrl}/v1/ventas/checkout`, request, { headers });
  }

  sales(filters?: {
    sucursalId?: number;
    estado?: string;
    q?: string;
    desde?: string;
    hasta?: string;
    page?: number;
    size?: number;
  }): Observable<PageResponse<SaleSummary>> {
    let params = new HttpParams()
      .set('page', filters?.page ?? 0)
      .set('size', filters?.size ?? 20);
    if (filters?.sucursalId) params = params.set('sucursalId', filters.sucursalId);
    if (filters?.estado) params = params.set('estado', filters.estado);
    if (filters?.q?.trim()) params = params.set('q', filters.q.trim());
    if (filters?.desde) params = params.set('desde', filters.desde);
    if (filters?.hasta) params = params.set('hasta', filters.hasta);
    return this.http.get<PageResponse<SaleSummary>>(`${this.baseUrl}/v1/ventas`, { params });
  }

  saleById(saleId: number): Observable<SaleResponse> {
    return this.http.get<SaleResponse>(`${this.baseUrl}/v1/ventas/${saleId}`);
  }

  cancelSale(saleId: number, motivo?: string): Observable<SaleResponse> {
    return this.http.post<SaleResponse>(`${this.baseUrl}/v1/ventas/${saleId}/anular`, {
      motivo: motivo?.trim() || null,
    });
  }

  sessionSummary(sessionId: number): Observable<CashSessionSummary> {
    return this.http.get<CashSessionSummary>(`${this.baseUrl}/v1/cajas/sesiones/${sessionId}/resumen`);
  }

  openSession(cajaId: number, saldoInicial: number, usuarioId: number): Observable<CashSession> {
    const params = new HttpParams().set('usuarioId', usuarioId);
    return this.http.post<CashSession>(`${this.baseUrl}/v1/cajas/sesiones`, { cajaId, saldoInicial }, { params });
  }

  currentOpenSession(): Observable<CashSession> {
    return this.http.get<CashSession>(`${this.baseUrl}/v1/cajas/sesiones/abierta`);
  }

  activeSession(cajaId: number, usuarioId: number): Observable<CashSession> {
    const params = new HttpParams().set('usuarioId', usuarioId);
    return this.http.get<CashSession>(`${this.baseUrl}/v1/cajas/${cajaId}/sesiones/abierta`, { params });
  }

  session(sessionId: number, usuarioId: number): Observable<CashSession> {
    const params = new HttpParams().set('usuarioId', usuarioId);
    return this.http.get<CashSession>(`${this.baseUrl}/v1/cajas/sesiones/${sessionId}`, { params });
  }

  movements(sessionId: number, usuarioId: number): Observable<PageResponse<CashMovement>> {
    const params = new HttpParams().set('page', 0).set('size', 100).set('usuarioId', usuarioId);
    return this.http.get<PageResponse<CashMovement>>(`${this.baseUrl}/v1/cajas/sesiones/${sessionId}/movimientos`, { params });
  }

  registerMovement(sessionId: number, usuarioId: number, request: { tipo: string; concepto: string; valor: number; referencia: string | null }): Observable<CashMovement> {
    const params = new HttpParams().set('usuarioId', usuarioId);
    return this.http.post<CashMovement>(`${this.baseUrl}/v1/cajas/sesiones/${sessionId}/movimientos`, request, { params });
  }

  closeSession(sessionId: number, usuarioId: number, efectivoContado: number): Observable<CashSession> {
    const params = new HttpParams().set('usuarioId', usuarioId);
    return this.http.post<CashSession>(`${this.baseUrl}/v1/cajas/sesiones/${sessionId}/cierre`, { efectivoContado }, { params });
  }
}
