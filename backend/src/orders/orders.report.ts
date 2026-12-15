import * as PDFDocument from 'pdfkit';

interface ReportOrderItem {
  productName: string;
  quantity: number;
  lineTotal: number;
}

interface ReportOrder {
  orderCode: string;
  customerName: string;
  paymentMethod: string;
  status: string;
  total: number;
  createdAt: string;
  items: ReportOrderItem[];
}

interface ReportMetrics {
  totalOrders: number;
  pendingOrders: number;
  deliveredOrders: number;
  cancelledOrders: number;
  totalRevenue: number;
  byPaymentMethod: Array<{ label: string; count: number; revenue: number }>;
  byCategory: Array<{ label: string; units: number; revenue: number }>;
}

interface ReportProduct {
  name: string;
  category: string;
  price: number;
  stock: number;
  active: boolean;
}

function formatMoney(value: number): string {
  return `Bs. ${Number(value || 0).toLocaleString('es-BO')}`;
}

export function buildSalesReportPdf(data: {
  orders: ReportOrder[];
  metrics: ReportMetrics;
  products: ReportProduct[];
}): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ margin: 46, size: 'A4' });
    const chunks: Buffer[] = [];

    doc.on('data', (chunk: Buffer) => chunks.push(chunk));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);

    // Header banner
    doc.rect(0, 0, doc.page.width, 96).fill('#0e2a47');
    doc
      .fillColor('#ffffff')
      .fontSize(22)
      .font('Helvetica-Bold')
      .text('PINGÜI COMIDAS — Reporte Ejecutivo de Ventas', 46, 28);
    doc
      .fillColor('#afc8ed')
      .fontSize(10)
      .font('Helvetica')
      .text(
        `Obrador Gourmet & Despensa Fina • Generado: ${new Date().toLocaleString('es-BO')}`,
        46,
        58,
      );

    doc.y = 118;

    // KPI Summary Cards row
    const kpis = [
      { label: 'Pedidos Totales', value: String(data.metrics.totalOrders) },
      { label: 'En Curso', value: String(data.metrics.pendingOrders) },
      { label: 'Entregados', value: String(data.metrics.deliveredOrders) },
      { label: 'Ingresos Netos', value: formatMoney(data.metrics.totalRevenue) },
    ];

    const startX = 46;
    const cardW = 118;
    const gap = 10;
    const cardY = doc.y;

    kpis.forEach((kpi, idx) => {
      const x = startX + idx * (cardW + gap);
      doc
        .roundedRect(x, cardY, cardW, 56, 8)
        .fillAndStroke('#f7f9fb', '#c4c6ce');
      doc
        .fillColor('#43474d')
        .fontSize(8.5)
        .font('Helvetica-Bold')
        .text(kpi.label.toUpperCase(), x + 10, cardY + 10, { width: cardW - 20 });
      doc
        .fillColor('#0e2a47')
        .fontSize(14)
        .font('Helvetica-Bold')
        .text(kpi.value, x + 10, cardY + 28, { width: cardW - 20 });
    });

    doc.y = cardY + 74;

    // Category & Payment breakdown
    doc
      .fillColor('#0e2a47')
      .fontSize(13)
      .font('Helvetica-Bold')
      .text('Ingresos por Categoría de Producto', 46);
    doc.moveDown(0.4);

    data.metrics.byCategory.forEach((cat) => {
      doc
        .fillColor('#191c1e')
        .fontSize(10)
        .font('Helvetica')
        .text(
          `• ${cat.label}: ${cat.units} unidades vendidas — ${formatMoney(cat.revenue)}`,
          54,
        );
    });

    doc.moveDown(0.8);
    doc
      .fillColor('#0e2a47')
      .fontSize(13)
      .font('Helvetica-Bold')
      .text('Distribución por Método de Pago', 46);
    doc.moveDown(0.4);

    data.metrics.byPaymentMethod.forEach((pm) => {
      doc
        .fillColor('#191c1e')
        .fontSize(10)
        .font('Helvetica')
        .text(
          `• ${pm.label}: ${pm.count} pedidos — ${formatMoney(pm.revenue)}`,
          54,
        );
    });

    doc.moveDown(1);

    // Recent Orders table
    doc
      .fillColor('#0e2a47')
      .fontSize(13)
      .font('Helvetica-Bold')
      .text('Detalle de Pedidos Recientes', 46);
    doc.moveDown(0.4);

    const tableTop = doc.y;
    doc.rect(46, tableTop, 503, 22).fill('#0e2a47');
    doc
      .fillColor('#ffffff')
      .fontSize(9)
      .font('Helvetica-Bold')
      .text('Código', 54, tableTop + 6)
      .text('Cliente', 148, tableTop + 6)
      .text('Pago', 278, tableTop + 6)
      .text('Estado', 350, tableTop + 6)
      .text('Total', 462, tableTop + 6);

    let rowY = tableTop + 24;
    data.orders.slice(0, 14).forEach((order, index) => {
      if (rowY > 730) {
        doc.addPage();
        rowY = 46;
      }
      if (index % 2 === 0) {
        doc.rect(46, rowY - 2, 503, 20).fill('#f7f9fb');
      }
      doc
        .fillColor('#191c1e')
        .fontSize(8.8)
        .font('Helvetica')
        .text(order.orderCode, 54, rowY + 3, { width: 90 })
        .text(order.customerName, 148, rowY + 3, { width: 124 })
        .text(order.paymentMethod, 278, rowY + 3, { width: 66 })
        .text(order.status, 350, rowY + 3, { width: 104 })
        .text(formatMoney(order.total), 462, rowY + 3, { width: 80 });
      rowY += 20;
    });

    doc.y = rowY + 14;
    if (doc.y > 680) {
      doc.addPage();
    }

    // Inventory snapshot
    doc
      .fillColor('#0e2a47')
      .fontSize(13)
      .font('Helvetica-Bold')
      .text('Estado Actual del Inventario', 46);
    doc.moveDown(0.4);

    data.products.forEach((prod) => {
      if (doc.y > 760) {
        doc.addPage();
      }
      doc
        .fillColor('#191c1e')
        .fontSize(9.5)
        .font('Helvetica')
        .text(
          `• ${prod.name} [${prod.category}] — Precio: ${formatMoney(prod.price)} | Stock: ${prod.stock} | Estado: ${prod.active ? 'Activo' : 'Eliminado lógico'}`,
          54,
        );
    });

    doc.end();
  });
}

export function buildOrderReceiptPdf(order: ReportOrder & {
  deliveryAddress: string;
  subtotal: number;
  discountAmount: number;
  deliveryFee: number;
}): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ margin: 46, size: 'A5' });
    const chunks: Buffer[] = [];

    doc.on('data', (chunk: Buffer) => chunks.push(chunk));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);

    doc.rect(0, 0, doc.page.width, 76).fill('#0e2a47');
    doc
      .fillColor('#ffffff')
      .fontSize(17)
      .font('Helvetica-Bold')
      .text('Pingüi Comidas — Comprobante', 36, 22);
    doc
      .fillColor('#fd651e')
      .fontSize(11)
      .text(`Orden ${order.orderCode}`, 36, 46);

    doc.y = 95;
    doc
      .fillColor('#191c1e')
      .fontSize(10)
      .font('Helvetica')
      .text(`Cliente: ${order.customerName}`, 36)
      .text(`Dirección: ${order.deliveryAddress}`, 36)
      .text(`Pago: ${order.paymentMethod} • Estado: ${order.status}`, 36)
      .text(`Fecha: ${order.createdAt}`, 36);

    doc.moveDown(0.8);
    doc
      .fillColor('#0e2a47')
      .fontSize(11)
      .font('Helvetica-Bold')
      .text('Detalle de productos:', 36);
    doc.moveDown(0.3);

    order.items.forEach((item) => {
      doc
        .fillColor('#191c1e')
        .fontSize(10)
        .font('Helvetica')
        .text(
          `${item.quantity}x ${item.productName} .............. ${formatMoney(item.lineTotal)}`,
          36,
        );
    });

    doc.moveDown(0.8);
    doc
      .font('Helvetica')
      .text(`Subtotal: ${formatMoney(order.subtotal)}`, 36)
      .text(`Descuento: -${formatMoney(order.discountAmount)}`, 36)
      .text(
        `Domicilio: ${order.deliveryFee === 0 ? 'GRATIS' : formatMoney(order.deliveryFee)}`,
        36,
      );
    doc
      .font('Helvetica-Bold')
      .fontSize(12)
      .fillColor('#fd651e')
      .text(`TOTAL: ${formatMoney(order.total)}`, 36);

    doc.end();
  });
}
