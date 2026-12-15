import { useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/useAuth';
import { useCart } from '../../context/useCart';
import './Login.css';

function Login() {
  const [mode, setMode] = useState('login');
  const [form, setForm] = useState({
    name: '',
    email: '',
    password: '',
    phone: '',
    defaultAddress: '',
  });
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const { login, register } = useAuth();
  const { showToast } = useCart();
  const navigate = useNavigate();
  const location = useLocation();

  const redirectTo = location.state?.from || '/cuenta';

  const handleChange = (e) => {
    setForm((prev) => ({ ...prev, [e.target.name]: e.target.value }));
    setError('');
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);

    try {
      if (mode === 'login') {
        const user = await login(form.email, form.password);
        showToast(`¡Bienvenido de nuevo, ${user.name}!`);
        navigate(user.role === 'ADMIN' ? '/admin' : redirectTo, { replace: true });
      } else {
        const user = await register({
          name: form.name,
          email: form.email,
          password: form.password,
          phone: form.phone,
          defaultAddress: form.defaultAddress,
        });
        showToast(`¡Cuenta creada! Bienvenido, ${user.name}`);
        navigate(redirectTo, { replace: true });
      }
    } catch (err) {
      setError(err.message || 'Ocurrió un error al autenticar');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDemoLogin = async (email, password) => {
    setError('');
    setSubmitting(true);
    try {
      const user = await login(email, password);
      showToast(`Sesión iniciada como ${user.name}`);
      navigate(user.role === 'ADMIN' ? '/admin' : redirectTo, { replace: true });
    } catch (err) {
      setError(err.message || 'No se pudo iniciar la cuenta demo');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="auth-page">
      <div className="auth-shell">
        <aside className="auth-showcase">
          <span className="auth-badge">🐧 Club Pingüi</span>
          <h1>Tu obrador favorito, ahora con tu propia cuenta</h1>
          <p>
            Guarda tu dirección de entrega, sigue tus pedidos en tiempo real, accede a cupones
            exclusivos y comparte reseñas verificadas de tus bocadillos favoritos.
          </p>

          <ul className="auth-perks">
            <li>✓ Historial y estado en vivo de cada pedido</li>
            <li>✓ Checkout en un clic con tus datos guardados</li>
            <li>✓ Reseñas verificadas con insignia de cliente</li>
          </ul>

          <div className="demo-box">
            <span className="demo-title">Accesos rápidos de demostración</span>
            <div className="demo-actions">
              <button
                type="button"
                className="demo-btn"
                disabled={submitting}
                onClick={() => handleDemoLogin('cliente@pinguicomidas.com', 'Pingui123!')}
              >
                <strong>Cliente Demo</strong>
                <small>cliente@pinguicomidas.com</small>
              </button>
              <button
                type="button"
                className="demo-btn demo-btn--admin"
                disabled={submitting}
                onClick={() => handleDemoLogin('admin@pinguicomidas.com', 'AdminPingui123!')}
              >
                <strong>Admin Obrador</strong>
                <small>admin@pinguicomidas.com</small>
              </button>
            </div>
          </div>
        </aside>

        <section className="auth-card">
          <div className="auth-tabs" role="tablist">
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'login'}
              className={mode === 'login' ? 'auth-tab active' : 'auth-tab'}
              onClick={() => {
                setMode('login');
                setError('');
              }}
            >
              Iniciar sesión
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'register'}
              className={mode === 'register' ? 'auth-tab active' : 'auth-tab'}
              onClick={() => {
                setMode('register');
                setError('');
              }}
            >
              Crear cuenta
            </button>
          </div>

          <div className="auth-card-header">
            <h2>
              {mode === 'login'
                ? 'Bienvenido de vuelta'
                : 'Únete a Pingüi Comidas'}
            </h2>
            <p>
              {mode === 'login'
                ? 'Ingresa tus credenciales para continuar con tu pedido.'
                : 'Completa tus datos para disfrutar entregas más rápidas.'}
            </p>
          </div>

          {error && (
            <div className="auth-error" role="alert">
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="auth-form">
            {mode === 'register' && (
              <label className="auth-field">
                <span>Nombre completo</span>
                <input
                  type="text"
                  name="name"
                  required
                  minLength={2}
                  placeholder="Ej. Laura Gómez"
                  value={form.name}
                  onChange={handleChange}
                />
              </label>
            )}

            <label className="auth-field">
              <span>Correo electrónico</span>
              <input
                type="email"
                name="email"
                required
                placeholder="tucorreo@ejemplo.com"
                value={form.email}
                onChange={handleChange}
              />
            </label>

            <label className="auth-field">
              <span>Contraseña</span>
              <input
                type="password"
                name="password"
                required
                minLength={mode === 'register' ? 6 : 1}
                placeholder={mode === 'register' ? 'Mínimo 6 caracteres' : '••••••••'}
                value={form.password}
                onChange={handleChange}
              />
            </label>

            {mode === 'register' && (
              <>
                <label className="auth-field">
                  <span>Teléfono / WhatsApp</span>
                  <input
                    type="tel"
                    name="phone"
                    placeholder="Ej. +57 310 555 1234"
                    value={form.phone}
                    onChange={handleChange}
                  />
                </label>

                <label className="auth-field">
                  <span>Dirección de entrega habitual</span>
                  <input
                    type="text"
                    name="defaultAddress"
                    placeholder="Ej. Calle 72 # 10-24, Apto 301"
                    value={form.defaultAddress}
                    onChange={handleChange}
                  />
                </label>
              </>
            )}

            <button type="submit" className="auth-submit" disabled={submitting}>
              {submitting
                ? 'Procesando...'
                : mode === 'login'
                  ? 'Ingresar a mi cuenta'
                  : 'Crear cuenta gratis'}
            </button>
          </form>
        </section>
      </div>
    </div>
  );
}

export default Login;
