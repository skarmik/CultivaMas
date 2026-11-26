# Cultiva+ — Backend API REST

> **Plataforma SaaS multi-tenant para la gestión de costos operativos, labores agrícolas, balance de cosecha y rentabilidad financiera por ciclo productivo.**

Desarrollado con **NestJS 11**, **Prisma 7** y **MySQL 8.0+ / MariaDB 11+**, siguiendo principios de arquitectura limpia, control de concurrencia pesimista, inmutabilidad de auditoría transaccional y contrato OpenAPI determinista.

---

##  Inicio Rápido para Desarrolladores

Si vas a integrar el frontend o probar la API localmente en Windows:

### 1. Requisitos Previos
* **Node.js** >= 22 (recomendado Node 24).
* **MySQL** >= 8.0 o **MariaDB** >= 10.6 corriendo en el puerto `3306`.

### 2. Instalación y Configuración
```powershell
# 1. Instalar dependencias exactas
npm ci

# 2. Configurar variables de entorno
Copy-Item .env.example .env
# Edita .env: configura DATABASE_URL y reemplaza ambos secretos JWT
```
> Genera valores JWT distintos de al menos 64 caracteres. Por ejemplo, ejecuta
> dos veces:
>
> ```powershell
> node -e "console.log(require('crypto').randomBytes(48).toString('base64url'))"
> ```
>
> `backend/.env.example` usa almacenamiento local y correo simulado para
> desarrollo. Configura credenciales propias si necesitas usar R2 o Brevo.

### 3. Base de Datos y Semillas

Sigue estos tres pasos **en orden** para dejar la base de datos lista:

```powershell
# Paso 1 — Aplicar las 7 migraciones canónicas (crea todas las tablas y vistas)
npx prisma migrate deploy

# Paso 2 — Cargar datos: catálogos del sistema + datos de prueba precargados
npx prisma db seed

# Paso 3 — (Opcional) Regenerar el cliente de Prisma si cambió el schema
npx prisma generate
```

**¿Qué hace cada comando?**

| Comando | Qué hace |
|---|---|
| `npx prisma migrate deploy` | Ejecuta las migraciones pendientes de `prisma/migrations/` sobre tu base de datos. No sobrescribe datos existentes; solo crea o modifica tablas faltantes. |
| `npx prisma db seed` | Ejecuta `prisma/seed.ts`: inserta catálogos del sistema (planes, roles, permisos, unidades, motivos de merma, categorías de gasto, cultivos) **y** los datos de prueba precargados (empresa, usuarios, predios, parcelas, ciclo activo, gastos, cosechas y una venta). Es **repetible**: elimina primero los datos de prueba de corridas anteriores para evitar duplicados. |
| `npx prisma generate` | Regenera el cliente tipado de Prisma en `node_modules`. Hazlo solo si modificaste `prisma/schema.prisma`. |

> **Nota:** Si `npx prisma db seed` falla con un error de constraint duplicado
> (`P2002`), es porque quedaron datos de una corrida anterior. Vuelve a correr
> el seed: la limpieza automática debe resolverlo. Si persiste, vacía las
> tablas o recrea la base de datos y repite los pasos 1 y 2.

#### 👥 Usuarios de prueba precargados

El seed crea la empresa de prueba **Agropecuaria El Milagro S.P.R. de R.L.**
con un ciclo de producción activo, gastos, cosechas y una venta. Credenciales
para iniciar sesión en el frontend o probar la API:

| Rol | Correo | Contraseña | Permisos principales |
|---|---|---|---|
| Administrador | `admin.a@e2e-test.com` | `Password123!` | Acceso total (tablero, ciclos, captura, usuarios, reportes) |
| Capturista de campo | `capturista.a@e2e-test.com` | `Password123!` | Registrar actividades, gastos, cosechas y mermas |
| Contador | `contador.a@e2e-test.com` | `Password123!` | Gastos, ventas, cobros, reportes y exportaciones |

> ⚠️ Estas cuentas son **solo para desarrollo y pruebas**. Nunca las uses en
> producción.

### 4. Ejecutar el Servidor
```powershell
# Modo desarrollo con recarga automática
npm run start:dev
```
* **API Base:** `http://localhost:3000/api/v1`
* **Swagger UI:** `http://localhost:3000/api/docs`
* **Health Check:** `http://localhost:3000/api/v1/health`

El backend permite solicitudes CORS locales en desarrollo para Flutter Web.
En producción, configura `CORS_ORIGINS` con los orígenes web autorizados,
separados por comas (por ejemplo, `https://app.ejemplo.com`). Las apps móviles
y solicitudes sin encabezado `Origin` no requieren esta configuración.

---

## 📱 Guía de Integración para el Frontend

Para el equipo de desarrollo de interfaces (Flutter móvil / Web):
👉 **Consulta la [Guía Canónica de Integración Frontend](docs/GUIA-INTEGRACION-FRONTEND.md)** para conocer:
* El flujo de registro de empresa con código OTP de 6 dígitos.
* El manejo de Refresh Tokens con Single-Flight Mutex.
* El catálogo de errores de dominio y cómo reaccionar en la UI.
* La ruta crítica sugerida para implementar las pantallas en orden.

---

## 🧪 Compuertas de Calidad y Pruebas

El proyecto cuenta con certificación mecánica al 100% en todas sus capas:

| Comando | Descripción | Cobertura |
|---|---|---|
| `npm run build` | Compilación estricta de TypeScript | Exit 0 limpio |
| `npm test` | Pruebas unitarias de servicios, DTOs y validadores | 95 suites, 710 tests pasados |
| `npm run test:e2e` | Pruebas de integración de punta a punta con MySQL | 17 suites activas, 280 tests pasados |
| `npm run db:verify` | Verificación de integridad relacional del Anexo D | 74/74 comprobaciones aprobadas |
| `npm run contrato:verificar` | Guardia anti-deriva contra el contrato OpenAPI | 109 rutas y 38 errores validados |

---

## 🏛️ Arquitectura y Documentación

* **[Guía de Integración Frontend](docs/GUIA-INTEGRACION-FRONTEND.md)**: Manual rápido de onboarding.
* **[Guía Especializada para Flutter](docs/contrato-api-flutter.md)**: Interceptores Dart, Mutex y tipos BigInt.
* **[Especificación OpenAPI 3.0](docs/contrato/openapi.json)**: Contrato congelado formal.
* **[Catálogo de Errores](docs/contrato/errores.md)**: Códigos de error tipados RFC 7807.
* **[Matriz de Permisos RBAC](docs/contrato/matriz-permisos.md)**: Permisos por endpoint y rol.
* **[Decisiones de Arquitectura (ADRs)](docs/adr/INDEX.md)**: 19 registros de decisiones técnicas (ADR-001 al ADR-019).
* **[Contexto Integral del Proyecto](docs/CONTEXTO-PROYECTO.md)**: Reglas de negocio y especificación de dominio.