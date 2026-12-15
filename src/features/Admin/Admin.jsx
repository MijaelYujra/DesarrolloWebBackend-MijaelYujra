import { useCallback, useEffect, useState } from 'react';
import { Navigate } from 'react-router-dom';
import { useAuth } from '../../context/useAuth';
import { useCart } from '../../context/useCart';
import { apiRequest, formatCOP } from '../../services/api';
import './Admin.css';

const ORDER_STATUSES = [
  'RECIBIDO',
  'EN_PREPARACION',
  'EN_CAMINO',
  'ENTREGADO',
  'CANCELADO',
];

function Admin() {
  const { loading, isAuthenticated, isAdmin } = useAuth();
  const { showToast } = useCart();

  const [tab, setTab] = useState('orders');
  const [ordersData, setOrdersData] = useState({ orders: [], metrics: null });
  const [products, setProducts] = useState([]);
  const [loadingData, setLoadingData] = useState(true);
  const [newProduct, setNewProduct] = useState({
    name: '',
    category: 'SALADO',
    tag: 'Salado',
    badge: 'Nuevo',
    price: 10500,
    stock: 25,
    emoji: '🥐',
    imageUrl: '',
    description: '',
  });

  const loadDashboard = useCallback(async () => {
    if (!isAdmin) return;
    setLoadingData(true);
    try {
      const [ordersRes, productsRes] = await Promise.all([
        apiRequest('/orders'),
        apiRequest('/catalog/products?includeInactive=true'),
      ]);
      setOrdersData(ordersRes);
      setProducts(productsRes);
    } catch (err) {
      showToast(err.message || 'Error al cargar panel administrativo', 'error');
    } finally {
      setLoadingData(false);
    }
  }, [isAdmin, showToast]);

  useEffect(() => {
    if (!isAdmin) return undefined;
    let active = true;
    Promise.all([
      apiRequest('/orders'),
      apiRequest('/catalog/products?includeInactive=true'),
    ])
      .then(([ordersRes, productsRes]) => {
        if (!active) return;
        setOrdersData(ordersRes);
        setProducts(productsRes);
      })
      .catch(() => {})
      .finally(() => {
        if (active) setLoadingData(false);
      });
    return () => {
      active = false;
    };
  }, [isAdmin]);

  if (loading) {
    return <div className="admin-loading">Verificando permisos...</div>;
  }

  if (!isAuthenticated || !isAdmin) {
    return <Navigate to="/login" state={{ from: '/admin' }} replace />;
  }

  const handleStatusChange = async (orderId, status) => {
    try {
      await apiRequest(`/orders/${orderId}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      });
      showToast(`Pedido actualizado a ${status}`);
      loadDashboard();
    } catch (err) {
      showToast(err.message || 'No se pudo cambiar el estado', 'error');
    }
  };

  const handleCreateProduct = async (e) => {
    e.preventDefault();
    try {
      await apiRequest('/catalog/products', {
        method: 'POST',
        body: JSON.stringify({
          ...newProduct,
          price: Number(newProduct.price),
          stock: Number(newProduct.stock),
          featured: true,
        }),
      });
      showToast(`Producto "${newProduct.name}" creado`);
      setNewProduct({
        name: '',
        category: 'SALADO',
        tag: 'Salado',
        badge: 'Nuevo',
        price: 10500,
        stock: 25,
        emoji: '🥐',
        imageUrl: '',
        description: '',
      });
      loadDashboard();
    } catch (err) {
      showToast(err.message || 'No se pudo crear el producto', 'error');
    }
  };

  const handleToggleProduct = async (product) => {
    try {
      await apiRequest(`/catalog/products/${product.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ active: !product.active }),
      });
      showToast(
        `${product.name} ${product.active ? 'desactivado' : 'activado'}`,
      );
      loadDashboard();
    } catch (err) {
      showToast(err.message || 'No se pudo actualizar', 'error');
    }
  };

  const handleAdjustStock = async (product, delta) => {
    const nextStock = Math.max(0, product.stock + delta);
    try {
      await apiRequest(`/catalog/products/${product.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ stock: nextStock }),
      });
      loadDashboard();
    } catch (err) {
      showToast(err.message || 'Error al ajustar stock', 'error');
    }
  };

  return (
    <div className="admin-page">
      <header className="admin-header">
        <div>
          <p className="eyebrow">Obrador Central • Gestión</p>
          <h1>Panel Administrativo Pingüi</h1>
        </div>
        <button type="button" className="btn-refresh" onClick={loadDashboard}>
          Refrescar datos
        </button>
      </header>

      {ordersData.metrics && (
        <section className="admin-metrics">
          <div className="metric-card">
            <span>Pedidos totales</span>
            <strong>{ordersData.metrics.totalOrders}</strong>
          </div>
          <div className="metric-card">
            <span>En curso</span>
            <strong>{ordersData.metrics.pendingOrders}</strong>
          </div>
          <div className="metric-card">
            <span>Entregados</span>
            <strong>{ordersData.metrics.deliveredOrders}</strong>
          </div>
          <div className="metric-card metric-card--accent">
            <span>Ventas acumuladas</span>
            <strong>{formatCOP(ordersData.metrics.totalRevenue)}</strong>
          </div>
        </section>
      )}

      <div className="admin-tabs">
        <button
          type="button"
          className={tab === 'orders' ? 'active' : ''}
          onClick={() => setTab('orders')}
        >
          Pedidos ({ordersData.orders.length})
        </button>
        <button
          type="button"
          className={tab === 'catalog' ? 'active' : ''}
          onClick={() => setTab('catalog')}
        >
          Catálogo &amp; Stock ({products.length})
        </button>
      </div>

      {loadingData ? (
        <p className="admin-loading-inline">Cargando datos del obrador...</p>
      ) : tab === 'orders' ? (
        <section className="admin-orders-list">
          {ordersData.orders.map((order) => (
            <article key={order.id} className="admin-order-row">
              <div className="admin-order-info">
                <div className="admin-order-title">
                  <strong>{order.orderCode}</strong>
                  <span>{order.customerName}</span>
                  <small>{order.customerPhone} • {order.paymentMethod}</small>
                </div>
                <p className="admin-order-address">{order.deliveryAddress}</p>
                <div className="admin-order-items">
                  {order.items.map((item) => (
                    <span key={item.id} className="item-chip">
                      {item.quantity}× {item.productName}
                    </span>
                  ))}
                </div>
              </div>

              <div className="admin-order-controls">
                <strong className="admin-order-total">
                  {formatCOP(order.total)}
                </strong>
                <select
                  value={order.status}
                  onChange={(e) => handleStatusChange(order.id, e.target.value)}
                  disabled={order.status === 'CANCELADO'}
                >
                  {ORDER_STATUSES.map((st) => (
                    <option key={st} value={st}>
                      {st}
                    </option>
                  ))}
                </select>
              </div>
            </article>
          ))}
        </section>
      ) : (
        <div className="admin-catalog-grid">
          <section className="admin-create-card">
            <h2>Nuevo producto / combo</h2>
            <form onSubmit={handleCreateProduct} className="admin-form">
              <label>
                <span>Nombre</span>
                <input
                  type="text"
                  required
                  value={newProduct.name}
                  onChange={(e) =>
                    setNewProduct((p) => ({ ...p, name: e.target.value }))
                  }
                  placeholder="Ej. Bocadillo Trufa"
                />
              </label>

              <div className="form-row-2">
                <label>
                  <span>Categoría</span>
                  <select
                    value={newProduct.category}
                    onChange={(e) =>
                      setNewProduct((p) => ({
                        ...p,
                        category: e.target.value,
                        tag: e.target.value,
                      }))
                    }
                  >
                    <option value="SALADO">SALADO</option>
                    <option value="DULCE">DULCE</option>
                    <option value="ESPECIAL">ESPECIAL</option>
                    <option value="COMBO">COMBO</option>
                  </select>
                </label>

                <label>
                  <span>Emoji</span>
                  <input
                    type="text"
                    value={newProduct.emoji}
                    onChange={(e) =>
                      setNewProduct((p) => ({ ...p, emoji: e.target.value }))
                    }
                  />
                </label>
              </div>

              <div className="form-row-2">
                <label>
                  <span>Precio (COP)</span>
                  <input
                    type="number"
                    min={1000}
                    step={100}
                    required
                    value={newProduct.price}
                    onChange={(e) =>
                      setNewProduct((p) => ({ ...p, price: e.target.value }))
                    }
                  />
                </label>

                <label>
                  <span>Stock</span>
                  <input
                    type="number"
                    min={0}
                    required
                    value={newProduct.stock}
                    onChange={(e) =>
                      setNewProduct((p) => ({ ...p, stock: e.target.value }))
                    }
                  />
                </label>
              </div>

              <label>
                <span>URL de imagen (opcional)</span>
                <input
                  type="text"
                  value={newProduct.imageUrl}
                  onChange={(e) =>
                    setNewProduct((p) => ({ ...p, imageUrl: e.target.value }))
                  }
                  placeholder="/images/products/bocadillo-crunch.jpg o https://..."
                />
              </label>

              <label>
                <span>Descripción</span>
                <textarea
                  rows={3}
                  required
                  value={newProduct.description}
                  onChange={(e) =>
                    setNewProduct((p) => ({ ...p, description: e.target.value }))
                  }
                  placeholder="Describe ingredientes y sabor..."
                />
              </label>

              <button type="submit" className="btn-create-prod">
                Agregar al catálogo
              </button>
            </form>
          </section>

          <section className="admin-products-list">
            {products.map((prod) => (
              <article key={prod.id} className="admin-prod-row">
                <div className="admin-prod-left">
                  {prod.imageUrl ? (
                    <img
                      src={prod.imageUrl}
                      alt={prod.name}
                      className="prod-thumb"
                    />
                  ) : (
                    <span className="prod-emoji">{prod.emoji}</span>
                  )}
                  <div>
                    <strong>{prod.name}</strong>
                    <small>
                      {prod.category} • {formatCOP(prod.price)}
                    </small>
                  </div>
                </div>

                <div className="admin-prod-right">
                  <div className="stock-control">
                    <button
                      type="button"
                      onClick={() => handleAdjustStock(prod, -5)}
                    >
                      -5
                    </button>
                    <span>Stock: {prod.stock}</span>
                    <button
                      type="button"
                      onClick={() => handleAdjustStock(prod, 5)}
                    >
                      +5
                    </button>
                  </div>

                  <button
                    type="button"
                    className={`toggle-active ${prod.active ? 'on' : 'off'}`}
                    onClick={() => handleToggleProduct(prod)}
                  >
                    {prod.active ? 'Activo' : 'Pausado'}
                  </button>
                </div>
              </article>
            ))}
          </section>
        </div>
      )}
    </div>
  );
}

export default Admin;
