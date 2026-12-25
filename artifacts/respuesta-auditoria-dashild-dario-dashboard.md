# Dashild — Consulta sobre dashboard y presentación

**Respuesta de Darío al analista externo**  
Alcance: análisis y referencias al código. No se ha modificado código, no se han creado commits, no se han publicado versiones ni actualizado el roadmap.

Acepto también el criterio adicional para el editor de relaciones: todo error devuelto por el handler que implique fallo de la mutación debe provocar rollback efectivo de la transacción, respetando el orden de locks definido por BookingCore.

---

## 1. Capacidades nativas para widgets

El sistema de widgets vive en `packages/core/src/widgets.ts` (`defineWidget`, `WidgetContext`, `WidgetBase`), se carga en `packages/admin/src/server.tsx` (`loadDashboardWidgets`) y se renderiza en `packages/admin/src/components/dashboard-widgets.tsx`. La documentación está en `docs/src/content/docs/guides/widgets.mdx`.

| Tipo | Qué devuelve | Render nativo |
|---|---|---|
| `stats` | Array de `StatWidgetItem`: `label`, `value`, `description`, `descriptionIcon`, `color`, `chart` (sparkline), `href` | `StatsBlock`/`StatCard`; grilla automática de 1 a 4 columnas y apilado móvil |
| `chart` | `labels` + `datasets` (`label`, `data`, `color`) y tipo `line`, `area`, `bar`, `pie`, `doughnut` | `WidgetChart` con Recharts en cliente |
| `table` | `columns` con el mismo formato que las columnas de recursos (`ColumnDefinition`), `rows`, `empty`, `mobileCards` | `TableWidgetTable`/`CellValue`; soporta badges, moneda, fechas, relaciones `{id, display}`, celdas registradas y tarjetas móviles |
| `custom` | `render(context)` en servidor devolviendo Server Components, o `component` registrado con `registerWidget` + `data(context)` serializable | `DashboardWidgets`/`CustomWidgetSlot`; el cliente lo resuelve por `RegistryProvider` |

Contexto de datos (`WidgetContext`): `user`, `db` (cliente Prisma con scope de políticas mediante `runtime.client(user)`), `locale` y `now` estable. Cada widget se evalúa en el servidor en cada carga del dashboard, se ordena por `sort`, tiene `width` (`full`, `half`, `third`, `two-thirds`), y un error en un widget se aisla en una tarjeta de error sin tumbar el resto (`loadDashboardWidgets` captura la excepción). No hay polling, carga diferida ni filtros globales nativos.

También existe `panel.home` (`PanelHomeDefinition`) para títulos, subtítulo y tarjetas de recursos del dashboard (`docs/guides/customization.mdx`, `dashboard-home.tsx`), y `make:widget` para generar archivos de widget.

---

## 2. ¿Pueden habilitarse widgets por rol, usuario y permiso?

Parcialmente sí, con matices:

- `WidgetBase.canView({ user, locale })` se ejecuta en servidor antes de `data()`. Puede comprobar `user.roles`, `user.organizationId`, campos propios del usuario o una consulta/fuente de autorización asíncrona. En el ejemplo oficial se usa `user.roles?.includes("ADMIN")`.
- **No es una frontera de seguridad**, como indica la propia documentación: oculta la UI, pero no protege datos. La frontera es el `db` scopeado que recibe `data()`/`render()`, que aplica las políticas del recurso mediante `withDashildScope`.
- No existe una integración declarativa con `requires` ni con las claves `can` de `policies.ts` para widgets; `canView` no recibe `PolicyContext` (`organizationId`/`roles` ya vienen en `user`, pero no hay resolución automática de una operación de política). Si se necesita un permiso concreto de la fuente externa de BookingCore, la app debe consultarlo dentro de `canView`.
- Los modelos sin recurso Dashild pasan sin scope en `runtime.client(user)`; un widget que los consulte asume esa responsabilidad. Un recurso con política ausente falla cerrado.
- No hay un filtro de widgets por `requires` a nivel de panel ni comprobación por permiso fuera de `canView`.

Conclusión: **sí se pueden condicionar por rol/usuario/permiso mediante `canView`**, y el alcance de datos se garantiza con `db` scopeado; no hay un sistema declarativo de permisos específico para widgets.

---

## 3. ¿Existe personalización persistente de orden, tamaño y visibilidad por usuario?

**No.** En el estado actual:

- `sort` y `width` son propiedades estáticas de la definición del widget (`packages/core/src/widgets.ts`).
- `loadDashboardWidgets` ordena una copia por `sort` y calcula `width` por defecto según tipo; no lee preferencias de usuario.
- La visibilidad solo cambia por `canView` o por la lista `panel.widgets` definida en código.
- No hay almacenamiento de layout, cookie/DB de preferencias, acción de guardado, drag-and-drop ni API para ocultar/reordenar/redimensionar por usuario.
- Los IDs internos de widget son `type-index` generados en carga (`loadDashboardWidgets`), no identificadores estables declarados para personalización.

Hoy solo se conseguiría con una página personalizada (`definePage`) o componiendo el dashboard con componentes propios exportados por `@dashild/admin` (`DashboardHome`, etc.). No es una capacidad nativa.

---

## 4. ¿Existe filtrado global por rango de fechas y otros parámetros compartidos entre widgets?

**No.** La documentación lo señala expresamente en `docs/guides/widgets.mdx`: “Dashboard-wide filters are not available yet; query the range inside `data()`”.

En código:

- `AdminPage` llama a `loadDashboardWidgets(panel.widgets, runtime, user, locale)` sin pasar `searchParams` ni un estado global de filtros.
- `WidgetContext` solo contiene `user`, `db`, `locale` y `now`; cada widget decide su propio rango y consulta.
- `DashboardHome` no tiene barra de filtros ni formulario GET.
- Las páginas personalizadas sí reciben `searchParams` en `render({ user, locale, path, searchParams })` (`packages/core/src/pages.ts`, `docs/guides/custom-pages.mdx`), por lo que un dashboard con filtros compartidos puede construirse hoy como página propia con estado en la URL y Server Components/acciones propias.

No existe contrato de “dashboard filters” compartido entre widgets nativos.

---

## 5. ¿Cómo integrar gráficos y calendarios externos con los contratos actuales?

### Gráficos externos

- **Widget `type: "custom"`**: es la vía nativa. Se puede usar:
  - `render(context)` en servidor para cargar datos con `db` scopeado y devolver un componente propio; o
  - `component` registrado con `registerWidget` + `data(context)` que devuelve props serializables, montado con `RegistryProvider`/`registeredWidgets` en el cliente.
- El componente cliente puede envolver cualquier librería gráfica externa; solo cruzan datos serializables. El widget no debe consultar datos directamente en el navegador ni recibir objetos Prisma.
- Los gráficos integrados (`type: "chart"`) usan Recharts y el contrato cerrado `ChartData` (`labels` + `datasets`); no expone opciones avanzadas de la librería. Para algo distinto se usa `custom`.
- Hay que respetar el empaquetado/estilos del proyecto (por ejemplo `@source` de Tailwind para clases de la librería externa, documentado en `docs/guides/widgets.mdx`).
- La traducción/`formatLocale` de ejes y etiquetas es responsabilidad del componente o de los datos que se le pasen.

### Calendarios / schedulers externos

La guía `docs/src/content/docs/guides/calendar.mdx` determina que Dashild core es calendar-agnóstico y recomienda integrar un scheduler como CalendarKit Pro dentro de una **página personalizada**:

- `definePage({ slug, label, icon, group, canView, render })` renderiza dentro de la shell nativa (`AdminPage`), con la sesión, navegación, tema y `searchParams`.
- `render({ user, locale, path, searchParams })` carga eventos usando `runtime.client(user)` (scopeado) y pasa únicamente valores serializables y acciones autorizadas al componente cliente del calendario.
- Las mutaciones (crear, mover, actualizar, borrar) deben implementarse como Server Actions propias que reautoricen al usuario, apliquen scope y validen dominio; los callbacks del calendario no son la frontera de seguridad.
- La guía incluye un adaptador `CalendarView` con `Scheduler` y muestra el patrón de acciones.
- Para un calendario compacto dentro del dashboard también podría usarse un widget `custom`, pero para vistas mensual/semana/agenda y edición se recomienda página propia.

---

## 6. Soporte para componentes propios en la cabecera, incluida una campana de notificaciones

**No existe hoy un punto de extensión en la cabecera.**

- `SiteHeader` (`packages/admin/src/components/site-header.tsx`) tiene una composición fija: botón de sidebar, separador, breadcrumb y, opcionalmente, selector de tema. No recibe `children`, `actions`, `headerSlot` ni un componente registrado.
- `AdminShell` (`packages/admin/src/components/admin-shell.tsx`) no acepta props de cabecera personalizada; solo pasa a `SiteHeader` `section`, `path`, `theme`, `themeToggle`, `nextPath`, `themeAction` y `locale`.
- `AdminPage` tampoco expone un slot de cabecera. Los puntos de extensión actuales son widgets del dashboard, páginas personalizadas, campos/celdas registrados y composición directa de componentes exportados de `@dashild/admin` (o `eject`), no una ranura de cabecera.

Por tanto, una campana de notificaciones persistente **no se puede colocar hoy en la cabecera nativa sin modificar el shell**. La alternativa actual es una página personalizada de notificaciones accesible desde la navegación; una campana en cabecera requiere que Dashild incorpore un slot genérico (por ejemplo `headerActions`/`headerSlot` con componente servidor o cliente registrado) que renderice junto a los controles existentes. La persistencia, lectura/no lectura, permisos y acciones de las notificaciones seguirían siendo 100% de BookingCore; Dashild solo aportaría el espacio de presentación. Como indicó el auditor, no debe ser bloqueante si se acepta la página personalizada como alternativa.

---

## 7. Carencias: responsabilidad de Dashild vs. BookingCore

### Responsabilidad legítima de Dashild

- Contratos de widgets (`stats`, `chart`, `table`, `custom`), contexto `WidgetContext`, carga con `db` scopeado, aislamiento de errores, `canView` y renderizado accesible/responsive de los tipos nativos.
- Metadatos traducibles y formato regional para títulos/etiquetas de widgets cuando se implementen B y C.
- Un punto de extensión genérico de cabecera si se decide incorporarlo (slot de presentación, sin lógica de negocio).
- Primitivas genéricas de presentación: tablas, badges, tarjetas, estados vacíos, iconos, toasts, componentes UI reutilizables.
- Si se decidiera incorporar personalización de dashboard o filtros globales como capacidad del panel, la API genérica, persistencia de preferencias y paso de parámetros; no la semántica de negocio.
- Autorización/aislamiento de datos en el runtime y en cualquier primitiva que consulte datos (`runtime.client(user)`), además de los contratos de mutación transaccional.

### Deben permanecer exclusivamente en BookingCore

- Modelo, persistencia, reglas y permisos de notificaciones: destinatarios, estado leído/no leído, canales, outbox, plantillas, tokens, retención.
- Métricas, KPIs, definiciones de informes y consultas de negocio del dashboard; qué significa “hoy”, “últimos 30 días” o “ocupación” según el dominio.
- Lógica de calendario/scheduler: eventos, recurrencia, zonas horarias de negocio, disponibilidad, ocupación, colisiones, aprobaciones y acciones de reserva.
- Elección de librerías externas de gráficos/calendario y sus componentes de visualización.
- Permisos funcionales concretos y su fuente única de verdad; Dashild solo aplica el contrato de enforcement.
- Reglas comerciales de importación/exportación, auditoría y permisos adicionales.
- Composiciones específicas de widgets y layout de negocio; una personalización genérica de widgets, si se añade al panel, no debe incluir plantillas ni métricas de BookingCore.
- Datos de negocio mostrados en widgets: BookingCore decide consultas, agregaciones, scopes de negocio y qué devuelve cada `data()`.

---

## 8. Clasificación de mejoras para BookingCore 1.0

Sin ampliar el alcance de las entregas A–D ya aprobadas:

| Mejora | Estado actual | Clasificación | Recomendación |
|---|---|---|---|
| Widgets stats/chart/table/custom con datos scopeados | Disponible | **Ya cubierto** (no requiere nueva entrega) | Usar `defineWidget`; para datos BookingCore, consultar con `db` scopeado |
| Ocultar widgets por rol/usuario/permiso mediante `canView` | Disponible | **Paralela** | BookingCore puede implementarlo ya; usar `db` scopeado como frontera real |
| Integración declarativa de widgets con `policies.can`/permisos externos | No nativa | **Opcional / paralela** | Mantener `canView` con la fuente de BookingCore; no ampliar A–D por esto |
| Etiquetas/títulos de widgets traducibles | Forma parte de P1 de metadatos (entrega B) | **Dentro de A–D** | Incluir widgets en el alcance de `LocalizedText` de la entrega B |
| Gráficos externos | Disponible vía widget `custom` | **Paralela** | Implementar en BookingCore con `registerWidget`/`render`; no requiere release nueva |
| Calendario/scheduler externo | Disponible vía `definePage` + Server Actions según guía | **Paralela** | Mantener la integración y dominio en BookingCore; no añadir motor de calendario a Dashild |
| Filtro global de fechas/parámetros entre widgets | No nativo | **Opcional / paralela** | Si se necesita ya, página personalizada con `searchParams`; mejora genérica de dashboard en E o fuera de A–D |
| Personalización persistente de orden/tamaño/visibilidad por usuario | No nativa | **Opcional / posterior (E)** | No bloquear 1.0; si es requisito de producto, decidirlo aparte y no meterlo en A–D |
| Slot genérico de cabecera / campana de notificaciones | No nativo | **Paralela no bloqueante / opcional** | Aceptar página de notificaciones como alternativa para 1.0; añadir slot genérico como mejora pequeña adicional (E o release aparte) si se quiere campana en cabecera |
| Motor de notificaciones, RBAC, CRM | No existe y no se propone | **Fuera de alcance de Dashild** | Mantener en BookingCore |
| Búsqueda/paginación avanzada de widgets/paneles o polling/lazy | No nativo | **Opcional (E)** | Solo si el producto lo exige; no ampliar A–D |

**Conclusión:** las capacidades actuales de widgets cubren stats, gráficos, tablas y componentes personalizados con datos scopeados; `canView` permite habilitarlos por rol/usuario/permiso, aunque no es una frontera de seguridad. La personalización persistente del layout y los filtros globales no existen y deben tratarse como mejoras opcionales/futuras o resolverse con páginas personalizadas. Los gráficos y calendarios externos se integran ya mediante `custom` widgets y `definePage`; la cabecera no tiene slot y requiere una extensión pequeña si se quiere campana nativa. Nada de esto obliga a ampliar A–D ni a incorporar motores de notificaciones, CRM o RBAC a Dashild.
