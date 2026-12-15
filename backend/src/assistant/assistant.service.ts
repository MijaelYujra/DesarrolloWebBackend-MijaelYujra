import { Injectable } from '@nestjs/common';
import { CatalogService, ProductRecord } from '../catalog/catalog.service';
import { DatabaseService } from '../database/database.service';

export interface AssistantAction {
  type: 'ADD_PRODUCT' | 'NAVIGATE';
  label: string;
  path?: string;
  product?: ProductRecord;
}

@Injectable()
export class AssistantService {
  constructor(
    private readonly catalogService: CatalogService,
    private readonly dbService: DatabaseService,
  ) {}

  reply(rawMessage: string): {
    reply: string;
    suggestions: string[];
    actions: AssistantAction[];
  } {
    const msg = rawMessage.trim().toLowerCase();
    const products = this.catalogService.getProducts();
    const coupons = this.catalogService.getPublicCoupons() as Array<{
      code: string;
      discountPercent: number;
      minSubtotal: number;
    }>;

    // 1. Order tracking detection (e.g. PNG-2026-0001)
    const codeMatch = rawMessage.toUpperCase().match(/PNG-\d{4}-\d{4}/);
    if (codeMatch) {
      const code = codeMatch[0];
      const db = this.dbService.getConnection();
      const order = db
        .prepare(
          'SELECT orderCode, status, estimatedMinutes, total FROM orders WHERE UPPER(orderCode) = ?',
        )
        .get(code) as
        | {
            orderCode: string;
            status: string;
            estimatedMinutes: number;
            total: number;
          }
        | undefined;

      if (order) {
        return {
          reply: `Tu pedido ${order.orderCode} se encuentra actualmente en estado "${order.status}" (tiempo estimado: ${order.estimatedMinutes} min, total: Bs. ${order.total.toLocaleString('es-BO')}).`,
          suggestions: ['¿Qué cupones hay disponibles?', 'Recomiéndame un combo'],
          actions: [
            { type: 'NAVIGATE', label: 'Ver rastreo completo', path: '/pedidos?tab=track' },
          ],
        };
      }
      return {
        reply: `No encontré un pedido con el código ${code}. Verifica el número en tu historial de cuenta o en la pestaña de rastreo.`,
        suggestions: ['Ir a rastrear pedido', 'Ver menú salado'],
        actions: [
          { type: 'NAVIGATE', label: 'Ir a Rastreo', path: '/pedidos?tab=track' },
        ],
      };
    }

    // 2. Coupons / discounts / shipping
    if (/(cupon|cupón|descuento|promo|envio|envío|domicilio|gratis)/.test(msg)) {
      const couponText = coupons
        .map(
          (c) =>
            `${c.code} (${c.discountPercent}% dto desde Bs. ${c.minSubtotal.toLocaleString('es-BO')})`,
        )
        .join(', ');
      return {
        reply: `Tenemos envío GRATIS automático en pedidos desde Bs. 25.000 (si no, cuesta Bs. 3.500). Además puedes usar estos cupones vigentes: ${couponText}.`,
        suggestions: ['Recomiéndame algo dulce', 'Quiero un combo para compartir'],
        actions: [
          { type: 'NAVIGATE', label: 'Aplicar en carrito', path: '/pedidos' },
        ],
      };
    }

    // 3. Budget-based recommendation
    const budgetMatch = msg.replace(/\./g, '').match(/(\d{4,6})/);
    if (budgetMatch) {
      const budget = Number(budgetMatch[1]);
      const affordable = products
        .filter((p) => p.stock > 0 && p.price <= budget)
        .sort((a, b) => b.price - a.price);

      if (affordable.length > 0) {
        const top = affordable.slice(0, 2);
        return {
          reply: `Con un presupuesto de Bs. ${budget.toLocaleString('es-BO')}, te recomiendo ${top
            .map((p) => `${p.name} (Bs. ${p.price.toLocaleString('es-BO')})`)
            .join(' o ')}. Puedes agregarlos directo al carrito aquí mismo.`,
          suggestions: ['¿Tienen opciones dulces?', '¿Cómo obtengo envío gratis?'],
          actions: top.map((p) => ({
            type: 'ADD_PRODUCT',
            label: `+ Agregar ${p.name}`,
            product: p,
          })),
        };
      }
      return {
        reply: `Nuestros productos comienzan desde Bs. 8.900 (Dulce Tentación) y sabores individuales desde Bs. 4.600.`,
        suggestions: ['Ver sabores individuales', 'Ver combos'],
        actions: [
          { type: 'NAVIGATE', label: 'Ver sabores desde Bs. 4.600', path: '/nuestros-sabores' },
        ],
      };
    }

    // 4. Sweet cravings
    if (/(dulce|chocolate|arequipe|postre|canela|frutos)/.test(msg)) {
      const sweets = products.filter((p) => p.category === 'DULCE' && p.stock > 0);
      return {
        reply: `Para un antojo dulce te sugiero ${sweets
          .map((p) => `${p.name} (Bs. ${p.price.toLocaleString('es-BO')})`)
          .join(' y ')}. ¡Ambos llegan tibios y con salsas caseras!`,
        suggestions: ['Recomiéndame algo salado', '¿Qué cupones tienen?'],
        actions: sweets.slice(0, 2).map((p) => ({
          type: 'ADD_PRODUCT',
          label: `+ Agregar ${p.name}`,
          product: p,
        })),
      };
    }

    // 5. Group / Combo / Sharing
    if (/(combo|grupo|amigos|familia|reunion|reunión|compartir|box|caja)/.test(msg)) {
      const combos = products.filter((p) => p.category === 'COMBO' && p.stock > 0);
      return {
        reply: `Para compartir te recomiendo el Combo Familiar (Bs. 32.000, 8 porciones + 2 bebidas) o el Box Pingüi (Bs. 24.000, 6 bocadillos mixtos + 2 salsas). ¡Con ambos obtienes envío gratis o casi inmediato!`,
        suggestions: ['¿Cuál es el más barato?', '¿Cuánto tarda el envío?'],
        actions: combos.slice(0, 2).map((p) => ({
          type: 'ADD_PRODUCT',
          label: `+ Agregar ${p.name}`,
          product: p,
        })),
      };
    }

    // 6. Savory / Chef special
    if (/(salado|pollo|queso|carne|chef|especial|picante)/.test(msg)) {
      const savory = products.filter(
        (p) => (p.category === 'SALADO' || p.category === 'ESPECIAL') && p.stock > 0,
      );
      return {
        reply: `En salados y especiales tenemos ${savory
          .map((p) => `${p.name} (Bs. ${p.price.toLocaleString('es-BO')})`)
          .join(', ')}. Todos preparados al momento.`,
        suggestions: ['¿Qué hay de dulce?', 'Ver combos'],
        actions: savory.slice(0, 2).map((p) => ({
          type: 'ADD_PRODUCT',
          label: `+ Agregar ${p.name}`,
          product: p,
        })),
      };
    }

    // Default helpful response
    const featured = products.filter((p) => p.featured && p.stock > 0).slice(0, 2);
    return {
      reply:
        '¡Hola! Soy Chef Pingüi IA 🐧. Puedo recomendarte bocadillos según tu antojo (dulce, salado o combos para compartir), buscar opciones por presupuesto (ej. "25000"), mostrarte cupones o rastrear una orden (ej. "PNG-2026-0001").',
      suggestions: [
        'Recomiéndame un combo para compartir',
        'Quiero algo dulce',
        '¿Qué cupones tienen activos?',
      ],
      actions: featured.map((p) => ({
        type: 'ADD_PRODUCT',
        label: `+ Agregar ${p.name}`,
        product: p,
      })),
    };
  }
}
