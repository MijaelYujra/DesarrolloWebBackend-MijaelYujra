import { useCallback, useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/useAuth';
import { useCart } from '../../context/useCart';
import { apiRequest } from '../../services/api';
import { evaluatePasswordStrength } from '../../utils/passwordStrength';
import './Login.css';

function PasswordStrengthMeter({ password }) {
  if (!password) return null;
  const result = evaluatePasswordStrength(password);
  const levelClass = result.level.toLowerCase();

  return (
    <div className="pw-meter">
      <div className="pw-meter-bar">
        <div
          className={`pw-meter-fill pw-meter-fill--${levelClass}`}
          style={{ width: `${Math.max(20, result.score)}%` }}
        />
      </div>
      <div className="pw-meter-meta">
        <span className={`pw-badge pw-badge--${levelClass}`}>
          Seguridad: {result.label}
        </span>
        <small>
          {result.level === 'DEBIL'
            ? 'Mínimo nivel Intermedio requerido'
            : 'Válida para continuar'}
        </small>
      </div>
      <div className="pw-checks">
        <span className={result.checks.minLength ? 'ok' : ''}>8+ chars</span>
        <span className={result.checks.hasUpper ? 'ok' : ''}>Mayúscula</span>
        <span className={result.checks.hasLower ? 'ok' : ''}>Minúscula</span>
        <span className={result.checks.hasNumber ? 'ok' : ''}>Número</span>
        <span className={result.checks.hasSymbol ? 'ok' : ''}>Símbolo</span>
      </div>
    </div>
  );
}

function Login() {
  const [mode, setMode] = useState('login');
  const [form, setForm] = useState({
    name: '',
    email: '',
    password: '',
    phone: '',
    defaultAddress: '',
    captchaAnswer: '',
    recoveryCode: '',
    newPassword: '',
  });

  const [captcha, setCaptcha] = useState({ captchaId: '', dataUrl: '' });
  const [error, setError] = useState('');
  const [infoMsg, setInfoMsg] = useState('');
  const [recoveryStep, setRecoveryStep] = useState(1);
  const [lockSeconds, setLockSeconds] = useState(0);
  const [submitting, setSubmitting] = useState(false);

  const { login, register } = useAuth();
  const { showToast } = useCart();
  const navigate = useNavigate();
  const location = useLocation();

  const redirectTo = location.state?.from || '/cuenta';

  const refreshCaptcha = useCallback(() => {
    apiRequest('/auth/captcha')
      .then((data) => {
        setCaptcha({ captchaId: data.captchaId, dataUrl: data.dataUrl });
        setForm((prev) => ({ ...prev, captchaAnswer: '' }));
      })
      .catch(() => {
        setError('No se pudo cargar el CAPTCHA del servidor.');
      });
  }, []);

  useEffect(() => {
    let active = true;
    apiRequest('/auth/captcha')
      .then((data) => {
        if (active) {
          setCaptcha({ captchaId: data.captchaId, dataUrl: data.dataUrl });
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (lockSeconds <= 0) return undefined;
    const timer = setInterval(() => {
      setLockSeconds((prev) => (prev > 1 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(timer);
  }, [lockSeconds]);

  const handleChange = (e) => {
    setForm((prev) => ({ ...prev, [e.target.name]: e.target.value }));
    setError('');
  };

  const switchMode = (nextMode) => {
    setMode(nextMode);
    setError('');
    setInfoMsg('');
    setRecoveryStep(1);
    refreshCaptcha();
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setInfoMsg('');

    if (mode === 'register') {
      const strength = evaluatePasswordStrength(form.password);
      if (strength.level === 'DEBIL') {
        setError(
          'Tu contraseña es Débil. Debe alcanzar nivel Intermedio o Fuerte (combina mayúsculas, minúsculas y números).',
        );
        return;
      }
    }

    if (mode === 'forgot' && recoveryStep === 2) {
      const strength = evaluatePasswordStrength(form.newPassword);
      if (strength.level === 'DEBIL') {
        setError(
          'La nueva contraseña es Débil. Debe ser al menos Intermedio.',
        );
        return;
      }
    }

    setSubmitting(true);
    try {
      if (mode === 'login') {
        const user = await login(
          form.email,
          form.password,
          captcha.captchaId,
          form.captchaAnswer,
        );
        showToast(`¡Bienvenido de nuevo, ${user.name}!`);
        navigate(user.role === 'ADMIN' ? '/admin' : redirectTo, {
          replace: true,
        });
      } else if (mode === 'register') {
        const user = await register({
          name: form.name,
          email: form.email,
          password: form.password,
          phone: form.phone,
          defaultAddress: form.defaultAddress,
          captchaId: captcha.captchaId,
          captchaAnswer: form.captchaAnswer,
        });
        showToast(`¡Cuenta creada! Bienvenido, ${user.name}`);
        navigate(redirectTo, { replace: true });
      } else if (mode === 'forgot') {
        if (recoveryStep === 1) {
          const res = await apiRequest('/auth/forgot-password', {
            method: 'POST',
            body: JSON.stringify({
              email: form.email,
              captchaId: captcha.captchaId,
              captchaAnswer: form.captchaAnswer,
            }),
          });
          setInfoMsg(
            res.demoCode
              ? `${res.message} (Código de prueba local: ${res.demoCode})`
              : res.message,
          );
          if (res.demoCode) {
            setForm((p) => ({ ...p, recoveryCode: res.demoCode }));
          }
          setRecoveryStep(2);
        } else {
          const res = await apiRequest('/auth/reset-password', {
            method: 'POST',
            body: JSON.stringify({
              email: form.email,
              code: form.recoveryCode,
              newPassword: form.newPassword,
            }),
          });
          showToast(res.message);
          setMode('login');
          setRecoveryStep(1);
          setInfoMsg(res.message);
          refreshCaptcha();
        }
      }
    } catch (err) {
      setError(err.message || 'Ocurrió un error al autenticar');
      if (err.status === 429) {
        const match = String(err.message).match(/(\d+)\s*s/i);
        setLockSeconds(match ? Number(match[1]) : 120);
      }
      refreshCaptcha();
    } finally {
      setSubmitting(false);
    }
  };

  const prefillDemo = (email, password) => {
    setMode('login');
    setError('');
    setInfoMsg(
      'Credenciales cargadas. Escribe el CAPTCHA para ingresar de forma segura.',
    );
    setForm((prev) => ({
      ...prev,
      email,
      password,
    }));
  };

  return (
    <div className="auth-page">
      <div className="auth-shell">
        <aside className="auth-showcase">
          <span className="auth-badge">🐧 Club Pingüi • Seguridad Activa</span>
          <h1>Tu obrador favorito, protegido y listo para ti</h1>
          <p>
            Contamos con verificación CAPTCHA, control de intentos fallidos,
            contraseñas cifradas con evaluación de fortaleza, auditoría de acceso y
            recuperación rápida de contraseña.
          </p>

          <ul className="auth-perks">
            <li>✓ CAPTCHA anti-bots en ingreso, registro y recuperación</li>
            <li>✓ Bloqueo automático temporal tras 3 intentos fallidos</li>
            <li>✓ Registro de logs de ingreso/salida con IP y navegador</li>
          </ul>

          <div className="demo-box">
            <span className="demo-title">Autocompletar cuentas de prueba</span>
            <div className="demo-actions">
              <button
                type="button"
                className="demo-btn"
                onClick={() =>
                  prefillDemo('cliente@pinguicomidas.com', 'Pingui123!')
                }
              >
                <strong>Cliente Demo</strong>
                <small>cliente@pinguicomidas.com</small>
              </button>
              <button
                type="button"
                className="demo-btn demo-btn--admin"
                onClick={() =>
                  prefillDemo('admin@pinguicomidas.com', 'AdminPingui123!')
                }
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
              onClick={() => switchMode('login')}
            >
              Iniciar sesión
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'register'}
              className={mode === 'register' ? 'auth-tab active' : 'auth-tab'}
              onClick={() => switchMode('register')}
            >
              Crear cuenta
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'forgot'}
              className={mode === 'forgot' ? 'auth-tab active' : 'auth-tab'}
              onClick={() => switchMode('forgot')}
            >
              Recuperar
            </button>
          </div>

          <div className="auth-card-header">
            <h2>
              {mode === 'login'
                ? 'Bienvenido de vuelta'
                : mode === 'register'
                  ? 'Únete a Pingüi Comidas'
                  : 'Recupera tu contraseña'}
            </h2>
            <p>
              {mode === 'login'
                ? 'Ingresa tus credenciales y el código CAPTCHA (máx. 3 intentos).'
                : mode === 'register'
                  ? 'Crea tu cuenta con una contraseña segura (Intermedio o Fuerte).'
                  : recoveryStep === 1
                    ? 'Solicita un código temporal para restablecer tu acceso.'
                    : 'Ingresa el código recibido y define tu nueva contraseña.'}
            </p>
          </div>

          {lockSeconds > 0 && (
            <div className="auth-lock-banner" role="alert">
              ⏳ Acceso bloqueado temporalmente por seguridad. Podrás reintentar en{' '}
              <strong>{lockSeconds}s</strong>.
            </div>
          )}

          {error && (
            <div className="auth-error" role="alert">
              {error}
            </div>
          )}

          {infoMsg && (
            <div className="auth-info" role="status">
              {infoMsg}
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

            {(mode === 'login' || mode === 'register') && (
              <label className="auth-field">
                <span>Contraseña</span>
                <input
                  type="password"
                  name="password"
                  required
                  minLength={mode === 'register' ? 6 : 1}
                  placeholder={
                    mode === 'register'
                      ? 'Mín. 6 chars, mayúsculas, minúsculas y número'
                      : '••••••••'
                  }
                  value={form.password}
                  onChange={handleChange}
                />
                {mode === 'register' && (
                  <PasswordStrengthMeter password={form.password} />
                )}
              </label>
            )}

            {mode === 'register' && (
              <>
                <label className="auth-field">
                  <span>Teléfono / WhatsApp</span>
                  <input
                    type="tel"
                    name="phone"
                    placeholder="Ej. +591 71234567"
                    value={form.phone}
                    onChange={handleChange}
                  />
                </label>

                <label className="auth-field">
                  <span>Dirección de entrega habitual</span>
                  <input
                    type="text"
                    name="defaultAddress"
                    placeholder="Ej. Av. 6 de Agosto # 2450, Sopocachi"
                    value={form.defaultAddress}
                    onChange={handleChange}
                  />
                </label>
              </>
            )}

            {mode === 'forgot' && recoveryStep === 2 && (
              <>
                <label className="auth-field">
                  <span>Código de recuperación (6 dígitos)</span>
                  <input
                    type="text"
                    name="recoveryCode"
                    required
                    minLength={4}
                    placeholder="Ej. 482910"
                    value={form.recoveryCode}
                    onChange={handleChange}
                  />
                </label>

                <label className="auth-field">
                  <span>Nueva contraseña</span>
                  <input
                    type="password"
                    name="newPassword"
                    required
                    minLength={6}
                    placeholder="Mínimo nivel Intermedio"
                    value={form.newPassword}
                    onChange={handleChange}
                  />
                  <PasswordStrengthMeter password={form.newPassword} />
                </label>
              </>
            )}

            {(mode !== 'forgot' || recoveryStep === 1) && (
              <div className="captcha-block">
                <span>Verificación CAPTCHA</span>
                <div className="captcha-row">
                  {captcha.dataUrl ? (
                    <img
                      src={captcha.dataUrl}
                      alt="Código CAPTCHA"
                      className="captcha-img"
                    />
                  ) : (
                    <div className="captcha-placeholder">Cargando...</div>
                  )}
                  <button
                    type="button"
                    className="captcha-refresh"
                    onClick={refreshCaptcha}
                    title="Generar nuevo CAPTCHA"
                  >
                    ↻ Nuevo
                  </button>
                </div>
                <input
                  type="text"
                  name="captchaAnswer"
                  required
                  autoComplete="off"
                  placeholder="Escribe los 5 caracteres de la imagen"
                  value={form.captchaAnswer}
                  onChange={handleChange}
                  className="captcha-input"
                />
              </div>
            )}

            <button
              type="submit"
              className="auth-submit"
              disabled={submitting || (mode === 'login' && lockSeconds > 0)}
            >
              {submitting
                ? 'Procesando...'
                : mode === 'login'
                  ? lockSeconds > 0
                    ? `Bloqueado (${lockSeconds}s)`
                    : 'Ingresar a mi cuenta'
                  : mode === 'register'
                    ? 'Crear cuenta segura'
                    : recoveryStep === 1
                      ? 'Enviar código de recuperación'
                      : 'Restablecer contraseña'}
            </button>

            {mode === 'login' && (
              <button
                type="button"
                className="forgot-link-btn"
                onClick={() => switchMode('forgot')}
              >
                ¿Olvidaste tu contraseña? Recupérala aquí
              </button>
            )}
          </form>
        </section>
      </div>
    </div>
  );
}

export default Login;
