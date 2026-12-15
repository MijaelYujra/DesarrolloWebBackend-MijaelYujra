import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { DatabaseService } from '../database/postgres-database.service';
import {
  CreateProductDto,
  UpdateProductDto,
  ValidateCouponDto,
} from './dto/catalog.dto';

export interface ProductRecord {
  id: number;
  slug: string;
  name: string;
  category: 'SALADO' | 'DULCE' | 'ESPECIAL' | 'COMBO';
  tag: string;
  badge: string;
  price: number;
  description: string;
  emoji: string;
  accent: string;
  imageUrl: string;
  features: string[];
  featured: boolean;
  stock: number;
  active: boolean;
  createdAt: string;
}

interface RawProductRow {
  id: number;
  slug: string;
  name: string;
  category: 'SALADO' | 'DULCE' | 'ESPECIAL' | 'COMBO';
  tag: string;
  badge: string;
  price: number;
  description: string;
  emoji: string;
  accent: string;
  imageUrl: string;
  featuresJson: string;
  featured: number;
  stock: number;
  active: number;
  createdAt: string;
}

export interface FlavorRow {
  id: number;
  groupKey: 'salados' | 'dulces' | 'especiales';
  groupTitle: string;
  groupSubtitle: string;
  name: string;
  description: string;
  unitPrice: number;
  available: number;
}

export interface CouponRow {
  code: string;
  discountPercent: number;
  minSubtotal: number;
  description: string;
  active: number;
}

@Injectable()
export class CatalogService {
  constructor(private readonly dbService: DatabaseService) {}

  private mapProduct(row: RawProductRow): ProductRecord {
    let features: string[] = [];
    try {
      features = JSON.parse(row.featuresJson) as string[];
    } catch {
      features = [];
    }
    return {
      id: row.id,
      slug: row.slug,
      name: row.name,
      category: row.category,
      tag: row.tag,
      badge: row.badge,
      price: row.price,
      description: row.description,
      emoji: row.emoji,
      accent: row.accent,
      imageUrl: row.imageUrl || '',
      features,
      featured: row.featured === 1,
      stock: row.stock,
      active: row.active === 1,
      createdAt: row.createdAt,
    };
  }

  private slugify(name: string): string {
    return name
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/(^-|-$)/g, '');
  }

  async getProducts(filters?: {
    category?: string;
    search?: string;
    includeInactive?: boolean;
  }): Promise<ProductRecord[]> {
    const conditions: string[] = [];
    const params: Array<string | number> = [];

    if (!filters?.includeInactive) {
      conditions.push('active = 1');
    }

    if (filters?.category && filters.category !== 'ALL') {
      conditions.push('category = ?');
      params.push(filters.category.toUpperCase());
    }

    if (filters?.search && filters.search.trim().length > 0) {
      conditions.push('(LOWER(name) LIKE ? OR LOWER(description) LIKE ?)');
      const term = `%${filters.search.trim().toLowerCase()}%`;
      params.push(term, term);
    }

    const whereClause =
      conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

    const rows = await this.dbService.query<RawProductRow>(
      `SELECT * FROM products ${whereClause} ORDER BY featured DESC, id ASC`,
      params,
    );

    return rows.map((row) => this.mapProduct(row));
  }

  async getProductById(id: number): Promise<ProductRecord> {
    const row = await this.dbService.queryOne<RawProductRow>(
      'SELECT * FROM products WHERE id = ?',
      [id],
    );

    if (!row) {
      throw new NotFoundException('Producto no encontrado');
    }

    return this.mapProduct(row);
  }

  async createProduct(dto: CreateProductDto): Promise<ProductRecord> {
    const baseSlug = this.slugify(dto.name);
    const slug = `${baseSlug}-${Date.now().toString(36)}`;

    const created = await this.dbService.queryOne<{ id: number }>(
      `INSERT INTO products (slug, name, category, tag, badge, price, description, emoji, accent, imageUrl, featuresJson, featured, stock)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
       RETURNING id`,
      [
        slug,
        dto.name.trim(),
        dto.category,
        dto.tag.trim(),
        (dto.badge || '').trim(),
        dto.price,
        dto.description.trim(),
        dto.emoji || '🥐',
        dto.accent || 'orange',
        (dto.imageUrl || '').trim(),
        JSON.stringify(dto.features || []),
        dto.featured ? 1 : 0,
        dto.stock ?? 25,
      ],
    );

    if (!created) {
      throw new Error('PostgreSQL did not return the created product ID');
    }
    return this.getProductById(created.id);
  }

  async updateProduct(
    id: number,
    dto: UpdateProductDto,
  ): Promise<ProductRecord> {
    const current = await this.getProductById(id);

    await this.dbService.execute(
      `UPDATE products
       SET name = ?, category = ?, tag = ?, badge = ?, price = ?, description = ?,
           emoji = ?, accent = ?, imageUrl = ?, featuresJson = ?, featured = ?, stock = ?, active = ?
       WHERE id = ?`,
      [
        dto.name !== undefined ? dto.name.trim() : current.name,
        dto.category ?? current.category,
        dto.tag !== undefined ? dto.tag.trim() : current.tag,
        dto.badge !== undefined ? dto.badge.trim() : current.badge,
        dto.price ?? current.price,
        dto.description !== undefined
          ? dto.description.trim()
          : current.description,
        dto.emoji ?? current.emoji,
        dto.accent ?? current.accent,
        dto.imageUrl !== undefined ? dto.imageUrl.trim() : current.imageUrl,
        JSON.stringify(dto.features ?? current.features),
        dto.featured !== undefined
          ? dto.featured
            ? 1
            : 0
          : current.featured
            ? 1
            : 0,
        dto.stock ?? current.stock,
        dto.active !== undefined ? (dto.active ? 1 : 0) : current.active ? 1 : 0,
        id,
      ],
    );

    return this.getProductById(id);
  }

  async deleteProduct(id: number): Promise<{ deleted: boolean; id: number }> {
    await this.getProductById(id);
    await this.dbService.execute('UPDATE products SET active = 0 WHERE id = ?', [
      id,
    ]);
    return { deleted: true, id };
  }

  async getFlavors(): Promise<{
    groups: Array<{
      key: string;
      title: string;
      subtitle: string;
      items: Array<{
        id: number;
        name: string;
        description: string;
        unitPrice: number;
      }>;
    }>;
    items: FlavorRow[];
  }> {
    const rows = await this.dbService.query<FlavorRow>(
      'SELECT * FROM flavors WHERE available = 1 ORDER BY id ASC',
    );

    const groupMap = new Map<
      string,
      {
        key: string;
        title: string;
        subtitle: string;
        items: Array<{
          id: number;
          name: string;
          description: string;
          unitPrice: number;
        }>;
      }
    >();

    for (const row of rows) {
      if (!groupMap.has(row.groupKey)) {
        groupMap.set(row.groupKey, {
          key: row.groupKey,
          title: row.groupTitle,
          subtitle: row.groupSubtitle,
          items: [],
        });
      }
      groupMap.get(row.groupKey)!.items.push({
        id: row.id,
        name: row.name,
        description: row.description,
        unitPrice: row.unitPrice,
      });
    }

    return {
      groups: Array.from(groupMap.values()),
      items: rows,
    };
  }

  async validateCoupon(dto: ValidateCouponDto) {
    const normalized = dto.code.trim().toUpperCase();
    const coupon = await this.dbService.queryOne<CouponRow>(
      'SELECT * FROM coupons WHERE code = ? AND active = 1',
      [normalized],
    );

    if (!coupon) {
      throw new BadRequestException('Cupón no válido o expirado');
    }

    if (dto.subtotal < coupon.minSubtotal) {
      throw new BadRequestException(
        `Este cupón requiere un pedido mínimo de Bs. ${coupon.minSubtotal.toLocaleString('es-BO')}`,
      );
    }

    const discountAmount = Math.round(
      (dto.subtotal * coupon.discountPercent) / 100,
    );

    return {
      valid: true,
      code: coupon.code,
      discountPercent: coupon.discountPercent,
      discountAmount,
      description: coupon.description,
    };
  }

  getPublicCoupons(): Promise<
    Array<Pick<CouponRow, 'code' | 'discountPercent' | 'minSubtotal' | 'description'>>
  > {
    return this.dbService.query<
      Pick<CouponRow, 'code' | 'discountPercent' | 'minSubtotal' | 'description'>
    >(
      'SELECT code, discountPercent, minSubtotal, description FROM coupons WHERE active = 1',
    );
  }

  async getStorefrontOverview() {
    const [products, flavors, coupons] = await Promise.all([
      this.getProducts(),
      this.getFlavors(),
      this.getPublicCoupons(),
    ]);

    return {
      products,
      featuredProducts: products.filter((p) => p.featured),
      combos: products.filter((p) => p.category === 'COMBO'),
      flavors,
      coupons,
      deliveryConfig: {
        standardFee: 12,
        freeShippingThreshold: 120,
        estimatedMinutes: 35,
      },
    };
  }
}
