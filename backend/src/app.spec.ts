import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import * as request from 'supertest';
import { AppModule } from './app.module';

describe('Pingüi Comidas API (Integration)', () => {
  let app: INestApplication;
  let customerToken = '';
  let adminToken = '';

  beforeAll(async () => {
    process.env.DB_PATH = ':memory:';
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
  });

  afterAll(async () => {
    await app.close();
  });

  it('GET /api/health returns ok', async () => {
    const res = await request(app.getHttpServer()).get('/api/health').expect(200);
    expect(res.body.status).toBe('ok');
  });

  it('registers, logs in customer & admin, and reads profile', async () => {
    const regRes = await request(app.getHttpServer())
      .post('/api/auth/register')
      .send({
        name: 'Laura Gómez',
        email: 'laura@test.com',
        password: 'Password123',
        phone: '3115550199',
        defaultAddress: 'Calle 50 # 20-10',
      })
      .expect(201);

    expect(regRes.body.accessToken).toBeDefined();
    expect(regRes.body.user.role).toBe('CUSTOMER');
    customerToken = regRes.body.accessToken;

    await request(app.getHttpServer())
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${customerToken}`)
      .expect(200);

    const adminRes = await request(app.getHttpServer())
      .post('/api/auth/login')
      .send({
        email: 'admin@pinguicomidas.com',
        password: 'AdminPingui123!',
      })
      .expect(201);

    adminToken = adminRes.body.accessToken;
    expect(adminRes.body.user.role).toBe('ADMIN');
  });

  it('loads catalog and validates coupons accurately', async () => {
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
      .send({ code: 'PINGUI10', subtotal: 24000 })
      .expect(201);

    expect(couponRes.body.discountAmount).toBe(2400);
  });

  it('creates an order with server-side totals, tracks it, and handles cancellation & stock restore', async () => {
    const prodBefore = await request(app.getHttpServer())
      .get('/api/catalog/products/1')
      .expect(200);

    const orderRes = await request(app.getHttpServer())
      .post('/api/orders')
      .set('Authorization', `Bearer ${customerToken}`)
      .send({
        customerName: 'Laura Gómez',
        customerEmail: 'laura@test.com',
        customerPhone: '3115550199',
        deliveryAddress: 'Calle 50 # 20-10',
        paymentMethod: 'NEQUI',
        couponCode: 'PINGUI10',
        items: [{ productId: 1, quantity: 2 }],
      })
      .expect(201);

    // 2 * 9500 = 19000; 10% off = 1900 -> 17100 (< 25000, so +3500 delivery) = 20600
    expect(orderRes.body.subtotal).toBe(19000);
    expect(orderRes.body.discountAmount).toBe(1900);
    expect(orderRes.body.deliveryFee).toBe(3500);
    expect(orderRes.body.total).toBe(20600);
    expect(orderRes.body.status).toBe('RECIBIDO');

    const prodAfter = await request(app.getHttpServer())
      .get('/api/catalog/products/1')
      .expect(200);
    expect(prodAfter.body.stock).toBe(prodBefore.body.stock - 2);

    const trackRes = await request(app.getHttpServer())
      .get(`/api/orders/track/${orderRes.body.orderCode}`)
      .expect(200);
    expect(trackRes.body.orderCode).toBe(orderRes.body.orderCode);

    const cancelRes = await request(app.getHttpServer())
      .patch(`/api/orders/${orderRes.body.id}/cancel`)
      .set('Authorization', `Bearer ${customerToken}`)
      .expect(200);
    expect(cancelRes.body.status).toBe('CANCELADO');

    const prodRestored = await request(app.getHttpServer())
      .get('/api/catalog/products/1')
      .expect(200);
    expect(prodRestored.body.stock).toBe(prodBefore.body.stock);
  });

  it('allows admin to update order status and customer to post review', async () => {
    const orderRes = await request(app.getHttpServer())
      .post('/api/orders')
      .set('Authorization', `Bearer ${customerToken}`)
      .send({
        customerName: 'Laura Gómez',
        customerEmail: 'laura@test.com',
        customerPhone: '3115550199',
        deliveryAddress: 'Calle 50 # 20-10',
        paymentMethod: 'TARJETA',
        items: [{ productId: 2, quantity: 2 }],
      })
      .expect(201);

    // 2 * 24000 = 48000 >= 25000 => free shipping!
    expect(orderRes.body.deliveryFee).toBe(0);

    await request(app.getHttpServer())
      .patch(`/api/orders/${orderRes.body.id}/status`)
      .set('Authorization', `Bearer ${customerToken}`)
      .send({ status: 'EN_PREPARACION' })
      .expect(403);

    const adminPatch = await request(app.getHttpServer())
      .patch(`/api/orders/${orderRes.body.id}/status`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ status: 'EN_PREPARACION' })
      .expect(200);
    expect(adminPatch.body.status).toBe('EN_PREPARACION');

    const revRes = await request(app.getHttpServer())
      .post('/api/reviews')
      .set('Authorization', `Bearer ${customerToken}`)
      .send({
        rating: 5,
        tag: 'Box Pingüi',
        comment: 'Excelente atención y todo súper crocante.',
      })
      .expect(201);
    expect(revRes.body.verifiedPurchase).toBe(true);
  });
});
