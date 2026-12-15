import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PoolClient } from 'pg';
import { DatabaseService } from '../database/postgres-database.service';
import {
  CreateOrderDto,
  OrderStatus,
  UpdateOrderStatusDto,
} from './dto/orders.dto';
import { buildOrderReceiptPdf, buildSalesReportPdf } from './orders.report';

const DELIVERY_FEE = 12;
const FREE_SHIPPING_THRESHOLD = 120;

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

  private async hydrateOrder(row: OrderRow, client?: PoolClient) {
    const items = await this.dbService.query<OrderItemRow>(
      'SELECT * FROM order_items WHERE orderId = ? ORDER BY id ASC',
      [row.id],
      client,
    );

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

  async create(dto: CreateOrderDto, userId: number | null) {
    return this.dbService.withTransaction(async (client) => {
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
          const product = await this.dbService.queryOne<ProductRow>(
            'SELECT id, name, price, stock, active FROM products WHERE id = ? FOR UPDATE',
            [reqItem.productId],
            client,
          );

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

          await this.dbService.execute(
            'UPDATE products SET stock = stock - ? WHERE id = ?',
            [reqItem.quantity, product.id],
            client,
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
          const flavor = await this.dbService.queryOne<FlavorRow>(
            'SELECT id, name, unitPrice, available FROM flavors WHERE id = ?',
            [reqItem.flavorId],
            client,
          );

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
        const coupon = await this.dbService.queryOne<CouponRow>(
          'SELECT * FROM coupons WHERE code = ? AND active = 1',
          [normalized],
          client,
        );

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

      await this.dbService.execute(
        'SELECT pg_advisory_xact_lock(?)',
        [73140291],
        client,
      );
      const countRow = await this.dbService.queryOne<{ count: number }>(
        'SELECT COUNT(*)::int as count FROM orders',
        [],
        client,
      );
      if (!countRow) {
        throw new Error('Unable to count existing orders');
      }
      const orderCode = `PNG-2026-${String(countRow.count + 1).padStart(4, '0')}`;

      const orderRes = await this.dbService.queryOne<{ id: number }>(`
        INSERT INTO orders (
          orderCode, userId, customerName, customerEmail, customerPhone,
          deliveryAddress, paymentMethod, notes, couponCode,
          subtotal, discountAmount, deliveryFee, total, status, estimatedMinutes
        )
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'RECIBIDO', 35)
        RETURNING id
      `, [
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
      ], client);
      if (!orderRes) {
        throw new Error('PostgreSQL did not return the created order ID');
      }

      const orderId = orderRes.id;
      const insertItem = `
        INSERT INTO order_items (orderId, productId, productName, unitPrice, quantity, selectedFlavorsJson, lineTotal)
        VALUES (?, ?, ?, ?, ?, ?, ?)
      `;

      for (const item of preparedItems) {
        await this.dbService.execute(
          insertItem,
          [
            orderId,
            item.productId,
            item.productName,
            item.unitPrice,
            item.quantity,
            JSON.stringify(item.selectedFlavors),
            item.lineTotal,
          ],
          client,
        );
      }

      const created = await this.dbService.queryOne<OrderRow>(
        'SELECT * FROM orders WHERE id = ?',
        [orderId],
        client,
      );
      if (!created) {
        throw new Error('Created order could not be loaded');
      }

      return this.hydrateOrder(created, client);
    });
  }

  async getByUser(userId: number) {
    const rows = await this.dbService.query<OrderRow>(
      'SELECT * FROM orders WHERE userId = ? ORDER BY id DESC',
      [userId],
    );

    return Promise.all(rows.map((row) => this.hydrateOrder(row)));
  }

  async trackByCode(orderCode: string) {
    const row = await this.dbService.queryOne<OrderRow>(
      'SELECT * FROM orders WHERE UPPER(orderCode) = UPPER(?)',
      [orderCode.trim()],
    );

    if (!row) {
      throw new NotFoundException(
        `No encontramos ningún pedido con el código "${orderCode}"`,
      );
    }

    const hydrated = await this.hydrateOrder(row);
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

  async getAllAdmin() {
    const rows = await this.dbService.query<OrderRow>(
      'SELECT * FROM orders ORDER BY id DESC',
    );

    const orders = await Promise.all(rows.map((row) => this.hydrateOrder(row)));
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

    const catRows = await this.dbService.query<{
      category: string;
      units: number;
      revenue: number;
    }>(`
      SELECT COALESCE(p.category, 'SABORES') as category,
             SUM(oi.quantity) as units,
             SUM(oi.lineTotal) as revenue
      FROM order_items oi
      JOIN orders o ON o.id = oi.orderId
      LEFT JOIN products p ON p.id = oi.productId
      WHERE o.status != 'CANCELADO'
      GROUP BY COALESCE(p.category, 'SABORES')
      ORDER BY revenue DESC
    `);

    const topProductRows = await this.dbService.query<{
      name: string;
      units: number;
      revenue: number;
    }>(`
      SELECT oi.productName as name,
             SUM(oi.quantity) as units,
             SUM(oi.lineTotal) as revenue
      FROM order_items oi
      JOIN orders o ON o.id = oi.orderId
      WHERE o.status != 'CANCELADO'
      GROUP BY oi.productName
      ORDER BY units DESC, revenue DESC
      LIMIT 6
    `);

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
    const { orders, metrics } = await this.getAllAdmin();
    const products = await this.dbService.query<{
      name: string;
      category: string;
      price: number;
      stock: number;
      active: number;
    }>(
      'SELECT name, category, price, stock, active FROM products ORDER BY id ASC',
    );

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
    const row = await this.dbService.queryOne<OrderRow>(
      'SELECT * FROM orders WHERE id = ?',
      [orderId],
    );

    if (!row) {
      throw new NotFoundException('Pedido no encontrado');
    }
    if (requester.role !== 'ADMIN' && row.userId !== requester.sub) {
      throw new ForbiddenException('No tienes acceso a este comprobante');
    }

    const hydrated = await this.hydrateOrder(row);
    return buildOrderReceiptPdf(hydrated);
  }

  updateStatus(orderId: number, dto: UpdateOrderStatusDto) {
    return this.dbService.withTransaction(async (client) => {
      const current = await this.dbService.queryOne<OrderRow>(
        'SELECT * FROM orders WHERE id = ? FOR UPDATE',
        [orderId],
        client,
      );

      if (!current) {
        throw new NotFoundException('Pedido no encontrado');
      }

      if (current.status === 'CANCELADO' && dto.status !== 'CANCELADO') {
        throw new BadRequestException(
          'Un pedido cancelado no puede reactivarse',
        );
      }

      if (dto.status === 'CANCELADO' && current.status !== 'CANCELADO') {
        await this.restoreStockForOrder(orderId, client);
      }

      const estimated =
        dto.status === 'EN_CAMINO'
          ? 12
          : dto.status === 'ENTREGADO'
            ? 0
            : current.estimatedMinutes;

      await this.dbService.execute(
        `UPDATE orders SET status = ?, estimatedMinutes = ?, updatedAt = CURRENT_TIMESTAMP::text WHERE id = ?`,
        [dto.status, estimated, orderId],
        client,
      );

      const updated = await this.dbService.queryOne<OrderRow>(
        'SELECT * FROM orders WHERE id = ?',
        [orderId],
        client,
      );
      if (!updated) {
        throw new NotFoundException('Pedido actualizado no encontrado');
      }

      return this.hydrateOrder(updated, client);
    });
  }

  cancelByCustomer(orderId: number, userId: number) {
    return this.dbService.withTransaction(async (client) => {
      const current = await this.dbService.queryOne<OrderRow>(
        'SELECT * FROM orders WHERE id = ? FOR UPDATE',
        [orderId],
        client,
      );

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

      await this.restoreStockForOrder(orderId, client);

      await this.dbService.execute(
        `UPDATE orders SET status = 'CANCELADO', estimatedMinutes = 0, updatedAt = CURRENT_TIMESTAMP::text WHERE id = ?`,
        [orderId],
        client,
      );

      const updated = await this.dbService.queryOne<OrderRow>(
        'SELECT * FROM orders WHERE id = ?',
        [orderId],
        client,
      );
      if (!updated) {
        throw new NotFoundException('Pedido actualizado no encontrado');
      }

      return this.hydrateOrder(updated, client);
    });
  }

  private async restoreStockForOrder(
    orderId: number,
    client: PoolClient,
  ): Promise<void> {
    const items = await this.dbService.query<{
      productId: number | null;
      quantity: number;
    }>(
      'SELECT productId, quantity FROM order_items WHERE orderId = ?',
      [orderId],
      client,
    );

    for (const item of items) {
      if (item.productId) {
        await this.dbService.execute(
          'UPDATE products SET stock = stock + ? WHERE id = ?',
          [item.quantity, item.productId],
          client,
        );
      }
    }
  }
}
