# Dashild — Informe final de confirmación de la auditoría externa

**Autor:** Darío, responsable del framework Dashild  
**Destino:** Auditor externo, Daljomar y Jaime  
**Naturaleza:** confirmación técnica final previa a la consolidación de ambos roadmaps.  
**Restricciones respetadas:** no se ha modificado código, no se ha actualizado el roadmap, no se han publicado versiones y no se han generado commits.

---

## Resumen de obligatoriedad

| Elemento | Obligatorio para BookingCore 1.0 | Situación |
|---|---|---|
| Entrega A — Integridad de formularios y seguridad | **Sí, P0** | Debe corregirse antes de integrar el resto y antes de 1.0 |
| Entrega B — Internacionalización declarativa y formatos regionales | **Sí, P1** | Requerida para 1.0 |
| Entrega C — Idioma dinámico y booleanos nullable de tres estados | **Sí, P1** | Requerida para 1.0 |
| Entrega D — Editor nativo de relaciones con atributos y delegación al dominio | **Sí, P1 obligatorio** | Requerida para 1.0; gate de integración y aceptación |
| Entrega E / mejoras posteriores | **No** | Opcionales, condicionadas a necesidades reales y experiencia de uso |

Dashild no añade un motor de RBAC, CRM, calendario, gráficos, notificaciones ni pagos. BookingCore conserva esos dominios.

---

## 1. Alcance definitivo de las entregas A, B, C y D

### Entrega A — Integridad de formularios y seguridad (P0)

**Integridad de formularios:**

- Separar valor inicial de creación frente a edición; `field.default` se aplica solo al crear.
- Preservar `null` frente a `0`, `false` y `""` en edición.
- Evitar que un campo no modificado cambie al guardar: envío por cambios explícitos/parches o mecanismo equivalente que omita lo no tocado y envíe `null` explícito al limpiar un campo nullable.
- Corregir la pérdida de precisión y zona horaria en campos `datetime` (recorte a minutos en `formValue`/`datetime-local`).
- No convertir un booleano nullable `null` en `false` al abrir/guardar sin tocarlo; el tri-estado completo y su UI llegan en C.
- Igualar el comportamiento de `ResourceForm` y `PageForm`.
- Mantener la semántica de actualización parcial del servidor: omitido = no cambia; `null` = limpia nullable; campo requerido + `null` = rechazo; `""` según contrato por tipo.

**Seguridad del runtime y de la autorización:**

- Evaluar permisos y `requires` con los valores normalizados/validados que se van a persistir, no solo con el payload crudo.
- Resolver `include` de relaciones conforme a la política del modelo relacionado, o impedir la carga automática de relaciones sensibles cuando no se pueda garantizar.
- Impedir que `create`/`createMany`/rama `create` de `upsert` a través del cliente scopeado escriban datos sin ownership verificable; exigir contrato explícito de propiedad o fallar cerrado.
- Validar ambos extremos de toda relación; si el modelo destino no tiene recurso/política, fallar cerrado o exigir política explícita.
- No devolver silenciosamente un cliente sin scope si Prisma no soporta `$extends` o si la app espera protección sobre modelos fuera de recursos; hacer explícita y segura la frontera.
- Mantener las pruebas de validación de relaciones en `save`, CSV y `relationAction` (incluidos ids `Int`/`BigInt`/`String` y cross-tenant).
- Corregir plantillas/ejemplos distribuidos con alta pública combinada con políticas allow-all o campos privilegiados escribibles.
- Mantener la neutralización de fórmulas en CSV como regresión de seguridad.

### Entrega B — Internacionalización declarativa y formatos regionales (P1)

- Introducir `LocalizedText = string | Partial<Record<Locale, string>>` (compatible con todas las definiciones actuales basadas en string) y un resolutor puro con fallback determinista: locale exacto → idioma base → inglés → primer valor → fallback.
- Aceptar etiquetas traducibles en: columnas, campos de formulario, opciones de campo, filtros, acciones (`label` y `confirm`), navegación y grupos, panel/home/sidebar, páginas, widgets y `StatWidgetItem`.
- Añadir etiquetas localizadas para opciones de enum en formularios, filtros, acciones y páginas; el valor persistido sigue siendo el valor Prisma.
- Separar idioma de interfaz de locale regional de formato:
  - `language`/`uiLocale` para catálogo y etiquetas;
  - `formatLocale`/`regionalLocale` para `Intl.NumberFormat`, `DateTimeFormat` y `DisplayNames`;
  - `timezone` y `currency` siguen siendo propiedades independientes.
- Mantener el comportamiento actual cuando solo se configure `panel.locale`: `es` → `es-ES`, `en` → `en-US`, sin romper apps existentes.
- No mutar definiciones compartidas; la resolución es una función pura de renderizado/servidor.

### Entrega C — Idioma dinámico y campos nullable (P1)

- Resolver el idioma por petición o usuario con precedencia explícita: preferencia del usuario → cookie/sesión → `Accept-Language` (si se habilita) → `panel.locale` → `"en"`.
- Añadir `CurrentUser.locale` opcional y/o prop de locale en `AdminPage`; `panel.locale` queda como fallback fijo compatible.
- Eliminar la captura global del locale en el runtime: ofrecer una vista/función por petición (por ejemplo `runtime.withLocale(locale)`) que comparta definiciones y servicios sin mutar el singleton.
- Resolver el locale en cada Server Action y en validaciones/errores devueltos al cliente.
- Permitir que múltiples peticiones concurrentes con idiomas distintos usen el mismo runtime/definiciones sin contaminación cruzada.
- Añadir control booleano nullable de tres estados (`null`, `true`, `false`) de forma opt-in, con etiquetas configurables, sin romper el comportamiento actual de los booleanos no opt-in.
- Mantener `formatLocale`/zona horaria/moneda en el contexto de presentación.

### Entrega D — Editor nativo de relaciones con entidades intermedias y atributos (P1 obligatorio)

- Soporte declarativo para entidades intermedias explícitas (`StaffService`, `StaffServiceVariant`, `PackItem` u otras), con campos adicionales y nullable propios.
- Operaciones nativas de la relación/entidad intermedia: crear, modificar, ordenar, asociar/desasociar y eliminar.
- Validación y autorización de ambos extremos y de la fila intermedia.
- Permisos específicos por operación de relación (`create`, `update`, `reorder`, `attach`, `detach`, `delete` o mapeo acordado), no solo un genérico `update`.
- Ejecución transaccional con delegación al dominio de BookingCore.
- Búsqueda y paginación cuando el editor/selector las necesite.
- Internacionalización y accesibilidad móvil del editor.
- Importación CSV de entidades intermedias canalizada por el mismo contrato de mutación, nunca por escritura directa a la tabla puente.
- Compatibilidad con los RelationManager existentes sin crear dos caminos de autorización/escritura distintos.

### Fuera de A–D (no obligatorio para 1.0)

Todo lo listado en el punto 8 (filtros globales nativos, preferencias nativas de widgets, slot de cabecera, autorización avanzada asíncrona/por registro, etc.) y cualquier motor de RBAC, CRM, notificaciones, calendario o gráficos propio.

---

## 2. Dependencias entre entregas y trabajo en paralelo

### Dependencias funcionales

- **A es independiente y primera.** Corrige integridad y seguridad P0. Debe entrar antes o como base de B/C/D.
- **B depende ligeramente de A** en cuanto a tipos/herramientas compartidas y compatibilidad, pero su diseño de metadatos y formatos puede avanzar en paralelo una vez estabilizados los tipos base de recursos y el resolutor de etiquetas.
- **C consume B**: usa las etiquetas/formatos declarativos y añade resolución dinámica de locale y el control tri-estado nullable. La implementación de C debe integrarse después de B o contra interfaces acordadas.
- **D consume A, B y C**: necesita primitivas de seguridad/transacción de A, etiquetas/enums de B, locale dinámico y campos nullable/tri-estado de C. El contrato de mutaciones y el diseño de datos/UI del editor pueden empezar antes, pero su integración y release requieren A/B/C estables.
- **E es posterior y condicionada**, sin bloquear 1.0.

### Paralelización recomendada

- Dentro de **A**, el arreglo de formularios (`admin`/UI) y el endurecimiento de seguridad (`core/server`, políticas, plantillas) pueden desarrollarse en paralelo interno con tests independientes, aunque la publicación de A exige ambos completos.
- **B y C** pueden desarrollarse en paralelo con interfaces congeladas: B trabaja tipos/resolutor/opciones/formato regional; C trabaja resolución por petición/runtime/tri-estado. La integración UI de C se valida contra B.
- **D** puede iniciar en paralelo:
  - diseño del contrato de mutación y tipos en core;
  - definición de modelos intermedios y handlers de dominio en BookingCore;
  - esqueleto UI/accesibilidad del editor;
  - pruebas de transacción/rollback/locks.
  No debe publicarse D sin las dependencias A/B/C integradas.
- **BookingCore** no espera a la publicación de todas: puede integrar cada entrega al aterrizar y mantener workarounds actuales para el resto.

---

## 3. Criterios de aceptación y pruebas de regresión por entrega

### A — Aceptación

- Pruebas unitarias/de integración de inicialización crear vs editar, `null`/`0`/`false`/`""`, defaults solo en creación, campos no tocados omitidos, limpieza explícita a `null`, campos requeridos rechazados, `datetime` con segundos/zona, `Decimal`/`BigInt`/minor units/`Bytes`/JSON/listas/relaciones.
- Pruebas de `ResourceForm` y `PageForm`; hooks `beforeSave` con actualizaciones parciales; compatibilidad de envío completo antiguo.
- Seguridad: cross-tenant en `save`, CSV y `relationAction`; ids coercidos; relación sin recurso/política; `include` con políticas de relación; `create`/`upsert` sin ownership; autorización con valores normalizados; cliente sin `$extends`; fail-closed sin política/entrada/`scope` nulo; plantillas y ejemplos; fórmula CSV.
- Suite completa existente (`mapping`, `write`, `relation-security`, `scope`, `policy`, `csv`, `common-fields`, `field-values`, etc.) en verde.
- `build`, `typecheck`, `test`, `smoke:scaffold`, `smoke:upgrade`, `smoke:opennext`, `release:verify`; documentación/changelog de conducta corregida.

### B — Aceptación

- Pruebas del resolutor de etiquetas: string, mapa, locale exacto, idioma base, inglés, fallback final, mapa vacío/valor inválido.
- Cobertura de etiquetas en todos los metadatos listados, incluidas opciones de enum/action forms y widgets/páginas; serialización servidor→cliente; definiciones con strings siguen compilando y renderizando igual.
- `formatLocale` distinto de `language` produce números/fechas/monedas acordes sin alterar textos; `currency` de columna y `timezone` no se ven alterados; comportamiento anterior con solo `panel.locale`.
- `dashild doctor` valida claves de locale/etiquetas y no da falsos positivos; docs en/es actualizadas.

### C — Aceptación

- Precedencia de resolución de locale y validación de locales desconocidos con fallback seguro.
- Pruebas de concurrencia: peticiones simultáneas con idiomas distintos sobre el mismo runtime/definiciones sin contaminación ni mutación de recursos.
- Server Actions, validaciones y errores de Prisma en el idioma de la petición; `runAction`/páginas/widgets reciben el locale efectivo.
- Runtime singleton con `locale` por defecto sigue funcionando; `panel.locale` fijo no cambia de comportamiento.
- Booleano nullable tri-estado: round-trip `null`/`true`/`false`, no conversión silenciosa de `null` a `false`, opción opt-in, validación servidor y UI; pruebas de regresión de booleanos existentes.
- E2E de dos usuarios/requests con idiomas distintos y formularios con campos nullable.

### D — Aceptación

- CRUD/reorder/attach/detach/eliminar sobre entidades intermedias con atributos y campos nullable.
- **Rollback efectivo:** handler que escribe parcialmente y devuelve `{ ok: false }`, o lanza error de dominio/validación, deja la base de datos exactamente igual; también errores de Prisma y fallos estructurales.
- **Locks y concurrencia:** el runtime no impone un orden incompatible; el handler adquiere locks en el orden de BookingCore dentro de la transacción; pruebas de dos transacciones concurrentes y conflicto/reintento sin interbloqueos ni estados parciales.
- Autorización de ambos extremos y fila intermedia con valores normalizados; permisos por operación; fail-closed ante políticas ausentes; cross-tenant en create/update/attach/reorder/delete e import CSV.
- El handler solo escribe con el cliente transaccional recibido; el contrato y la documentación lo exigen y las pruebas lo verifican.
- Delegación a un caso de uso de BookingCore que recalcula/valida precio, duración, margen, orden o solapamientos y rechaza con errores de campo/fila localizados.
- Búsqueda/paginación del editor/selector; i18n y accesibilidad móvil (teclado, etiquetas, foco, tamaño táctil); pruebas de regresión de RelationManager anterior.
- `smoke` y gates de publicación; documentación de declaración y handler.

---

## 4. Compatibilidad con instalaciones existentes y estrategia de actualización

- **A:** sin migraciones de esquema ni cambios obligatorios en la API del servidor ni en recursos. Es una corrección de comportamiento documentada en changelog/migración (especialmente defaults en edición, campos no tocados y booleanos `null`). Se puede ofrecer una opción temporal de envío completo para apps con hooks que asuman payload completo, sin cambiar el camino recomendado.
- **B:** aditiva. Todas las etiquetas existentes en string siguen siendo válidas y renderizan igual. El tipo de lectura puede requerir helper `resolveLocalized`; se documenta y se ofrecen tipos resueltos para componentes. `panel.locale` mantiene exactamente el formato actual si no se especifica `formatLocale`.
- **C:** aditiva y opt-in. El locale fijo y `createDashildRuntime({ locale })` siguen funcionando; el idioma por petición se activa pasando el locale/contexto. El booleano tri-estado es opt-in por campo para no cambiar los `Switch` existentes. No hay migración de base de datos.
- **D:** opt-in por relación/entidad intermedia. Las apps que no declaren el nuevo editor conservan RelationManager y comportamientos actuales. Requiere que la app defina modelos intermedios y sus handlers; los cambios de esquema Prisma/migraciones son responsabilidad de la aplicación, no de Dashild. El contrato de mutaciones convive con los hooks y políticas existentes.
- **Estrategia general:** mantener versiones alineadas del stack `@dashild/*`, publicar changelog y guía de migración por entrega, ejecutar `smoke:upgrade` desde la alpha pública anterior, validar con `dashild doctor` y ofrecer guías de reemplazo progresivo de workarounds. Cada paquete debe seguir exportando sus rutas actuales (`@dashild/core`, `/server`, `@dashild/admin`, `@dashild/prisma`, `@dashild/cli`, `create-dashild`) sin romper imports existentes.

---

## 5. Contrato transaccional del editor de relaciones

### Declaración y plan

- La relación declara padre, hijo y, si aplica, modelo intermedio (`pivot`), campos editables/nullable, orden y operaciones permitidas.
- El editor no envía SQL ni escrituras Prisma: envía un `RelationChangePlan` con operaciones `create`, `update`, `reorder`, `attach`, `detach`, `remove` y valores normalizados/serializables, más opcionalmente una versión/token de concurrencia.

### Pipeline obligatorio del runtime

1. Autenticación de la petición y resolución de políticas de padre, hijo y pivote.
2. Normalización/validación estructural del plan: campos declarados, tipos, nullable, ids, longitudes y forma del payload.
3. Comprobación de permisos específicos por operación usando valores normalizados; fallo cerrado si falta política o no se puede verificar un extremo.
4. Apertura de una transacción interactiva de Prisma. El runtime no adquiere locks de negocio propios ni impone un orden distinto al dominio.
5. Carga del estado actual dentro de la transacción con el cliente scopeado; revalidación de visibilidad/pertinencia.
6. Invocación del handler de dominio de BookingCore con:
   - `tx`: único cliente transaccional permitido, con scope;
   - `user`, `policyContext`, `locale`, `formatLocale`;
   - padre, relación, estado actual y plan;
   - servicios/contexto de dominio que la app necesite inyectar.
7. El handler ejecuta el caso de uso completo dentro de `tx`: bloqueos en el orden definido por BookingCore, comprobaciones de ocupación/capacidad, cálculo de atributos, escritura de pivote/hijo, auditoría transaccional y validaciones de dominio.
8. El handler devuelve `{ ok: true, ... }` o `{ ok: false, message?, fieldErrors?, rowErrors? }` o lanza error.

### Rollback efectivo

- Devolver `{ ok: false }` **no** provoca por sí solo rollback en Prisma. Por tanto, si el handler devuelve `ok: false` o lanza una excepción, el runtime lanza un error centinela dentro del callback de la transacción para abortar Prisma y revertir **todas** las escrituras del handler y del runtime. Fuera de la transacción captura el centinela y devuelve el resultado controlado/localizado.
- Si el handler captura una excepción y devuelve `ok: false`, las escrituras previas igualmente se revierten al abortar la transacción.
- El handler solo puede escribir a través de `tx`; usar otro cliente Prisma o SQL global invalida la garantía y es incumplimiento del contrato.
- Si todo es correcto, el runtime confirma la transacción y devuelve el snapshot actualizado serializable.

### Locks, concurrencia y autorización

- Las comprobaciones críticas de dominio (solapamientos, ocupación, límites, orden, unicidad compuesta) se hacen dentro de la misma transacción que la escritura.
- El handler adquiere los locks en el orden documentado por BookingCore; el runtime no introduce un orden incompatible. Conflictos/deadlocks se traducen en error controlado con rollback y, si la app lo configura, reintento seguro.
- La autorización base del runtime no puede ser relajada por el handler; el handler puede añadir restricciones.
- El handler de dominio es opcional para relaciones simples (hay handler por defecto con el mismo pipeline), y obligatorio/recomendado cuando BookingCore necesite invariantes propios.

---

## 6. Requisitos para que Jaime integre cada entrega sin esperar a las demás

- Cada entrega se publica como incremento independiente y compatible: A se puede adoptar por seguridad/formularios; B por etiquetas/formatos; C por idioma dinámico/tri-estado; D por relación concreta que se active, dejando las demás en el comportamiento anterior.
- Las APIs nuevas son opt-in y las antiguas siguen funcionando; no se obliga a migrar toda la app a la vez.
- Cada release incluye tipos públicos, documentación en inglés/español, ejemplo de integración, changelog y notas de migración, además de las pruebas de regresión de su entrega.
- **A:** Jaime puede aplicar las correcciones de formularios/seguridad y seguir usando sus recursos, hooks y RelationManager actuales.
- **B:** puede añadir etiquetas/enums localizados y `formatLocale` de forma incremental, dejando strings existentes intactos.
- **C:** puede resolver el locale por usuario/petición en la ruta/acciones y activar tri-estado solo en los campos booleanos que lo necesiten.
- **D:** Jaime puede preparar en paralelo los modelos intermedios y handlers de dominio contra el contrato publicado; al aterrizar la release activa el editor solo en las relaciones acordadas y conserva el patrón de recursos intermedios/RelationManager para el resto.
- Mientras espera cada entrega, BookingCore puede seguir con los workarounds aprobados: recursos intermedios explícitos, campos/páginas personalizados, resolución de locale/panel por petición, políticas adaptadoras y CSV con casos de uso propios.
- No se exige que BookingCore 1.0 adopte E ni mejoras opcionales.

---

## 7. Defectos P0 de seguridad e integridad a corregir inmediatamente tras autorizar el desarrollo

### En Dashild (entrega A, prioridad inmediata)

1. **`include` sin política del modelo relacionado:** filtrar relaciones incluidas conforme a la política del modelo relacionado o bloquear la carga automática cuando no se pueda garantizar; evitar fuga de `id`/`display` fuera de scope.
2. **Autorización con valores crudos:** evaluar `can.*`/`requires` sobre valores normalizados/validados que realmente se persisten; evitar bypass por mayúsculas, formatos comunes, relaciones, minor units o `null`/`""`.
3. **`create`/`createMany`/`upsert` en cliente scopeado:** impedir inserciones sin ownership verificable o fallar cerrado; no aceptar tenant/owner desde el navegador; el runtime y hooks deben asignarlo desde contexto confiable.
4. **Relaciones sin recurso/política destino:** dejar de omitir la comprobación; fail-closed o política explícita.
5. **Cliente sin `$extends` o modelos fuera de recursos:** no devolver silenciosamente un cliente sin scope; frontera explícita y segura.
6. **Plantillas y ejemplos distribuidos:** eliminar combinaciones de alta pública con políticas allow-all y campos privilegiados escribibles; corregir y probar antes de publicar.
7. **Integridad de formularios:** defaults en edición, `null` booleano convertido a `false`, truncado de `datetime`, conversión involuntaria de campos vacíos/no tocados y pérdida de precisión; son P0 de datos.
8. **Regresiones de seguridad existentes:** mantener validación de relaciones en `save`/import/`relationAction`, neutralización de fórmulas CSV y fail-closed de políticas.

### En BookingCore (dominio de Jaime, en paralelo)

Los P0 ya identificados en BookingCore deben corregirse sin esperar a las funcionalidades avanzadas: acceso a reservas mediante referencia pública, reutilización de fichas por teléfono no verificado, vinculación de cuentas con correo no verificado, confianza en cabeceras de proxy para limitar intentos y garantías transaccionales de notificaciones/outbox. Dashild no los absorbe como motor, pero sus primitivas de autorización transaccional y registro/auditoría deben facilitar su implementación correcta.

---

## 8. Mejoras opcionales posteriores (E, no obligatorias para BookingCore 1.0)

- **Filtros globales del dashboard:** parámetros compartidos/rango de fechas entre widgets. Puede resolverse hoy con páginas personalizadas y `searchParams`; su incorporación nativa queda para E.
- **Preferencias nativas de widgets:** orden, tamaño y visibilidad persistentes por usuario. Mientras tanto, BookingCore puede implementar personalización del dashboard mediante extensiones existentes; no se añade a A–D.
- **Extensión de cabecera:** slot genérico de presentación para campana de notificaciones u otros componentes. No bloqueante si existe página personalizada; se estudiará como mejora aditiva posterior.
- **Autorización avanzada:** `scope` asíncrono, contextos/resolvedores más flexibles y autorización específica por registro. Condicionada a necesidades reales; fuera del gate de 1.0.
- **Escalabilidad adicional de relaciones:** búsqueda/paginación avanzada más allá de lo necesario para el editor D, filtros o2m/m2m y optimizaciones de catálogos grandes.
- **Otros:** locales adicionales más allá de en/es, pluralización/ICU avanzada, polling/lazy loading de widgets, personalización nativa de layout y rendimiento de dashboard.

Estas mejoras no amplían las entregas obligatorias A–D. BookingCore 1.0 queda condicionado únicamente a A, B, C y D integradas y verificadas.
