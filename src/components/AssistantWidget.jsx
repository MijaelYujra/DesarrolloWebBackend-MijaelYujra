import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useCart } from '../context/useCart';
import { apiRequest } from '../services/api';
import './AssistantWidget.css';

const INITIAL_MESSAGE = {
  sender: 'bot',
  text: '¡Hola! Soy Chef Pingüi IA 🐧. Pregúntame qué pedir según tu antojo o presupuesto, cupones activos o rastrea un pedido (ej. PNG-2026-0001).',
  suggestions: [
    'Recomiéndame un combo',
    'Quiero algo dulce',
    '¿Qué cupones tienen?',
  ],
  actions: [],
};

function AssistantWidget() {
  const [open, setOpen] = useState(false);
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [messages, setMessages] = useState([INITIAL_MESSAGE]);

  const { addProduct } = useCart();
  const navigate = useNavigate();

  const sendMessage = async (text) => {
    const clean = text.trim();
    if (!clean || busy) return;

    setMessages((prev) => [...prev, { sender: 'user', text: clean }]);
    setInput('');
    setBusy(true);

    try {
      const res = await apiRequest('/assistant/chat', {
        method: 'POST',
        body: JSON.stringify({ message: clean }),
      });

      setMessages((prev) => [
        ...prev,
        {
          sender: 'bot',
          text: res.reply,
          suggestions: res.suggestions || [],
          actions: res.actions || [],
        },
      ]);
    } catch {
      setMessages((prev) => [
        ...prev,
        {
          sender: 'bot',
          text: 'En este momento estoy reconectando con la cocina. Prueba revisar el menú o los combos disponibles.',
          suggestions: [],
          actions: [
            { type: 'NAVIGATE', label: 'Ver Combos', path: '/combos' },
          ],
        },
      ]);
    } finally {
      setBusy(false);
    }
  };

  const handleAction = (act) => {
    if (act.type === 'ADD_PRODUCT' && act.product) {
      addProduct(act.product, 1);
    } else if (act.type === 'NAVIGATE' && act.path) {
      setOpen(false);
      navigate(act.path);
    }
  };

  return (
    <div className="assistant-root">
      {open && (
        <section
          className="assistant-panel"
          aria-label="Agente Inteligente Chef Pingüi IA"
        >
          <header className="assistant-header">
            <div className="assistant-title">
              <span>🤖</span>
              <div>
                <strong>Chef Pingüi IA</strong>
                <small>Asistente inteligente de pedidos</small>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setOpen(false)}
              aria-label="Cerrar asistente"
            >
              ✕
            </button>
          </header>

          <div className="assistant-messages">
            {messages.map((msg, idx) => (
              <div
                key={idx}
                className={`assistant-msg assistant-msg--${msg.sender}`}
              >
                <p>{msg.text}</p>

                {msg.actions && msg.actions.length > 0 && (
                  <div className="assistant-actions">
                    {msg.actions.map((act, aIdx) => (
                      <button
                        key={aIdx}
                        type="button"
                        className="assistant-action-btn"
                        onClick={() => handleAction(act)}
                      >
                        {act.label}
                      </button>
                    ))}
                  </div>
                )}

                {msg.suggestions && msg.suggestions.length > 0 && (
                  <div className="assistant-suggestions">
                    {msg.suggestions.map((sug) => (
                      <button
                        key={sug}
                        type="button"
                        onClick={() => sendMessage(sug)}
                      >
                        {sug}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            ))}
          </div>

          <form
            className="assistant-form"
            onSubmit={(e) => {
              e.preventDefault();
              sendMessage(input);
            }}
          >
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Ej. Presupuesto 25000 o algo dulce..."
              disabled={busy}
            />
            <button type="submit" disabled={busy || !input.trim()}>
              {busy ? '...' : 'Enviar'}
            </button>
          </form>
        </section>
      )}

      <button
        type="button"
        className="assistant-fab"
        onClick={() => setOpen((o) => !o)}
        title="Asistente Inteligente Chef Pingüi IA"
      >
        <span>🤖</span>
        <span>Chef IA</span>
      </button>
    </div>
  );
}

export default AssistantWidget;
