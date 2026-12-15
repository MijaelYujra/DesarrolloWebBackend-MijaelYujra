import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/useAuth';
import { useCart } from '../../context/useCart';
import { apiRequest } from '../../services/api';
import './Resenas.css';

const FALLBACK_REVIEWS = [
  {
    id: 1,
    authorName: 'María L.',
    comment: 'La comida llega bien caliente y el sabor es excelente. Me encantó la atención y la presentación.',
    tag: 'Cliente frecuente',
    rating: 5,
    verifiedPurchase: true,
  },
  {
    id: 2,
    authorName: 'Sofía R.',
    comment: 'Me gusta que se sienta una marca cuidada y moderna. Los combos son muy prácticos para compartir.',
    tag: 'Reuniones con amigos',
    rating: 5,
    verifiedPurchase: true,
  },
  {
    id: 3,
    authorName: 'Diego P.',
    comment: 'El producto tiene buena calidad, es rápido y muy rico. Lo recomiendo para cualquier momento del día.',
    tag: 'Muy recomendado',
    rating: 5,
    verifiedPurchase: true,
  },
];

function Resenas() {
  const { isAuthenticated } = useAuth();
  const { showToast } = useCart();
  const navigate = useNavigate();

  const [reviews, setReviews] = useState(FALLBACK_REVIEWS);
  const [summary, setSummary] = useState({
    averageRating: 4.9,
    totalReviews: 3,
    recommendationRate: 96,
  });

  const [rating, setRating] = useState(5);
  const [tag, setTag] = useState('Box Pingüi');
  const [comment, setComment] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const loadReviews = useCallback(async () => {
    try {
      const data = await apiRequest('/reviews');
      if (Array.isArray(data?.reviews)) {
        setReviews(data.reviews);
      }
      if (data?.summary) {
        setSummary(data.summary);
      }
    } catch {
      // keep fallback if offline
    }
  }, []);

  useEffect(() => {
    let active = true;
    apiRequest('/reviews')
      .then((data) => {
        if (!active) return;
        if (Array.isArray(data?.reviews)) {
          setReviews(data.reviews);
        }
        if (data?.summary) {
          setSummary(data.summary);
        }
      })
      .catch(() => {
        // keep fallback if offline
      });
    return () => {
      active = false;
    };
  }, []);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      await apiRequest('/reviews', {
        method: 'POST',
        body: JSON.stringify({
          rating: Number(rating),
          tag,
          comment,
        }),
      });
      setComment('');
      setRating(5);
      showToast('¡Gracias por compartir tu reseña!');
      loadReviews();
    } catch (err) {
      showToast(err.message || 'No se pudo publicar la reseña', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="resenas">
      <section className="resenas-hero">
        <div className="resenas-copy">
          <p className="eyebrow">Reseñas</p>
          <h2>La confianza de quienes ya lo probaron</h2>
          <p>
            Cada experiencia refleja nuestra intención: ofrecer un producto sabroso, bien presentado y
            pensado para generar alegría en cada pedido.
          </p>

          <div className="reviews-stats">
            <div className="review-stat">
              <strong>{summary.averageRating}/5</strong>
              <span>valoración promedio</span>
            </div>
            <div className="review-stat">
              <strong>{summary.totalReviews}+</strong>
              <span>opiniones reales</span>
            </div>
            <div className="review-stat">
              <strong>{summary.recommendationRate}%</strong>
              <span>recomendación</span>
            </div>
          </div>
        </div>

        <div className="resenas-showcase">
          <div className="showcase-panel">
            <span>Experiencia real</span>
            <strong>“Sabor, rapidez y una presentación que se nota.”</strong>
          </div>
        </div>
      </section>

      <section className="resenas-form-panel">
        <div className="resenas-form-copy">
          <p className="eyebrow">Tu opinión cuenta</p>
          <h3>Comparte cómo fue tu experiencia</h3>
          <p>
            Si ya probaste nuestros bocadillos o combos, deja tu calificación para ayudar a otros
            clientes.
          </p>
        </div>

        {isAuthenticated ? (
          <form onSubmit={handleSubmit} className="resenas-form">
            <div className="resenas-form-row">
              <label>
                <span>Calificación</span>
                <select
                  value={rating}
                  onChange={(e) => setRating(Number(e.target.value))}
                >
                  <option value={5}>★★★★★ (5/5 Excelente)</option>
                  <option value={4}>★★★★☆ (4/5 Muy bueno)</option>
                  <option value={3}>★★★☆☆ (3/5 Bueno)</option>
                  <option value={2}>★★☆☆☆ (2/5 Regular)</option>
                  <option value={1}>★☆☆☆☆ (1/5 Mejorable)</option>
                </select>
              </label>

              <label>
                <span>¿Qué probaste?</span>
                <input
                  type="text"
                  value={tag}
                  onChange={(e) => setTag(e.target.value)}
                  placeholder="Ej. Combo Familiar"
                />
              </label>
            </div>

            <label>
              <span>Tu comentario</span>
              <textarea
                rows={3}
                required
                minLength={6}
                value={comment}
                onChange={(e) => setComment(e.target.value)}
                placeholder="Cuéntanos sobre el sabor, temperatura y entrega..."
              />
            </label>

            <button type="submit" disabled={submitting}>
              {submitting ? 'Publicando...' : 'Publicar reseña'}
            </button>
          </form>
        ) : (
          <div className="resenas-login-prompt">
            <p>Inicia sesión con tu cuenta para dejar una reseña verificada.</p>
            <button
              type="button"
              onClick={() => navigate('/login', { state: { from: '/resenas' } })}
            >
              Ingresar para comentar
            </button>
          </div>
        )}
      </section>

      <section className="resenas-section">
        <div className="section-header">
          <p className="eyebrow">Clientes satisfechos</p>
          <h2>Lo que dicen nuestros clientes</h2>
        </div>

        <div className="reviews-grid">
          {reviews.map((review) => (
            <article key={review.id || review.authorName} className="review-card">
              <div className="review-header">
                <div className="avatar">{(review.authorName || 'P').charAt(0)}</div>
                <div>
                  <h3>{review.authorName}</h3>
                  <span>
                    {review.tag}
                    {review.verifiedPurchase ? ' • Verificada' : ''}
                  </span>
                </div>
              </div>
              <div className="stars" aria-label={`${review.rating} estrellas`}>
                {'★'.repeat(review.rating || 5)}
                {'☆'.repeat(Math.max(0, 5 - (review.rating || 5)))}
              </div>
              <p>“{review.comment}”</p>
            </article>
          ))}
        </div>
      </section>
    </div>
  );
}

export default Resenas;
