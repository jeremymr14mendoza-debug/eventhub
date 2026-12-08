# 🎟️ EventHub — Plataforma Full Stack de gestión de eventos y reservaciones

Proyecto Final (40 %). Backend **Node.js + Express + MongoDB (Mongoose)**, frontend **Nuxt 3 / Vue 3**, y servicios cloud sobre **AWS (Lambda, API Gateway HTTP API, S3, EventBridge Scheduler, SES)** + **Google OAuth 2.0**.

## 🌐 Aplicación desplegada

| Componente | URL / recurso |
|---|---|
| **Frontend (Netlify)** | https://eventhub-29o3.netlify.app |
| **Backend API (Render)** | https://eventhub-api-fouk.onrender.com/api/v1 |
| **Documentación de la API (Swagger)** | https://eventhub-api-fouk.onrender.com/docs |
| **Health check** | https://eventhub-api-fouk.onrender.com/health |
| **API Gateway → Lambda de reportes** | https://b2wf39yzpb.execute-api.us-east-2.amazonaws.com (`GET /health`, `POST /reports`) |
| **Base de datos** | MongoDB Atlas, cluster M0, base `eventhub` |
| **Región de AWS** | `us-east-2` (Ohio) |

> El backend usa el plan gratuito de Render: tras 15 min sin tráfico se suspende y la primera petición tarda ~50 s.

```
eventhub/
├─ backend/    API REST (Express). 110 pruebas automatizadas (Jest + Supertest)
├─ lambda/     AWS SAM: Lambdas de reportes + API Gateway + S3 + EventBridge Scheduler. 10 pruebas
├─ frontend/   Nuxt 3 (SPA independiente que consume la API por HTTP)
└─ README.md
```

## 1. Arquitectura general

```mermaid
flowchart LR
  U[Navegador<br/>Nuxt 3 SPA] -- HTTPS + JWT --> API[Backend Express<br/>/api/v1]
  U -- PUT imagen (URL firmada) --> S3[(Amazon S3)]
  U -- Google Identity --> G[Google OAuth 2.0]
  API --> DB[(MongoDB Atlas)]
  API -- URLs firmadas --> S3
  API -- verifica ID token --> G
  API -- correos --> SES[Amazon SES]
  API -- POST /reports + x-internal-secret --> GW[API Gateway<br/>HTTP API]
  GW --> L1[Lambda reports<br/>CSV/PDF]
  L1 -- GET /internal/... --> API
  L1 -- guarda archivo --> S3
  EB[EventBridge Scheduler<br/>11 PM y 8 AM CR] --> L2[Lambda daily]
  EB --> L3[Lambda reminders]
  L2 -- datos + registro --> API
  L2 -- guarda CSV --> S3
  L3 -- POST /internal/cron/reminders --> API
```

### Capas del backend (`backend/src`)
| Capa | Carpeta | Responsabilidad |
|---|---|---|
| Rutas | `routes/` | Mapea URL → middlewares → controlador. Aquí se declara auth, rol y validación. |
| Controladores | `controllers/` | Traducen HTTP ↔ servicios (sin lógica de negocio). |
| Servicios | `services/` | **Lógica de negocio** (reservar, cancelar, tickets, auth, reportes…). |
| Repositorios | `repositories/` | Consultas y operaciones atómicas de MongoDB. |
| Modelos | `models/` | Esquemas Mongoose, validaciones e índices. |
| Middlewares | `middlewares/` | auth, authorize, validate, error, rate limit, internal. |
| Validadores | `validators/` | Esquemas Zod. |
| Config / Utils | `config/`, `utils/` | Variables de entorno, DB, errores, paginación, criptografía. |

### Diagrama de base de datos
```mermaid
erDiagram
  USER ||--o{ EVENT : organiza
  USER ||--o{ RESERVATION : reserva
  USER ||--o{ COMMENT : escribe
  USER ||--o{ REPORT : recibe
  CATEGORY ||--o{ EVENT : clasifica
  EVENT ||--o{ RESERVATION : tiene
  EVENT ||--o{ COMMENT : recibe
  EVENT ||--o{ REPORT : genera
  USER { string name string email string passwordHash string role bool emailVerified string googleId bool active }
  EVENT { string name string description date date int capacity int availableSpots number price string status string imageKey number ratingAvg }
  RESERVATION { int quantity number totalPrice string status string ticketCode date usedAt }
  COMMENT { int rating string text bool hidden }
  CATEGORY { string name string slug }
  REPORT { string format string key string source }
```
Además: `Token` (verificación/reset, solo hash SHA-256, TTL) y `RefreshToken` (jti, familia, revocado, TTL).

**Índices relevantes:** `users.email` único; `reservations (user,event)` único *parcial* (solo `confirmed`); `reservations.ticketCode` único; `comments (event,user)` único; `events` texto (nombre, descripción, ubicación) y `(status,date)`; TTL en `tokens` y `refreshtokens`.

## 2. Instalación local

Requisitos: Node ≥ 18, MongoDB (local o Atlas).

```bash
# Backend
cd backend && cp .env.example .env      # completar variables (ver sección 4)
npm install
ADMIN_PASSWORD='Admin12345' npm run seed # categorías + admin (admin@eventhub.local)
npm run dev                              # http://localhost:3000  · docs: /docs

# Frontend
cd ../frontend && cp .env.example .env
npm install && npm run dev               # http://localhost:3001

```
Pruebas: `cd backend && npm test` (necesita un MongoDB en `127.0.0.1:27017`; otra URI con `TEST_MONGODB_URI`) y `cd lambda && npm run install:fn && npm test`.

## 3. Requisitos → dónde está implementado

| Req. | Implementación |
|---|---|
| RF-01 Registro/login/Google/logout/sesiones/refresh/verificación | `services/authService.js`, `tokenService.js`, `routes` `/auth/*` |
| RF-02 Recuperación de contraseña | `forgotPassword` / `resetPassword`: token aleatorio de 32 bytes, solo se guarda su hash, expira en 30 min, **un solo uso** (`findOneAndDelete` atómico), correo real por Amazon SES, cierra todas las sesiones |
| RF-03 Roles | `middlewares/authorize.js` (RBAC en rutas) + propiedad en `eventService.loadOwned` |
| RF-04 Eventos + filtros | `eventService`, `eventRepository.buildPublicFilter` (categoría, fecha, ubicación, precio, texto, orden, paginación) |
| RF-05 Reservaciones + concurrencia | `reservationService.reserve` + `eventRepository.reserveSpots` (decremento condicional atómico) |
| RF-06 Entradas + QR | `ticketService` (QR PNG, verificación pública, validación en puerta atómica) |
| RF-07 Comentarios | `commentService` (requiere reservación confirmada y evento iniciado, 1 por usuario, promedio por agregación, moderación) |
| RF-08/09 Dashboards | `statsService` (agregaciones `$group`, `$lookup`, `$dateToString`). El administrador consulta eventos, reservaciones, usuarios y comentarios de toda la plataforma (`adminService`, rutas `/admin/*`) |
| RF-10 Correos | `emailService` con Amazon SES (o Resend): verificación, reset, confirmación, cancelación, recordatorio, reporte |
| RC-01 Serverless | `lambda/functions/reports.js` (obtiene datos → CSV/PDF → guarda en S3 → devuelve la llave) |
| RC-02 API Gateway | HTTP API de API Gateway delante de la Lambda (`lambda/template.yaml`); el backend la invoca en `reportService.requestEventReport` (prueba: `lambda-integration.test.js`) |
| RC-03 Almacenamiento | S3 privado: imágenes con URL firmada de subida (5 min) y reportes; lectura con URL firmada (1 h) |
| RC-04 Cron | EventBridge Scheduler (`ScheduleV2` en `template.yaml`, zona `America/Costa_Rica`): 11 PM → `daily.js` (reporte por organizador + correo); 8 AM → `reminders.js` |
| Middlewares | Authentication, Authorization, Error, Validation (Zod), Logging (morgan), Rate limiting, CORS, Helmet |
| Docs API | Swagger UI en `/docs`, JSON en `/openapi.json` |
| Testing | Jest + Supertest (`backend/tests`), `node:test` (`lambda/test`) |

### Cómo se evita la sobreventa (RF-05)
```js
Event.findOneAndUpdate(
  { _id, status: 'published', date: { $gt: now }, availableSpots: { $gte: qty } },
  { $inc: { availableSpots: -qty } }
)
```
La condición y el decremento son **una sola operación atómica** de MongoDB: si dos usuarios piden el último cupo, solo uno cumple el filtro; el otro recibe `null` → `409 NOT_ENOUGH_SPOTS`. Luego se crea la reservación; si falla (p. ej. índice único por doble clic) se **compensa** devolviendo los cupos. Pruebas: 20 usuarios compitiendo por 5 cupos → exactamente 5 reservaciones; doble clic simultáneo → 1 reservación y cupos consistentes.

### Seguridad
- Contraseñas con **bcrypt** (12 rondas, `bcryptjs`); nunca en texto plano.
- Access token JWT (15 min, solo en memoria del navegador) + refresh token en **cookie httpOnly** con **rotación y detección de reutilización** (si se reusa uno viejo se revoca toda la familia).
- Bloqueo de cuenta tras 5 intentos fallidos + rate limit por IP (global y estricto en `/auth`).
- Mensajes genéricos (no revelan si un correo existe) y comparaciones en tiempo constante.
- El rol se lee **de la BD** en cada request, no del JWT. Propiedad validada en servicios (un organizer no toca eventos de otro).
- Validación estricta con Zod (rechaza operadores NoSQL como `{ "$ne": null }`), Helmet, CORS con lista blanca, límite de body 100 KB.
- Errores centralizados con formato único; sin stack ni detalles internos en producción.
- Endpoints `/internal/*` solo con secreto compartido (`x-internal-secret`, comparación en tiempo constante).
- CSV: neutralización de *formula injection*.

## 4. Variables de entorno (sin valores secretos)

**Backend** (`backend/.env.example`): `MONGODB_URI`, `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET`, `FRONTEND_URL`, `API_PUBLIC_URL`, `CORS_ORIGINS`, `COOKIE_SAMESITE`, `COOKIE_SECURE`, `GOOGLE_CLIENT_ID`, `AWS_REGION`, `S3_BUCKET`, `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY`, `EMAIL_PROVIDER`, `EMAIL_FROM`, `REPORTS_API_URL`, `INTERNAL_SECRET` y reglas opcionales.
**Frontend**: `NUXT_PUBLIC_API_BASE`, `NUXT_PUBLIC_GOOGLE_CLIENT_ID`.
**Lambdas** (configuradas en la consola de Lambda; `template.yaml` las declara igual): `BACKEND_URL`, `INTERNAL_SECRET`, `BUCKET`.

`INTERNAL_SECRET` debe tener **el mismo valor** en Render y en las tres Lambdas; si difieren, los endpoints `/internal/*` responden 401 y los reportes fallan con 502.

## 5. Despliegue y configuración de servicios

Guía paso a paso original (con AWS SAM): **`DESPLIEGUE_AWS.md`**.

### 5.0 Despliegue real en producción

| Pieza | Servicio | Configuración |
|---|---|---|
| Base de datos | MongoDB Atlas | Proyecto propio, cluster M0 (AWS), usuario de BD dedicado, acceso de red `0.0.0.0/0` (Render usa IPs dinámicas); seed de administrador y 7 categorías |
| Backend | Render (Web Service, plan Free) | Root `backend`, build `npm install`, start `npm start`; variables de la sección 4 con `NODE_ENV=production`, `COOKIE_SAMESITE=none`, `COOKIE_SECURE=true`, `AWS_REGION=us-east-2`, `EMAIL_PROVIDER=ses` |
| Frontend | Netlify | Base `frontend`, build `npm run generate`, publish `dist` (ver nota), variables `NUXT_PUBLIC_API_BASE` y `NUXT_PUBLIC_GOOGLE_CLIENT_ID`; `public/_redirects` para las rutas del SPA |
| Archivos | Amazon S3 | Bucket privado `eventhub-files-<cuenta>-us-east-2`, cifrado SSE-S3, bloqueo de acceso público, CORS `GET`/`PUT` para el origen de Netlify y `http://localhost:3001` |
| Serverless | AWS Lambda (Node.js 24.x, arm64) | `eventhub-reports` (`reports.handler`, 512 MB, 29 s), `eventhub-daily` (`daily.handler`, 5 min), `eventhub-reminders` (`reminders.handler`, 2 min); un mismo `.zip` de `lambda/functions` con `node_modules` |
| API Gateway | HTTP API `eventhub-reports-api` | Rutas `POST /reports` y `GET /health` → `eventhub-reports` (payload 2.0), etapa `$default` con auto-deploy |
| Cron | EventBridge Scheduler | `eventhub-daily-report`: `cron(0 23 * * ? *)` → `eventhub-daily`; `eventhub-reminders`: `cron(0 8 * * ? *)` → `eventhub-reminders`; zona `America/Costa_Rica`; un rol de ejecución propio por programación |
| Credenciales del backend | IAM | Usuario `eventhub-backend` sin acceso a consola, con política mínima: `s3:GetObject`/`s3:PutObject` sobre el bucket y `ses:SendEmail` |
| Correo | Amazon SES (us-east-2) | Remitente verificado; cuenta en modo *sandbox* (solo entrega a direcciones verificadas) |
| Login con Google | Google Cloud (OAuth 2.0) | Cliente web con orígenes autorizados `https://eventhub-29o3.netlify.app` y `http://localhost:3001` |

### 5.1 Decisiones del despliegue (diferencias con `DESPLIEGUE_AWS.md`)

- **Despliegue manual en lugar de `sam deploy`.** La cuenta de AWS pertenece a una organización cuya *service control policy* deniega `cloudformation:CreateChangeSet`. Como SAM despliega mediante CloudFormation, los recursos se crearon desde la consola con la misma configuración. `lambda/template.yaml` se conserva como **documentación de la infraestructura** (infraestructura como código).
- **Región `us-east-2` en lugar de `us-east-1`.** El plan gratuito de la cuenta restringe el proyecto a la región Ohio. Todo lo de AWS (S3, Lambda, API Gateway, Scheduler, SES) está en `us-east-2`, y `AWS_REGION` del backend coincide.
- **Rol de las Lambdas.** La plataforma asigna a las funciones un rol administrado (`PowerUserRole`). En la plantilla cada Lambda tiene solo `S3CrudPolicy` sobre el bucket (mínimo privilegio); en un entorno propio se usaría un rol dedicado.
- **Publish directory `dist` en Netlify.** Al compilar dentro de Netlify, Nuxt/Nitro selecciona el *preset* `netlify-static`, que genera los archivos en `dist` (en local, el preset genérico usa `.output/public`).
- **SES en sandbox.** Para las pruebas se verificaron las direcciones destinatarias. Como el remitente es una dirección `@gmail.com` (sin dominio propio con DKIM), algunos proveedores clasifican los correos como spam por la política DMARC.

## 5.2 Integraciones externas

| Integración | Para qué se usa | Dónde está |
|---|---|---|
| **MongoDB Atlas** | Base de datos principal | `backend/src/config/db.js`, `models/` |
| **Google OAuth 2.0** | Login con Google: el frontend obtiene un ID token (Google Identity Services) y el backend lo verifica (firma, audiencia, expiración) | `authService.googleLogin`, `frontend/components/GoogleButton.vue` |
| **Amazon SES** (o Resend) | Correos: verificación, recuperación, confirmación y cancelación de reservación, recordatorios y aviso de reporte | `services/emailService.js` |
| **Amazon S3** | Imágenes de eventos (subida directa con URL firmada de 5 min) y reportes generados (descarga con URL firmada de 1 h). Bucket privado | `services/storageService.js`, `lambda/template.yaml` |
| **AWS Lambda** | Generación de reportes CSV/PDF fuera del backend Express | `lambda/functions/reports.js` |
| **Amazon API Gateway (HTTP API)** | Endpoint público de la Lambda; el backend lo invoca con un secreto compartido | `lambda/template.yaml`, `services/reportService.js` |
| **Amazon EventBridge Scheduler** | Cron: 11 PM reporte diario por organizador; 8 AM recordatorios (zona America/Costa_Rica) | `lambda/template.yaml`, `functions/daily.js`, `functions/reminders.js` |

## 6. Evidencias a capturar (entregable 3)
| Evidencia | Cómo obtenerla |
|---|---|
| Funcionamiento | Capturas de cada rol (asistente, organizador, admin) |
| Correos | Bandeja con verificación, recuperación, confirmación, cancelación, recordatorio y aviso de reporte |
| Reportes | Reportes en `/organizer/reports` (manuales y automáticos) y archivos CSV/PDF descargados |
| Cron automático | EventBridge → *Scheduler → Programaciones* (`eventhub-daily-report` y `eventhub-reminders`), CloudWatch Logs de `eventhub-daily` (`[cron] reportes diarios generados…`), log de Render con la llamada a `/internal/...` a las 11:00 PM y correo "Su reporte de EventHub está listo" recibido sin intervención manual |
| Almacenamiento | Consola de S3: carpetas `events/` y `reports/` |
| Pruebas | `npm test` en backend y worker (captura de la salida verde) |

## 7. Declaración de uso de IA
Se utilizó una herramienta de IA (Claude, Anthropic) como apoyo significativo en la generación inicial del código, las pruebas y la documentación. Todos los integrantes deben revisar, ejecutar y comprender el código antes de la defensa (ver `DEFENSA.md`).
