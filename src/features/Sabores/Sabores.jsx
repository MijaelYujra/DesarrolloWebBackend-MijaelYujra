import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useCart } from '../../context/useCart';
import { apiRequest, formatCOP } from '../../services/api';
import './Sabores.css';

const FALLBACK_GROUPS = [
  {
    key: 'salados',
    title: 'Salados',
    subtitle: 'Clásicos intensos e irresistibles',
    items: [
      { id: 1, name: 'Queso y cebolla', description: 'Cebolla caramelizada lentamente con queso fundido.', unitPrice: 4800 },
      { id: 2, name: 'Pollo crujiente', description: 'Pechuga desmechada especiada con cobertura dorada.', unitPrice: 5200 },
      { id: 3, name: 'Jamón artesanal', description: 'Jamón ahumado con toque de mostaza antigua y queso.', unitPrice: 5000 },
      { id: 4, name: 'Ajo y perejil', description: 'Mantequilla de ajo rostizado y perejil fresco.', unitPrice: 4600 },
    ],
  },
  {
    key: 'dulces',
    title: 'Dulces',
    subtitle: 'Endulzan cada momento',
    items: [
      { id: 5, name: 'Dulce de leche', description: 'Dulce de leche artesanal cocido a fuego lento.', unitPrice: 4800 },
      { id: 6, name: 'Chocolate', description: 'Ganache cremoso de cacao al 60% con centro fluido.', unitPrice: 5200 },
      { id: 7, name: 'Frutos rojos', description: 'Compota natural de mora, fresa y queso crema.', unitPrice: 5400 },
      { id: 8, name: 'Vainilla con canela', description: 'Crema pastelera de vainilla natural con canela.', unitPrice: 4700 },
    ],
  },
  {
    key: 'especiales',
    title: 'Especiales',
    subtitle: 'Experiencias premium y únicas',
    items: [
      { id: 9, name: 'Mixto premium', description: 'Queso madurado, pollo y hierbas con toque ahumado.', unitPrice: 6200 },
      { id: 10, name: 'A la parrilla', description: 'Corte asado en reducción de vino y pimentones.', unitPrice: 6500 },
      { id: 11, name: 'Picante controlado', description: 'Chipotle ahumado equilibrado con miel y queso.', unitPrice: 5900 },
      { id: 12, name: 'Chef del día', description: 'Creación de temporada preparada en lotes limitados.', unitPrice: 6800 },
    ],
  },
];

const stats = [
  { value: '12+', label: 'sabores premium' },
  { value: '100%', label: 'preparación fresca' },
  { value: '4.9/5', label: 'satisfacción' },
];

const features = [
  {
    title: 'Ingredientes seleccionados',
    text: 'Cada receta nace con materia prima de calidad y una preparación cuidada al detalle.',
  },
  {
    title: 'Texturas irresistibles',
    text: 'Crocante por fuera, suave por dentro y con ese toque dorado que inspira confianza.',
  },
  {
    title: 'Arma tu propia caja',
    text: 'Agrega unidades individuales de cualquier sabor directamente a tu carrito.',
  },
];

function Sabores() {
  const [groups, setGroups] = useState(FALLBACK_GROUPS);
  const { addFlavor } = useCart();
  const navigate = useNavigate();

  useEffect(() => {
    let active = true;
    apiRequest('/catalog/flavors')
      .then((data) => {
        if (active && Array.isArray(data?.groups) && data.groups.length > 0) {
          setGroups(data.groups);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  return (
    <div className="sabores">
      <section className="sabores-hero">
        <div className="sabores-hero__content">
          <p className="eyebrow">Nuestra carta</p>
          <h2>Sabores que convierten cada antojo en una experiencia memorable</h2>
          <p className="sabores-lead">
            Combinamos creatividad, calidad y tradición para ofrecer una selección pensada para cada tipo de
            paladar: intenso, dulce, gourmet y sorprendente. Agrega unidades sueltas o combínalos en un box.
          </p>

          <div className="sabores-stats">
            {stats.map((stat) => (
              <div key={stat.label} className="stat-item">
                <strong>{stat.value}</strong>
                <span>{stat.label}</span>
              </div>
            ))}
          </div>
        </div>

        <div className="sabores-showcase">
          <div className="showcase-card showcase-card--main">
            <span>Favorito del mes</span>
            <h3>Mixto premium</h3>
            <p>Queso, pollo y hierbas con un toque ahumado que conquista desde el primer bocado.</p>
          </div>
          <div className="showcase-badges">
            <span>Casero</span>
            <span>Fresco</span>
            <span>Artesanal</span>
          </div>
        </div>
      </section>

      <section className="sabores-section">
        <div className="section-header">
          <p className="eyebrow">Variedad</p>
          <h2>Arma tu antojo sabor por sabor</h2>
        </div>

        <div className="sabores-grid">
          {groups.map((grupo) => (
            <article key={grupo.title} className="sabor-card">
              <div className="card-topline" aria-hidden="true" />
              <h3>{grupo.title}</h3>
              <p className="grupo-subtitle">{grupo.subtitle}</p>
              <ul className="sabor-list">
                {grupo.items.map((item) => (
                  <li key={item.id || item.name} className="sabor-row">
                    <div className="sabor-row-info">
                      <strong>{item.name}</strong>
                      <small>{item.description}</small>
                    </div>
                    <button
                      type="button"
                      className="sabor-add-btn"
                      onClick={() => addFlavor(item, 1)}
                    >
                      + {formatCOP(item.unitPrice)}
                    </button>
                  </li>
                ))}
              </ul>
            </article>
          ))}
        </div>
      </section>

      <section className="features-panel">
        {features.map((feature) => (
          <article key={feature.title} className="feature-item">
            <div className="feature-icon">✓</div>
            <div>
              <h3>{feature.title}</h3>
              <p>{feature.text}</p>
            </div>
          </article>
        ))}
      </section>

      <section className="sabores-cta">
        <div>
          <p className="eyebrow">Sabor que se siente bien</p>
          <h3>¿Prefieres una caja armada? Descubre nuestros combos especiales.</h3>
        </div>
        <button type="button" onClick={() => navigate('/combos')}>
          Ver combos
        </button>
      </section>
    </div>
  );
}

export default Sabores;
