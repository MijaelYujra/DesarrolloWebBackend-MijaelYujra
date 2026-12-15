import { Injectable, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { DatabaseSync } from 'node:sqlite';
import * as fs from 'node:fs';
import * as path from 'node:path';
import * as bcrypt from 'bcryptjs';

@Injectable()
export class DatabaseService implements OnModuleInit, OnModuleDestroy {
  private db!: DatabaseSync;

  onModuleInit(): void {
    const dbPath =
      process.env.DB_PATH || path.join(process.cwd(), 'data', 'pingui.db');

    if (dbPath !== ':memory:') {
      const dir = path.dirname(dbPath);
      if (!fs.existsSync(dir)) {
        fs.mkdirSync(dir, { recursive: true });
      }
    }

    this.db = new DatabaseSync(dbPath);
    this.db.exec('PRAGMA foreign_keys = ON;');
    this.initSchema();
    this.seedDefaults();
  }

  onModuleDestroy(): void {
    if (this.db) {
      this.db.close();
    }
  }

  getConnection(): DatabaseSync {
    return this.db;
  }

  runInTransaction<T>(fn: () => T): T {
    this.db.exec('BEGIN');
    try {
      const result = fn();
      this.db.exec('COMMIT');
      return result;
    } catch (error) {
      this.db.exec('ROLLBACK');
      throw error;
    }
  }

  private initSchema(): void {
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS users (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT NOT NULL,
        email TEXT NOT NULL UNIQUE,
        passwordHash TEXT NOT NULL,
        phone TEXT NOT NULL DEFAULT '',
        defaultAddress TEXT NOT NULL DEFAULT '',
        role TEXT NOT NULL DEFAULT 'CUSTOMER' CHECK (role IN ('CUSTOMER', 'ADMIN')),
        failedLoginAttempts INTEGER NOT NULL DEFAULT 0,
        lockedUntil TEXT NULL,
        createdAt TEXT NOT NULL DEFAULT (datetime('now'))
      );

      CREATE TABLE IF NOT EXISTS products (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        slug TEXT NOT NULL UNIQUE,
        name TEXT NOT NULL,
        category TEXT NOT NULL CHECK (category IN ('SALADO', 'DULCE', 'ESPECIAL', 'COMBO')),
        tag TEXT NOT NULL,
        badge TEXT NOT NULL DEFAULT '',
        price INTEGER NOT NULL CHECK (price >= 0),
        description TEXT NOT NULL,
        emoji TEXT NOT NULL DEFAULT '🥐',
        accent TEXT NOT NULL DEFAULT 'orange',
        imageUrl TEXT NOT NULL DEFAULT '',
        featuresJson TEXT NOT NULL DEFAULT '[]',
        featured INTEGER NOT NULL DEFAULT 0,
        stock INTEGER NOT NULL DEFAULT 25,
        active INTEGER NOT NULL DEFAULT 1,
        createdAt TEXT NOT NULL DEFAULT (datetime('now'))
      );

      CREATE TABLE IF NOT EXISTS flavors (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        groupKey TEXT NOT NULL CHECK (groupKey IN ('salados', 'dulces', 'especiales')),
        groupTitle TEXT NOT NULL,
        groupSubtitle TEXT NOT NULL,
        name TEXT NOT NULL UNIQUE,
        description TEXT NOT NULL,
        unitPrice INTEGER NOT NULL DEFAULT 12,
        available INTEGER NOT NULL DEFAULT 1
      );

      CREATE TABLE IF NOT EXISTS coupons (
        code TEXT PRIMARY KEY,
        discountPercent INTEGER NOT NULL CHECK (discountPercent > 0 AND discountPercent <= 80),
        minSubtotal INTEGER NOT NULL DEFAULT 0,
        description TEXT NOT NULL,
        active INTEGER NOT NULL DEFAULT 1
      );

      CREATE TABLE IF NOT EXISTS orders (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        orderCode TEXT NOT NULL UNIQUE,
        userId INTEGER NULL REFERENCES users(id) ON DELETE SET NULL,
        customerName TEXT NOT NULL,
        customerEmail TEXT NOT NULL,
        customerPhone TEXT NOT NULL,
        deliveryAddress TEXT NOT NULL,
        paymentMethod TEXT NOT NULL CHECK (paymentMethod IN ('EFECTIVO', 'QR', 'TARJETA')),
        notes TEXT NOT NULL DEFAULT '',
        couponCode TEXT NULL,
        subtotal INTEGER NOT NULL,
        discountAmount INTEGER NOT NULL DEFAULT 0,
        deliveryFee INTEGER NOT NULL DEFAULT 0,
        total INTEGER NOT NULL,
        status TEXT NOT NULL DEFAULT 'RECIBIDO' CHECK (status IN ('RECIBIDO', 'EN_PREPARACION', 'EN_CAMINO', 'ENTREGADO', 'CANCELADO')),
        estimatedMinutes INTEGER NOT NULL DEFAULT 35,
        createdAt TEXT NOT NULL DEFAULT (datetime('now')),
        updatedAt TEXT NOT NULL DEFAULT (datetime('now'))
      );

      CREATE TABLE IF NOT EXISTS order_items (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        orderId INTEGER NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
        productId INTEGER NULL REFERENCES products(id) ON DELETE SET NULL,
        productName TEXT NOT NULL,
        unitPrice INTEGER NOT NULL,
        quantity INTEGER NOT NULL CHECK (quantity > 0),
        selectedFlavorsJson TEXT NOT NULL DEFAULT '[]',
        lineTotal INTEGER NOT NULL
      );

      CREATE TABLE IF NOT EXISTS reviews (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        userId INTEGER NULL REFERENCES users(id) ON DELETE SET NULL,
        authorName TEXT NOT NULL,
        tag TEXT NOT NULL DEFAULT 'Cliente verificado',
        rating INTEGER NOT NULL CHECK (rating >= 1 AND rating <= 5),
        comment TEXT NOT NULL,
        verifiedPurchase INTEGER NOT NULL DEFAULT 0,
        createdAt TEXT NOT NULL DEFAULT (datetime('now'))
      );

      CREATE TABLE IF NOT EXISTS captchas (
        id TEXT PRIMARY KEY,
        answer TEXT NOT NULL,
        expiresAt INTEGER NOT NULL
      );

      CREATE TABLE IF NOT EXISTS password_resets (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        userId INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        code TEXT NOT NULL,
        expiresAt INTEGER NOT NULL,
        used INTEGER NOT NULL DEFAULT 0,
        createdAt TEXT NOT NULL DEFAULT (datetime('now'))
      );

      CREATE TABLE IF NOT EXISTS access_logs (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        userId INTEGER NULL REFERENCES users(id) ON DELETE SET NULL,
        userEmail TEXT NOT NULL,
        userName TEXT NOT NULL,
        ip TEXT NOT NULL,
        event TEXT NOT NULL CHECK (event IN ('INGRESO', 'SALIDA', 'INTENTO_FALLIDO', 'BLOQUEO')),
        browser TEXT NOT NULL,
        userAgent TEXT NOT NULL DEFAULT '',
        createdAt TEXT NOT NULL DEFAULT (datetime('now'))
      );
    `);

    const userCols = this.db
      .prepare('PRAGMA table_info(users)')
      .all() as Array<{ name: string }>;
    if (!userCols.some((col) => col.name === 'failedLoginAttempts')) {
      this.db.exec(
        `ALTER TABLE users ADD COLUMN failedLoginAttempts INTEGER NOT NULL DEFAULT 0`,
      );
    }
    if (!userCols.some((col) => col.name === 'lockedUntil')) {
      this.db.exec(`ALTER TABLE users ADD COLUMN lockedUntil TEXT NULL`);
    }

    const productCols = this.db
      .prepare('PRAGMA table_info(products)')
      .all() as Array<{ name: string }>;
    if (!productCols.some((col) => col.name === 'imageUrl')) {
      this.db.exec(
        `ALTER TABLE products ADD COLUMN imageUrl TEXT NOT NULL DEFAULT ''`,
      );
    }

    const ordersSchema = this.db
      .prepare(
        `SELECT sql FROM sqlite_master WHERE type='table' AND name='orders'`,
      )
      .get() as { sql?: string } | undefined;
    if (ordersSchema?.sql && ordersSchema.sql.includes("'NEQUI'")) {
      this.db.exec(`
        PRAGMA foreign_keys = OFF;
        BEGIN;
        CREATE TABLE orders_new (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          orderCode TEXT NOT NULL UNIQUE,
          userId INTEGER NULL REFERENCES users(id) ON DELETE SET NULL,
          customerName TEXT NOT NULL,
          customerEmail TEXT NOT NULL,
          customerPhone TEXT NOT NULL,
          deliveryAddress TEXT NOT NULL,
          paymentMethod TEXT NOT NULL CHECK (paymentMethod IN ('EFECTIVO', 'QR', 'TARJETA')),
          notes TEXT NOT NULL DEFAULT '',
          couponCode TEXT NULL,
          subtotal INTEGER NOT NULL,
          discountAmount INTEGER NOT NULL DEFAULT 0,
          deliveryFee INTEGER NOT NULL DEFAULT 0,
          total INTEGER NOT NULL,
          status TEXT NOT NULL DEFAULT 'RECIBIDO' CHECK (status IN ('RECIBIDO', 'EN_PREPARACION', 'EN_CAMINO', 'ENTREGADO', 'CANCELADO')),
          estimatedMinutes INTEGER NOT NULL DEFAULT 35,
          createdAt TEXT NOT NULL DEFAULT (datetime('now')),
          updatedAt TEXT NOT NULL DEFAULT (datetime('now'))
        );
        INSERT INTO orders_new SELECT
          id, orderCode, userId, customerName, customerEmail, customerPhone,
          deliveryAddress,
          CASE WHEN paymentMethod = 'NEQUI' THEN 'QR' ELSE paymentMethod END,
          notes, couponCode, subtotal, discountAmount, deliveryFee, total,
          status, estimatedMinutes, createdAt, updatedAt
        FROM orders;
        DROP TABLE orders;
        ALTER TABLE orders_new RENAME TO orders;
        COMMIT;
        PRAGMA foreign_keys = ON;
      `);
    }
  }

  private seedDefaults(): void {
    const userCount = this.db
      .prepare('SELECT COUNT(*) as count FROM users')
      .get() as { count: number };

    if (userCount.count === 0) {
      const insertUser = this.db.prepare(`
        INSERT INTO users (name, email, passwordHash, phone, defaultAddress, role)
        VALUES (?, ?, ?, ?, ?, ?)
      `);
      insertUser.run(
        'Camila Mendoza',
        'cliente@pinguicomidas.com',
        bcrypt.hashSync('Pingui123!', 10),
        '+591 71234567',
        'Av. 6 de Agosto # 2450, Sopocachi',
        'CUSTOMER',
      );
      insertUser.run(
        'Chef Mijael (Admin)',
        'admin@pinguicomidas.com',
        bcrypt.hashSync('AdminPingui123!', 10),
        '+591 76543210',
        'Obrador Central Pingüi, Av. 16 de Julio # 1490, La Paz',
        'ADMIN',
      );
    }

    const productCount = this.db
      .prepare('SELECT COUNT(*) as count FROM products')
      .get() as { count: number };

    if (productCount.count === 0) {
      const insertProduct = this.db.prepare(`
        INSERT INTO products (slug, name, category, tag, badge, price, description, emoji, accent, featuresJson, featured, stock)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `);

      const initialProducts = [
        [
          'bocadillo-crunch',
          'Bocadillo Crunch',
          'SALADO',
          'Salado',
          'Top Ventas',
          15,
          'Pollo crujiente, queso derretido y sazón dorada que hace pedir más.',
          '🍗',
          'orange',
          JSON.stringify(['Masa hojaldrada crocante', 'Pollo desmechado especiado', 'Queso doble crema']),
          1,
          40,
        ],
        [
          'box-pingui',
          'Box Pingüi',
          'COMBO',
          'Combo',
          'Curado por nosotros',
          65,
          'Selección premium con 6 bocadillos salados y dulces + 2 salsas de la casa para disfrutar con amigos.',
          '📦',
          'blue',
          JSON.stringify(['6 bocadillos mixtos', '2 salsas artesanales', 'Empaque térmico premium']),
          1,
          30,
        ],
        [
          'dulce-tentacion',
          'Dulce Tentación',
          'DULCE',
          'Dulce',
          'Favorito Dulce',
          12,
          'Dulce de leche artesanal con textura suave, masa tibia y toque casero de canela.',
          '🍯',
          'gold',
          JSON.stringify(['Arepa/masa dulce tibia', 'Dulce de leche caramelizado', 'Azúcar pulverizada y canela']),
          1,
          35,
        ],
        [
          'chef-del-dia',
          'Chef del Día',
          'ESPECIAL',
          'Especial',
          'Edición Obrador',
          18,
          'Una propuesta artesanal con carne ahumada, reducción balsámica y visión gourmet.',
          '👨‍🍳',
          'dark',
          JSON.stringify(['Receta rotativa semanal', 'Hierbas frescas de huerta', 'Salsa secreta del chef']),
          1,
          20,
        ],
        [
          'combo-clasico',
          'Combo Clásico',
          'COMBO',
          'Combo',
          'Más pedido',
          28,
          '2 bocadillos a elección + bebida refrescante + salsas artesanales para disfrutar en cualquier momento.',
          '🥤',
          'orange',
          JSON.stringify(['2 bocadillos artesanales', '1 bebida fría 400ml', '2 salsas premium']),
          0,
          45,
        ],
        [
          'combo-familiar',
          'Combo Familiar',
          'COMBO',
          'Combo',
          'Ideal para grupo',
          78,
          'Una opción completa para reuniones con 8 porciones surtidas, bebidas y variedad de sabores.',
          '🎉',
          'blue',
          JSON.stringify(['8 porciones surtidas', '2 bebidas familiares', '4 salsas de obrador']),
          0,
          25,
        ],
        [
          'trio-salado-artesanal',
          'Trío Salado Artesanal',
          'SALADO',
          'Salado',
          'Para picar',
          32,
          'Tres mini bocadillos recién horneados: queso y cebolla, jamón artesanal y ajo con perejil.',
          '🥐',
          'orange',
          JSON.stringify(['3 unidades recién salidas', 'Salsa de ajo asado', 'Crujiente por fuera']),
          0,
          30,
        ],
        [
          'box-dulce-pasion',
          'Box Dulce Pasión',
          'DULCE',
          'Dulce',
          'Nuevo',
          55,
          'Caja de 6 bocadillos dulces surtidos con chocolate belga, frutos rojos y dulce de leche.',
          '🍫',
          'gold',
          JSON.stringify(['6 unidades dulces', 'Dip de chocolate tibio', 'Ideal para regalar']),
          0,
          22,
        ],
      ];

      for (const p of initialProducts) {
        insertProduct.run(...(p as [string, string, string, string, string, number, string, string, string, string, number, number]));
      }
    }

    const defaultProductImages: Record<string, string> = {
      'bocadillo-crunch': '/images/products/bocadillo-crunch.jpg',
      'box-pingui': '/images/products/box-pingui.jpg',
      'dulce-tentacion': '/images/products/dulce-tentacion.jpg',
      'chef-del-dia': '/images/products/chef-del-dia.jpg',
      'combo-clasico': '/images/products/combo-clasico.jpg',
      'combo-familiar': '/images/products/combo-familiar.jpg',
      'trio-salado-artesanal': '/images/products/trio-salado-artesanal.jpg',
      'box-dulce-pasion': '/images/products/box-dulce-pasion.jpg',
    };
    const updateImgStmt = this.db.prepare(
      `UPDATE products SET imageUrl = ? WHERE slug = ? AND (imageUrl IS NULL OR imageUrl = '' OR imageUrl LIKE '/images/products/%.png')`,
    );
    for (const [slug, url] of Object.entries(defaultProductImages)) {
      updateImgStmt.run(url, slug);
    }

    const flavorCount = this.db
      .prepare('SELECT COUNT(*) as count FROM flavors')
      .get() as { count: number };

    if (flavorCount.count === 0) {
      const insertFlavor = this.db.prepare(`
        INSERT INTO flavors (groupKey, groupTitle, groupSubtitle, name, description, unitPrice)
        VALUES (?, ?, ?, ?, ?, ?)
      `);
      const initialFlavors: Array<[string, string, string, string, string, number]> = [
        ['salados', 'Salados', 'Clásicos intensos e irresistibles', 'Queso y cebolla', 'Cebolla caramelizada lentamente con queso criollo y mozzarella fundido.', 12],
        ['salados', 'Salados', 'Clásicos intensos e irresistibles', 'Pollo crujiente', 'Pechuga desmechada en especias de la casa con cobertura panko dorada.', 14],
        ['salados', 'Salados', 'Clásicos intensos e irresistibles', 'Jamón artesanal', 'Jamón ahumado en finas láminas con toque de mostaza antigua y queso.', 13],
        ['salados', 'Salados', 'Clásicos intensos e irresistibles', 'Ajo y perejil', 'Mantequilla clarificada de ajo rostizado y perejil fresco picado.', 11],
        ['dulces', 'Dulces', 'Endulzan cada momento', 'Dulce de leche', 'Relleno generoso de dulce de leche artesanal cocido a fuego lento.', 12],
        ['dulces', 'Dulces', 'Endulzan cada momento', 'Chocolate', 'Ganache cremoso de cacao al 60% con centro fluido.', 14],
        ['dulces', 'Dulces', 'Endulzan cada momento', 'Frutos rojos', 'Compota natural de mora, fresa y arándanos con queso crema.', 15],
        ['dulces', 'Dulces', 'Endulzan cada momento', 'Vainilla con canela', 'Crema pastelera de vainilla natural espolvoreada con canela.', 12],
        ['especiales', 'Especiales', 'Experiencias premium y únicas', 'Mixto premium', 'Queso madurado, pollo y hierbas con un toque ahumado inolvidable.', 18],
        ['especiales', 'Especiales', 'Experiencias premium y únicas', 'A la parrilla', 'Corte asado en reducción de vino tinto y pimentones rostizados.', 20],
        ['especiales', 'Especiales', 'Experiencias premium y únicas', 'Picante controlado', 'Chipotle ahumado suave equilibrado con miel de abejas y queso.', 17],
        ['especiales', 'Especiales', 'Experiencias premium y únicas', 'Chef del día', 'Creación de temporada preparada en lotes limitados cada mañana.', 22],
      ];
      for (const f of initialFlavors) {
        insertFlavor.run(...f);
      }
    }

    const couponCount = this.db
      .prepare('SELECT COUNT(*) as count FROM coupons')
      .get() as { count: number };

    if (couponCount.count === 0) {
      const insertCoupon = this.db.prepare(`
        INSERT INTO coupons (code, discountPercent, minSubtotal, description)
        VALUES (?, ?, ?, ?)
      `);
      insertCoupon.run('PINGUI10', 10, 50, '10% de descuento en pedidos desde Bs. 50');
      insertCoupon.run('BIENVENIDO15', 15, 70, '15% de descuento de bienvenida desde Bs. 70');
      insertCoupon.run('FAMILIA20', 20, 150, '20% de descuento en combos y cajas desde Bs. 150');
    }

    const reviewCount = this.db
      .prepare('SELECT COUNT(*) as count FROM reviews')
      .get() as { count: number };

    if (reviewCount.count === 0) {
      const insertReview = this.db.prepare(`
        INSERT INTO reviews (userId, authorName, tag, rating, comment, verifiedPurchase)
        VALUES (?, ?, ?, ?, ?, ?)
      `);
      insertReview.run(
        null,
        'María L.',
        'Cliente frecuente',
        5,
        'La comida llega bien caliente y el sabor es excelente. Me encantó la atención y la presentación.',
        1,
      );
      insertReview.run(
        null,
        'Sofía R.',
        'Reuniones con amigos',
        5,
        'Me gusta que se sienta una marca cuidada y moderna. Los combos son muy prácticos para compartir.',
        1,
      );
      insertReview.run(
        null,
        'Diego P.',
        'Muy recomendado',
        5,
        'El producto tiene buena calidad, es rápido y muy rico. Lo recomiendo para cualquier momento del día.',
        1,
      );
      insertReview.run(
        1,
        'Camila Mendoza',
        'Box Pingüi',
        5,
        'El Box Pingüi llegó en menos de 30 minutos y todavía crocante. La salsa de ajo es espectacular.',
        1,
      );
    }

    const orderCount = this.db
      .prepare('SELECT COUNT(*) as count FROM orders')
      .get() as { count: number };

    if (orderCount.count === 0) {
      const insertOrder = this.db.prepare(`
        INSERT INTO orders (orderCode, userId, customerName, customerEmail, customerPhone, deliveryAddress, paymentMethod, notes, couponCode, subtotal, discountAmount, deliveryFee, total, status, estimatedMinutes)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `);
      const res = insertOrder.run(
        'PNG-2026-0001',
        1,
        'Camila Mendoza',
        'cliente@pinguicomidas.com',
        '+591 71234567',
        'Av. 6 de Agosto # 2450, Sopocachi',
        'QR',
        'Por favor incluir servilletas extra.',
        'PINGUI10',
        80,
        8,
        0,
        72,
        'ENTREGADO',
        30,
      );
      const orderId = Number(res.lastInsertRowid);
      const insertOrderItem = this.db.prepare(`
        INSERT INTO order_items (orderId, productId, productName, unitPrice, quantity, selectedFlavorsJson, lineTotal)
        VALUES (?, ?, ?, ?, ?, ?, ?)
      `);
      insertOrderItem.run(orderId, 2, 'Box Pingüi', 65, 1, JSON.stringify(['Pollo crujiente', 'Dulce de leche']), 65);
      insertOrderItem.run(orderId, 1, 'Bocadillo Crunch', 15, 1, JSON.stringify(['Queso y cebolla']), 15);
    }

    // Migrar datos semilla previos a formato boliviano (Bs. / +591 / direcciones de La Paz)
    this.db.prepare(`UPDATE users SET phone = '+591 71234567', defaultAddress = 'Av. 6 de Agosto # 2450, Sopocachi' WHERE email = 'cliente@pinguicomidas.com' AND (phone LIKE '+57%' OR defaultAddress LIKE '%Cra 15%')`).run();
    this.db.prepare(`UPDATE users SET phone = '+591 76543210', defaultAddress = 'Obrador Central Pingüi, Av. 16 de Julio # 1490, La Paz' WHERE email = 'admin@pinguicomidas.com' AND (phone LIKE '+57%' OR phone LIKE '%300 912%' OR defaultAddress LIKE '%Calle 72%')`).run();
    this.db.prepare(`UPDATE orders SET customerPhone = '+591 71234567', deliveryAddress = 'Av. 6 de Agosto # 2450, Sopocachi' WHERE orderCode = 'PNG-2026-0001' AND (customerPhone LIKE '+57%' OR deliveryAddress LIKE '%Cra 15%')`).run();
    this.db.prepare(`UPDATE orders SET customerPhone = '+591 76543210', deliveryAddress = 'Obrador Central Pingüi, Av. 16 de Julio # 1490, La Paz' WHERE deliveryAddress LIKE '%Calle 72%'`).run();
    this.db.prepare(`UPDATE flavors SET description = 'Cebolla caramelizada lentamente con queso criollo y mozzarella fundido.' WHERE name = 'Queso y cebolla' AND description LIKE '%costeño%'`).run();
    this.db.prepare(`UPDATE flavors SET description = 'Relleno generoso de dulce de leche artesanal cocido a fuego lento.' WHERE name = 'Dulce de leche' AND description LIKE '%arequipe%'`).run();
    this.db.prepare(`UPDATE coupons SET minSubtotal = 50, description = '10% de descuento en pedidos desde Bs. 50' WHERE code = 'PINGUI10'`).run();
    this.db.prepare(`UPDATE coupons SET minSubtotal = 70, description = '15% de descuento de bienvenida desde Bs. 70' WHERE code = 'BIENVENIDO15'`).run();
    this.db.prepare(`UPDATE coupons SET minSubtotal = 150, description = '20% de descuento en combos y cajas desde Bs. 150' WHERE code = 'FAMILIA20'`).run();
    this.db.prepare(`UPDATE products SET price = CASE slug
      WHEN 'bocadillo-crunch' THEN 15
      WHEN 'box-pingui' THEN 65
      WHEN 'dulce-tentacion' THEN 12
      WHEN 'chef-del-dia' THEN 18
      WHEN 'combo-clasico' THEN 28
      WHEN 'combo-familiar' THEN 78
      WHEN 'trio-salado-artesanal' THEN 32
      WHEN 'box-dulce-pasion' THEN 55
      ELSE price
    END`).run();
    this.db.prepare(`UPDATE flavors SET unitPrice = CASE name
      WHEN 'Queso y cebolla' THEN 12
      WHEN 'Pollo crujiente' THEN 14
      WHEN 'Jamón artesanal' THEN 13
      WHEN 'Ajo y perejil' THEN 11
      WHEN 'Dulce de leche' THEN 12
      WHEN 'Chocolate' THEN 14
      WHEN 'Frutos rojos' THEN 15
      WHEN 'Vainilla con canela' THEN 12
      WHEN 'Mixto premium' THEN 18
      WHEN 'A la parrilla' THEN 20
      WHEN 'Picante controlado' THEN 17
      WHEN 'Chef del día' THEN 22
      ELSE unitPrice
    END`).run();
    this.db.prepare(`UPDATE order_items SET unitPrice = 65, lineTotal = 65 WHERE productId = 2 AND orderId IN (SELECT id FROM orders WHERE orderCode = 'PNG-2026-0001')`).run();
    this.db.prepare(`UPDATE order_items SET unitPrice = 15, lineTotal = 15 WHERE productId = 1 AND orderId IN (SELECT id FROM orders WHERE orderCode = 'PNG-2026-0001')`).run();
    this.db.prepare(`UPDATE orders SET subtotal = 80, discountAmount = 8, deliveryFee = 0, total = 72 WHERE orderCode = 'PNG-2026-0001'`).run();
  }
}
