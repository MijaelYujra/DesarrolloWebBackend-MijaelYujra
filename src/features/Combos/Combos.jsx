import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useCart } from '../../context/useCart';
import { apiRequest, formatCOP } from '../../services/api';
import './Combos.css';

const FALLBACK_COMBOS = [
  {
    id: 5,
    name: 'Combo Clásico',
    price: 18000,
    badge: 'Más pedido',
    emoji: '🥤',
    imageUrl: '/images/products/combo-clasico.jpg',
    description: '2 bocadillos a elección + bebida refrescante + salsas artesanales para compartir en cualquier momento.',
    features: ['2 bocadillos artesanales', '1 bebida fría 400ml', '2 salsas premium'],
    stock: 45,
  },
  {
    id: 6,
    name: 'Combo Familiar',
    price: 32000,
    badge: 'Ideal para grupo',
    emoji: '🎉',
    imageUrl: '/images/products/combo-familiar.jpg',
    description: 'Una opción completa para reuniones con 8 porciones surtidas, bebidas y variedad de sabores.',
    features: ['8 porciones surtidas', '2 bebidas familiares', '4 salsas de obrador'],
    stock: 25,
  },
  {
    id: 2,
    name: 'Box Pingüi',
    price: 24000,
    badge: 'Curado por nosotros',
    emoji: '📦',
    imageUrl: '/images/products/box-pingui.jpg',
    description: 'Selección premium con 6 bocadillos salados y dulces + 2 salsas de la casa para disfrutar con amigos.',
    features: ['6 bocadillos mixtos', '2 salsas artesanales', 'Empaque térmico premium'],
    stock: 30,
  },
];

const comboHighlights = [
  { value: '1.800+', label: 'pedidos felices' },
  { value: '35 min', label: 'tiempo de entrega' },
  { value: '4.9/5', label: 'calificación media' },
];

function Combos() {
  const [combos, setCombos] = useState(FALLBACK_COMBOS);
  const { addProduct } = useCart();
  const navigate = useNavigate();

  useEffect(() => {
    let active = true;
    apiRequest('/catalog/products?category=COMBO')
      .then((data) => {
        if (active && Array.isArray(data) && data.length > 0) {
          setCombos(data);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  const recommended =
    combos.find((c) => c.name === 'Combo Familiar') || combos[0];

  return (
    <div className="combos">
      <section className="combos-hero">
        <div className="combos-hero__content">
          <p className="eyebrow">Combos y boxes</p>
          <h2>Soluciones de sabor para cada momento del día</h2>
          <p className="combos-lead">
            Diseñamos propuestas prácticas, sabrosas y visualmente atractivas para acompañar reuniones,
            almuerzos rápidos, tardes y celebraciones sin complicaciones.
          </p>

          <div className="combo-stats">
            {comboHighlights.map((item) => (
              <div key={item.label} className="combo-stat">
                <strong>{item.value}</strong>
                <span>{item.label}</span>
              </div>
            ))}
          </div>
        </div>

        <div className="combo-showcase">
          <div className="showcase-card">
            <span>Recomendado</span>
            <h3>{recommended?.name || 'Combo Familiar'}</h3>
            <p>
              La mejor opción para compartir sin perder sabor, variedad ni comodidad.
              Incluye envío gratis automático.
            </p>
            {recommended && (
              <button
                type="button"
                className="showcase-cta"
                onClick={() => {
                  addProduct(recommended, 1);
                  navigate('/pedidos');
                }}
              >
                Pedir {recommended.name} ({formatCOP(recommended.price)})
              </button>
            )}
          </div>
        </div>
      </section>

      <section className="combos-section">
        <div className="section-header">
          <p className="eyebrow">Nuestra propuesta</p>
          <h2>Elige el combo que mejor te acompaña</h2>
        </div>

        <div className="combo-grid">
          {combos.map((combo) => (
            <article key={combo.id || combo.name} className="combo-card">
              {combo.imageUrl && (
                <div className="combo-visual">
                  <img
                    src={combo.imageUrl}
                    alt={combo.name}
                    loading="lazy"
                  />
                </div>
              )}
              <div className="combo-card-top">
                <span className="combo-tag">{combo.badge || 'Combo'}</span>
                <span className="combo-emoji">{combo.emoji || '📦'}</span>
              </div>
              <h3>{combo.name}</h3>
              <div className="combo-price">{formatCOP(combo.price)}</div>
              <p>{combo.description}</p>

              <ul className="combo-features">
                {(combo.features || []).map((feature) => (
                  <li key={feature}>{feature}</li>
                ))}
              </ul>

              <button
                type="button"
                disabled={combo.stock <= 0}
                onClick={() => addProduct(combo, 1)}
              >
                {combo.stock > 0 ? '+ Agregar al carrito' : 'Agotado'}
              </button>
            </article>
          ))}
        </div>
      </section>

      <section className="combo-benefits">
        <article>
          <div className="benefit-icon">⚡</div>
          <h3>Entrega rápida</h3>
          <p>Preparados con velocidad para que disfrutes cada pedido sin largas esperas.</p>
        </article>
        <article>
          <div className="benefit-icon">🥘</div>
          <h3>Variedad real</h3>
          <p>Todos los combos están pensados para satisfacer distintos gustos y momentos.</p>
        </article>
        <article>
          <div className="benefit-icon">✨</div>
          <h3>Presentación premium</h3>
          <p>Una experiencia más cuidada, moderna y atractiva desde la primera impresión.</p>
        </article>
      </section>
    </div>
  );
}

export default Combos;
