import { useCallback, useEffect, useState } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/useAuth';
import { useCart } from '../../context/useCart';
import { apiRequest, formatCOP, getStoredToken } from '../../services/api';
import './Cuenta.css';

const STATUS_LABELS = {
  RECIBIDO: 'Recibido',
  EN_PREPARACION: 'En preparación',
  EN_CAMINO: 'En camino',
  ENTREGADO: 'Entregado',
  CANCELADO: 'Cancelado',
};

function Cuenta() {
  const { user, loading, isAuthenticated, isAdmin, updateProfile, logout } = useAuth();
  const { showToast } = useCart();
  const navigate = useNavigate();

  const [profileDraft, setProfileDraft] = useState({
    name: null,
    phone: null,
    defaultAddress: null,
  });
  const [savingProfile, setSavingProfile] = useState(false);
  const [orders, setOrders] = useState([]);
  const [loadingOrders, setLoadingOrders] = useState(true);

  const profileForm = {
    name: profileDraft.name ?? user?.name ?? '',
    phone: profileDraft.phone ?? user?.phone ?? '',
    defaultAddress: profileDraft.defaultAddress ?? user?.defaultAddress ?? '',
  };

  const fetchOrders = useCallback(async () => {
    if (!isAuthenticated) return;
    setLoadingOrders(true);
    try {
      const data = await apiRequest('/orders/mine');
      setOrders(data);
    } catch (err) {
      showToast(err.message || 'Error al cargar pedidos', 'error');
    } finally {
      setLoadingOrders(false);
    }
  }, [isAuthenticated, showToast]);

  useEffect(() => {
    if (!isAuthenticated) return undefined;
    let active = true;
    apiRequest('/orders/mine')
      .then((data) => {
        if (active) setOrders(data);
      })
      .catch(() => {})
      .finally(() => {
        if (active) setLoadingOrders(false);
      });
    return () => {
      active = false;
    };
  }, [isAuthenticated]);

  if (loading) {
    return <div className="cuenta-loading">Cargando tu cuenta...</div>;
  }

  if (!isAuthenticated) {
    return <Navigate to="/login" state={{ from: '/cuenta' }} replace />;
  }

  const handleSaveProfile = async (e) => {
    e.preventDefault();
    setSavingProfile(true);
    try {
      await updateProfile(profileForm);
      showToast('Perfil actualizado correctamente');
    } catch (err) {
      showToast(err.message || 'No se pudo actualizar el perfil', 'error');
    } finally {
      setSavingProfile(false);
    }
  };

  const handleCancelOrder = async (orderId) => {
    try {
      await apiRequest(`/orders/${orderId}/cancel`, { method: 'PATCH' });
      showToast('Pedido cancelado y stock restaurado');
      fetchOrders();
    } catch (err) {
      showToast(err.message || 'No se pudo cancelar el pedido', 'error');
    }
  };

  const handleLogout = async () => {
    await logout();
    showToast('Has cerrado sesión');
    navigate('/inicio');
  };

  const handleDownloadReceipt = async (order) => {
    try {
      const token = getStoredToken();
      const res = await fetch(`/api/orders/${order.id}/receipt/pdf`, {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      if (!res.ok) throw new Error('No se pudo generar el comprobante PDF');
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `comprobante-${order.orderCode}.pdf`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
      showToast(`Comprobante ${order.orderCode} descargado`);
    } catch (err) {
      showToast(err.message || 'Error al descargar comprobante', 'error');
    }
  };

  return (
    <div className="cuenta-page">
      <header className="cuenta-header">
        <div>
          <p className="eyebrow">Mi Espacio Pingüi</p>
          <h1>Hola, {user.name}</h1>
          <p className="cuenta-sub">
            {user.email} •{' '}
            <span className={`role-pill role-pill--${user.role.toLowerCase()}`}>
              {user.role === 'ADMIN' ? 'Administrador Obrador' : 'Cliente'}
            </span>
          </p>
        </div>

        <div className="cuenta-header-actions">
          {isAdmin && (
            <button
              type="button"
              className="btn-admin-link"
              onClick={() => navigate('/admin')}
            >
              Panel Admin
            </button>
          )}
          <button type="button" className="btn-logout" onClick={handleLogout}>
            Cerrar sesión
          </button>
        </div>
      </header>

      <div className="cuenta-grid">
        <section className="cuenta-card">
          <h2>Datos de entrega</h2>
          <p className="card-desc">
            Estos datos se autocompletarán cada vez que confirmes un pedido.
          </p>

          <form onSubmit={handleSaveProfile} className="cuenta-form">
            <label>
              <span>Nombre completo</span>
              <input
                type="text"
                required
                value={profileForm.name}
                onChange={(e) =>
                  setProfileDraft((p) => ({ ...p, name: e.target.value }))
                }
              />
            </label>

            <label>
              <span>Teléfono / WhatsApp</span>
              <input
                type="tel"
                value={profileForm.phone}
                onChange={(e) =>
                  setProfileDraft((p) => ({ ...p, phone: e.target.value }))
                }
                placeholder="+591 70000000"
              />
            </label>

            <label>
              <span>Dirección habitual</span>
              <input
                type="text"
                value={profileForm.defaultAddress}
                onChange={(e) =>
                  setProfileDraft((p) => ({
                    ...p,
                    defaultAddress: e.target.value,
                  }))
                }
                placeholder="Av./Calle, número, zona o edificio"
              />
            </label>

            <button
              type="submit"
              className="btn-save-profile"
              disabled={savingProfile}
            >
              {savingProfile ? 'Guardando...' : 'Guardar cambios'}
            </button>
          </form>
        </section>

        <section className="cuenta-card cuenta-orders-card">
          <div className="orders-top">
            <div>
              <h2>Historial de pedidos</h2>
              <p className="card-desc">
                Seguimiento en tiempo real de todos tus antojos.
              </p>
            </div>
            <button
              type="button"
              className="btn-refresh"
              onClick={fetchOrders}
            >
              Actualizar
            </button>
          </div>

          {loadingOrders ? (
            <p className="empty-state">Cargando tus pedidos...</p>
          ) : orders.length === 0 ? (
            <div className="empty-state">
              <p>Aún no has realizado ningún pedido con tu cuenta.</p>
              <button
                type="button"
                className="btn-save-profile"
                onClick={() => navigate('/combos')}
              >
                Explorar Combos
              </button>
            </div>
          ) : (
            <div className="orders-list">
              {orders.map((order) => (
                <article key={order.id} className="order-item-card">
                  <div className="order-item-top">
                    <div>
                      <strong>{order.orderCode}</strong>
                      <small>
                        {new Date(order.createdAt.replace(' ', 'T') + 'Z').toLocaleString('es-BO')}
                      </small>
                    </div>
                    <span
                      className={`order-status order-status--${order.status.toLowerCase()}`}
                    >
                      {STATUS_LABELS[order.status] || order.status}
                    </span>
                  </div>

                  <ul className="order-lines">
                    {order.items.map((line) => (
                      <li key={line.id}>
                        <span>
                          {line.quantity}× {line.productName}
                        </span>
                        <span>{formatCOP(line.lineTotal)}</span>
                      </li>
                    ))}
                  </ul>

                  <div className="order-item-footer">
                    <div>
                      <small>Entrega en: {order.deliveryAddress}</small>
                      <strong>Total: {formatCOP(order.total)}</strong>
                    </div>

                    <div className="order-footer-btns">
                      <button
                        type="button"
                        className="btn-receipt-pdf"
                        onClick={() => handleDownloadReceipt(order)}
                      >
                        📄 Comprobante PDF
                      </button>

                      {order.status === 'RECIBIDO' && (
                        <button
                          type="button"
                          className="btn-cancel-order"
                          onClick={() => handleCancelOrder(order.id)}
                        >
                          Cancelar pedido
                        </button>
                      )}
                    </div>
                  </div>
                </article>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}

export default Cuenta;
