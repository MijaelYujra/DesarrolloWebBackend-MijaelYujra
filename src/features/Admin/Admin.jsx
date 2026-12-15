import { useCallback, useEffect, useState } from 'react';
import { Navigate } from 'react-router-dom';
import { useAuth } from '../../context/useAuth';
import { useCart } from '../../context/useCart';
import { apiRequest, formatCOP, getStoredToken } from '../../services/api';
import './Admin.css';

const ORDER_STATUSES = [
  'RECIBIDO',
  'EN_PREPARACION',
  'EN_CAMINO',
  'ENTREGADO',
  'CANCELADO',
];

const STATUS_COLORS = {
  RECIBIDO: '#009bd1',
  EN_PREPARACION: '#fd651e',
  EN_CAMINO: '#f79009',
  ENTREGADO: '#12b76a',
  CANCELADO: '#d92d20',
};

function SalesCharts({ metrics }) {
  if (!metrics) return null;

  const categories = metrics.byCategory || [];
  const maxCatRevenue = Math.max(1, ...categories.map((c) => c.revenue));

  const statuses = (metrics.byStatus || []).filter((s) => s.count > 0);
  const totalStatusCount = Math.max(
    1,
    statuses.reduce((acc, s) => acc + s.count, 0),
  );

  // Build SVG donut segments
  const radius = 56;
  const circumference = 2 * Math.PI * radius;
  const donutSegments = statuses.reduce((acc, st) => {
    const pct = st.count / totalStatusCount;
    const dash = pct * circumference;
    const prevOffset = acc.length > 0 ? acc[acc.length - 1].nextOffset : 0;
    acc.push({
      ...st,
      dash,
      offset: prevOffset,
      nextOffset: prevOffset + dash,
      color: STATUS_COLORS[st.label] || '#0e2a47',
    });
    return acc;
  }, []);

  const topProducts = metrics.topProducts || [];
  const maxUnits = Math.max(1, ...topProducts.map((p) => p.units));

  return (
    <div className="charts-grid">
      <article className="chart-card">
        <div className="chart-head">
          <h3>Ingresos por categoría</h3>
          <small>Ventas activas acumuladas</small>
        </div>
        {categories.length === 0 ? (
          <p className="chart-empty">Sin ventas registradas aún.</p>
        ) : (
          <svg
            viewBox="0 0 420 210"
            className="chart-svg"
            role="img"
            aria-label="Gráfico de barras de ingresos por categoría"
          >
            {categories.map((cat, idx) => {
              const y = 18 + idx * 44;
              const barWidth = Math.max(
                14,
                Math.round((cat.revenue / maxCatRevenue) * 235),
              );
              return (
                <g key={cat.label}>
                  <text
                    x="4"
                    y={y + 18}
                    fill="#0e2a47"
                    fontSize="12"
                    fontWeight="700"
                  >
                    {cat.label}
                  </text>
                  <rect
                    x="92"
                    y={y + 3}
                    width="235"
                    height="22"
                    rx="8"
                    fill="#f2f4f6"
                  />
                  <rect
                    x="92"
                    y={y + 3}
                    width={barWidth}
                    height="22"
                    rx="8"
                    fill={idx % 2 === 0 ? '#fd651e' : '#009bd1'}
                  />
                  <text
                    x="336"
                    y={y + 18}
                    fill="#191c1e"
                    fontSize="11.5"
                    fontWeight="700"
                  >
                    {formatCOP(cat.revenue)}
                  </text>
                </g>
              );
            })}
          </svg>
        )}
      </article>

      <article className="chart-card">
        <div className="chart-head">
          <h3>Pedidos por estado</h3>
          <small>Distribución operativa actual</small>
        </div>
        <div className="donut-layout">
          <svg
            viewBox="0 0 150 150"
            className="donut-svg"
            role="img"
            aria-label="Gráfico circular de pedidos por estado"
          >
            <circle
              cx="75"
              cy="75"
              r={radius}
              fill="none"
              stroke="#f2f4f6"
              strokeWidth="22"
            />
            {donutSegments.map((seg) => (
              <circle
                key={seg.label}
                cx="75"
                cy="75"
                r={radius}
                fill="none"
                stroke={seg.color}
                strokeWidth="22"
                strokeDasharray={`${seg.dash} ${circumference}`}
                strokeDashoffset={-seg.offset}
                transform="rotate(-90 75 75)"
              />
            ))}
            <text
              x="75"
              y="72"
              textAnchor="middle"
              fill="#0e2a47"
              fontSize="22"
              fontWeight="800"
            >
              {metrics.totalOrders}
            </text>
            <text
              x="75"
              y="90"
              textAnchor="middle"
              fill="#74777e"
              fontSize="10"
              fontWeight="700"
            >
              PEDIDOS
            </text>
          </svg>

          <ul className="donut-legend">
            {donutSegments.map((seg) => (
              <li key={seg.label}>
                <span
                  className="legend-dot"
                  style={{ backgroundColor: seg.color }}
                />
                <span className="legend-label">{seg.label}</span>
                <strong>{seg.count}</strong>
              </li>
            ))}
          </ul>
        </div>
      </article>

      <article className="chart-card chart-card--wide">
        <div className="chart-head">
          <h3>Productos más pedidos</h3>
          <small>Ranking por unidades vendidas</small>
        </div>
        {topProducts.length === 0 ? (
          <p className="chart-empty">Sin ventas registradas aún.</p>
        ) : (
          <div className="top-bars">
            {topProducts.map((prod) => (
              <div key={prod.name} className="top-bar-row">
                <div className="top-bar-meta">
                  <strong>{prod.name}</strong>
                  <span>
                    {prod.units} und • {formatCOP(prod.revenue)}
                  </span>
                </div>
                <div className="top-bar-track">
                  <div
                    className="top-bar-fill"
                    style={{
                      width: `${Math.round((prod.units / maxUnits) * 100)}%`,
                    }}
                  />
                </div>
              </div>
            ))}
          </div>
        )}
      </article>
    </div>
  );
}

function Admin() {
  const { loading, isAuthenticated, isAdmin } = useAuth();
  const { showToast } = useCart();

  const [tab, setTab] = useState('stats');
  const [ordersData, setOrdersData] = useState({ orders: [], metrics: null });
  const [products, setProducts] = useState([]);
  const [editingProduct, setEditingProduct] = useState(null);
  const [savingProduct, setSavingProduct] = useState(false);
  const [accessLogs, setAccessLogs] = useState([]);
  const [loadingData, setLoadingData] = useState(true);
  const [downloadingPdf, setDownloadingPdf] = useState(false);

  const [newProduct, setNewProduct] = useState({
    name: '',
    category: 'SALADO',
    tag: 'Salado',
    badge: 'Nuevo',
    price: 15,
    stock: 25,
    emoji: '🥐',
    imageUrl: '',
    description: '',
  });

  const loadDashboard = useCallback(async () => {
    if (!isAdmin) return;
    setLoadingData(true);
    try {
      const [ordersRes, productsRes, logsRes] = await Promise.all([
        apiRequest('/orders'),
        apiRequest('/catalog/products?includeInactive=true'),
        apiRequest('/auth/access-logs?limit=80'),
      ]);
      setOrdersData(ordersRes);
      setProducts(productsRes);
      setAccessLogs(logsRes);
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
      apiRequest('/auth/access-logs?limit=80'),
    ])
      .then(([ordersRes, productsRes, logsRes]) => {
        if (!active) return;
        setOrdersData(ordersRes);
        setProducts(productsRes);
        setAccessLogs(logsRes);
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

  const handleDownloadPdf = async () => {
    setDownloadingPdf(true);
    try {
      const token = getStoredToken();
      const res = await fetch('/api/orders/report/pdf', {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      if (!res.ok) {
        throw new Error('No se pudo generar el reporte PDF');
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = 'reporte-ventas-pingui.pdf';
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
      showToast('Reporte PDF descargado');
    } catch (err) {
      showToast(err.message || 'Error al descargar PDF', 'error');
    } finally {
      setDownloadingPdf(false);
    }
  };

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
        price: 15,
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

  const startEditingProduct = (product) => {
    setEditingProduct({
      id: product.id,
      name: product.name,
      category: product.category,
      tag: product.tag || '',
      badge: product.badge || '',
      price: product.price,
      stock: product.stock,
      emoji: product.emoji || '🥐',
      imageUrl: product.imageUrl || '',
      description: product.description,
    });
  };

  const handleSaveProduct = async (e) => {
    e.preventDefault();
    if (!editingProduct) return;

    const { id, ...productData } = editingProduct;
    setSavingProduct(true);
    try {
      await apiRequest(`/catalog/products/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          ...productData,
          price: Number(productData.price),
          stock: Number(productData.stock),
        }),
      });
      showToast(`Producto "${productData.name}" actualizado`);
      setEditingProduct(null);
      await loadDashboard();
    } catch (err) {
      showToast(err.message || 'No se pudo actualizar el producto', 'error');
    } finally {
      setSavingProduct(false);
    }
  };

  const handleLogicalDelete = async (product) => {
    try {
      await apiRequest(`/catalog/products/${product.id}`, {
        method: 'DELETE',
      });
      showToast(`${product.name} eliminado lógicamente (active = 0)`);
      loadDashboard();
    } catch (err) {
      showToast(err.message || 'No se pudo eliminar', 'error');
    }
  };

  const handleRestoreProduct = async (product) => {
    try {
      await apiRequest(`/catalog/products/${product.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ active: true }),
      });
      showToast(`${product.name} restaurado al catálogo`);
      loadDashboard();
    } catch (err) {
      showToast(err.message || 'No se pudo restaurar', 'error');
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
        <div className="admin-header-actions">
          <button
            type="button"
            className="btn-pdf-report"
            onClick={handleDownloadPdf}
            disabled={downloadingPdf}
          >
            {downloadingPdf ? 'Generando PDF...' : '📄 Reporte PDF'}
          </button>
          <a
            href="/api/docs"
            target="_blank"
            rel="noreferrer"
            className="btn-swagger-link"
          >
            📘 API Swagger
          </a>
          <button type="button" className="btn-refresh" onClick={loadDashboard}>
            Refrescar
          </button>
        </div>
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
          className={tab === 'stats' ? 'active' : ''}
          onClick={() => setTab('stats')}
        >
          📊 Estadísticas
        </button>
        <button
          type="button"
          className={tab === 'orders' ? 'active' : ''}
          onClick={() => setTab('orders')}
        >
          📦 Pedidos ({ordersData.orders.length})
        </button>
        <button
          type="button"
          className={tab === 'catalog' ? 'active' : ''}
          onClick={() => setTab('catalog')}
        >
          🥐 Catálogo &amp; Stock ({products.length})
        </button>
        <button
          type="button"
          className={tab === 'logs' ? 'active' : ''}
          onClick={() => setTab('logs')}
        >
          🛡️ Logs de Acceso ({accessLogs.length})
        </button>
      </div>

      {loadingData ? (
        <p className="admin-loading-inline">Cargando datos del obrador...</p>
      ) : tab === 'stats' ? (
        <SalesCharts metrics={ordersData.metrics} />
      ) : tab === 'orders' ? (
        <section className="admin-orders-list">
          {ordersData.orders.map((order) => (
            <article key={order.id} className="admin-order-row">
              <div className="admin-order-info">
                <div className="admin-order-title">
                  <strong>{order.orderCode}</strong>
                  <span>{order.customerName}</span>
                  <small>
                    {order.customerPhone} • {order.paymentMethod}
                  </small>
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
      ) : tab === 'catalog' ? (
        <div className="admin-catalog-grid">
          <section className="admin-create-card">
            <h2>Nuevo producto / combo</h2>
            <form onSubmit={handleCreateProduct} className="admin-form">
              <label>
                <span>Nombre</span>
                <input
                  type="text"
                  required
                  minLength={2}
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
                  <span>Precio (Bs.)</span>
                  <input
                    type="number"
                    min={0}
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
                  minLength={5}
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
              <article
                key={prod.id}
                className={`admin-prod-row ${!prod.active ? 'admin-prod-row--inactive' : ''}`}
              >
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
                    <strong>
                      {prod.name}{' '}
                      {!prod.active && (
                        <em className="soft-deleted-tag">(Eliminado lógico)</em>
                      )}
                    </strong>
                    <small>
                      {prod.category} • {formatCOP(prod.price)}
                    </small>
                  </div>
                </div>

                <div className="admin-prod-right">
                  <button
                    type="button"
                    className="btn-edit-prod"
                    onClick={() =>
                      editingProduct?.id === prod.id
                        ? setEditingProduct(null)
                        : startEditingProduct(prod)
                    }
                    disabled={savingProduct}
                  >
                    {editingProduct?.id === prod.id ? 'Cerrar edición' : 'Editar'}
                  </button>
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

                  {prod.active ? (
                    <button
                      type="button"
                      className="toggle-active off"
                      onClick={() => handleLogicalDelete(prod)}
                      title="Eliminación lógica (active = 0)"
                    >
                      Eliminar
                    </button>
                  ) : (
                    <button
                      type="button"
                      className="toggle-active on"
                      onClick={() => handleRestoreProduct(prod)}
                      title="Restaurar registro"
                    >
                      Restaurar
                    </button>
                  )}
                </div>

                {editingProduct?.id === prod.id && (
                  <form
                    className="admin-form admin-prod-editor"
                    onSubmit={handleSaveProduct}
                  >
                    <h3>Editar producto</h3>
                    <div className="form-row-2">
                      <label>
                        <span>Nombre</span>
                        <input
                          type="text"
                          required
                          minLength={2}
                          value={editingProduct.name}
                          onChange={(e) =>
                            setEditingProduct((current) => ({
                              ...current,
                              name: e.target.value,
                            }))
                          }
                        />
                      </label>
                      <label>
                        <span>Categoría</span>
                        <select
                          value={editingProduct.category}
                          onChange={(e) =>
                            setEditingProduct((current) => ({
                              ...current,
                              category: e.target.value,
                            }))
                          }
                        >
                          <option value="SALADO">SALADO</option>
                          <option value="DULCE">DULCE</option>
                          <option value="ESPECIAL">ESPECIAL</option>
                          <option value="COMBO">COMBO</option>
                        </select>
                      </label>
                    </div>

                    <div className="form-row-2">
                      <label>
                        <span>Precio (Bs.)</span>
                        <input
                          type="number"
                          min={0}
                          step={1}
                          required
                          value={editingProduct.price}
                          onChange={(e) =>
                            setEditingProduct((current) => ({
                              ...current,
                              price: e.target.value,
                            }))
                          }
                        />
                      </label>
                      <label>
                        <span>Stock</span>
                        <input
                          type="number"
                          min={0}
                          step={1}
                          required
                          value={editingProduct.stock}
                          onChange={(e) =>
                            setEditingProduct((current) => ({
                              ...current,
                              stock: e.target.value,
                            }))
                          }
                        />
                      </label>
                    </div>

                    <div className="form-row-2">
                      <label>
                        <span>Emoji</span>
                        <input
                          type="text"
                          value={editingProduct.emoji}
                          onChange={(e) =>
                            setEditingProduct((current) => ({
                              ...current,
                              emoji: e.target.value,
                            }))
                          }
                        />
                      </label>
                      <label>
                        <span>Insignia</span>
                        <input
                          type="text"
                          value={editingProduct.badge}
                          onChange={(e) =>
                            setEditingProduct((current) => ({
                              ...current,
                              badge: e.target.value,
                            }))
                          }
                        />
                      </label>
                    </div>

                    <label>
                      <span>Etiqueta</span>
                      <input
                        type="text"
                        value={editingProduct.tag}
                        onChange={(e) =>
                          setEditingProduct((current) => ({
                            ...current,
                            tag: e.target.value,
                          }))
                        }
                      />
                    </label>

                    <label>
                      <span>URL de imagen</span>
                      <input
                        type="text"
                        value={editingProduct.imageUrl}
                        onChange={(e) =>
                          setEditingProduct((current) => ({
                            ...current,
                            imageUrl: e.target.value,
                          }))
                        }
                      />
                    </label>

                    <label>
                      <span>Descripción</span>
                      <textarea
                        rows={3}
                        required
                        value={editingProduct.description}
                        onChange={(e) =>
                          setEditingProduct((current) => ({
                            ...current,
                            description: e.target.value,
                          }))
                        }
                      />
                    </label>

                    <div className="admin-prod-editor-actions">
                      <button
                        type="button"
                        className="btn-cancel-edit"
                        onClick={() => setEditingProduct(null)}
                        disabled={savingProduct}
                      >
                        Cancelar
                      </button>
                      <button
                        type="submit"
                        className="btn-create-prod"
                        disabled={savingProduct}
                      >
                        {savingProduct ? 'Guardando...' : 'Guardar cambios'}
                      </button>
                    </div>
                  </form>
                )}
              </article>
            ))}
          </section>
        </div>
      ) : (
        <section className="logs-card">
          <div className="logs-head">
            <div>
              <h2>Auditoría de Accesos</h2>
              <p>Registro automático de ingresos, salidas, intentos fallidos y bloqueos.</p>
            </div>
          </div>
          <div className="table-scroll">
            <table className="logs-table">
              <thead>
                <tr>
                  <th>Usuario</th>
                  <th>IP</th>
                  <th>Evento</th>
                  <th>Navegador</th>
                  <th>Fecha y Hora</th>
                </tr>
              </thead>
              <tbody>
                {accessLogs.map((log) => (
                  <tr key={log.id}>
                    <td>
                      <strong>{log.userName}</strong>
                      <small className="log-email">{log.userEmail}</small>
                    </td>
                    <td>
                      <code>{log.ip}</code>
                    </td>
                    <td>
                      <span
                        className={`log-event log-event--${String(log.event).toLowerCase()}`}
                      >
                        {log.event}
                      </span>
                    </td>
                    <td>{log.browser}</td>
                    <td>
                      {new Date(
                        log.createdAt.replace(' ', 'T') + 'Z',
                      ).toLocaleString('es-BO')}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  );
}

export default Admin;
