import 'dotenv/config';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import * as bcrypt from 'bcryptjs';
import * as request from 'supertest';
import { AppModule } from './app.module';
import { DatabaseService } from './database/postgres-database.service';

describe('Pingüi Comidas API (Integration)', () => {
  let app: INestApplication;
  let dbService: DatabaseService;
  let customerToken = '';
  let adminToken = '';

  async function solveCaptcha(): Promise<{ captchaId: string; captchaAnswer: string }> {
    const res = await request(app.getHttpServer())
      .get('/api/auth/captcha')
      .expect(200);
    const row = await dbService.queryOne<{ answer: string }>(
      'SELECT answer FROM captchas WHERE id = ?',
      [res.body.captchaId],
    );
    if (!row) {
      throw new Error('CAPTCHA was not stored in PostgreSQL');
    }
    return { captchaId: res.body.captchaId, captchaAnswer: row.answer };
  }

  beforeAll(async () => {
    const testDatabaseUrl =
      process.env.TEST_DATABASE_URL ||
      'postgresql://postgres@127.0.0.1:5433/pingui_test';
    const parsedTestDatabaseUrl = new URL(testDatabaseUrl);
    if (
      !['localhost', '127.0.0.1', '::1'].includes(
        parsedTestDatabaseUrl.hostname,
      ) ||
      !parsedTestDatabaseUrl.pathname.endsWith('_test')
    ) {
      throw new Error(
        'TEST_DATABASE_URL must point to a local database whose name ends with _test',
      );
    }
    process.env.DATABASE_URL = testDatabaseUrl;
    process.env.DATABASE_URL_UNPOOLED = testDatabaseUrl;
    process.env.NODE_ENV = 'test';
    process.env.LOGIN_LOCK_SECONDS = '60';
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleRef.createNestApplication();
    app.setGlobalPrefix('api');
    app.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        transform: true,
        forbidNonWhitelisted: true,
      }),
    );
    await app.init();
    dbService = app.get(DatabaseService);
    await dbService.execute(
      `TRUNCATE access_logs, password_resets, captchas, reviews, order_items,
       orders, coupons, flavors, products, users RESTART IDENTITY CASCADE`,
    );
    await seedTestData();
  });

  afterAll(async () => {
    await app.close();
  });

  async function seedTestData(): Promise<void> {
    await dbService.execute(
      `INSERT INTO users (name, email, passwordHash, role)
       VALUES (?, ?, ?, 'ADMIN')`,
      [
        'Test Admin',
        'admin@pinguicomidas.com',
        bcrypt.hashSync('AdminPingui123!', 10),
      ],
    );

    const products = [
      ['bocadillo-crunch', 'Bocadillo Crunch', 'SALADO', 15],
      ['box-pingui', 'Box Pingüi', 'COMBO', 65],
      ['dulce-tentacion', 'Dulce Tentación', 'DULCE', 12],
      ['chef-del-dia', 'Chef del Día', 'ESPECIAL', 18],
      ['combo-clasico', 'Combo Clásico', 'COMBO', 28],
      ['combo-familiar', 'Combo Familiar', 'COMBO', 78],
    ];
    for (const [slug, name, category, price] of products) {
      await dbService.execute(
        `INSERT INTO products
         (slug, name, category, tag, badge, price, description, emoji, accent,
          imageUrl, featuresJson, featured, stock)
         VALUES (?, ?, ?, ?, '', ?, 'Producto de prueba', '🥐', 'orange',
                 '/images/products/test.jpg', '[]', 1, 40)`,
        [slug, name, category, category, price],
      );
    }

    for (const [groupKey, groupTitle] of [
      ['salados', 'Salados'],
      ['dulces', 'Dulces'],
      ['especiales', 'Especiales'],
    ]) {
      await dbService.execute(
        `INSERT INTO flavors
         (groupKey, groupTitle, groupSubtitle, name, description, unitPrice)
         VALUES (?, ?, 'Opciones de prueba', ?, 'Sabor de prueba', 12)`,
        [groupKey, groupTitle, `${groupTitle} de prueba`],
      );
    }

    await dbService.execute(
      `INSERT INTO coupons (code, discountPercent, minSubtotal, description)
       VALUES ('PINGUI10', 10, 50, 'Cupón de prueba')`,
    );
  }

  it('GET /api/health returns ok', async () => {
    const res = await request(app.getHttpServer()).get('/api/health').expect(200);
    expect(res.body.status).toBe('ok');
  });

  it('enforces CAPTCHA and password strength on registration, and logs in admin & customer', async () => {
    // Reject wrong CAPTCHA
    const badCap = await request(app.getHttpServer())
      .get('/api/auth/captcha')
      .expect(200);

    await request(app.getHttpServer())
      .post('/api/auth/register')
      .send({
        name: 'Laura Gómez',
        email: 'laura@test.com',
        password: 'Password123!',
        captchaId: badCap.body.captchaId,
        captchaAnswer: 'WRONG',
      })
      .expect(400);

    // Reject weak password
    const capWeak = await solveCaptcha();
    await request(app.getHttpServer())
      .post('/api/auth/register')
      .send({
        name: 'Laura Gómez',
        email: 'laura@test.com',
        password: '123456',
        ...capWeak,
      })
      .expect(400);

    // Register strong password with valid CAPTCHA
    const capReg = await solveCaptcha();
    const regRes = await request(app.getHttpServer())
      .post('/api/auth/register')
      .send({
        name: 'Laura Gómez',
        email: 'laura@test.com',
        password: 'Password123!',
        phone: '71234567',
        defaultAddress: 'Av. Arce # 2631, Sopocachi',
        ...capReg,
      })
      .expect(201);

    expect(regRes.body.accessToken).toBeDefined();
    expect(regRes.body.passwordStrength.level).toBe('FUERTE');
    customerToken = regRes.body.accessToken;

    await request(app.getHttpServer())
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${customerToken}`)
      .expect(200);

    const capAdmin = await solveCaptcha();
    const adminRes = await request(app.getHttpServer())
      .post('/api/auth/login')
      .send({
        email: 'admin@pinguicomidas.com',
        password: 'AdminPingui123!',
        ...capAdmin,
      })
      .expect(201);

    adminToken = adminRes.body.accessToken;
    expect(adminRes.body.user.role).toBe('ADMIN');
  });

  it('locks account after 3 failed login attempts, supports password recovery, and records access logs', async () => {
    for (let i = 0; i < 2; i += 1) {
      const cap = await solveCaptcha();
      await request(app.getHttpServer())
        .post('/api/auth/login')
        .send({
          email: 'laura@test.com',
          password: 'WrongPassword1!',
          ...cap,
        })
        .expect(401);
    }

    const cap3 = await solveCaptcha();
    await request(app.getHttpServer())
      .post('/api/auth/login')
      .send({
        email: 'laura@test.com',
        password: 'WrongPassword1!',
        ...cap3,
      })
      .expect(429);

    // Forgot & reset password unlocks account
    const capForgot = await solveCaptcha();
    const forgotRes = await request(app.getHttpServer())
      .post('/api/auth/forgot-password')
      .send({
        email: 'laura@test.com',
        ...capForgot,
      })
      .expect(201);

    expect(forgotRes.body.demoCode).toBeDefined();

    await request(app.getHttpServer())
      .post('/api/auth/reset-password')
      .send({
        email: 'laura@test.com',
        code: forgotRes.body.demoCode,
        newPassword: 'NewStrong2026!',
      })
      .expect(201);

    const capLogin = await solveCaptcha();
    const loginAfterReset = await request(app.getHttpServer())
      .post('/api/auth/login')
      .send({
        email: 'laura@test.com',
        password: 'NewStrong2026!',
        ...capLogin,
      })
      .expect(201);

    customerToken = loginAfterReset.body.accessToken;

    await request(app.getHttpServer())
      .post('/api/auth/logout')
      .set('Authorization', `Bearer ${customerToken}`)
      .expect(201);

    const logsRes = await request(app.getHttpServer())
      .get('/api/auth/access-logs')
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);

    const events = logsRes.body.map((l: { event: string }) => l.event);
    expect(events).toContain('INGRESO');
    expect(events).toContain('SALIDA');
    expect(events).toContain('INTENTO_FALLIDO');
    expect(events).toContain('BLOQUEO');
  });

  it('loads catalog with images and validates coupons accurately', async () => {
    const catalogRes = await request(app.getHttpServer())
      .get('/api/catalog')
      .expect(200);

    expect(catalogRes.body.products.length).toBeGreaterThanOrEqual(6);
    expect(
      catalogRes.body.products.every(
        (p: { imageUrl?: string }) =>
          typeof p.imageUrl === 'string' && p.imageUrl.startsWith('/images/products/'),
      ),
    ).toBe(true);
    expect(catalogRes.body.flavors.groups.length).toBe(3);

    const couponRes = await request(app.getHttpServer())
      .post('/api/catalog/validate-coupon')
      .send({ code: 'PINGUI10', subtotal: 80 })
      .expect(201);

    expect(couponRes.body.discountAmount).toBe(8);
  });

  it('allows admins to create and update products below Bs 1000', async () => {
    const createRes = await request(app.getHttpServer())
      .post('/api/catalog/products')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        name: 'Producto económico',
        category: 'SALADO',
        tag: 'SALADO',
        price: 25,
        description: 'Producto de prueba con precio menor a mil',
        stock: 5,
      })
      .expect(201);

    expect(createRes.body.price).toBe(25);

    const updateRes = await request(app.getHttpServer())
      .patch(`/api/catalog/products/${createRes.body.id}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        name: 'Producto actualizado',
        category: 'DULCE',
        tag: 'DULCE',
        price: 10,
        stock: 8,
        description: 'Descripción actualizada',
        emoji: '🍰',
        imageUrl: '/images/products/actualizado.jpg',
      })
      .expect(200);

    expect(updateRes.body.name).toBe('Producto actualizado');
    expect(updateRes.body.category).toBe('DULCE');
    expect(updateRes.body.price).toBe(10);
    expect(updateRes.body.stock).toBe(8);
    expect(updateRes.body.description).toBe('Descripción actualizada');
  });

  it('creates orders, tracks, cancels, returns analytics & PDF reports, and responds from assistant', async () => {
    const prodBefore = await request(app.getHttpServer())
      .get('/api/catalog/products/1')
      .expect(200);

    const orderRes = await request(app.getHttpServer())
      .post('/api/orders')
      .set('Authorization', `Bearer ${customerToken}`)
      .send({
        customerName: 'Laura Gómez',
        customerEmail: 'laura@test.com',
        customerPhone: '71234567',
        deliveryAddress: 'Av. Arce # 2631, Sopocachi',
        paymentMethod: 'QR',
        couponCode: 'PINGUI10',
        items: [{ productId: 1, quantity: 5 }],
      })
      .expect(201);

    expect(orderRes.body.total).toBe(79);

    const receiptPdfRes = await request(app.getHttpServer())
      .get(`/api/orders/${orderRes.body.id}/receipt/pdf`)
      .set('Authorization', `Bearer ${customerToken}`)
      .expect(200);
    expect(receiptPdfRes.headers['content-type']).toContain('application/pdf');
    expect(Buffer.from(receiptPdfRes.body).toString('utf8', 0, 5)).toBe('%PDF-');

    const cancelRes = await request(app.getHttpServer())
      .patch(`/api/orders/${orderRes.body.id}/cancel`)
      .set('Authorization', `Bearer ${customerToken}`)
      .expect(200);
    expect(cancelRes.body.status).toBe('CANCELADO');

    const prodRestored = await request(app.getHttpServer())
      .get('/api/catalog/products/1')
      .expect(200);
    expect(prodRestored.body.stock).toBe(prodBefore.body.stock);

    const adminOrdersRes = await request(app.getHttpServer())
      .get('/api/orders')
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);
    expect(Array.isArray(adminOrdersRes.body.metrics.byCategory)).toBe(true);
    expect(Array.isArray(adminOrdersRes.body.metrics.byStatus)).toBe(true);

    const reportPdfRes = await request(app.getHttpServer())
      .get('/api/orders/report/pdf')
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);
    expect(reportPdfRes.headers['content-type']).toContain('application/pdf');
    expect(Buffer.from(reportPdfRes.body).toString('utf8', 0, 5)).toBe('%PDF-');

    const chatRes = await request(app.getHttpServer())
      .post('/api/assistant/chat')
      .send({ message: 'Quiero algo dulce' })
      .expect(201);
    expect(chatRes.body.reply).toBeTruthy();
    expect(Array.isArray(chatRes.body.actions)).toBe(true);
  });
});
