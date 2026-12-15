import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useCart } from '../../context/useCart';
import { apiRequest, formatCOP } from '../../services/api';
import Hero from '../../assets/hero.jpg';
import './Inicio.css';

const tireItems = [
  { id: 1, label: '4.9/5 valoración', icon: '★' },
  { id: 2, label: 'Hecho y frito al instante', icon: '🔥' },
  { id: 3, label: 'Entrega caliente garantizada', icon: '🛵' },
];

const FALLBACK_PRODUCTS = [
  {
    id: 1,
    name: 'Bocadillo Crunch',
    category: 'SALADO',
    tag: 'Salado',
    price: 9500,
    description: 'Pollo crujiente, queso derretido y sazón dorada que hace pedir más.',
    accent: 'orange',
    emoji: '🍗',
    imageUrl: '/images/products/bocadillo-crunch.jpg',
    stock: 40,
  },
  {
    id: 2,
    name: 'Box Pingüi',
    category: 'COMBO',
    tag: 'Combo',
    price: 24000,
    description: 'Variedad premium para compartir en reuniones, tardes o momentos especiales.',
    accent: 'blue',
    emoji: '📦',
    imageUrl: '/images/products/box-pingui.jpg',
    stock: 30,
  },
  {
    id: 3,
    name: 'Dulce Tentación',
    category: 'DULCE',
    tag: 'Dulce',
    price: 8900,
    description: 'Dulce de leche con textura suave, mucha intensidad y toque casero.',
    accent: 'gold',
    emoji: '🍯',
    imageUrl: '/images/products/dulce-tentacion.jpg',
    stock: 35,
  },
  {
    id: 4,
    name: 'Chef del Día',
    category: 'ESPECIAL',
    tag: 'Especial',
    price: 12500,
    description: 'Una propuesta artesanal con sabor más intenso y visión gourmet.',
    accent: 'dark',
    emoji: '👨‍🍳',
    imageUrl: '/images/products/chef-del-dia.jpg',
    stock: 20,
  },
];

const valuePoints = [
  {
    title: 'Recién hecho al instante',
    text: 'Cada lote se hornea y fríe sobre pedido para conservar esa textura crujiente por fuera y suave por dentro.',
    icon: '✓',
    accent: 'orange',
    index: '01',
  },
  {
    title: 'Ingredientes de despensa fina',
    text: 'Quesos frescos, carnes sazonadas en casa, dulce de leche artesanal y salsas preparadas cada mañana.',
    icon: '✦',
    accent: 'blue',
    index: '02',
  },
  {
    title: 'Empaque térmico inteligente',
    text: 'Diseñado para conservar el calor y evitar humedad durante el recorrido hasta tu mesa.',
    icon: '★',
    accent: 'gold',
    index: '03',
  },
  {
    title: 'Entregas en 35 minutos',
    text: 'Seguimiento en tiempo real desde que entra al obrador hasta que toca tu puerta. Envío gratis desde Bs25.00.',
    icon: '✓',
    accent: 'green',
    index: '04',
  },
];

const experiencePoints = [
  {
    title: 'Pide en segundos',
    text: 'Elige tus sabores favoritos, aplica cupones vigentes y confirma tu dirección sin fricción.',
    icon: '⚡',
  },
  {
    title: 'Recetas con firma propia',
    text: 'Combinamos cocina casera con técnicas de obrador para lograr bocadillos memorables.',
    icon: '👨‍🍳',
  },
  {
    title: 'Cajas para cada ocasión',
    text: 'Desde un antojo personal hasta boxes familiares listos para compartir en reuniones.',
    icon: '✨',
  },
  {
    title: 'Seguimiento en vivo',
    text: 'Consulta el avance de tu pedido con tu código único o desde tu historial de cuenta.',
    icon: '📍',
  },
];

const craftHighlights = [
  'Masas fermentadas en frío durante 12 horas para una mordida ligera y crocante.',
  'Salsas artesanales de ajo asado, chipotle miel y frutos rojos incluidas en cada box.',
  'Cobertura continua todos los días de 9:00 a.m. a 9:30 p.m. sin recargos ocultos.',
  'Programa de cupones activos: usa PINGUI10 o FAMILIA20 directo en tu carrito.',
];

const CATEGORIES = [
  { key: 'ALL', label: 'Todos' },
  { key: 'SALADO', label: 'Salados' },
  { key: 'DULCE', label: 'Dulces' },
  { key: 'ESPECIAL', label: 'Especiales' },
  { key: 'COMBO', label: 'Combos' },
];

function Inicio() {
  const navigate = useNavigate();
  const { addProduct } = useCart();

  const [products, setProducts] = useState(FALLBACK_PRODUCTS);
  const [selectedCategory, setSelectedCategory] = useState('ALL');
  const [search, setSearch] = useState('');

  useEffect(() => {
    let active = true;
    apiRequest('/catalog/products')
      .then((data) => {
        if (active && Array.isArray(data) && data.length > 0) {
          setProducts(data);
        }
      })
      .catch(() => {
        // fallback remains visible if backend is offline
      });
    return () => {
      active = false;
    };
  }, []);

  const filteredProducts = products.filter((prod) => {
    const matchesCategory =
      selectedCategory === 'ALL' || prod.category === selectedCategory;
    const term = search.trim().toLowerCase();
    const matchesSearch =
      !term ||
      prod.name.toLowerCase().includes(term) ||
      prod.description.toLowerCase().includes(term);
    return matchesCategory && matchesSearch;
  });

  const featuredBox =
    products.find((p) => p.name === 'Box Pingüi') || products[1] || products[0];

  return (
    <div className="inicio">
      <div className="img-hero">
        <div className="hero-content">
          <div className="bounce-content">Elaborado a diario con amor</div>
          <h1>
            El sabor del <i>antojo perfecto</i> en cada bocado
          </h1>
          <p className="hero-p">
            Bocadillos crujientes, dulces irresistibles y delicias saladas para compartir en cualquier
            momento del día. Frescos, calientitos y listos para despertar tus sentidos.
          </p>
          <div className="content-tire">
            {tireItems.map((item) => (
              <div key={item.id} className="tire-item">
                <span className="tire-icon">{item.icon}</span>
                <p>{item.label}</p>
              </div>
            ))}
          </div>

          <div className="hero-actions">
            <button
              type="button"
              className="primary-btn"
              onClick={() => navigate('/nuestros-sabores')}
              title="Ir a Sabores"
            >
              Ver sabores
            </button>
            <button
              type="button"
              className="secondary-btn"
              onClick={() => navigate('/pedidos')}
            >
              Pedir ahora
            </button>
          </div>
        </div>

        <button
          type="button"
          className="hero-floating-card"
          onClick={() => featuredBox && addProduct(featuredBox, 1)}
          title="Agregar Box Pingüi al carrito"
        >
          <span>Top del día • + Agregar</span>
          <h3>{featuredBox?.name || 'Box Pingüi'}</h3>
          <strong>Desde {formatCOP(featuredBox?.price || 24000)}</strong>
          <small>Ideal para compartir</small>
        </button>

        <img src={Hero} alt="Productos Pingüi Comidas" />
      </div>

      <div className="fin-hero">
        <p>
          Bocadillos cocinándose ahora • Despachos en 35 minutos • Envío gratis desde Bs. 25.000 con cupón PINGUI10
        </p>
      </div>

      <section className="products-showcase">
        <div className="section-header">
          <p className="eyebrow">Nuestra Carta Completa</p>
          <h2>Lo más irresistible de nuestro obrador</h2>
        </div>

        <div className="catalog-toolbar">
          <div className="category-pills">
            {CATEGORIES.map((cat) => (
              <button
                key={cat.key}
                type="button"
                className={
                  selectedCategory === cat.key
                    ? 'cat-pill cat-pill--active'
                    : 'cat-pill'
                }
                onClick={() => setSelectedCategory(cat.key)}
              >
                {cat.label}
              </button>
            ))}
          </div>

          <input
            type="search"
            className="catalog-search"
            placeholder="Buscar bocadillo o combo..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>

        {filteredProducts.length === 0 ? (
          <div className="catalog-empty">
            No encontramos productos con ese filtro. Prueba otra categoría.
          </div>
        ) : (
          <div className="product-grid">
            {filteredProducts.map((product) => (
              <article
                key={product.id || product.name}
                className={`product-card product-card--${product.accent || 'orange'}`}
              >
                <div className="product-visual">
                  {product.imageUrl ? (
                    <img
                      src={product.imageUrl}
                      alt={product.name}
                      className="product-visual-img"
                      loading="lazy"
                    />
                  ) : (
                    <span aria-hidden="true">{product.emoji || '🥐'}</span>
                  )}
                </div>
                <div className="product-topline">
                  <span className="product-tag">{product.tag}</span>
                  <span className="product-price">{formatCOP(product.price)}</span>
                </div>
                <h3>{product.name}</h3>
                <p>{product.description}</p>
                <div className="product-meta-row">
                  <small>
                    {product.stock > 0
                      ? `Disponible (${product.stock} und)`
                      : 'Agotado hoy'}
                  </small>
                </div>
                <button
                  type="button"
                  disabled={product.stock <= 0}
                  onClick={() => addProduct(product, 1)}
                >
                  {product.stock > 0 ? '+ Agregar al carrito' : 'Sin stock'}
                </button>
              </article>
            ))}
          </div>
        )}
      </section>

      <section className="experience-band">
        <div className="section-header">
          <p className="eyebrow">Experiencia Pingüi</p>
          <h2>Más que una comida, un ritual para disfrutar</h2>
        </div>

        <div className="experience-grid">
          {experiencePoints.map((item) => (
            <article key={item.title} className="experience-card">
              <div className="experience-icon">{item.icon}</div>
              <h3>{item.title}</h3>
              <p>{item.text}</p>
            </article>
          ))}
        </div>
      </section>

      <section className="contenido">
        <div className="section-header">
          <p className="eyebrow">Nuestra promesa</p>
          <h2>Calidad artesanal pensada para disfrutar mejor</h2>
        </div>

        <div className="value-grid">
          {valuePoints.map((point) => (
            <article
              key={point.title}
              className={`value-card value-card--${point.accent}`}
            >
              <div className="card-header">
                <div className="card-icon">{point.icon}</div>
                <span className="feature-index">{point.index}</span>
              </div>
              <h3>{point.title}</h3>
              <p className="card-text">{point.text}</p>
            </article>
          ))}
        </div>
      </section>

      <section className="defense-section">
        <div className="section-header compact">
          <p className="eyebrow">Nuestro Obrador</p>
          <h2>Tradición horneada cada mañana con sello propio</h2>
        </div>

        <div className="defense-panel">
          <div className="defense-copy">
            <p>
              En Pingüi Comidas cuidamos cada detalle desde la selección de ingredientes hasta el
              empaque térmico en el que recibes tu orden. Queremos que pedir algo delicioso sea tan
              rápido como disfrutar el primer bocado.
            </p>
            <ul>
              {craftHighlights.map((point) => (
                <li key={point}>{point}</li>
              ))}
            </ul>
          </div>
          <div className="defense-score">
            <span>Horario Continuo</span>
            <strong>Pedidos listos en 35 minutos</strong>
            <small>
              Crea tu cuenta o pide directamente desde el carrito con pago por QR Simple, tarjeta o efectivo.
            </small>
            <button
              type="button"
              className="defense-cta-btn"
              onClick={() => navigate('/combos')}
            >
              Explorar Combos →
            </button>
          </div>
        </div>
      </section>
    </div>
  );
}

export default Inicio;
