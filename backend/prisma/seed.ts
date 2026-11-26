import 'dotenv/config';
import { PrismaClient, EstadoCiclo, CalidadCosecha, TipoCliente } from '@prisma/client';
import { PrismaMariaDb } from '@prisma/adapter-mariadb';
import { permitirRecuperacionClavePublica } from '../src/config/database-security.config';
import * as argon2 from 'argon2';

function createPrismaClient(): PrismaClient {
  const dbUrl = new URL(process.env.DATABASE_URL!);
  const adapter = new PrismaMariaDb({
    host: dbUrl.hostname,
    port: dbUrl.port ? Number(dbUrl.port) : 3306,
    user: dbUrl.username,
    password: dbUrl.password ? decodeURIComponent(dbUrl.password) : undefined,
    database: dbUrl.pathname.substring(1),
    allowPublicKeyRetrieval: permitirRecuperacionClavePublica(),
  });

  return new PrismaClient({ adapter });
}

const prisma = createPrismaClient();

const PERMISOS: Record<string, string> = {
  'empresa:administrar': 'Datos de la empresa, plan y bitácora',
  'usuario:administrar': 'Crear y desactivar usuarios, asignar rol',
  'estructura:administrar': 'Predios y parcelas',
  'tercero:administrar': 'Proveedores y clientes',
  'catalogo:administrar': 'Categorías de gasto propias',
  'ciclo:crear': 'Crear, editar, iniciar, suspender y reanudar ciclos',
  'ciclo:cerrar': 'Finalizar y cancelar ciclos',
  'ciclo:reabrir': 'Reabrir ciclos finalizados o cancelados',
  'actividad:crear': 'Registrar actividades',
  'gasto:crear': 'Registrar gastos',
  'gasto:editar_todos': 'Editar gastos de cualquier usuario',
  'cosecha:crear': 'Registrar cosechas',
  'merma:crear': 'Registrar mermas',
  'venta:crear': 'Crear y editar ventas',
  'venta:cancelar': 'Cancelar ventas',
  'cobro:crear': 'Registrar y anular cobros',
  'registro:administrar': 'Editar y eliminar cualquier actividad, gasto, cosecha o merma',
  'reporte:ver': 'Tablero, indicadores y alertas',
  'reporte:exportar': 'Exportar reportes',
};

const ROLES: Record<string, { nombre: string; descripcion: string; permisos: string[] }> = {
  ADMIN: {
    nombre: 'Administrador',
    descripcion: 'Dueño o productor con acceso total al sistema',
    permisos: Object.keys(PERMISOS),
  },
  CAPTURISTA: {
    nombre: 'Capturista de campo',
    descripcion: 'Encargado de registrar actividades en campo',
    permisos: ['actividad:crear', 'gasto:crear', 'cosecha:crear', 'merma:crear'],
  },
  CONTADOR: {
    nombre: 'Contador',
    descripcion: 'Administración financiera, ventas y cobros',
    permisos: ['tercero:administrar', 'gasto:crear', 'gasto:editar_todos', 'venta:crear', 'venta:cancelar', 'cobro:crear', 'reporte:ver', 'reporte:exportar'],
  },
};

const PLANES = [
  { codigo: 'BASICO', nombre: 'Básico', precioMensual: 299.0, maxParcelas: 3, maxUsuarios: 1, incluyeReportes: false },
  { codigo: 'PRODUCTOR', nombre: 'Productor', precioMensual: 699.0, maxParcelas: 10, maxUsuarios: 3, incluyeReportes: false },
  { codigo: 'PROFESIONAL', nombre: 'Profesional', precioMensual: 1299.0, maxParcelas: 30, maxUsuarios: 10, incluyeReportes: true },
];

const UNIDADES_MEDIDA = [
  { codigo: 'KG', nombre: 'Kilogramo', tipo: 'PESO' as any, factorABase: 1 },
  { codigo: 'TON', nombre: 'Tonelada', tipo: 'PESO' as any, factorABase: 1000 },
  { codigo: 'G', nombre: 'Gramo', tipo: 'PESO' as any, factorABase: 0.001 },
  { codigo: 'CAJA_20KG', nombre: 'Caja de 20 kg', tipo: 'PESO' as any, factorABase: 20 },
  { codigo: 'COSTAL_50KG', nombre: 'Costal de 50 kg', tipo: 'PESO' as any, factorABase: 50 },
  { codigo: 'L', nombre: 'Litro', tipo: 'VOLUMEN' as any, factorABase: 1 },
  { codigo: 'HA', nombre: 'Hectárea', tipo: 'AREA' as any, factorABase: 1 },
  { codigo: 'HR', nombre: 'Hora', tipo: 'TIEMPO' as any, factorABase: 1 },
  { codigo: 'JORNAL', nombre: 'Jornal', tipo: 'TIEMPO' as any, factorABase: 1 },
  { codigo: 'PIEZA', nombre: 'Pieza', tipo: 'CONTEO' as any, factorABase: 1 },
];

const TIPOS_ACTIVIDAD = ['Preparación de suelo', 'Siembra', 'Riego', 'Fertilización', 'Cosecha'];
const TIPOS_SUELO = ['Franco', 'Arcilloso', 'Arenoso'];
const MOTIVOS_MERMA = ['Plaga', 'Enfermedad', 'Lluvia/Granizo'];
const CATEGORIAS_RAIZ = ['Mano de obra', 'Semillas', 'Fertilizantes', 'Agroquímicos', 'Riego'];

async function main() {
  console.log('Iniciando sembrado de datos precargados compatibles con la app...');

  // 1. Planes
  for (const plan of PLANES) {
    await prisma.planSuscripcion.upsert({
      where: { codigo: plan.codigo },
      update: { nombre: plan.nombre, precioMensual: plan.precioMensual, maxParcelas: plan.maxParcelas, maxUsuarios: plan.maxUsuarios, incluyeReportes: plan.incluyeReportes, activo: true },
      create: plan,
    });
  }

  // 2. Permisos y Roles
  for (const [codigo, descripcion] of Object.entries(PERMISOS)) {
    await prisma.permiso.upsert({ where: { codigo }, update: { descripcion }, create: { codigo, descripcion } });
  }

  for (const [codigo, r] of Object.entries(ROLES)) {
    await prisma.$transaction(async (tx) => {
      const rol = await tx.rol.upsert({
        where: { codigo },
        update: { nombre: r.nombre, descripcion: r.descripcion },
        create: { codigo, nombre: r.nombre, descripcion: r.descripcion },
      });
      await tx.rolPermiso.deleteMany({ where: { rolId: rol.id } });
      for (const permCodigo of r.permisos) {
        const permiso = await tx.permiso.findUniqueOrThrow({ where: { codigo: permCodigo } });
        await tx.rolPermiso.create({ data: { rolId: rol.id, permisoId: permiso.id } });
      }
    });
  }

  // 3. Unidades y Catálogos
  for (const u of UNIDADES_MEDIDA) {
    await prisma.unidadMedida.upsert({ where: { codigo: u.codigo }, update: { nombre: u.nombre, tipo: u.tipo, factorABase: u.factorABase }, create: u });
  }
  for (const nombre of TIPOS_ACTIVIDAD) {
    await prisma.tipoActividad.upsert({ where: { nombre }, update: { activo: true }, create: { nombre } });
  }
  for (const nombre of TIPOS_SUELO) {
    await prisma.tipoSuelo.upsert({ where: { nombre }, update: {}, create: { nombre } });
  }
  for (const nombre of MOTIVOS_MERMA) {
    await prisma.motivoMerma.upsert({ where: { nombre }, update: { activo: true }, create: { nombre } });
  }
  for (const nombre of CATEGORIAS_RAIZ) {
    const claveNombre = `0:0:${nombre}`;
    await prisma.categoriaGasto.upsert({
      where: { claveNombre },
      update: { activo: true },
      create: { nombre, empresaId: null, categoriaPadreId: null, activo: true },
    });
  }

  // 4. Cultivo y Variedad
  const cultivo = await prisma.cultivo.upsert({
    where: { nombre: 'Tomate' },
    update: { activo: true },
    create: { nombre: 'Tomate', nombreCientifico: 'Solanum lycopersicum', descripcion: 'Tomate Saladette', activo: true },
  });

  const variedad = await prisma.variedad.upsert({
    where: { cultivoId_nombre: { cultivoId: cultivo.id, nombre: 'Saladette' } },
    update: { activo: true },
    create: { cultivoId: cultivo.id, nombre: 'Saladette', descripcion: 'Saladette F1', duracionCicloDias: 120, activo: true },
  });

  console.log('✓ Catálogos base listos.');

  // =========================================================================
  // DATOS PRECARGADOS PARA TESTEO (Empresa, Usuarios, Predios, Ciclos, Ventas)
  // =========================================================================
  const planProfesional = await prisma.planSuscripcion.findUniqueOrThrow({ where: { codigo: 'PROFESIONAL' } });
  const rolAdmin = await prisma.rol.findUniqueOrThrow({ where: { codigo: 'ADMIN' } });
  const rolCapturista = await prisma.rol.findUniqueOrThrow({ where: { codigo: 'CAPTURISTA' } });
  const rolContador = await prisma.rol.findUniqueOrThrow({ where: { codigo: 'CONTADOR' } });
  const tipoSuelo = await prisma.tipoSuelo.findFirstOrThrow();
  const unidadKg = await prisma.unidadMedida.findUniqueOrThrow({ where: { codigo: 'KG' } });
  const tipoActividad = await prisma.tipoActividad.findFirstOrThrow();
  const categoriaGasto = await prisma.categoriaGasto.findFirstOrThrow({ where: { empresaId: null } });
  const motivoMerma = await prisma.motivoMerma.findFirstOrThrow();

  const contrasenaHash = await argon2.hash('Password123!');
  const hoy = new Date(); // Fecha actual limpia en formato ISO Date

  // Limpieza de corridas anteriores (para poder re-ejecutar el seed sin duplicados)
  const previa = await prisma.empresa.findUnique({
    where: { rfc: 'AGRO920314XYZ' },
    select: { id: true },
  });
  if (previa) {
    const ciclosPrevios = await prisma.cicloProduccion.findMany({
      where: { empresaId: previa.id },
      select: { id: true },
    });
    const cicloIds = ciclosPrevios.map((c) => c.id);
    const ventasPrevias = await prisma.venta.findMany({
      where: { cicloId: { in: cicloIds } },
      select: { id: true },
    });
    const ventaIds = ventasPrevias.map((v) => v.id);
    const cosechasPrevias = await prisma.cosecha.findMany({
      where: { cicloId: { in: cicloIds } },
      select: { id: true },
    });
    const cosechaIds = cosechasPrevias.map((c) => c.id);

    await prisma.detalleVenta.deleteMany({ where: { ventaId: { in: ventaIds } } });
    await prisma.cobroVenta.deleteMany({ where: { ventaId: { in: ventaIds } } });
    await prisma.venta.deleteMany({ where: { id: { in: ventaIds } } });
    await prisma.merma.deleteMany({ where: { cicloId: { in: cicloIds } } });
    await prisma.cosecha.deleteMany({ where: { id: { in: cosechaIds } } });
    await prisma.gasto.deleteMany({ where: { cicloId: { in: cicloIds } } });
    await prisma.actividad.deleteMany({ where: { cicloId: { in: cicloIds } } });
    await prisma.cicloProduccion.deleteMany({ where: { id: { in: cicloIds } } });
    await prisma.parcela.deleteMany({ where: { predio: { empresaId: previa.id } } });
    await prisma.predio.deleteMany({ where: { empresaId: previa.id } });
    await prisma.cliente.deleteMany({ where: { empresaId: previa.id } });
    await prisma.proveedor.deleteMany({ where: { empresaId: previa.id } });
    await prisma.usuario.deleteMany({ where: { empresaId: previa.id } });
    await prisma.empresa.delete({ where: { id: previa.id } });
    console.log('✓ Datos de prueba previos eliminados');
  }

  const empresa = await prisma.empresa.create({
    data: {
      nombre: 'Agropecuaria El Milagro S.P.R. de R.L.',
      rfc: 'AGRO920314XYZ',
      correo: 'admin.a@e2e-test.com',
      planId: planProfesional.id,
      estadoSuscripcion: 'ACTIVA',
      activo: true,
    },
  });

  const adminUser = await prisma.usuario.create({
    data: {
      empresaId: empresa.id,
      rolId: rolAdmin.id,
      nombre: 'Don Roberto',
      apellido: 'Garza',
      correo: 'admin.a@e2e-test.com',
      contrasenaHash,
      activo: true,
    },
  });

  await prisma.usuario.create({
    data: {
      empresaId: empresa.id,
      rolId: rolCapturista.id,
      nombre: 'Juan',
      apellido: 'Pérez',
      correo: 'capturista.a@e2e-test.com',
      contrasenaHash,
      activo: true,
    },
  });

  await prisma.usuario.create({
    data: {
      empresaId: empresa.id,
      rolId: rolContador.id,
      nombre: 'María',
      apellido: 'Santillán',
      correo: 'contador.a@e2e-test.com',
      contrasenaHash,
      activo: true,
    },
  });

  const predio = await prisma.predio.create({
    data: {
      empresaId: empresa.id,
      nombre: 'Rancho Las Joyas',
      superficieTotal: 20.0,
    },
  });

  const parcela = await prisma.parcela.create({
    data: {
      predioId: predio.id,
      nombre: 'Invernadero Principal',
      superficie: 5.0,
      tipoSueloId: tipoSuelo.id,
      estado: 'EN_USO',
    },
  });

  const ciclo = await prisma.cicloProduccion.create({
    data: {
      empresaId: empresa.id,
      parcelaId: parcela.id,
      variedadId: variedad.id,
      creadoPorId: adminUser.id,
      nombre: 'Ciclo Tomate Primavera 2026',
      estado: EstadoCiclo.ACTIVO,
      fechaInicio: hoy,
      superficieSembrada: 5.0,
    },
  });

  const proveedor = await prisma.proveedor.create({
    data: {
      empresaId: empresa.id,
      nombre: 'Agroinsumos del Centro S.A.',
      rfc: 'AGRO850110ABC',
      activo: true,
    },
  });

  const cliente = await prisma.cliente.create({
    data: {
      empresaId: empresa.id,
      nombre: 'Comercializadora de Hortalizas Bajío',
      rfc: 'CHB900215ABC',
      activo: true,
    },
  });

  const actividad = await prisma.actividad.create({
    data: {
      cicloId: ciclo.id,
      tipoActividadId: tipoActividad.id,
      responsableId: adminUser.id,
      creadoPorId: adminUser.id,
      fecha: hoy,
      descripcion: 'Riego inicial y nutrición',
    },
  });

  await prisma.gasto.create({
    data: {
      cicloId: ciclo.id,
      categoriaId: categoriaGasto.id,
      proveedorId: proveedor.id,
      actividadId: actividad.id,
      unidadId: unidadKg.id,
      creadoPorId: adminUser.id,
      fecha: hoy,
      descripcion: 'Compra de fertilizante NPK',
      cantidad: 10,
      costoUnitario: 500,
      impuesto: 0,
      total: 5000,
    },
  });

  const cosecha = await prisma.cosecha.create({
    data: {
      cicloId: ciclo.id,
      unidadId: unidadKg.id,
      creadoPorId: adminUser.id,
      fecha: hoy,
      cantidad: 2000,
      calidad: CalidadCosecha.PRIMERA,
      observaciones: 'Primer corte excelente calidad',
    },
  });

  await prisma.merma.create({
    data: {
      cicloId: ciclo.id,
      motivoId: motivoMerma.id,
      unidadId: unidadKg.id,
      cosechaId: cosecha.id,
      creadoPorId: adminUser.id,
      fecha: hoy,
      cantidad: 50,
      etapa: 'POSCOSECHA',
      observaciones: 'Selección de empaque',
    },
  });

  await prisma.venta.create({
    data: {
      cicloId: ciclo.id,
      clienteId: cliente.id,
      creadoPorId: adminUser.id,
      fecha: hoy,
      numeroFactura: 'FAC-001',
      total: 30000,
      fechaLimitePago: new Date(hoy.getTime() + 7 * 24 * 60 * 60 * 1000),
      detalles: {
        create: [
          {
            unidadId: unidadKg.id,
            cantidad: 2000,
            precioUnitario: 15,
          },
        ],
      },
    },
  });

  console.log('✓ ¡Datos precargados con fechas actuales creados con éxito!');
  console.log('\nCredenciales de inicio de sesión:');
  console.log('  • Admin:      admin.a@e2e-test.com / Password123!');
  console.log('  • Capturista: capturista.a@e2e-test.com / Password123!');
  console.log('  • Contador:   contador.a@e2e-test.com / Password123!');
}

main()
  .catch((e) => {
    console.error('Error en seed:', e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
