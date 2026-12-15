import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { DatabaseService } from '../database/database.service';
import {
  CreateOrderDto,
  OrderStatus,
  UpdateOrderStatusDto,
} from './dto/orders.dto';
import { buildOrderReceiptPdf, buildSalesReportPdf } from './orders.report';

const DELIVERY_FEE = 3500;
const FREE_SHIPPING_THRESHOLD = 25000;

interface ProductRow {
  id: number;
  name: string;
  price: number;
  stock: number;
  active: number;
}

interface FlavorRow {
  id: number;
  name: string;
  unitPrice: number;
  available: number;
}

interface CouponRow {
  code: string;
  discountPercent: number;
  minSubtotal: number;
  active: number;
}

interface OrderRow {
  id: number;
  orderCode: string;
  userId: number | null;
  customerName: string;
  customerEmail: string;
  customerPhone: string;
  deliveryAddress: string;
  paymentMethod: string;
  notes: string;
  couponCode: string | null;
  subtotal: number;
  discountAmount: number;
  deliveryFee: number;
  total: number;
  status: OrderStatus;
  estimatedMinutes: number;
  createdAt: string;
  updatedAt: string;
}

interface OrderItemRow {
  id: number;
  orderId: number;
  productId: number | null;
  productName: string;
  unitPrice: number;
  quantity: number;
  selectedFlavorsJson: string;
  lineTotal: number;
}

@Injectable()
export class OrdersService {
  constructor(private readonly dbService: DatabaseService) {}

  private hydrateOrder(row: OrderRow) {
    const db = this.dbService.getConnection();
    const items = db
      .prepare('SELECT * FROM order_items WHERE orderId = ? ORDER BY id ASC')
      .all(row.id) as unknown as OrderItemRow[];

    return {
      ...row,
      items: items.map((item) => {
        let selectedFlavors: string[] = [];
        try {
          selectedFlavors = JSON.parse(item.selectedFlavorsJson) as string[];
        } catch {
          selectedFlavors = [];
        }
        return {
          id: item.id,
          productId: item.productId,
          productName: item.productName,
          unitPrice: item.unitPrice,
          quantity: item.quantity,
          selectedFlavors,
          lineTotal: item.lineTotal,
        };
      }),
    };
  }

  create(dto: CreateOrderDto, userId: number | null) {
    const db = this.dbService.getConnection();

    return this.dbService.runInTransaction(() => {
      let subtotal = 0;
      const preparedItems: Array<{
        productId: number | null;
        productName: string;
        unitPrice: number;
        quantity: number;
        selectedFlavors: string[];
        lineTotal: number;
      }> = [];

      for (const reqItem of dto.items) {
        if (!reqItem.productId && !reqItem.flavorId) {
          throw new BadRequestException(
            'Cada producto del pedido debe incluir productId o flavorId',
          );
        }

        if (reqItem.productId) {
          const product = db
            .prepare('SELECT id, name, price, stock, active FROM products WHERE id = ?')
            .get(reqItem.productId) as unknown as ProductRow | undefined;

          if (!product || product.active !== 1) {
            throw new NotFoundException(
              `Producto #${reqItem.productId} no disponible`,
            );
          }

          if (product.stock < reqItem.quantity) {
            throw new BadRequestException(
              `Stock insuficiente para "${product.name}" (disponible: ${product.stock})`,
            );
          }

          db.prepare('UPDATE products SET stock = stock - ? WHERE id = ?').run(
            reqItem.quantity,
            product.id,
          );

          const lineTotal = product.price * reqItem.quantity;
          subtotal += lineTotal;
          preparedItems.push({
            productId: product.id,
            productName: product.name,
            unitPrice: product.price,
            quantity: reqItem.quantity,
            selectedFlavors: reqItem.selectedFlavors || [],
            lineTotal,
          });
        } else if (reqItem.flavorId) {
          const flavor = db
            .prepare(
              'SELECT id, name, unitPrice, available FROM flavors WHERE id = ?',
            )
            .get(reqItem.flavorId) as unknown as FlavorRow | undefined;

          if (!flavor || flavor.available !== 1) {
            throw new NotFoundException(
              `Sabor #${reqItem.flavorId} no disponible`,
            );
          }

          const lineTotal = flavor.unitPrice * reqItem.quantity;
          subtotal += lineTotal;
          preparedItems.push({
            productId: null,
            productName: `Bocadillo ${flavor.name}`,
            unitPrice: flavor.unitPrice,
            quantity: reqItem.quantity,
            selectedFlavors: [flavor.name],
            lineTotal,
          });
        }
      }

      let discountAmount = 0;
      let appliedCoupon: string | null = null;

      if (dto.couponCode && dto.couponCode.trim().length > 0) {
        const normalized = dto.couponCode.trim().toUpperCase();
        const coupon = db
          .prepare('SELECT * FROM coupons WHERE code = ? AND active = 1')
          .get(normalized) as unknown as CouponRow | undefined;

        if (!coupon) {
          throw new BadRequestException('Cupón no válido o expirado');
        }
        if (subtotal < coupon.minSubtotal) {
          throw new BadRequestException(
            `El cupón ${coupon.code} requiere un mínimo de Bs. ${coupon.minSubtotal.toLocaleString('es-BO')}`,
          );
        }

        discountAmount = Math.round((subtotal * coupon.discountPercent) / 100);
        appliedCoupon = coupon.code;
      }

      const discountedSubtotal = Math.max(0, subtotal - discountAmount);
      const deliveryFee =
        discountedSubtotal >= FREE_SHIPPING_THRESHOLD ? 0 : DELIVERY_FEE;
      const total = discountedSubtotal + deliveryFee;

      const countRow = db
        .prepare('SELECT COUNT(*) as count FROM orders')
        .get() as { count: number };
      const orderCode = `PNG-2026-${String(countRow.count + 1).padStart(4, '0')}`;

      const insertOrder = db.prepare(`
        INSERT INTO orders (
          orderCode, userId, customerName, customerEmail, customerPhone,
          deliveryAddress, paymentMethod, notes, couponCode,
          subtotal, discountAmount, deliveryFee, total, status, estimatedMinutes
        )
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'RECIBIDO', 35)
      `);

      const orderRes = insertOrder.run(
        orderCode,
        userId,
        dto.customerName.trim(),
        dto.customerEmail.trim().toLowerCase(),
        dto.customerPhone.trim(),
        dto.deliveryAddress.trim(),
        dto.paymentMethod,
        (dto.notes || '').trim(),
        appliedCoupon,
        subtotal,
        discountAmount,
        deliveryFee,
        total,
      );

      const orderId = Number(orderRes.lastInsertRowid);
      const insertItem = db.prepare(`
        INSERT INTO order_items (orderId, productId, productName, unitPrice, quantity, selectedFlavorsJson, lineTotal)
        VALUES (?, ?, ?, ?, ?, ?, ?)
      `);

      for (const item of preparedItems) {
        insertItem.run(
          orderId,
          item.productId,
          item.productName,
          item.unitPrice,
          item.quantity,
          JSON.stringify(item.selectedFlavors),
          item.lineTotal,
        );
      }

      const created = db
        .prepare('SELECT * FROM orders WHERE id = ?')
        .get(orderId) as unknown as OrderRow;

      return this.hydrateOrder(created);
    });
  }

  getByUser(userId: number) {
    const db = this.dbService.getConnection();
    const rows = db
      .prepare('SELECT * FROM orders WHERE userId = ? ORDER BY id DESC')
      .all(userId) as unknown as OrderRow[];

    return rows.map((row) => this.hydrateOrder(row));
  }

  trackByCode(orderCode: string) {
    const db = this.dbService.getConnection();
    const row = db
      .prepare('SELECT * FROM orders WHERE UPPER(orderCode) = UPPER(?)')
      .get(orderCode.trim()) as unknown as OrderRow | undefined;

    if (!row) {
      throw new NotFoundException(
        `No encontramos ningún pedido con el código "${orderCode}"`,
      );
    }

    const hydrated = this.hydrateOrder(row);
    return {
      id: hydrated.id,
      orderCode: hydrated.orderCode,
      customerName: hydrated.customerName,
      status: hydrated.status,
      estimatedMinutes: hydrated.estimatedMinutes,
      paymentMethod: hydrated.paymentMethod,
      subtotal: hydrated.subtotal,
      discountAmount: hydrated.discountAmount,
      deliveryFee: hydrated.deliveryFee,
      total: hydrated.total,
      createdAt: hydrated.createdAt,
      updatedAt: hydrated.updatedAt,
      items: hydrated.items,
    };
  }

  getAllAdmin() {
    const db = this.dbService.getConnection();
    const rows = db
      .prepare('SELECT * FROM orders ORDER BY id DESC')
      .all() as unknown as OrderRow[];

    const orders = rows.map((row) => this.hydrateOrder(row));
    const activeOrders = orders.filter((o) => o.status !== 'CANCELADO');
    const totalRevenue = activeOrders.reduce((acc, o) => acc + o.total, 0);
    const pendingCount = orders.filter(
      (o) =>
        o.status === 'RECIBIDO' ||
        o.status === 'EN_PREPARACION' ||
        o.status === 'EN_CAMINO',
    ).length;

    const statusCounts: Record<OrderStatus, number> = {
      RECIBIDO: 0,
      EN_PREPARACION: 0,
      EN_CAMINO: 0,
      ENTREGADO: 0,
      CANCELADO: 0,
    };
    orders.forEach((o) => {
      statusCounts[o.status] = (statusCounts[o.status] || 0) + 1;
    });

    const paymentMap = new Map<string, { count: number; revenue: number }>();
    activeOrders.forEach((o) => {
      const curr = paymentMap.get(o.paymentMethod) || { count: 0, revenue: 0 };
      curr.count += 1;
      curr.revenue += o.total;
      paymentMap.set(o.paymentMethod, curr);
    });

    const catRows = db
      .prepare(
        `SELECT COALESCE(p.category, 'SABORES') as category,
                SUM(oi.quantity) as units,
                SUM(oi.lineTotal) as revenue
         FROM order_items oi
         JOIN orders o ON o.id = oi.orderId
         LEFT JOIN products p ON p.id = oi.productId
         WHERE o.status != 'CANCELADO'
         GROUP BY COALESCE(p.category, 'SABORES')
         ORDER BY revenue DESC`,
      )
      .all() as Array<{ category: string; units: number; revenue: number }>;

    const topProductRows = db
      .prepare(
        `SELECT oi.productName as name,
                SUM(oi.quantity) as units,
                SUM(oi.lineTotal) as revenue
         FROM order_items oi
         JOIN orders o ON o.id = oi.orderId
         WHERE o.status != 'CANCELADO'
         GROUP BY oi.productName
         ORDER BY units DESC, revenue DESC
         LIMIT 6`,
      )
      .all() as Array<{ name: string; units: number; revenue: number }>;

    return {
      orders,
      metrics: {
        totalOrders: orders.length,
        pendingOrders: pendingCount,
        deliveredOrders: statusCounts.ENTREGADO,
        cancelledOrders: statusCounts.CANCELADO,
        totalRevenue,
        byStatus: Object.entries(statusCounts).map(([label, count]) => ({
          label,
          count,
        })),
        byPaymentMethod: Array.from(paymentMap.entries()).map(
          ([label, vals]) => ({
            label,
            count: vals.count,
            revenue: vals.revenue,
          }),
        ),
        byCategory: catRows.map((c) => ({
          label: c.category,
          units: Number(c.units || 0),
          revenue: Number(c.revenue || 0),
        })),
        topProducts: topProductRows.map((p) => ({
          name: p.name,
          units: Number(p.units || 0),
          revenue: Number(p.revenue || 0),
        })),
      },
    };
  }

  async generateSalesReportPdf(): Promise<Buffer> {
    const { orders, metrics } = this.getAllAdmin();
    const db = this.dbService.getConnection();
    const products = db
      .prepare('SELECT name, category, price, stock, active FROM products ORDER BY id ASC')
      .all() as Array<{
      name: string;
      category: string;
      price: number;
      stock: number;
      active: number;
    }>;

    return buildSalesReportPdf({
      orders,
      metrics,
      products: products.map((p) => ({ ...p, active: p.active === 1 })),
    });
  }

  async generateReceiptPdf(
    orderId: number,
    requester: { sub: number; role: 'CUSTOMER' | 'ADMIN' },
  ): Promise<Buffer> {
    const db = this.dbService.getConnection();
    const row = db
      .prepare('SELECT * FROM orders WHERE id = ?')
      .get(orderId) as unknown as OrderRow | undefined;

    if (!row) {
      throw new NotFoundException('Pedido no encontrado');
    }
    if (requester.role !== 'ADMIN' && row.userId !== requester.sub) {
      throw new ForbiddenException('No tienes acceso a este comprobante');
    }

    const hydrated = this.hydrateOrder(row);
    return buildOrderReceiptPdf(hydrated);
  }

  updateStatus(orderId: number, dto: UpdateOrderStatusDto) {
    const db = this.dbService.getConnection();

    return this.dbService.runInTransaction(() => {
      const current = db
        .prepare('SELECT * FROM orders WHERE id = ?')
        .get(orderId) as unknown as OrderRow | undefined;

      if (!current) {
        throw new NotFoundException('Pedido no encontrado');
      }

      if (current.status === 'CANCELADO' && dto.status !== 'CANCELADO') {
        throw new BadRequestException(
          'Un pedido cancelado no puede reactivarse',
        );
      }

      if (dto.status === 'CANCELADO' && current.status !== 'CANCELADO') {
        this.restoreStockForOrder(orderId);
      }

      const estimated =
        dto.status === 'EN_CAMINO'
          ? 12
          : dto.status === 'ENTREGADO'
            ? 0
            : current.estimatedMinutes;

      db.prepare(
        `UPDATE orders SET status = ?, estimatedMinutes = ?, updatedAt = datetime('now') WHERE id = ?`,
      ).run(dto.status, estimated, orderId);

      const updated = db
        .prepare('SELECT * FROM orders WHERE id = ?')
        .get(orderId) as unknown as OrderRow;

      return this.hydrateOrder(updated);
    });
  }

  cancelByCustomer(orderId: number, userId: number) {
    const db = this.dbService.getConnection();

    return this.dbService.runInTransaction(() => {
      const current = db
        .prepare('SELECT * FROM orders WHERE id = ?')
        .get(orderId) as unknown as OrderRow | undefined;

      if (!current) {
        throw new NotFoundException('Pedido no encontrado');
      }
      if (current.userId !== userId) {
        throw new ForbiddenException('Este pedido no pertenece a tu cuenta');
      }
      if (current.status !== 'RECIBIDO') {
        throw new BadRequestException(
          'Solo puedes cancelar pedidos que aún estén en estado RECIBIDO',
        );
      }

      this.restoreStockForOrder(orderId);

      db.prepare(
        `UPDATE orders SET status = 'CANCELADO', estimatedMinutes = 0, updatedAt = datetime('now') WHERE id = ?`,
      ).run(orderId);

      const updated = db
        .prepare('SELECT * FROM orders WHERE id = ?')
        .get(orderId) as unknown as OrderRow;

      return this.hydrateOrder(updated);
    });
  }

  private restoreStockForOrder(orderId: number): void {
    const db = this.dbService.getConnection();
    const items = db
      .prepare('SELECT productId, quantity FROM order_items WHERE orderId = ?')
      .all(orderId) as Array<{ productId: number | null; quantity: number }>;

    const restoreStmt = db.prepare(
      'UPDATE products SET stock = stock + ? WHERE id = ?',
    );
    for (const item of items) {
      if (item.productId) {
        restoreStmt.run(item.quantity, item.productId);
      }
    }
  }
}
