# Pingüi Comidas

Proyecto de una web gastronómica para presentar una marca de bocadillos y delicias artesanales. La propuesta está orientada a mostrar una experiencia de compra más moderna, rápida y visual para clientes que buscan sabor, comodidad y buena presentación.

## Objetivo del proyecto

El objetivo principal es crear una identidad de marca clara y atractiva para una empresa de comidas rápidas con enfoque artesanal. La interfaz ayuda a comunicar la calidad del producto, la frescura, la rapidez del servicio y la cercanía con el cliente.

## Problema que resuelve

Muchas personas desean consumir comida sabrosa y rápida, pero no siempre encuentran opciones que combinen buena calidad, buena presentación y una experiencia de compra agradable. Este proyecto ofrece una solución visual y comercial para acercar el producto al cliente de una manera más clara y profesional.

## Público objetivo

- Personas jóvenes y adultas con ritmo de vida activo
- Clientes que buscan opciones rápidas y sabrosas
- Grupos familiares o amigos que desean compartir comida
- Usuarios que valoran una marca moderna, honesta y visualmente atractiva

## Funcionalidades principales

- Navegación clara entre inicio, combos, sabores y reseñas
- Presentación de la marca con identidad visual atractiva
- Muestra de propuestas de valor y diferenciadores del producto
- Sección de combos para incentivar la compra
- Área de sabores para destacar variedad
- Testimonios para reforzar la confianza del cliente

## Tecnologías usadas

- React
- Vite
- React Router DOM
- CSS personalizado para diseño y estilos visuales
- NestJS
- PostgreSQL en Neon

## Estructura del proyecto

- src/App.jsx: configuración principal de rutas
- src/layout/Navbar.jsx: navegación superior
- src/features/Inicio: sección principal y propuesta de valor
- src/features/Combos: presentación de ofertas
- src/features/Sabores: catálogo de sabores
- src/features/Reseñas: testimonios de clientes

## Cómo ejecutar

```bash
npm install
npm run dev
```

### Backend y PostgreSQL

El backend usa PostgreSQL mediante `DATABASE_URL`. En Neon, utiliza la URL
pooled para el tráfico normal de la aplicación y `DATABASE_URL_UNPOOLED` para
la transferencia inicial de datos.

1. Copia `backend/.env.example` como `backend/.env`.
2. Vincula el proyecto Neon y guarda sus URLs localmente, sin subir el archivo:

   ```bash
   neon link --project-id <PROJECT_ID> --yes --no-env-pull --no-config
   neon env pull --env DATABASE_URL --env DATABASE_URL_UNPOOLED --file backend/.env
   ```

3. Antes de transferir datos, detén la instancia SQLite que los esté modificando
   y haz una copia de seguridad del archivo fuente. Por defecto, la herramienta
   usa `backend/data/pingui.db`; para otro archivo, define `SQLITE_PATH`.
4. El destino Neon debe tener las tablas vacías. Ejecuta:

   ```bash
   npm --prefix backend run db:migrate:sqlite
   ```

   La herramienta conserva IDs, hashes de contraseñas y relaciones, y compara
   el número de filas por tabla. Si encuentra registros en el destino, se niega
   a mezclarlos o sobrescribirlos. No elimines la copia SQLite hasta verificar
   los datos y la aplicación.

`backend/.env` contiene credenciales y está excluido de Git. Configura
`DATABASE_URL` también como variable secreta en el entorno de despliegue. Las
pruebas de integración usan una base local cuyo nombre termina en `_test`; no
apuntes `TEST_DATABASE_URL` a una base de producción.

### Kubernetes

El backend ya no necesita un volumen para SQLite. Antes de aplicar
`k8s/secret-configmap.yaml`, reemplaza en el recurso Secret los valores de
ejemplo de `DATABASE_URL`, `DATABASE_URL_UNPOOLED` y `JWT_SECRET`. No guardes
credenciales reales en Git. Después, aplica los manifiestos de `k8s/` y
actualiza el Deployment si cambiaste la imagen del backend.

## Preguntas de defensa que puede responder

1. ¿Qué problema resuelve el proyecto?
   Responde a la necesidad de ofrecer comida sabrosa, rápida y visualmente atractiva en una experiencia digital clara.

2. ¿Para quién está pensado?
   Está pensado para clientes con estilo de vida activo, jóvenes y familias que buscan opciones frescas y prácticas.

3. ¿Qué hace especial a este proyecto?
   Combina branding, diseño visual y estructura de navegación para transmitir confianza y valor de marca.

4. ¿Por qué es útil?
   Porque presenta el producto de manera organizada, destaca la calidad y facilita la experiencia de compra.

5. ¿Qué tecnologías se utilizaron?
   React, Vite y React Router Dom, junto a CSS para crear una interface moderna y funcional.

6. ¿Qué aprendiste?
   Aprendimos a transformar una idea de negocio en una interfaz usable, visualmente atractiva y enfocada en la experiencia del cliente.
