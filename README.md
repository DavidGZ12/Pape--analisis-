# Papelería Leon Bauer

Sistema web para punto de venta, inventario y administración financiera.

## Estado
Inicio de Fase 1. El repositorio contiene una interfaz de demostración; no representa todavía un sistema listo para operación. Los datos actuales son ilustrativos y se guardan en el navegador. La persistencia segura multiusuario requiere conectar Supabase y aplicar las migraciones.

## Inicio local
Requiere Node.js LTS compatible con Next.js 15.

```bash
npm install
cp .env.example .env.local
npm run dev
```

Abre http://localhost:3000. No se requieren credenciales para la vista demostrativa.

## Tecnología objetivo
Next.js, React, TypeScript, Tailwind CSS, Supabase/PostgreSQL, shadcn/ui, Lucide, TanStack Table, Apache ECharts, ExcelJS, Decimal.js, Zod y React Hook Form.

Consulta [AGENTS.md](./AGENTS.md) y [estado del proyecto](./docs/PROJECT_STATUS.md).
