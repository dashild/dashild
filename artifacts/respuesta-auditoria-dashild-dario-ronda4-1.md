# Dashild — Respuesta de Darío a los ajustes de la ronda 4.1

**Alcance:** análisis y diseño técnico. No se ha modificado código, no se han creado commits, no se han publicado versiones y no se ha actualizado el roadmap.

---

## 1. Adaptación de la secuencia de releases

Mantengo la secuencia A–E, sin números de versión ni fechas, ajustándola a los dos requisitos obligatorios y al realineamiento de seguridad:

| Entrega | Contenido ajustado | Prioridad |
|---|---|---|
| **A** | Integridad de formularios y correcciones de seguridad. Dentro de A, los parches de seguridad críticos deben poder adelantarse o publicarse como parche independiente si así se aísla el riesgo. Incluye: `null`/`0`/`false`/`""`, defaults solo en creación, envío por cambios, precisión de `datetime`, `can.*` sobre valores normalizados, `include` filtrado o bloqueado, `create`/`upsert` con ownership seguro, relaciones sin recurso fail-closed, cliente sin `$extends` fail-closed y plantillas distribuidas seguras. | **P0** |
| **B** | Metadatos declarativos traducibles, opciones de enum localizadas y separación de idioma de interfaz / formato regional / zona horaria / moneda. Base aditiva y compatible con strings actuales. | **P1** |
| **C** | Idioma dinámico por usuario o petición, manteniendo `panel.locale` como fallback; booleanos nullable de tres estados; runtime sin estado global de idioma. | **P1** |
| **D** | Editor nativo de relaciones con entidades intermedias y atributos. Obligatorio antes de BookingCore 1.0. Incluye CRUD y orden de relaciones, campos nullable, autorización de ambos extremos, permisos por operación, transacciones, delegación de mutaciones al dominio de BookingCore y soporte i18n/accesibilidad móvil. Puede incluir búsqueda/paginación básica cuando el editor la necesite. | **P1 obligatorio** |
| **E** | Autorización avanzada (scope asíncrono, autorización específica por registro, contratos más flexibles), mejoras de escalabilidad de gestores/selectores más allá de lo necesario para D, y extensiones futuras. | **P2** |

Dependencias:

- **B y C** deben preceder o madurar junto a **D**, porque el editor nativo consumirá metadatos traducibles, opciones localizadas y campos nullable/tri-estado.
- **D** depende de `@dashild/core` (metadata y runtime), `@dashild/admin` (UI) y probablemente del generador de metadatos si amplía la información de relaciones; `cli`/`create-dashild` para plantillas y docs.
- **A** no debe esperar a B/C/D: corrige bugs de datos y seguridad.
- **BookingCore 1.0** queda condicionado a A + B + C + D publicadas, integradas en BookingCore y con suite de seguridad en verde. E puede quedar fuera si BookingCore 1.0 no requiere autorización avanzada.

El editor de relaciones deja de ser opcional y se convierte en gate de 1.0. Ninguna entrega posterior puede abrir un camino de escritura que evite los primitivos de autorización, validación y transacción de D.

---

## 2. Contrato para delegar mutaciones del editor nativo en BookingCore

La pieza central debe ser un **contrato de mutación de relación** en servidor. La UI del editor nunca escribe directamente en la tabla intermedia: envía un plan de cambios al runtime, y el runtime lo ejecuta en una transacción con autorización y validación estructural, delegando la lógica de dominio en un handler de la aplicación.

### 2.1 Flujo

1. El editor calcula un **plan de cambios** (crear, actualizar, ordenar, asociar/desasociar, eliminar) con datos normalizados y sin SQL.
2. El runtime resuelve políticas del padre, del hijo y de la entidad intermedia; comprueba permisos específicos por operación.
3. El runtime abre una **transacción interactiva** de Prisma y carga el estado actual dentro de la misma transacción y del mismo scope.
4. El runtime llama al **handler de mutación de la aplicación** con el cliente transaccional, el plan normalizado, el estado actual y el contexto de usuario/política/locale.
5. El handler ejecuta el caso de uso de BookingCore (incluidos bloqueos, comprobaciones de solapamiento, cálculos de precio/margen/orden y validaciones de dominio) usando **exclusivamente** el cliente transaccional recibido.
6. El handler devuelve éxito con el estado resultante o errores de campo/fila; cualquier error revierte la transacción completa.
7. Solo si todo es correcto se confirman las escrituras y se devuelve al editor el snapshot actualizado.

### 2.2 Contrato propuesto

El punto de extensión se declara por recurso/campo de relación (o por modelo intermedio) y tiene una forma equivalente a:

```ts
interface RelationMutationContext<TUser> {
  user: TUser;
  policy: PolicyContext<TUser>;
  locale: Locale;
  formatLocale: FormatLocale;
  tx: ScopedTransactionClient; // Prisma tx con scope y políticas aplicables
}

interface RelationMutationInput<TUser> {
  parent: { resource: string; model: string; id: string };
  relation: { field: string; kind: "o2m" | "m2m" | "through"; pivotModel?: string };
  existing: RelationRow[];        // cargado dentro de tx y con scope
  plan: RelationChangePlan;       // create / update / reorder / attach / detach / remove
  context: RelationMutationContext<TUser>;
}

type RelationMutationResult =
  | { ok: true; rows?: RelationRow[] }
  | { ok: false; message?: string; fieldErrors?: Record<string, string[]>; rowErrors?: Array<{ row: string; fieldErrors: Record<string, string[]> }> };

type RelationMutationHandler<TUser> = (
  input: RelationMutationInput<TUser>,
) => Promise<RelationMutationResult>;
```

Reglas del contrato:

- **El handler es el único escritor** de la mutación cuando existe. El runtime no debe hacer `connect`/`set`/`create` por su cuenta antes ni después de llamarlo.
- Si no hay handler de dominio, el runtime dispone de un **handler por defecto** para relaciones simples, que pasa por el mismo pipeline de autorización, validación y transacción.
- El handler recibe el **cliente transaccional scopeado**; no debe abrir otra transacción anidada ni usar Prisma global. Si BookingCore necesita locks de ocupación/disponibilidad, los adquiere dentro de `tx` antes de escribir.
- El runtime aplica la **autorización base** con valores normalizados: padre, hijo y fila intermedia, con permisos específicos (`relation.create`, `relation.update`, `relation.reorder`, `relation.attach`, `relation.detach`, `relation.delete` o el mapeo que se acuerde). El handler puede añadir restricciones, nunca desactivar las del runtime.
- La validación estructural (campos declarados, tipos, nullable, ids válidos, patrón de payload) ocurre antes de invocar al handler. La validación de dominio (capacidad, solapamiento, márgenes, duración, orden de negocio) ocurre dentro del handler y dentro de la transacción.
- Los errores del handler se traducen al contrato de errores del formulario (`fieldErrors`, `rowErrors`, `message`) y se localizan con el locale de la petición.
- El editor puede ser **batch** (un plan atómico para crear/modificar/ordenar/eliminar varias filas) y el handler puede decidir si aplica todo o rechaza el conjunto. Para operaciones simples se puede ofrecer azúcar gramatical sobre el mismo contrato.
- El estado resultante se devuelve ya serializado; la UI refresca sin volver a consultar fuera del scope.
- Para casos con concurrencia crítica, el plan puede incluir una **versión esperada** o token de concurrencia; el runtime/handler devuelve conflicto si el estado cambió, y BookingCore puede reforzarlo con bloqueos en `tx`.

Con esto, el editor nativo es reutilizable por BookingCore sin saltarse sus casos de uso: BookingCore implementa el handler con sus servicios/use cases transaccionales y Dashild aporta la UI, metadata, autorización base, validación estructural, i18n y transacción.

---

## 3. Notificaciones persistentes en el panel

**No existe soporte actual para notificaciones persistentes.** Lo que hay es feedback efímero:

- Toasts con `sonner` para resultados de acciones (`action-button`, `row-actions`, `relation-manager`, import/export).
- `FlashToast`, que lee `?flash=saved|deleted` tras un redirect y lo elimina de la URL.
- No hay modelo Prisma de notificaciones, bandeja, contador de no leídas, destinatarios, preferencias, polling/SSE, ni persistencia de lectura.

**Recomendación:** no añadir un motor de notificaciones a Dashild. BookingCore debe implementar completamente el dominio y la persistencia: eventos, destinatarios, reglas, estado leído/no leído, permisos, entrega por email o in-app y retención.

Ahora bien, como pieza de presentación se puede ofrecer en Dashild un **slot genérico y tonto** en la shell (por ejemplo, acciones/panel de cabecera o una ranura de componente/custom page con datos serializables), sin modelo, sin tablas y sin lógica de notificaciones. BookingCore renderiza ahí su propia campana/bandeja usando sus datos. No recomiendo un “notification center” genérico con semántica propia: sería un motor encubierto y una fuente de duplicidad. Si BookingCore necesita mostrar notificaciones antes de 1.0, la vía actual es `definePage`/widget/componente propio; el slot de shell sería una mejora pequeña y aditiva si se requiere que aparezca en la cabecera nativa.

---

## 4. Primitivas CSV reutilizables sin eludir casos de uso, políticas y permisos

### 4.1 Qué existe y qué puede reutilizarse

- **`parseCsv` y `toCsv`** (`packages/core/src/csv.ts`): parseo/escape RFC 4180 y neutralización de fórmulas en exportación. Son primitivas puras y seguras para reutilizar; no conviene reescribirlas.
- **`runtime.exportCsv(resource, raw, user)`**:
  - Recorre el listado mediante `runtime.list(resource, ..., user)`, por lo que aplica la política del recurso, `can.list` y el scope de la aplicación.
  - Respeta búsqueda, filtros, orden y columnas declaradas de la tabla; excluye `Bytes`; convierte relaciones a su `id`; limita a 5.000 filas y avisa si trunca.
  - **Limitación:** no comprueba un permiso específico de exportación; autoriza con `list`. Si BookingCore requiere permiso `export` separado, la acción de servidor que envuelve la exportación debe comprobarlo antes con `resolvePolicy`/`canPerform` (operación `"export"` o `requires`) o una capa equivalente.
- **`runtime.importCsv(resource, csv, user)`**:
  - Limita a 2 MB y 1.000 filas; solo reconoce cabeceras que coincidan con `form.fields`; ignora columnas desconocidas y celdas vacías.
  - Procesa fila a fila llamando a `save({ slug, values }, user, "import")`, por lo que respeta política del recurso, `can.create`, whitelist de campos del formulario, validación, normalización por tipo, `beforeSave` con `mode: "import"` y validación de relaciones.
  - **Limitaciones:** solo crea (no actualiza/upsert), convierte booleanos con `"true"`/`"1"` y el resto a `false`, la importación es parcial (algunas filas pueden guardarse y otras fallar), no hay dry-run ni transacción global, y no comprueba un permiso específico de importación más allá de `can.create`. Además, para entidades con casos de uso ricos, `save()` escribe directamente el CRUD y no sustituye un caso de uso de dominio; `beforeSave` es el único punto de hook y no hay post-save transaccional.

### 4.2 Recomendación de uso

- **Exportación:** reutilizar `toCsv` y la consulta scopeada de `runtime.list`/cliente scopeado, con comprobación explícita de permiso de exportación en la acción de BookingCore. No exportar tablas de dominio por consultas propias sin `runtime.client(user)` ni saltarse el filtro de columnas.
- **Importación de catálogos simples:** reutilizar `parseCsv` + `runtime.importCsv` o, si se necesita actualizar/upsert o control por lotes, `parseCsv` + validación con `parseWriteInput`/`buildWriteSchema` + `save(..., "import")` por fila, manteniendo política y hooks.
- **Importación de entidades con invariantes de dominio** (reservas, ocupaciones, entidades intermedias del editor): no usar `importCsv`/`save` genérico como atajo de escritura. Reutilizar `parseCsv` y los helpers puros de normalización/validación, pero canalizar cada fila por un **handler de caso de uso** de BookingCore, en transacción, con autorización por operación y validación de dominio —el mismo patrón que el contrato del punto 2. Si se quiere un import masivo, debe existir un modo dry-run/plan y una política de atomicidad explícita; el import CSV de Dashild actual es parcial y orientado a CRUD.
- **Permisos:** para BookingCore, cualquier acción de import/export debe comprobar el permiso específico antes de invocar la primitiva; no confiar solo en que la UI oculte el botón. La UI actual oculta import si no hay `canCreate`, pero el servidor debe seguir autorizando.
- **Relaciones:** la importación CSV que incluya ids de relaciones debe pasar por la misma validación de extremos y, si toca entidades intermedias con atributos, por el contrato de mutación del editor; no añadir un camino CSV directo a la tabla puente.

---

**Resumen:** A conserva los P0 de integridad y seguridad; B y C preparan i18n/formatos y se completan antes de D; D es obligatorio para BookingCore 1.0 y se apoya en un contrato de mutación transaccional delegable al dominio; E queda para autorización avanzada y escalabilidad. No se añade motor de notificaciones ni RBAC: BookingCore posee esos dominios, y Dashild solo aporta presentación/slot y primitivas CSV seguras.
