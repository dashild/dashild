# Respuesta técnica de Darío al analista externo

**Asunto:** Valoración de capacidades de Dashild para BookingCore 1.0  
**Contexto:** Auditoría externa, día 2  
**Base analizada:** Dashild `0.1.0-alpha.22` (`packages/core`, `packages/admin`, `docs/src/content/docs`, `package.json`)  
**Alcance de esta respuesta:** solo análisis y recomendaciones. No se ha modificado código, no se han creado commits ni publicado versiones.

---

## Resumen ejecutivo

| Tema | Clasificación | Complejidad si se resuelve en Dashild | ¿Bloquea BookingCore 1.0? |
|---|---|---|---|
| 1. Relaciones con atributos intermedios | Carencia del framework para edición anidada; **disponible mediante entidad intermedia + recurso propio + gestor de relaciones + hooks/páginas/acciones personalizadas** | Media-alta para un componente genérico “relation with payload” inline | No bloquea: Jaime puede modelar `StaffService`, `StaffServiceVariant` y `PackItem` como recursos explícitos y construir la UX específica con las extensiones actuales. Recomendable incorporarlo a Dashild después de validar la necesidad real de UX con BookingCore. |
| 2. Nullable, `0` y `false` | **Disponible en datos/API** para `null` vs `0` vs `false`; **carencia de UI** para booleano tri-estado y limitación/bug en formulario al materializar `default` sobre `null` | Baja-media (booleano nullable/tri-estado y conservar `null` en edición); baja si se corrige `formValue` | No bloquea: el servidor representa y persiste correctamente `null`, `0` y `false`. Para la UI de “heredar” puede usarse un campo registrado o una página propia. Conviene corregir la UI/`default` en Dashild antes o en paralelo a 1.0. |
| 3. Roles y permisos | **Disponible mediante extensión/adaptador** para roles, permisos por operación y scoping; **carencia de RBAC genérico integrado** (y no lo recomiendo como núcleo) | Baja para integrar una fuente externa; media si se añade `scope` asíncrono/contratos más ricos | No bloquea. Recomendación firme: **no introducir RBAC propio en Dashild**; mantener contratos/adaptadores de aplicación y que BookingCore siga siendo la fuente de autorización. |
| 4. Internacionalización | **Disponible parcialmente**: catálogo en/es y etiquetas integradas; **carencia** de idioma dinámico por usuario y de etiquetas localizables en todos los metadatos de recursos | Media para locale por usuario; media para etiquetas localizables en todo el modelo de definición | No bloquea el uso de la UI en inglés/español, pero **sí es una carencia relevante para el requisito de BookingCore 1.0** si el idioma debe cambiar por usuario. Hay workaround con paneles/runtimes por locale, pero conviene decisión de arquitectura antes de 1.0. |

---

## 1. Relaciones con atributos intermedios

### 1.1 Qué soporte existe actualmente

Dashild contempla relaciones declarándolas en el recurso con `type: "relation"`, `relation`, `multiple` y `display`:

- `packages/core/src/index.ts` → `FieldDefinition` / `ColumnDefinition`.
- `packages/core/src/mapping.ts` → `resolveRelation()`:
  - Relación **m2o** (`field.kind === "object"`, no lista): el formulario envía un id; el runtime lo normaliza a string y Prisma recibe `{ connect: { id } }` o `{ disconnect: true }` al limpiar una relación opcional.
  - Relación **lista** (`isList`: o2m/m2m): el formulario envía un array de ids y Prisma recibe `{ connect: [...] }` en creación o `{ set: [...] }` en actualización (`packages/core/src/server.ts` → `toPrismaData()`).
- En la **tabla** se pueden mostrar columnas de relación con `display` para aplanar `{ id, display }` (`recordInclude`, `toDTO`, `format-cell.tsx`).
- En **filtros**, solo hay soporte de filtro `type: "relation"` para relaciones **m2o** (`buildListQuery`, comentario explícito “o2m/m2m no se filtran en v1”; docs `guides/resources.mdx`).
- En el **formulario** hay un selector m2o y un multiselect de ids para relaciones múltiples (`packages/admin/src/components/relation-multi-select.tsx`, `resource-form.tsx`). Para relaciones múltiples solo se envían ids; no hay campos de atributos de la asociación.

Además, en la página de detalle existe un **RelationManager**:

- `packages/core/src/server.ts` → `relationManagers()` y `relationAction()`.
- `packages/admin/src/components/relation-manager.tsx`.
- Solo se renderiza en la vista de detalle, no dentro del formulario principal de edición.
- Detecta relaciones **o2m** y **m2m** directas: exige que el modelo hijo tenga su propio recurso en `panel.resources` y que exista el inverso de la relación (`relationContext()`).
- Operaciones disponibles:
  - `o2m`: crear relacionado (enlace al formulario create del recurso hijo), editar (enlace al edit del hijo), asociar (`associate`), desasociar (`dissociate`) si la FK es opcional y eliminar (`delete`).
  - `m2m`: crear relacionado, editar, vincular (`attach`), desvincular (`detach`) y eliminar.
- Cada operación pasa por las políticas del padre y del hijo: `relationAction()` exige `update` en padre y en hijo; `delete` delega en `remove()` del hijo; se valida que padre e hijo sean visibles dentro de su scope.
- El manager limita la carga práctica de datos: filas del hijo `take: 100`, candidatos `take: 200` (`relationManagers`), y las opciones de formulario también usan `take: 200` (`formOptions`/`filterOptions`).

### 1.2 ¿Se pueden crear, editar y eliminar asociaciones con atributos adicionales desde el formulario del recurso principal?

**No desde el formulario principal con una asociación intermedia con payload.** Hay dos casos distintos:

1. **Many-to-many implícita de Prisma (sin modelo intermedio con campos):**
   - Se puede gestionar desde el formulario con `type: "relation"` + `multiple: true`, pero solo como conjunto de ids (`connect`/`set`).
   - No existe forma declarativa de adjuntar atributos propios de la asociación (`price`, `duration`, `margin`, `order`) porque la tabla puente implícita de Prisma no tiene columnas propias.
   - El `RelationManager` m2m permite `attach`/`detach`, pero igualmente sin atributos de la asociación.

2. **Modelo intermedio explícito (`StaffService`, `StaffServiceVariant`, `PackItem`):**
   - Dashild **no tiene** un concepto nativo de “relación through con entidad intermedia” ni un editor inline de filas de la entidad intermedia dentro del formulario del recurso principal.
   - El patrón soportado hoy es modelar la entidad intermedia como **modelo Prisma con recurso Dashild propio** (por ejemplo `StaffService`) y declarar sus campos (`price`, `duration`, `order`, etc.) en su propio recurso.
   - En el detalle de `Staff` o `Service`, el `RelationManager` puede mostrar y gestionar la **o2m hacia `StaffService`**: listar filas, crear/editar navegando al recurso `StaffService`, asociar/desasociar/eliminar.
   - Los atributos de la asociación se editan en el formulario del recurso intermedio, no en el formulario de `Staff`/`Service` de forma anidada.
   - Limitación concreta del enlace “Create related”: el botón navega a `${basePath}/${childSlug}/create` sin pasar el padre ni precargar la relación (`relation-manager.tsx`). Para crear una asociación hija ya vinculada al padre hay que incluir el campo de relación en el formulario hijo o usar una página/acción personalizada.

### 1.3 ¿Existe soporte para edición anidada o campos relacionales extensibles?

- **Edición anidada de atributos de la asociación en el formulario principal:** no existe en el runtime actual.
- **Campos extensibles:** sí existen puntos de extensión para UI y lógica especializada:
  - `registerField()` / `component` en `FieldDefinition` permite renderizar un control propio en el formulario (`packages/core/src/index.ts`, `packages/admin/src/registry.tsx`, `resource-form.tsx`).
  - `registerCell()` permite celdas propias.
  - `definePage()` permite crear páginas completas dentro del panel con `render`, `canView` y Server Actions propias (`packages/core/src/pages.ts`, `docs/guides/custom-pages.mdx`, `packages/admin/src/components/page-form.tsx`).
  - `beforeSave` / `beforeDelete` en `createDashildRuntime({ hooks })` permiten validar/normalizar y rechazar escrituras de forma centralizada (`docs/reference/server-api.mdx`). Esto es útil para validar reglas de la entidad intermedia (por ejemplo coherencia de precio, márgenes u orden) por cualquier vía de escritura.
- **Límite importante de los campos personalizados:** un campo propio registrado con `registerField` cambia el control de UI, pero el `save()` estándar solo escribe campos declarados en `form.fields` y presentes en el modelo Prisma; `buildWriteSchema` ignora los campos que no estén declarados en el recurso y el servidor no persiste payload anidado de una relación. Para escribir una entidad intermedia con lógica transaccional hay que hacerlo mediante:
  - un recurso propio para la entidad intermedia, o
  - una página/Server Action personalizada (que puede usar `runtime.client(user)` con scope y hooks/acciones propias), o
  - un flujo/acción de servidor específico de BookingCore.

### 1.4 Limitaciones reales

- No hay `through`/pivot declarativo con atributos gestionados inline.
- No hay edición de atributos de asociación desde el formulario del recurso principal.
- No hay creación inline de filas relacionadas con atributos ni “repeater”/tabla editable embebida.
- El gestor de relaciones requiere que el hijo tenga recurso propio; no sirve para tablas intermedias sin recurso.
- El enlace de crear relacionado no precarga el padre.
- Los filtros de relación solo aplican a m2o; no hay filtro declarativo por m2m/o2m en v1.
- Los selectores de relación están pensados para listas acotadas (límite de opciones/candidatos de 200, filas de manager 100). Para catálogos grandes habrá que usar páginas/acciones propias.
- En `relationAction`, la actualización de la relación se hace con `connect`/`disconnect`/FK directa; no hay gestión de atributos de la fila intermedia en esa operación.

### 1.5 Recomendación

**Corto plazo / BookingCore:** Jaime puede continuar hoy sin bloquearse:

- Modelar `StaffService`, `StaffServiceVariant` y `PackItem` como modelos Prisma explícitos y recursos Dashild propios.
- Usar `RelationManager` en `Staff`/`Service`/`Pack` para la o2m correspondiente y editar los atributos en el recurso intermedio.
- Reforzar reglas de negocio y unicidad compuesta con `beforeSave`/`beforeDelete` y/o una página/acción personalizada para la experiencia concreta de asignación (por ejemplo seleccionar servicio + variante + precio + duración + orden en una pantalla propia).

**Framework:** recomiendo incorporar un componente/mecanismo genérico de **entidad relacionada con atributos** (relation entity / pivot resource / inline relation form) en Dashild, pero **no como bloqueante de BookingCore 1.0** salvo que el producto exija obligatoriamente edición inline desde el formulario principal. Complejidad estimada: **media-alta**, porque toca metadatos, validación, autorización por fila intermedia, transacciones y UI anidada. La necesidad real de BookingCore debe servir para definir su API.

Clasificación del punto 1:

- Relación m2o y m2m/o2m básica: **Disponible actualmente**.
- Gestión de entidad intermedia mediante recurso propio + manager + hooks/páginas/acciones: **Disponible mediante extensión o componente personalizado**.
- Editor inline genérico de asociaciones con atributos en el formulario del recurso principal: **Carencia del framework** (mejora recomendable, no bloqueante si se acepta el patrón de recurso intermedio/página propia).

---

## 2. Campos heredados y valores nullable: `null` vs `0` vs `false`

### 2.1 Qué garantiza Dashild

El contrato de metadatos distingue `isRequired`, `hasDefaultValue`, `default`, tipos escalares y enums (`packages/core/src/metadata.ts`).

En escritura:

- `packages/core/src/mapping.ts` → `buildFieldSchema()`:
  - En `update`, todos los campos son opcionales para permitir actualización parcial.
  - En `create`, si el campo no es requerido se vuelve `nullish`; si es requerido pero tiene `@default`, queda opcional porque la base decide.
- `packages/core/src/server.ts` → `applyPresence()` y `normalizedWriteSchema()`:
  - En `update`, un campo opcional vacío (`""` o valor en blanco para numéricos) se convierte en `null`; un campo **omitido** queda como `undefined` y no se escribe (no cambia).
  - Un `null` explícito en un campo nullable se acepta y se persiste como `NULL`; en un campo requerido se rechaza.
  - Para relaciones opcionales, `""`/`null` desconecta; omitir no cambia.
- `packages/core/src/server.ts` → `toPrismaData()`:
  - `null` en escalar nullable se envía como `null`.
  - Para campos requeridos con default en `create`, un `null` se omite para que actúe el default; en nullable se guarda `NULL`.
  - `Decimal` y `BigInt` viajan como string; `Int`/`Float` admiten entrada string del input numérico y la convierten.
- `packages/core/src/mapping.ts` → `SCALAR_MAPPINGS`:
  - `Int`, `Float`, `Decimal` no convierten `""` a `0`; la coerción numérica está en `coerceNumericInput`/`coerceFilterValue` y solo se aplica a valores no vacíos.
  - `Boolean` tiene `dto`: `null`/`undefined` → `null`; `false` → `Boolean(false)` (false).
- La documentación lo explicita en `docs/src/content/docs/guides/resources.mdx`:
  - “A blank optional field is stored as `null` (or stays empty on create), never as `0`”.
  - Campos opcionales de texto, email, select, date, JSON y relación pueden limpiarse a `NULL`; campos requeridos rechazan vacío/null.
- En DTO de lectura, los nullable se devuelven como `null` y las celdas muestran `—` para `null`/vacío (`format-cell.tsx`), sin confundirlo con `0` o `false`.

**Conclusión de datos/API:** sí, el servidor y el esquema de escritura pueden representar y guardar correctamente:

- `null` (heredar / sin valor) en columnas nullable,
- `0` como valor numérico explícito,
- `false` como booleano explícito,
- y para `currency`: hay que distinguir dos conceptos:
  - `type: "currency"` es un campo común de **código ISO 4217** almacenado en `String`; opcional se puede limpiar a `null` y un código válido se guarda en mayúsculas (`common-fields.ts`, `resources.mdx`).
  - Un **importe monetario** se modela como `Decimal`/`Int` y se presenta con `format: "currency"` + `currency`, `minorUnits`/`scale`; un importe `0` se conserva como `0`/`"0"`, y vacío opcional se guarda como `null`.

### 2.2 Limitaciones reales de formulario/validación/serialización

Hay dos problemas prácticos importantes para la semántica de “heredar” de BookingCore:

1. **Booleano nullable sin UI tri-estado (`null` / `true` / `false`).**
   - En `packages/admin/src/components/resource-form.tsx` → `formValue()`:
     ```ts
     if (field.type === "boolean") {
       return Boolean(value ?? field.default ?? false);
     }
     ```
   - El control `Switch` solo maneja `true`/`false`; no existe opción visual “sin valor / heredar”.
   - En `PageForm` (`packages/admin/src/components/page-form.tsx` → `initialValue()`), un booleano `null` también se convierte en `Boolean(null) === false`; y si no viene valor usa `field.default ?? false`.
   - Consecuencia: aunque el servidor acepte y guarde `null` en un `Boolean?`, al abrir la edición un `null` se ve como `false` (o como el default) y al guardar el formulario se envía `false`, perdiendo la distinción `null` vs `false`.
   - Mitigación actual: usar un campo personalizado (`registerField` con un select tri-estado) o una página/acción propia; el runtime y la validación del servidor ya aceptan `null`/`false`/`true` correctamente.

2. **Valores `null` con `field.default` se materializan al editar.**
   - `formValue()` usa `field.default` cuando el valor recibido es `null` o `undefined`:
     - para numéricos con `minorUnits`/`scale`, si `value` es `null`/`""` y `field.default` existe, muestra `toMajorUnits(field.default, scale)`;
     - para el resto, si `value == null` y `field.default` existe, devuelve `String(field.default)`;
     - para booleanos, `null` pasa a `default` o `false`.
   - Como `formValue()` se usa también en modo edición, un registro almacenado con `NULL` que tenga `default` declarado en el recurso aparece en edición con el valor del default; si el usuario guarda cualquier cambio, ese default se persiste como valor explícito, rompiendo la semántica de “heredar” (`null`) frente a valor propio.
   - Es un comportamiento de UI a corregir en Dashild: aplicar `default` solo en creación, o distinguir explícitamente creación vs edición, y no convertir `null` en default/false en edición.

3. **No existe un concepto nativo de herencia ni resolución de fallback.**
   - Dashild no sabe que un `null` significa “heredar de la categoría/servicio/plantilla”; eso es lógica de dominio de BookingCore.
   - Se puede modelar con campos nullable (`priceOverride Decimal?`, `durationOverride Int?`, `activeOverride Boolean?`) y resolver el valor efectivo en la capa de aplicación/acciones/páginas/widgets, pero Dashild no lo resuelve automáticamente en tablas, filtros o validaciones.

4. **Validación y serialización:**
   - El esquema de servidor (`buildWriteSchema` / `parseWriteInput`) es la autoridad y distingue `null`, `0` y `false`; el esquema de cliente (`packages/admin/src/forms/schema.ts`) valida UX y también admite vacío/null en opcionales, con `z.preprocess(value === "" ? null : value, schema.nullish())` para tipos no especiales.
   - Para campos comunes/especiales (`currency`, `locale`, `color`, `url`, `time`, etc.), el cliente devuelve `""` en vacío y el servidor lo normaliza a `null` si el campo no es requerido. Esto es correcto, aunque el valor intermedio del formulario sea `""` y no `null`.
   - En `Decimal`/`BigInt` el transporte como string es intencional para no perder precisión; no confundir string vacío con `"0"`.

### 2.3 Recomendación y clasificación

- **Datos, validación de servidor, serialización DTO/Prisma para `null` vs `0` vs `false`:** **Disponible actualmente**.
- **UI booleana tri-estado para distinguir heredar (`null`) de desactivado (`false`):** **Carencia/limitación de formulario** (parcialmente **bug** de `formValue`/`initialValue` al colapsar `null` a `false`). Se puede resolver hoy con campo personalizado o página propia.
- **Mantener `null` al editar cuando hay `field.default`:** **Bug/limitación del framework** en `resource-form.tsx`/`page-form.tsx`; complejidad baja-media de corrección y recomendable antes o en paralelo a BookingCore 1.0.
- **Semántica de herencia y resolución de fallback:** no corresponde al framework; **capa de dominio de BookingCore**. Complejidad de BookingCore: baja-media según número de campos; no bloquea Dashild.

Para BookingCore 1.0: Jaime puede continuar con el modelo de overrides nullable y un campo booleano tri-estado personalizado. Recomiendo que Dashild incorpore (no necesariamente antes de 1.0 si hay workaround) un control nullable para boolean y corrija la aplicación de `default` solo en creación.

---

## 3. Roles y permisos

### 3.1 Capacidades actuales

Dashild **no es un sistema RBAC** con usuarios, roles, permisos y concesiones persistidas. Es una **capa de contrato y enforcement** de autorización en servidor:

- `CurrentUser` (`packages/core/src/index.ts`):
  - `id`, `email?`, `name?`,
  - `organizationId?: string | null`,
  - `roles?: string[]`.
- `PolicyContext<TUser>`: `{ user, organizationId, roles }` (`index.ts`).
- `definePolicies()` (`index.ts`):
  - `organizationOf?(user): Promise<string | null>` y `rolesOf?(user): Promise<string[]>` permiten resolver organización y roles desde una fuente externa (sesión, Prisma, Better Auth u otro servicio).
  - `resources[model].scope(ctx): Record<string, unknown> | null` devuelve un `where` de Prisma o `null` para denegar.
  - `resources[model].can[operation]: (ctx, values?) => boolean | Promise<boolean>` define permisos granulares por operación y, en escritura, puede inspeccionar los valores enviados.
- Resolución y fail-closed (`packages/core/src/server.ts` → `resolvePolicy()`):
  - Sin `policy` en el recurso, sin `policies`, sin entrada del modelo, o si `scope()` devuelve `null`, se deniega.
  - Si `organizationOf`/`rolesOf` están definidos, sustituyen a `user.organizationId`/`user.roles` (no hay cadena de fallback).
- Operaciones comprobadas:
  - `list`, `record` (view), `save` (create/update con `values`), `remove` (delete), `relationManagers` y `relationAction`, y `runAction` con `canRunAction` y `action.requires`.
  - `canPerform()` aplica la regla: `create` en recurso con scope no vacío se deniega si no existe `can.create` explícito; las operaciones sin predicado usan el comportamiento por defecto documentado (permitidas si la política resolvió, salvo esa regla de create). Las acciones con `requires` son deny-by-default si falta el predicado.
- Scoping:
  - El `where` de `scope` se aplica en `list`, `record`, `save` (update), `remove` y relation managers (`withScope()`).
  - `withDashildScope()` es una extensión de Prisma (`$extends`) que aplica el scope a operaciones top-level (`findMany`, `findFirst`, `findUnique`, `count`, `aggregate`, `groupBy`, `update`, `updateMany`, `delete`, `deleteMany`, `upsert`).
  - **No cubre** `create`/`createMany` (un filtro de lectura no restringe un insert; el ownership de tenant debe asignarlo el servidor) ni `include` (Prisma resuelve relaciones en la misma consulta; para datos relacionados con política propia hay que consultarlos directamente con el cliente scopeado).
  - El runtime crea un cliente scopeado por usuario (`runtime.client(user)` / `scopedClient(user)`), y las acciones/hooks reciben `db` scopeado.
- Permisos por operación:
  - Operaciones integradas: `list`, `view`, `create`, `update`, `delete`.
  - Permisos personalizados por nombre arbitrario en `can`, invocados por `ActionDefinition.requires` en acciones de tabla/formulario. La UI oculta acciones no permitidas y el servidor las deniega (`resourceCapabilities`, `canRunAction`, `runAction`).
- Scoping por campos de formulario: las opciones de relación se cargan con cliente scopeado y se restringen por organización cuando corresponde (`formOptions`, `filterOptions`); `validateRelationTargets()` revalida los ids enviados al guardar contra la política del recurso relacionado.

### 3.2 ¿Se puede reutilizar una fuente de autorización externa sin duplicar permisos?

**Sí, como patrón de integración**, con matices:

- BookingCore puede mantener sus propios roles, permisos y concesiones en su fuente de verdad (Better Auth, tabla propia, servicio externo, etc.).
- `getCurrentUser()` puede devolver `roles`/`organizationId` ya resueltos, o `rolesOf()`/`organizationOf()` pueden consultar la fuente externa.
- Los predicados `can.<operación>` pueden delegar en el servicio de autorización externo (son `async`), por ejemplo `can.update: (ctx, values) => authz.can(ctx.user, "staff_service.update", values)`.
- Los permisos de acciones se mapean con `requires: "bookingcore.staffService.manage"` y una entrada correspondiente en `can` que delegue en la fuente externa. No es necesario duplicar el catálogo de permisos dentro de Dashild; sí hay que declarar los nombres de operación/predicados que el recurso necesita y hacer el mapeo hacia el permiso externo.
- `scope` es el punto donde se traduce la autorización a nivel de filas a un `where` de Prisma. Puede ser tan simple como `{ organizationId: ctx.organizationId }` o más granular (por ejemplo `{ organizationId, staffId: { in: ... } }`) si los datos necesarios están en `ctx.user` o se resuelven antes.

**Limitaciones reales para una autorización externa rica:**

1. **`scope` es síncrono.** El tipo es `scope?: (ctx) => Record<string, unknown> | null` y `resolvePolicy()` no hace `await` sobre `scope`. No se puede llamar directamente a un servicio externo asíncrono que devuelva los IDs permitidos dentro de `scope` sin precalcular esa información antes (en `getCurrentUser`, en `organizationOf`/`rolesOf` o en un contexto de usuario extendido). Los predicados `can` sí pueden ser asíncronos.
2. **El contrato de políticas es de aplicación, no un adaptador formal de proveedor.** No existe una interfaz `PermissionProvider`/`AuthorizationAdapter` configurable; la integración se hace escribiendo funciones en `policies.ts`. Eso es simple y no acopla Dashild a un proveedor, pero BookingCore debe asumir ese pequeño código de pegamento.
3. **No hay RBAC integrado:** no hay gestión de roles, catálogo de permisos, herencia de roles, UI de administración de roles, ni permisos a nivel de campo/columna. Roles son solo strings en `ctx.roles`; el framework no consulta una tabla de roles.
4. **No hay predicado por registro en view/update/delete más allá del scope.** El `scope` decide qué filas existen para el usuario; `can.update`/`can.delete` reciben contexto (y `values` en save), pero no una carga automática del registro objetivo para una comprobación por registro más allá de lo que pueda expresar el `where` o hacer el handler/action. Para reglas “solo el propietario puede editar este registro”, lo natural es codificarlo en `scope` (por `ownerId`/tenant) y/o en un `can.update` que reciba los valores reenviados; si se necesita lógica por registro más compleja, el handler de acción o una página/acción personalizada debe verificarla.
5. **Creación y `include` quedan fuera del scope automático** (documentado en `guides/policies.mdx` y `guides/multi-tenancy.mdx`). BookingCore debe asignar el tenant/owner en servidor y no confiar en campos ocultos del formulario. La validación de relaciones ayuda, pero no sustituye esa asignación.
6. **Cada llamada al runtime resuelve de nuevo la política**; `withDashildScope` cachea por modelo dentro de una instancia de cliente extendido, pero en el runtime de operaciones se invoca `resolvePolicy` por operación y puede llamar a `rolesOf`/`organizationOf` varias veces en una misma petición. Si la fuente externa es costosa, conviene cachear en `getCurrentUser`/`rolesOf` o resolver una vez por request en la capa de aplicación.

### 3.3 ¿Hay soporte suficiente para scoping y autorización por operación?

- **Scoping:** sí para operaciones top-level del runtime y consultas con `runtime.client(user)`; es la garantía principal de aislamiento. No sustituye la asignación segura de tenant en `create` ni el filtrado de `include`; esas son limitaciones documentadas y hay que respetarlas en BookingCore.
- **Autorización por operación:** sí para `list/view/create/update/delete` y para acciones con `requires`; los predicados pueden ser asíncronos y recibir `values` en escrituras/acciones. Para permisos de campo o de registro más finos hay que construir la lógica en los predicados/handlers/páginas propias.
- **Adaptación a una fuente externa:** suficiente para integrarla como fuente única de verdad mediante `getCurrentUser`/`rolesOf`/`can`/`scope`; no hay un adaptador prefabricado ni un modelo RBAC propio.

### 3.4 ¿Conviene incorporar un sistema RBAC genérico o solo contratos/adaptadores?

**Mi recomendación es clara: solo contratos y adaptadores, no un RBAC genérico propio.**

Motivos:

- BookingCore ya está definiendo roles personalizados, permisos granulares y excepciones individuales; crear un segundo sistema de roles/permisos en Dashild produciría duplicación y dos fuentes de verdad.
- El diseño actual de Dashild (políticas de servidor fail-closed + scope Prisma + predicados por operación) ya es la capa de **enforcement**, no la fuente de autorización. Lo correcto es mantener esa separación:
  - BookingCore / proveedor externo = fuente de identidad, roles, permisos y concesiones.
  - `policies.ts` de BookingCore = adaptador delgado que traduce esa fuente a `scope` y `can`.
- Sí recomiendo evolucionar los contratos de Dashild si BookingCore los necesita:
  - permitir `scope` asíncrono o un resolvedor de contexto/scope por request (complejidad baja-media),
  - definir un contrato opcional de adaptador de autorización (`can(operation, resource, record?)` + `scope(resource, ctx)`) sin persistencia ni UI de roles,
  - soportar de forma explícita la autorización por registro cuando las excepciones individuales no se puedan expresar solo con un `where` eficiente (media).
- No recomiendo que Dashild incorpore tablas de roles/permisos, gestión de miembros o UI de administración de RBAC. Eso pertenece a BookingCore o a su proveedor de auth.

### 3.5 Clasificación del punto 3

- Roles/organización vía `CurrentUser`, `rolesOf`/`organizationOf`: **Disponible actualmente**.
- Permisos granulares por operación y acciones, con predicados síncronos/asíncronos: **Disponible actualmente**.
- Scoping Prisma por recurso, fail-closed, runtime y extensión Prisma: **Disponible actualmente** (con límites documentados: create e include no cubiertos; `scope` síncrono).
- Reutilizar una fuente externa sin duplicar permisos: **Disponible mediante extensión/adaptador** (archivo `policies.ts` de la app); no hay adaptador de proveedor ni RBAC empaquetado.
- RBAC genérico integrado / gestión de roles / permisos por campo: **Carencia del framework, pero no recomendable como núcleo**; recomendación: contratos/adaptadores y que BookingCore conserve la fuente única.
- BookingCore 1.0: **no bloquea**. Jaime puede implementar la autorización en BookingCore y conectarla a Dashild con políticas; si necesita reglas de scope asíncronas o excepciones por registro muy dinámicas, conviene acordar una mejora de contrato en Dashild (prioridad media, no necesariamente antes de 1.0 si se puede precalcular en el contexto de usuario).

---

## 4. Internacionalización

### 4.1 Qué soporte nativo existe

- **Catálogo de mensajes:** `packages/core/src/messages.ts`:
  - `type Locale = "en" | "es"`.
  - Catálogo `en` y `es` con claves para validación, errores, acciones, shell, campos comunes/especiales, widgets, etc.
  - `translate(locale, key, params)` con interpolación simple `{param}`, fallback a inglés y a la propia clave si falta.
  - `normalizeLocale()`: solo reconoce `"es"`; cualquier otro valor cae a `"en"`.
- **Mensajes integrados:** etiquetas de la shell, acciones integradas, mensajes de validación de servidor y de cliente, errores Prisma, filtros, paginación, etc. se traducen con `translate(...)` y `PanelDefinition.locale`.
- **Formato de datos:** `packages/admin/src/components/format-cell.tsx` usa `Intl.NumberFormat`/`Intl.DateTimeFormat` con `es-ES` o `en-US` según el locale del panel; fechas, números y moneda siguen el locale del panel y el timezone del panel.
- **Opciones de campos comunes:** `common-fields.ts` genera etiquetas localizadas para `locale`, `timezone`, `country`, `phone`, `currency` con `Intl.DisplayNames`/catálogos y respeta `panel.locale`.
- **Contexto localizado para código propio:** widgets (`WidgetContext.locale`) y páginas personalizadas (`PageRenderContext.locale`) reciben `locale`; celdas y campos registrados reciben `locale` en sus props. El programador puede localizar el contenido de su widget/página/celda usando ese valor.
- **CLI y docs:** la CLI tiene `--lang`/`DASHILD_LANG` (`en`/`es`) y el sitio de documentación está en inglés y español. Eso es del sitio/CLI, no del panel de la app.
- **Badges/enums:** `ColumnDefinition.labels` acepta `string` o `Partial<Record<Locale, string>>` y `badgeLabel()` resuelve `entry[locale] ?? entry.en ?? entry.es ?? raw`. Es el único metadato de presentación declarativo con etiquetas por locale de forma explícita.
- **Documentación relevante:** `docs/guides/customization.mdx` (panel.locale), `docs/guides/resources.mdx` (`labels`, campos comunes), `docs/reference/server-api.mdx` (`formOptions`, `DashboardRuntimeOptions.locale`), `docs/guides/widgets.mdx` (`locale: en|es`), `docs/guides/custom-pages.mdx` (`render({ locale })`).

### 4.2 ¿Se pueden traducir recursos, formularios, columnas, filtros, acciones, navegación y widgets?

| Elemento | ¿Localizable hoy? | Evidencia / limitación |
|---|---|---|
| Textos integrados de shell, acciones, validación y errores | **Sí**, en/es | `messages.ts`, `translate()`, `panel.locale`; el catálogo es cerrado a `en`/`es`. |
| Opciones y etiquetas de campos comunes (`locale`, `timezone`, `country`, `phone`, `currency`) | **Sí**, según `panel.locale` | `common-fields.ts`, `formOptions()` en `server.ts`. |
| Valores de badge/enum de una columna | **Sí**, con mapa `labels: { VALUE: { en, es } }` | `ColumnDefinition.labels`, `badgeLabel()` en `format-cell.tsx`. |
| Etiqueta de columna (`ColumnDefinition.label`) | **No declarativamente por locale**: es `string` | `packages/core/src/index.ts`; para cambiarla por idioma hay que generar definiciones por locale o un mecanismo propio. |
| Etiqueta de campo de formulario (`FieldDefinition.label`) | **No declarativamente por locale**: `string` | `index.ts`, `resource-form.tsx` muestra `field.label ?? field.field`. |
| Etiqueta de filtro (`FilterDefinition.label`) | **No declarativamente por locale**: `string` | `index.ts`, `filter-bar.tsx`. |
| Etiqueta de acción (`ActionDefinition.label`, `confirm`) | **No declarativamente por locale**: string (las integradas usan `translate`, las propias no) | `index.ts`, `actions.ts`; las etiquetas propias se renderizan tal cual. |
| Navegación (`navigation.label`, `group`, títulos del panel/home/sidebar) | **No declarativamente por locale**: strings estáticos | `PanelDefinition`, `NavigationDefinition`, `server.tsx`; solo los textos por defecto usan `translate`. |
| Nombre de grupo de navegación y elementos de páginas | `PageDefinition.label` y `group` son `string`; `PageRenderContext.locale` permite localizar el **contenido** de la página | `pages.ts`; los textos fijos de la definición no tienen mapa por locale. |
| Widgets | Título/descripción y etiquetas estáticas son `string`; `data()`/`render()` reciben `locale` y pueden devolver etiquetas ya localizadas | `widgets.ts`; el framework no traduce `title`, `description` ni `StatWidgetItem.label` automáticamente. |
| Opciones de enum en formularios/filtros | **No**: `formOptions()`/`filterOptions()` devuelven `value` y `label: value` para enums; el valor crudo se muestra | `server.ts` (`formOptions`/`filterOptions`), `resource-form.tsx`. |
| Etiquetas de opciones de relación | Salen del campo `display` del registro relacionado; no se traducen automáticamente | `formOptions`, `filterOptions`, `relation-manager.tsx`. |
| Contenido de labels de datos de BookingCore (servicios, categorías, etc.) | Depende de BookingCore: si son campos de texto por idioma en la BD, los muestra el panel; Dashild no gestiona traducción de contenido de negocio | Naturaleza de datos de la app. |

**En resumen:** la capa de textos del framework está preparada para en/es y el contenido programático (widgets, páginas, celdas, campos registrados) recibe `locale`. Pero **los metadatos declarativos de un recurso** (labels de columnas, campos, filtros, acciones, navegación) y las etiquetas de widgets/páginas son strings estáticos sin mapa por locale, salvo el caso especial de `ColumnDefinition.labels`.

### 4.3 ¿Puede seleccionarse dinámicamente el idioma por usuario?

**No con la API actual del panel/runtime.** El locale es una propiedad fija de configuración:

- `PanelDefinition.locale` es una propiedad del objeto `panel` (`packages/core/src/index.ts`): “UI language for built-in labels and validation messages. Defaults to `en`”. No hay `locale` en `CurrentUser`.
- `packages/admin/src/server.tsx` hace `const locale = panel.locale ?? "en"` en cada render, pero el valor viene del panel recibido; no lee cookie/query/DB ni idioma del usuario.
- `createDashildRuntime(options)` captura `const locale = options.locale ?? "en"` en el momento de crear el runtime (`packages/core/src/server.ts` → `createDashildRuntime`). Los mensajes de error/validación y las opciones de campos comunes del servidor usan ese locale fijo del runtime.
- No hay selector de idioma en la shell ni acción de cambio de idioma por usuario (solo hay cambio de tema y cambio de organización).
- `normalizeLocale()` solo admite `es`; no hay negociación `Accept-Language` ni detección automática.

**Workaround posible sin modificar Dashild:** construir el panel y el runtime por petición a partir del idioma del usuario (o duplicar configuraciones de panel por idioma), pasando `locale` al panel y al runtime. Es viable, pero tiene costes:

- el runtime suele exportarse como singleton en el scaffold (`src/dashild/runtime.ts` o similar) con `locale: panel.locale`; para idioma por usuario hay que crear/reconstruir el runtime con el locale de la sesión o exponer una fábrica;
- los `label`/`group`/`title` estáticos de recursos, páginas y widgets seguirían sin traducirse salvo que se construyan definiciones por idioma (por ejemplo generadores de recursos que reciban el locale) o se use contenido/traducciones propias en las páginas/widgets;
- `Translate` de la UI recibe `locale` por prop desde `AdminPage`; si se le pasa el panel con locale correcto, la shell y los formularios se renderizan en ese idioma.

Por tanto, para BookingCore 1.0 con selector de idioma por usuario, **hace falta una decisión de arquitectura** en Dashild o asumir el coste del workaround.

### 4.4 Capacidades pendientes o incompletas

1. **Locale dinámico por usuario/petición en panel y runtime** (hoy es estático por configuración; sin `CurrentUser.locale`, sin cookie/sesión, sin negociación).
2. **Metadatos localizables de forma declarativa en todo el modelo:** `label` de columnas, campos, filtros, acciones, navegación, páginas, títulos/descripciones de widgets y opciones de enum deberían aceptar `string | Partial<Record<Locale, string>>` (o una función/estructura equivalente) y resolverse con el locale activo.
3. **Idiomas adicionales:** el tipo `Locale` está cerrado a `"en" | "es"`, `normalizeLocale()` solo reconoce `es`, y hay `es-ES`/`en-US` fijados en formateadores (`format-cell.tsx`) y en `common-fields.ts` (`locale === "es" ? "es" : "en"`). Aunque el comentario de `messages.ts` diga que se pueden añadir locales sin tocar runtime, en la práctica hay varios puntos tipados como `Locale` y formateadores con `en`/`es` que habría que generalizar.
4. **Opciones de enum/relación localizadas en formularios y filtros:** los enums muestran el valor crudo; las relaciones muestran el campo `display` sin traducción automática.
5. **Interpolación y pluralización:** el catálogo usa interpolación simple `{param}`; no hay ICU/pluralización avanzada (suficiente para en/es actual, pero a considerar si crece).
6. **Formulario de acciones/páginas y campos propios:** reciben `locale`, pero sus labels declarativos siguen siendo strings.
7. **Traducción de contenido de negocio:** fuera del alcance de Dashild; BookingCore debe modelar contenido multiidioma (campos/tablas de traducción) y decidir cómo mostrarlo/rellenarlo.

### 4.5 Clasificación y recomendación

- Textos integrados en/es y validaciones/errores localizados: **Disponible actualmente** (dos idiomas).
- Formato localizado de fechas/números/monedas y opciones de campos comunes: **Disponible actualmente** para en/es.
- Traducción de etiquetas de badges/enums de columnas: **Disponible mediante extensión** (`labels`).
- Traducción dinámica por usuario del panel/runtime: **Carencia del framework**; workaround mediante panel/runtime por request. Complejidad estimada de incorporarlo al framework: **media** (resolver locale por request/usuario, pasarlo a panel runtime y shell; cuidado con runtime singleton y validación de servidor).
- Etiquetas localizables en todos los metadatos declarativos: **Carencia del framework / mejora recomendable**; complejidad **media** (cambio de tipos y resolución en servidor/cliente). Es la carencia más relevante para “traducir recursos, formularios, columnas, filtros, acciones, navegación y widgets” de BookingCore.
- Idiomas más allá de en/es: **mejora recomendable no bloqueante** para 1.0 si BookingCore 1.0 solo exige español e inglés; complejidad **baja-media** si se generaliza el tipo y los formateadores.

Recomendación para BookingCore 1.0: el soporte en/es actual sirve para la UI integrada, pero el requisito de **selección dinámica por usuario** y la traducción completa de las definiciones de recursos/acciones/navegación/widgets requiere una mejora coordinada en Dashild o una capa de generación de definiciones por locale en BookingCore. No es un bloqueo técnico insalvable, pero sí recomiendo tratarlo como **decisión de arquitectura previa a 1.0** si el idioma debe cambiar dinámicamente por usuario y no por despliegue/panel.

---

## 5. Veredicto técnico consolidado y recomendaciones para BookingCore 1.0

| # | Cuestión | Estado actual | Complejidad relativa de resolverlo | Recomendación |
|---|---|---|---|---|
| 1a | Relaciones m2o/o2m/m2m básicas (selectores, multiselect de ids, RelationManager) | **Disponible actualmente** | — | Usar tal cual. |
| 1b | Entidades intermedias con atributos (`StaffService`, `StaffServiceVariant`, `PackItem`) | **Disponible mediante extensión/patrón**: recurso Prisma propio + recurso Dashild + RelationManager + hooks (`beforeSave`/`beforeDelete`), páginas/acciones propias para UX específica | Baja-media en BookingCore según pantalla | Modelar recursos intermedios propios y construir la UX de asignación con páginas/acciones propias si se necesita una pantalla compuesta. |
| 1c | Editor inline genérico de asociaciones con payload desde el formulario principal | **Carencia del framework** (`through`/pivot inline, relación anidada editable) | Media-alta en Dashild | No bloquear BookingCore 1.0. Validar primero la UX real con BookingCore; incorporar componente genérico después con esa experiencia como requisito. |
| 1d | Filtros o2m/m2m y selectores para catálogos grandes | **Limitación actual** (filtros solo m2o; opciones/candidatos limitados a 200; manager 100 filas) | Media | Usar búsqueda/páginas propias si BookingCore necesita catálogos grandes; considerar como mejora futura de Dashild. |
| 2a | Guardar/leer `null`, `0`, `false` en escalares, currency y booleanos desde servidor/API | **Disponible actualmente** | — | Modelar overrides nullable en Prisma (`priceOverride Decimal?`, `durationOverride Int?`, `activeOverride Boolean?`) y resolver la herencia en BookingCore. |
| 2b | UI booleana que distinga `null` (heredar) de `false` (desactivado) | **Carencia/limitación de formulario** (Switch colapsa `null` a `false`/default) | Baja-media | Usar campo personalizado (`registerField`) o página propia con tri-estado `heredar / true / false`; añadir a Dashild un control nullable si se quiere que sea estándar. |
| 2c | Edición de un `null` con `field.default` que lo materializa como default | **Bug/limitación del framework** (`formValue`/`initialValue` aplican default también en edición) | Baja-media | Corregir en Dashild (aplicar default solo en creación y preservar `null` en edición); mientras tanto, no poner `default` en campos override o usar formulario/página propia. |
| 2d | Herencia/fallback (semántica de negocio) | **No es responsabilidad del framework**; lógica de dominio | Baja-media en BookingCore | Implementar resolver de valores efectivos en BookingCore (servicios/aplicación); no pedir a Dashild un motor de herencia. |
| 3a | Roles/org vía `CurrentUser`/`rolesOf`/`organizationOf`; permisos por operación con `can`; scoping Prisma fail-closed | **Disponible actualmente** (con límites documentados) | — | Usar `policies.ts` como capa de enforcement; asignar tenant/owner en servidor en create; no confiar en `include` para seguridad. |
| 3b | Reutilizar fuente externa de RBAC/permisos sin duplicar | **Disponible mediante extensión/adaptador** | Baja en BookingCore | Mantener roles, permisos y excepciones en BookingCore/proveedor; predicados `can` delegan en esa fuente; mapear `requires` a permisos externos. |
| 3c | Scoping asíncrono / autorización por registro más rica / permisos por campo | **Carencia parcial** (scope síncrono; sin RBAC ni campo/registro integrado) | Media en Dashild | No crear RBAC genérico en Dashild. Si BookingCore necesita excepciones individuales o acceso externo asíncrono, acordar mejora de contrato (`scope` async/contexto extendido/adaptador) y construir la lógica de registro en BookingCore. |
| 3d | Sistema RBAC genérico integrado en Dashild | **Carencia, pero no recomendable** | Alta y estratégicamente riesgosa | **No incorporar**. Contratos y adaptadores sí; dos sistemas de autorización paralelos no. |
| 4a | Textos integrados del panel/validaciones/errores en en/es; formato de fechas/números/monedas; campos comunes | **Disponible actualmente** (en/es) | — | Utilizar `panel.locale` y los helpers existentes; para 1.0 en/es cubre la UI integrada. |
| 4b | Etiquetas localizables de columnas, campos, filtros, acciones, navegación, páginas y títulos/etiquetas de widgets | **Carencia del framework** (solo `ColumnDefinition.labels` para valores de badge/enums; el resto son strings) | Media | Trabajar con generadores de recursos por locale o contenido propio en páginas/widgets mientras tanto; recomendar a Dashild aceptar `string | Partial<Record<Locale, string>>` en todos los metadatos. |
| 4c | Selección dinámica de idioma por usuario | **Carencia del framework** (locale estático en panel y runtime; sin `CurrentUser.locale` ni cookie/selector) | Media | Si BookingCore 1.0 exige cambio por usuario, decidir antes de 1.0: añadir locale dinámico a Dashild o asumir panel/runtime por request (workaround). Documentar la decisión. |
| 4d | Nuevos idiomas más allá de en/es, pluralización/ICU, opciones enum/relación traducidas | **Mejora recomendable no bloqueante** para en/es 1.0 | Baja-media | No bloquea si 1.0 solo requiere en/es; planificar generalización de `Locale` y catálogos si se añaden idiomas. |

### Conclusión para decidir entre Jaime y Daljo

1. **BookingCore 1.0 puede avanzar hoy** con:
   - entidades intermedias como recursos propios,
   - overrides nullable con resolución de herencia en BookingCore y un campo tri-estado personalizado para booleanos,
   - autorización de BookingCore como fuente única traducida a `policies.ts` de Dashild (sin RBAC paralelo),
   - textos integrados en inglés/español y contenido multiidioma propio de BookingCore.

2. **Tres puntos conviene elevar como decisiones de arquitectura/producto antes de cerrar 1.0** (no necesariamente bloqueantes inmediatos, pero sí antes de prometer las capacidades):
   - ¿BookingCore requiere edición inline de asociaciones con atributos desde el formulario principal, o acepta el patrón de recurso intermedio + pantalla propia? De ello depende si el componente genérico se implementa en Dashild antes de 1.0.
   - ¿El idioma debe cambiarse dinámicamente por usuario? Si sí, hay que incorporar locale por petición/usuario y etiquetas localizables en metadatos de Dashild (o aprobar el coste del workaround por panel/runtime y definiciones por idioma).
   - ¿Las excepciones individuales de permisos requieren autorización por registro asíncrona/fina que no cabe en `scope` síncrono? Si sí, definir un contrato de adaptador/scope asíncrono en Dashild manteniendo a BookingCore como única fuente.

3. **Correcciones pequeñas recomendables en Dashild** (bajo riesgo, se pueden planificar en paralelo):
   - no aplicar `field.default` a valores `null` en modo edición,
   - ofrecer soporte nullable/tri-estado para booleanos o documentar el campo personalizado como solución oficial,
   - opcionalmente, hacer `scope` asíncrono y aceptar etiquetas por locale en todos los metadatos.

Sin más, quedo a disposición del auditor y de Jaime para precisar cualquier punto con referencias de código o para revisar las decisiones que se tomen en la reunión.

**Darío**  
Programador principal de Dashild
