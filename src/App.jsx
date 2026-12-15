import { Routes, Route, Navigate } from 'react-router-dom';
import { lazy, Suspense } from 'react';
import Navbar from './layout/Navbar';

const Inicio = lazy(() => import('./features/Inicio/Inicio'));
const Combos = lazy(() => import('./features/Combos/Combos'));
const Sabores = lazy(() => import('./features/Sabores/Sabores'));
const Resenas = lazy(() => import('./features/Reseñas/Resenas'));
const Pedidos = lazy(() => import('./features/Pedidos/Pedidos'));
const Login = lazy(() => import('./features/Auth/Login'));
const Cuenta = lazy(() => import('./features/Cuenta/Cuenta'));
const Admin = lazy(() => import('./features/Admin/Admin'));

function App() {
  return (
    <Suspense
      fallback={
        <div
          style={{
            minHeight: '60vh',
            display: 'grid',
            placeItems: 'center',
            fontWeight: 700,
            color: '#0e2a47',
          }}
        >
          Cargando Pingüi Comidas...
        </div>
      }
    >
      <Routes>
        <Route element={<Navbar />}>
          <Route path="/" element={<Navigate to="/inicio" replace />} />
          <Route path="/inicio" element={<Inicio />} />
          <Route path="/combos" element={<Combos />} />
          <Route path="/nuestros-sabores" element={<Sabores />} />
          <Route path="/resenas" element={<Resenas />} />
          <Route path="/pedidos" element={<Pedidos />} />
          <Route path="/login" element={<Login />} />
          <Route path="/cuenta" element={<Cuenta />} />
          <Route path="/admin" element={<Admin />} />
          <Route path="*" element={<Navigate to="/inicio" replace />} />
        </Route>
      </Routes>
    </Suspense>
  );
}

export default App;
