import { useNavigate } from 'react-router-dom';
import { useCart } from '../context/useCart';
import { formatCOP } from '../services/api';
import './CartSidebar.css';

function CartSidebar({ mobileOpen, onCloseMobile }) {
  const navigate = useNavigate();
  const {
    items,
    itemCount,
    subtotal,
    deliveryFee,
    freeShippingThreshold,
    lastUpdatedAt,
    updateQuantity,
    removeItem,
    clearCart,
  } = useCart();

  const missingForFree = Math.max(0, freeShippingThreshold - subtotal);
  const progressPct = Math.min(
    100,
    Math.round((subtotal / freeShippingThreshold) * 100),
  );
  const total = subtotal + deliveryFee;

  const handleOrderNow = () => {
    onCloseMobile?.();
    navigate('/pedidos');
  };

  const handleTrackOrder = () => {
    onCloseMobile?.();
    navigate('/pedidos?tab=track');
  };

  return (
    <>
      {mobileOpen && (
        <div
          className="cart-sidebar-backdrop"
          onClick={onCloseMobile}
          aria-hidden="true"
        />
      )}

      <aside
        className={`cart-sidebar ${mobileOpen ? 'cart-sidebar--mobile-open' : ''}`}
        aria-label="Carrito de compras en vivo"
      >
        <div className="cart-sidebar-header">
          <div className="cart-sidebar-title-row">
            <span className="cart-sidebar-icon">🛒</span>
            <div>
              <h3>Tu Pedido</h3>
              <small key={lastUpdatedAt} className="cart-live-status">
                {itemCount === 0
                  ? 'Sin productos aún'
                  : `${itemCount} ${itemCount === 1 ? 'producto' : 'productos'} en vivo`}
              </small>
            </div>
          </div>

          <div className="cart-sidebar-header-actions">
            {items.length > 0 && (
              <button
                type="button"
                className="cart-sidebar-clear"
                onClick={clearCart}
                title="Vaciar carrito"
              >
                Vaciar
              </button>
            )}
            <button
              type="button"
              className="cart-sidebar-close-mobile"
              onClick={onCloseMobile}
              aria-label="Cerrar panel de carrito"
            >
              ✕
            </button>
          </div>
        </div>

        <div className="cart-shipping-meter">
          <div className="cart-shipping-text">
            {items.length === 0 ? (
              <span>
                Envío <strong>GRATIS</strong> desde {formatCOP(freeShippingThreshold)}
              </span>
            ) : missingForFree === 0 ? (
              <span className="free-unlocked">
                🎉 ¡Desbloqueaste <strong>envío GRATIS</strong>!
              </span>
            ) : (
              <span>
                Te faltan <strong>{formatCOP(missingForFree)}</strong> para{' '}
                <strong>envío GRATIS</strong>
              </span>
            )}
          </div>
          <div className="cart-shipping-track">
            <div
              className={`cart-shipping-fill ${missingForFree === 0 && items.length > 0 ? 'complete' : ''}`}
              style={{ width: `${items.length === 0 ? 0 : progressPct}%` }}
            />
          </div>
        </div>

        <div className="cart-sidebar-body">
          {items.length === 0 ? (
            <div className="cart-sidebar-empty">
              <span className="empty-bag-icon">🥐</span>
              <strong>Tu carrito está listo</strong>
              <p>
                Haz clic en <b>+ Agregar</b> en cualquier bocadillo, sabor o combo y
                míralo aparecer aquí al instante.
              </p>
            </div>
          ) : (
            <ul className="cart-sidebar-list">
              {items.map((item) => (
                <li key={item.key} className="cart-sidebar-item">
                  <div className="cs-item-top">
                    {item.imageUrl ? (
                      <img
                        src={item.imageUrl}
                        alt={item.name}
                        className="cs-item-thumb"
                      />
                    ) : (
                      <span className="cs-item-emoji">{item.emoji}</span>
                    )}

                    <div className="cs-item-info">
                      <strong>{item.name}</strong>
                      <small>{formatCOP(item.price)} c/u</small>
                    </div>

                    <button
                      type="button"
                      className="cs-item-remove"
                      onClick={() => removeItem(item.key)}
                      aria-label={`Eliminar ${item.name}`}
                      title="Eliminar del carrito"
                    >
                      ✕
                    </button>
                  </div>

                  <div className="cs-item-bottom">
                    <div className="cs-qty-controls">
                      <button
                        type="button"
                        className="cs-qty-btn"
                        onClick={() =>
                          updateQuantity(item.key, item.quantity - 1)
                        }
                        aria-label={`Reducir cantidad de ${item.name}`}
                        title="Reducir cantidad"
                      >
                        −
                      </button>
                      <span className="cs-qty-value">{item.quantity}</span>
                      <button
                        type="button"
                        className="cs-qty-btn cs-qty-btn--plus"
                        onClick={() =>
                          updateQuantity(item.key, item.quantity + 1)
                        }
                        aria-label={`Aumentar cantidad de ${item.name}`}
                        title="Aumentar cantidad"
                      >
                        +
                      </button>
                    </div>

                    <strong className="cs-line-total">
                      {formatCOP(item.price * item.quantity)}
                    </strong>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="cart-sidebar-footer">
          <div className="cs-summary">
            <div>
              <span>Subtotal</span>
              <span>{formatCOP(subtotal)}</span>
            </div>
            <div>
              <span>Domicilio</span>
              <span>
                {items.length === 0
                  ? 'Bs. 0'
                  : deliveryFee === 0
                    ? 'GRATIS'
                    : formatCOP(deliveryFee)}
              </span>
            </div>
            <div className="cs-summary-total">
              <strong>Total</strong>
              <strong>{formatCOP(total)}</strong>
            </div>
          </div>

          <button
            type="button"
            className="cs-order-btn"
            disabled={items.length === 0}
            onClick={handleOrderNow}
          >
            {items.length === 0
              ? 'Agrega productos para ordenar'
              : `Ordenar ahora • ${formatCOP(total)}`}
          </button>

          <button
            type="button"
            className="cs-track-link"
            onClick={handleTrackOrder}
          >
            ¿Ya pediste? Rastrear pedido →
          </button>
        </div>
      </aside>
    </>
  );
}

export default CartSidebar;
