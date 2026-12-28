# Integración real con PostgreSQL (playground)

Suite de integración de `@dashild/core` contra PostgreSQL real usando el cliente Prisma 7 de `apps/playground` y un fixture Prisma propio para el editor de relaciones. No usa mocks de Prisma.

## Comando

```bash
DASHILD_TEST_DATABASE_URL="postgresql://postgres:lerd@127.0.0.1:5432/playground" \
  pnpm --filter playground db:integration
```

- `DASHILD_TEST_DATABASE_URL` (o `TEST_DATABASE_URL`): URL de PostgreSQL. El runner crea un schema temporal único (`dashild_it_<pid>_<hex>`), aplica los DDL de `fixtures/`, ejecuta los tests con Node test runner + `tsx` y elimina el schema al terminar (también si hay fallo).
- Sin URL el runner informa `SKIP` y termina con código 0 (0 tests). En CI hay que definir la variable.
- `DASHILD_TEST_KEEP_SCHEMA=1` conserva el schema temporal para depuración.
- Nunca escribe en `public` ni en la base de la app de ejemplo.

## Matriz

| Motor | Estado | Notas |
|---|---|---|
| PostgreSQL 16 (local `lerd-postgres`) | Ejecutado | Schema aislado + limpieza verificada |
| SQLite / MySQL | No incluido | El schema de playground es PostgreSQL-específico (`enum`, `String[]`, `Json`, `Uuid`, `Bytes`); haría falta un schema paralelo |

## Cobertura

- `db-integration.test.ts`: `withDashildScope` / `runtime.client` (list/read/update/delete/create/upsert), `save`, hooks `beforeSave` sobre valores finales, `runAction` con rollback transaccional, `exportCsv`/`importCsv`, `loadWidgetPreferences`/`saveWidgetPreferences` con usuario real y cliente scopeado, `withLocale` + escrituras concurrentes y carrera de unicidad.
- `relation-editor-db.test.ts`: `relationEditor` y `relationMutation` (create/update/reorder/delete), rollback real en transacción interactiva (errores de plan, handlers `ok:false`, excepciones, escrituras crudas vía `tx`, denegación por valores finales), `relationImportCsv`, permisos y capabilities.

Los DDL de `fixtures/playground-schema.sql` y `fixtures/relation/schema.sql` se regeneran con:

```bash
cd apps/playground
npx prisma migrate diff --from-empty --to-schema prisma/schema.prisma --script > test/integration/fixtures/playground-schema.sql
npx prisma migrate diff --from-empty --to-schema test/integration/fixtures/relation/schema.prisma --script > test/integration/fixtures/relation/schema.sql
```

El cliente Prisma del fixture de relación se genera automáticamente en `test/integration/.generated/relation/` (ignorado por Git).
