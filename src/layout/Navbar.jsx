import { useState } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/useAuth';
import { useCart } from '../context/useCart';
import Footer from '../components/Footer';
import CartSidebar from '../components/CartSidebar';
import AssistantWidget from '../components/AssistantWidget';
import usuarioIcon from '../assets/usuario.png';
import './Navbar.css';

const navbarItems = [
  { label: 'Menú & Antojos', path: '/inicio', icon: 'M' },
  { label: 'Combos & Boxes', path: '/combos', icon: 'CB' },
  { label: 'Nuestros sabores', path: '/nuestros-sabores', icon: 'N' },
  { label: 'Reseñas', path: '/resenas', icon: 'R' },
];

const HIDE_SIDEBAR_ROUTES = ['/pedidos', '/login', '/cuenta', '/admin'];

function Navbar() {
  const navigate = useNavigate();
  const location = useLocation();
  const { user, isAuthenticated, isAdmin, logout } = useAuth();
  const { itemCount } = useCart();
  const [menuOpen, setMenuOpen] = useState(false);
  const [mobileCartOpen, setMobileCartOpen] = useState(false);

  const showCartSidebar = !HIDE_SIDEBAR_ROUTES.some((route) =>
    location.pathname.startsWith(route),
  );

  const handleCartButtonClick = () => {
    if (showCartSidebar && window.innerWidth <= 1080) {
      setMobileCartOpen((open) => !open);
      return;
    }
    navigate('/pedidos');
  };

  const initials = user?.name
    ? user.name
        .split(' ')
        .slice(0, 2)
        .map((n) => n[0])
        .join('')
        .toUpperCase()
    : '';

  return (
    <div
      className={`app-layout ${showCartSidebar ? 'app-layout--with-sidebar' : ''}`}
    >
      <header className="navbar">
        <div
          className="titulo"
          onClick={() => {
            setMenuOpen(false);
            navigate('/inicio');
          }}
        >
          <span className="logo">🐧</span>
          <div className="titulo-text">
            <h4>Pingüi Comidas</h4>
            <p>Obrador Gourmet &amp; Despensa Fina</p>
          </div>
        </div>

        <nav className={`acciones ${menuOpen ? 'acciones--open' : ''}`}>
          {navbarItems.map((item) => (
            <NavbarItem
              key={item.path}
              item={item}
              onSelect={() => setMenuOpen(false)}
            />
          ))}
          {isAdmin && (
            <NavLink
              to="/admin"
              onClick={() => setMenuOpen(false)}
              className={({ isActive }) =>
                `navbar-link ${isActive ? 'navbar-link-active' : 'navbar-link-inactive'}`
              }
            >
              <span>A</span>
              Panel Admin
            </NavLink>
          )}
        </nav>

        <div className="info-personal">
          <div className="status-pill">
            <span className="status-dot" />
            Abierto ahora
          </div>

          <button
            type="button"
            className="contacto"
            onClick={handleCartButtonClick}
            title="Ir a Pedidos y Carrito"
          >
            <span>{itemCount}</span>
            {itemCount > 0 ? 'Ordenar' : 'Pedir ahora'}
          </button>

          {isAuthenticated ? (
            <div className="account-actions">
              <button
                type="button"
                className="cuenta-user-btn"
                onClick={() => navigate('/cuenta')}
                title="Ir a mi cuenta"
              >
                <span className="cuenta-avatar">{initials || 'U'}</span>
                <span className="cuenta-name">
                  {user.name.split(' ')[0]}
                </span>
              </button>
              <button
                type="button"
                className="cuenta-logout-mini"
                onClick={async () => {
                  await logout();
                  navigate('/inicio');
                }}
                title="Cerrar sesión"
              >
                Salir
              </button>
            </div>
          ) : (
            <button
              type="button"
              className="cuenta-login-btn"
              onClick={() => navigate('/login')}
              title="Iniciar sesión o registrarse"
            >
              <img className="icons" src={usuarioIcon} alt="Usuario" />
              <span>Ingresar</span>
            </button>
          )}

          <button
            type="button"
            className="mobile-menu-toggle"
            aria-label="Abrir menú"
            onClick={() => setMenuOpen((o) => !o)}
          >
            {menuOpen ? '✕' : '☰'}
          </button>
        </div>
      </header>

      <main className="main-content">
        <Outlet />
      </main>

      <Footer />

      {showCartSidebar && (
        <CartSidebar
          mobileOpen={mobileCartOpen}
          onCloseMobile={() => setMobileCartOpen(false)}
        />
      )}

      <AssistantWidget />
    </div>
  );
}

function NavbarItem({ item, onSelect }) {
  return (
    <NavLink
      to={item.path}
      onClick={onSelect}
      className={({ isActive }) =>
        `navbar-link ${isActive ? 'navbar-link-active' : 'navbar-link-inactive'}`
      }
    >
      <span>{item.icon}</span>
      {item.label}
    </NavLink>
  );
}

export default Navbar;
