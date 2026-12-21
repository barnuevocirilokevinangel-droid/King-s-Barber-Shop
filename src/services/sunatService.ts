import { z } from 'zod';

import { taxes, configured } from './tax.js';
export const configSchema = z
  .object({
    provider: z.enum(['Nubefact', 'APISUNAT']),
    endpoint: z.string().max(250),
    personaId: z.string().max(100),
    ruc: z.string().regex(/^\d{11}$/),
    name: z.string().trim().min(1).max(150),
    address: z.string().trim().min(1).max(250),
  })
  .refine(configured);
export const saleSchema = z
  .object({
    issuer: configSchema,
    type: z.enum(['B', 'F']),
    series: z.string().regex(/^[BF][A-Z0-9]{3}$/),
    number: z.number().int().min(1).max(99999999),
    sold: z.iso.date(),
    at: z.string().regex(/^\d\d:\d\d$/),
    customer: z.string().trim().min(1).max(150),
    doc: z.string(),
    address: z.string().max(250),
    method: z.enum(['Yape', 'Plin', 'Tarjeta', 'Efectivo']),
    items: z
      .array(
        z.object({
          name: z.string().trim().min(1).max(100),
          price: z.number().positive().max(1000000),
          minutes: z.number().optional(),
        }),
      )
      .min(1)
      .max(500),
  })
  .refine(
    (s) =>
      s.series.startsWith(s.type) &&
      (s.type === 'F'
        ? /^\d{11}$/.test(s.doc) && !!s.address.trim()
        : /^\d{8}$/.test(s.doc) || (!s.doc && taxes(s.items).total <= 700)),
  );
type Sale = z.infer<typeof saleSchema>;
export function buildPayload(s: Sale, token: string) {
  const { base, igv, total } = taxes(s.items);
  const invoice = s.type === 'F';
  const kind = invoice ? '01' : '03';
  const buyer = invoice ? '6' : s.doc ? '1' : '0';
  const number = String(s.number).padStart(8, '0');
  // Distribuye los centavos de redondeo entre líneas, conservando el total global.
  let gross = 0,
    net = 0;
  const lines = s.items.map((item, i) => {
    const cents = Math.round(item.price * 100);
    gross += cents;
    const next = Math.round((gross * 100) / 118);
    const value = next - net;
    net = next;
    return {
      unidad_de_medida: item.minutes ? 'ZZ' : 'NIU',
      codigo: String(i + 1),
      descripcion: item.name,
      cantidad: 1,
      valor_unitario: +(item.price / 1.18).toFixed(6),
      precio_unitario: item.price,
      subtotal: value / 100,
      tipo_de_igv: 1,
      igv: (cents - value) / 100,
      total: item.price,
      anticipo_regularizacion: false,
    };
  });
  if (s.issuer.provider === 'Nubefact')
    return {
      headers: { Authorization: 'Token token="' + token + '"' },
      body: {
        operacion: 'generar_comprobante',
        tipo_de_comprobante: invoice ? 1 : 2,
        serie: s.series,
        numero: s.number,
        sunat_transaction: 1,
        cliente_tipo_de_documento: s.doc ? buyer : '-',
        cliente_numero_de_documento: s.doc || '-',
        cliente_denominacion: s.customer,
        cliente_direccion: s.address,
        fecha_de_emision: s.sold.split('-').reverse().join('-'),
        moneda: 1,
        porcentaje_de_igv: 18,
        total_gravada: base,
        total_igv: igv,
        total,
        enviar_automaticamente_a_la_sunat: true,
        enviar_automaticamente_al_cliente: false,
        medio_de_pago: s.method,
        items: lines,
      },
    };
  const amount = (n: number) => ({ currencyID: 'PEN', _text: n.toFixed(2) });
  const party = (id: string, schemeID: string, name: string, address: string) => ({
    'cac:Party': {
      'cac:PartyIdentification': { 'cbc:ID': { schemeID, _text: id } },
      'cac:PartyLegalEntity': {
        'cbc:RegistrationName': name,
        'cac:RegistrationAddress': {
          'cbc:AddressTypeCode': '0000',
          'cac:AddressLine': { 'cbc:Line': address },
          'cac:Country': { 'cbc:IdentificationCode': 'PE' },
        },
      },
    },
  });
  const tax = (value: number, vat: number) => ({
    'cbc:TaxAmount': amount(vat),
    'cac:TaxSubtotal': {
      'cbc:TaxableAmount': amount(value),
      'cbc:TaxAmount': amount(vat),
      'cac:TaxCategory': {
        'cbc:Percent': 18,
        'cbc:TaxExemptionReasonCode': '10',
        'cac:TaxScheme': { 'cbc:ID': '1000', 'cbc:Name': 'IGV', 'cbc:TaxTypeCode': 'VAT' },
      },
    },
  });
  return {
    headers: {},
    body: {
      personaId: s.issuer.personaId,
      personaToken: token,
      fileName: [s.issuer.ruc, kind, s.series, number].join('-'),
      documentBody: {
        'cbc:UBLVersionID': '2.1',
        'cbc:CustomizationID': '2.0',
        'cbc:ID': s.series + '-' + number,
        'cbc:IssueDate': s.sold,
        'cbc:IssueTime': s.at + ':00',
        'cbc:InvoiceTypeCode': { listID: '0101', _text: kind },
        'cbc:DocumentCurrencyCode': 'PEN',
        'cac:AccountingSupplierParty': party(s.issuer.ruc, '6', s.issuer.name, s.issuer.address),
        'cac:AccountingCustomerParty': party(s.doc || '-', buyer, s.customer, s.address),
        ...(invoice
          ? { 'cac:PaymentTerms': { 'cbc:ID': 'FormaPago', 'cbc:PaymentMeansID': 'Contado' } }
          : {}),
        'cac:TaxTotal': tax(base, igv),
        'cac:LegalMonetaryTotal': {
          'cbc:LineExtensionAmount': amount(base),
          'cbc:TaxInclusiveAmount': amount(total),
          'cbc:PayableAmount': amount(total),
        },
        'cac:InvoiceLine': lines.map((l, i) => ({
          'cbc:ID': String(i + 1),
          'cbc:InvoicedQuantity': { unitCode: l.unidad_de_medida, _text: '1' },
          'cbc:LineExtensionAmount': amount(l.subtotal),
          'cac:PricingReference': {
            'cac:AlternativeConditionPrice': {
              'cbc:PriceAmount': amount(l.total),
              'cbc:PriceTypeCode': '01',
            },
          },
          'cac:TaxTotal': tax(l.subtotal, l.igv),
          'cac:Item': { 'cbc:Description': l.descripcion },
          'cac:Price': { 'cbc:PriceAmount': { currencyID: 'PEN', _text: String(l.valor_unitario) } },
        })),
      },
    },
  };
}

export async function sendBill(sale: Sale, token: string) {
  const { headers, body } = buildPayload(sale, token);
  const response = await fetch(sale.issuer.endpoint, {
    method: 'POST',
    redirect: 'error',
    signal: AbortSignal.timeout(12000),
    headers: { 'Content-Type': 'application/json', ...headers } as Record<string, string>,
    body: JSON.stringify(body),
  });
  const result = await response.json();
  if (!response.ok || result.errors || result.status === 'ERROR')
    return { status: 'Revisar con proveedor' };
  const accepted = result.aceptada_por_sunat === true || result.status === 'ACEPTADO';
  return {
    status: accepted
      ? 'Aceptado por SUNAT'
      : result.documentId || result.enlace
        ? 'Enviado al proveedor'
        : 'Verificar envío',
    digest: typeof result.codigo_hash === 'string' ? result.codigo_hash.slice(0, 128) : '',
    reference: result.documentId || '',
  };
}
