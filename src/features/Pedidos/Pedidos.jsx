import { useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useAuth } from '../../context/useAuth';
import { useCart } from '../../context/useCart';
import { apiRequest, formatCOP } from '../../services/api';
import './Pedidos.css';

const TRACKING_STEPS = [
  { key: 'RECIBIDO', label: 'Recibido' },
  { key: 'EN_PREPARACION', label: 'En preparación' },
  { key: 'EN_CAMINO', label: 'En camino' },
  { key: 'ENTREGADO', label: 'Entregado' },
];

function Pedidos() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { user, isAuthenticated } = useAuth();
  const {
    items,
    subtotal,
    deliveryFee,
    freeShippingThreshold,
    updateQuantity,
    removeItem,
    clearCart,
    showToast,
  } = useCart();

  const [tab, setTab] = useState(() =>
    searchParams.get('tab') === 'track' ? 'track' : 'cart',
  );
  const [couponInput, setCouponInput] = useState('');
  const [appliedCoupon, setAppliedCoupon] = useState(null);
  const [couponMessage, setCouponMessage] = useState('');

  const [checkoutDraft, setCheckoutDraft] = useState({
    customerName: null,
    customerEmail: null,
    customerPhone: null,
    deliveryAddress: null,
    paymentMethod: 'NEQUI',
    notes: '',
  });
  const [submitting, setSubmitting] = useState(false);
  const [confirmedOrder, setConfirmedOrder] = useState(null);

  const [trackCode, setTrackCode] = useState('PNG-2026-0001');
  const [trackedOrder, setTrackedOrder] = useState(null);
  const [trackError, setTrackError] = useState('');
  const [trackingBusy, setTrackingBusy] = useState(false);

  const checkoutForm = {
    customerName: checkoutDraft.customerName ?? user?.name ?? '',
    customerEmail: checkoutDraft.customerEmail ?? user?.email ?? '',
    customerPhone: checkoutDraft.customerPhone ?? user?.phone ?? '',
    deliveryAddress: checkoutDraft.deliveryAddress ?? user?.defaultAddress ?? '',
    paymentMethod: checkoutDraft.paymentMethod,
    notes: checkoutDraft.notes,
  };
  const setCheckoutForm = setCheckoutDraft;

  const discountAmount = appliedCoupon
    ? Math.round((subtotal * appliedCoupon.discountPercent) / 100)
    : 0;
  const discountedSubtotal = Math.max(0, subtotal - discountAmount);
  const effectiveDeliveryFee =
    items.length === 0 || discountedSubtotal >= freeShippingThreshold
      ? 0
      : deliveryFee;
  const finalTotal = discountedSubtotal + effectiveDeliveryFee;
  const missingForFreeShipping = Math.max(
    0,
    freeShippingThreshold - discountedSubtotal,
  );

  const handleApplyCoupon = async () => {
    if (!couponInput.trim()) return;
    setCouponMessage('');
    try {
      const res = await apiRequest('/catalog/validate-coupon', {
        method: 'POST',
        body: JSON.stringify({ code: couponInput.trim(), subtotal }),
      });
      setAppliedCoupon(res);
      setCouponMessage(
        `Cupón ${res.code} aplicado: ${res.discountPercent}% de descuento (-${formatCOP(res.discountAmount)})`,
      );
      showToast(`Cupón ${res.code} activado`);
    } catch (err) {
      setAppliedCoupon(null);
      setCouponMessage(err.message || 'Cupón inválido');
    }
  };

  const handlePlaceOrder = async (e) => {
    e.preventDefault();
    if (items.length === 0) return;

    setSubmitting(true);
    try {
      const payload = {
        ...checkoutForm,
        couponCode: appliedCoupon?.code || undefined,
        items: items.map((item) =>
          item.type === 'flavor'
            ? {
                flavorId: item.flavorId,
                quantity: item.quantity,
                selectedFlavors: item.selectedFlavors || [],
              }
            : {
                productId: item.productId,
                quantity: item.quantity,
                selectedFlavors: item.selectedFlavors || [],
              },
        ),
      };

      const order = await apiRequest('/orders', {
        method: 'POST',
        body: JSON.stringify(payload),
      });

      setConfirmedOrder(order);
      setTrackedOrder(order);
      setTrackCode(order.orderCode);
      clearCart();
      setAppliedCoupon(null);
      setCouponInput('');
      showToast(`¡Pedido ${order.orderCode} confirmado!`);
    } catch (err) {
      showToast(err.message || 'No se pudo procesar tu pedido', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleTrackOrder = async (e) => {
    e?.preventDefault();
    if (!trackCode.trim()) return;
    setTrackError('');
    setTrackingBusy(true);
    try {
      const data = await apiRequest(
        `/orders/track/${encodeURIComponent(trackCode.trim())}`,
      );
      setTrackedOrder(data);
    } catch (err) {
      setTrackedOrder(null);
      setTrackError(err.message || 'Pedido no encontrado');
    } finally {
      setTrackingBusy(false);
    }
  };

  const renderProgressSteps = (status) => {
    if (status === 'CANCELADO') {
      return (
        <div className="track-cancelled">
          Pedido cancelado — Stock restaurado al obrador
        </div>
      );
    }
    const activeIdx = TRACKING_STEPS.findIndex((s) => s.key === status);
    return (
      <div className="track-steps">
        {TRACKING_STEPS.map((step, idx) => (
          <div
            key={step.key}
            className={`track-step ${idx <= activeIdx ? 'done' : ''}`}
          >
            <div className="track-dot">{idx <= activeIdx ? '✓' : idx + 1}</div>
            <span>{step.label}</span>
          </div>
        ))}
      </div>
    );
  };

  return (
    <div className="pedidos">
      <div className="pedidos-header">
        <div>
          <p className="eyebrow">Pedidos &amp; Entregas</p>
          <h1>Tu carrito y seguimiento en vivo</h1>
        </div>

        <div className="pedidos-header-actions">
          <button
            type="button"
            className={tab === 'cart' ? 'tab-pill active' : 'tab-pill'}
            onClick={() => setTab('cart')}
          >
            Carrito ({items.reduce((a, b) => a + b.quantity, 0)})
          </button>
          <button
            type="button"
            className={tab === 'track' ? 'tab-pill active' : 'tab-pill'}
            onClick={() => setTab('track')}
          >
            Rastrear pedido
          </button>
          <button
            type="button"
            className="volver-btn"
            onClick={() => navigate('/inicio')}
          >
            ← Seguir comprando
          </button>
        </div>
      </div>

      {tab === 'track' ? (
        <section className="track-panel">
          <div className="track-card">
            <h2>Consulta el estado de tu pedido</h2>
            <p>
              Ingresa tu código de orden (por ejemplo <code>PNG-2026-0001</code>)
              para ver su estado en cocina y entrega.
            </p>
            <form onSubmit={handleTrackOrder} className="track-form">
              <input
                type="text"
                value={trackCode}
                onChange={(e) => setTrackCode(e.target.value)}
                placeholder="PNG-2026-0001"
              />
              <button type="submit" disabled={trackingBusy}>
                {trackingBusy ? 'Buscando...' : 'Rastrear'}
              </button>
            </form>

            {trackError && <div className="track-error">{trackError}</div>}

            {trackedOrder && (
              <div className="tracked-result">
                <div className="tracked-top">
                  <div>
                    <strong>{trackedOrder.orderCode}</strong>
                    <small>
                      Cliente: {trackedOrder.customerName} • Pago:{' '}
                      {trackedOrder.paymentMethod}
                    </small>
                  </div>
                  <span className="eta-badge">
                    {trackedOrder.status === 'ENTREGADO'
                      ? 'Entregado'
                      : trackedOrder.status === 'CANCELADO'
                        ? 'Cancelado'
                        : `Est. ${trackedOrder.estimatedMinutes} min`}
                  </span>
                </div>

                {renderProgressSteps(trackedOrder.status)}

                <ul className="receipt-items">
                  {trackedOrder.items.map((item) => (
                    <li key={item.id}>
                      <span>
                        {item.quantity}× {item.productName}
                      </span>
                      <span>{formatCOP(item.lineTotal)}</span>
                    </li>
                  ))}
                </ul>

                <div className="receipt-total-row">
                  <span>Total pagado</span>
                  <strong>{formatCOP(trackedOrder.total)}</strong>
                </div>
              </div>
            )}
          </div>
        </section>
      ) : confirmedOrder && items.length === 0 ? (
        <section className="order-confirmed-card">
          <span className="confirmed-badge">✓ Pedido confirmado</span>
          <h2>¡Tu orden {confirmedOrder.orderCode} ya está en cocina!</h2>
          <p>
            Tiempo estimado de llegada: <strong>{confirmedOrder.estimatedMinutes} minutos</strong> en{' '}
            <strong>{confirmedOrder.deliveryAddress}</strong>.
          </p>

          {renderProgressSteps(confirmedOrder.status)}

          <div className="confirmed-summary">
            {confirmedOrder.items.map((line) => (
              <div key={line.id} className="confirmed-line">
                <span>
                  {line.quantity}× {line.productName}
                </span>
                <strong>{formatCOP(line.lineTotal)}</strong>
              </div>
            ))}
            <div className="confirmed-line total">
              <span>Total</span>
              <strong>{formatCOP(confirmedOrder.total)}</strong>
            </div>
          </div>

          <div className="confirmed-actions">
            <button
              type="button"
              className="btn-primary-checkout"
              onClick={() => {
                setTab('track');
                setConfirmedOrder(null);
              }}
            >
              Seguir mi pedido
            </button>
            <button
              type="button"
              className="btn-secondary-outline"
              onClick={() => {
                setConfirmedOrder(null);
                navigate('/inicio');
              }}
            >
              Volver al menú
            </button>
          </div>
        </section>
      ) : items.length === 0 ? (
        <section className="empty-cart-panel">
          <span className="empty-cart-icon">🛒</span>
          <h2>Tu carrito está esperando tu primer antojo</h2>
          <p>
            Explora nuestros bocadillos recién hechos, arma tu caja por sabores o
            elige un combo para compartir.
          </p>
          <div className="empty-cart-actions">
            <button
              type="button"
              className="btn-primary-checkout"
              onClick={() => navigate('/inicio')}
            >
              Ver menú destacado
            </button>
            <button
              type="button"
              className="btn-secondary-outline"
              onClick={() => navigate('/combos')}
            >
              Ver combos &amp; boxes
            </button>
          </div>
        </section>
      ) : (
        <div className="pedidos-grid">
          <section className="cart-panel">
            <div className="cart-panel-header">
              <h2>Productos seleccionados</h2>
              <button
                type="button"
                className="btn-clear-cart"
                onClick={clearCart}
              >
                Vaciar carrito
              </button>
            </div>

            <div className="shipping-banner">
              {missingForFreeShipping === 0 ? (
                <span>🎉 ¡Genial! Tienes <strong>envío GRATIS</strong> en este pedido.</span>
              ) : (
                <span>
                  Te faltan <strong>{formatCOP(missingForFreeShipping)}</strong> para obtener{' '}
                  <strong>envío GRATIS</strong>.
                </span>
              )}
            </div>

            <div className="cart-items-list">
              {items.map((item) => (
                <article key={item.key} className="cart-item-row">
                  <div className="cart-item-main">
                    {item.imageUrl ? (
                      <img
                        src={item.imageUrl}
                        alt={item.name}
                        className="cart-thumb"
                      />
                    ) : (
                      <span className="cart-emoji">{item.emoji}</span>
                    )}
                    <div>
                      <strong>{item.name}</strong>
                      <small>
                        {item.tag} • {formatCOP(item.price)} c/u
                      </small>
                    </div>
                  </div>

                  <div className="cart-item-controls">
                    <div className="qty-stepper">
                      <button
                        type="button"
                        onClick={() =>
                          updateQuantity(item.key, item.quantity - 1)
                        }
                      >
                        −
                      </button>
                      <span>{item.quantity}</span>
                      <button
                        type="button"
                        onClick={() =>
                          updateQuantity(item.key, item.quantity + 1)
                        }
                      >
                        +
                      </button>
                    </div>

                    <strong className="line-price">
                      {formatCOP(item.price * item.quantity)}
                    </strong>

                    <button
                      type="button"
                      className="btn-remove-item"
                      onClick={() => removeItem(item.key)}
                      title="Quitar producto"
                    >
                      ✕
                    </button>
                  </div>
                </article>
              ))}
            </div>

            <div className="coupon-box">
              <div className="coupon-input-row">
                <input
                  type="text"
                  value={couponInput}
                  onChange={(e) => setCouponInput(e.target.value)}
                  placeholder="Código de cupón (ej. PINGUI10, FAMILIA20)"
                />
                <button type="button" onClick={handleApplyCoupon}>
                  Aplicar
                </button>
              </div>
              {couponMessage && (
                <p
                  className={
                    appliedCoupon ? 'coupon-msg ok' : 'coupon-msg err'
                  }
                >
                  {couponMessage}
                </p>
              )}
            </div>

            <div className="totals-box">
              <div>
                <span>Subtotal</span>
                <span>{formatCOP(subtotal)}</span>
              </div>
              {discountAmount > 0 && (
                <div className="discount-row">
                  <span>Descuento ({appliedCoupon.code})</span>
                  <span>-{formatCOP(discountAmount)}</span>
                </div>
              )}
              <div>
                <span>Domicilio</span>
                <span>
                  {effectiveDeliveryFee === 0
                    ? 'GRATIS'
                    : formatCOP(effectiveDeliveryFee)}
                </span>
              </div>
              <div className="grand-total">
                <strong>Total a pagar</strong>
                <strong>{formatCOP(finalTotal)}</strong>
              </div>
            </div>
          </section>

          <section className="checkout-panel">
            <div className="checkout-top">
              <h2>Finalizar pedido</h2>
              {!isAuthenticated && (
                <button
                  type="button"
                  className="checkout-login-hint"
                  onClick={() =>
                    navigate('/login', { state: { from: '/pedidos' } })
                  }
                >
                  ¿Ya tienes cuenta? Ingresa para guardar tu historial →
                </button>
              )}
            </div>

            <form onSubmit={handlePlaceOrder} className="checkout-form">
              <label>
                <span>Nombre de quien recibe</span>
                <input
                  type="text"
                  required
                  minLength={2}
                  value={checkoutForm.customerName}
                  onChange={(e) =>
                    setCheckoutForm((p) => ({
                      ...p,
                      customerName: e.target.value,
                    }))
                  }
                  placeholder="Ej. Camila Mendoza"
                />
              </label>

              <div className="checkout-row-2">
                <label>
                  <span>Correo electrónico</span>
                  <input
                    type="email"
                    required
                    value={checkoutForm.customerEmail}
                    onChange={(e) =>
                      setCheckoutForm((p) => ({
                        ...p,
                        customerEmail: e.target.value,
                      }))
                    }
                    placeholder="correo@ejemplo.com"
                  />
                </label>

                <label>
                  <span>Teléfono / WhatsApp</span>
                  <input
                    type="tel"
                    required
                    minLength={7}
                    value={checkoutForm.customerPhone}
                    onChange={(e) =>
                      setCheckoutForm((p) => ({
                        ...p,
                        customerPhone: e.target.value,
                      }))
                    }
                    placeholder="+57 310 000 0000"
                  />
                </label>
              </div>

              <label>
                <span>Dirección completa de entrega</span>
                <input
                  type="text"
                  required
                  minLength={5}
                  value={checkoutForm.deliveryAddress}
                  onChange={(e) =>
                    setCheckoutForm((p) => ({
                      ...p,
                      deliveryAddress: e.target.value,
                    }))
                  }
                  placeholder="Calle, carrera, torre / apartamento"
                />
              </label>

              <div className="payment-methods">
                <span>Método de pago</span>
                <div className="payment-grid">
                  {[
                    { id: 'NEQUI', label: 'Nequi / Daviplata' },
                    { id: 'TARJETA', label: 'Tarjeta / Datáfono' },
                    { id: 'EFECTIVO', label: 'Efectivo contraentrega' },
                  ].map((pm) => (
                    <button
                      key={pm.id}
                      type="button"
                      className={
                        checkoutForm.paymentMethod === pm.id
                          ? 'pm-btn active'
                          : 'pm-btn'
                      }
                      onClick={() =>
                        setCheckoutForm((p) => ({
                          ...p,
                          paymentMethod: pm.id,
                        }))
                      }
                    >
                      {pm.label}
                    </button>
                  ))}
                </div>
              </div>

              <label>
                <span>Notas para el obrador (opcional)</span>
                <textarea
                  rows={2}
                  value={checkoutForm.notes}
                  onChange={(e) =>
                    setCheckoutForm((p) => ({ ...p, notes: e.target.value }))
                  }
                  placeholder="Ej. Portería torre 2, incluir salsa de ajo extra..."
                />
              </label>

              <button
                type="submit"
                className="btn-primary-checkout full"
                disabled={submitting}
              >
                {submitting
                  ? 'Confirmando pedido...'
                  : `Confirmar pedido • ${formatCOP(finalTotal)}`}
              </button>
            </form>
          </section>
        </div>
      )}
    </div>
  );
}

export default Pedidos;
