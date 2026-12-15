import { Link } from 'react-router-dom';
import './Footer.css';

function Footer() {
  return (
    <footer className="site-footer">
      <div className="footer-inner">
        <div className="footer-brand">
          <div className="footer-logo-row">
            <span className="footer-emoji">🐧</span>
            <div>
              <h3>Pingüi Comidas</h3>
              <small>Obrador Gourmet &amp; Despensa Fina</small>
            </div>
          </div>
          <p>
            Bocadillos artesanales horneados y fritos al instante, cajas curadas para compartir y
            sabores pensados para disfrutar sin esperas.
          </p>
          <div className="footer-coupons">
            <span>Cupón bienvenida:</span>
            <code>PINGUI10</code>
            <code>FAMILIA20</code>
          </div>
        </div>

        <div className="footer-col">
          <h4>Explorar</h4>
          <Link to="/inicio">Menú &amp; Antojos</Link>
          <Link to="/combos">Combos &amp; Boxes</Link>
          <Link to="/nuestros-sabores">Nuestros Sabores</Link>
          <Link to="/resenas">Reseñas</Link>
        </div>

        <div className="footer-col">
          <h4>Mi Experiencia</h4>
          <Link to="/pedidos">Carrito &amp; Pedidos</Link>
          <Link to="/login">Iniciar Sesión</Link>
          <Link to="/cuenta">Mi Cuenta</Link>
        </div>

        <div className="footer-col">
          <h4>Obrador &amp; Horarios</h4>
          <p>Lun – Dom: 9:00 a.m. – 9:30 p.m.</p>
          <p>Despachos promedio: 35 min</p>
          <p>Av. 16 de Julio # 1490 (El Prado) • La Paz</p>
          <p>pedidos@pinguicomidas.com</p>
        </div>
      </div>

      <div className="footer-bottom">
        <span>© {new Date().getFullYear()} Pingüi Comidas. Todos los derechos reservados.</span>
        <span>Envío gratis en pedidos desde Bs. 25.000</span>
      </div>
    </footer>
  );
}

export default Footer;
