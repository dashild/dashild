# Dashild — Roadmap consolidado de auditoría (BookingCore 1.0)

**Documento:** planificación interna de Dashild  
**Estado:** consolidado tras la auditoría externa de BookingCore 1.0  
**Versión base del código:** `0.1.0-alpha.22`  
**Alcance de esta autorización:** consolidación documental del roadmap y de las tareas. No se inicia implementación, no se modifica código, no se publican versiones, no se generan commits y no se fijan fechas.

**Fuentes consolidadas:**
- `internal/vision.md`, `internal/Architecture.md`, `internal/TODO.md`, `internal/Releasing.md`, `internal/security-report.md`, `internal/doc-report.md`.
- Informes y respuestas de Darío presentados durante la auditoría (rondas 1–6 y actas de cierre) en `artifacts/`.

---

## 0. Criterios rectores

1. **Dashild es una capa administrativa genérica.** No incorpora motores de RBAC, CRM, notificaciones, reservas, pagos, calendario, gráficos propios ni dominios de negocio de BookingCore. Aporta declaraciones, runtime, enforcement, presentación y puntos de extensión.
2. **Seguridad primero.** Ningún comportamiento inseguro se conserva alegando compatibilidad hacia atrás. Cualquier adaptación necesaria se documenta en la guía de actualización.
3. **Autorización sobre valores finales.** Las decisiones de autorización deben corresponder a los valores que finalmente se persisten, incluidas transformaciones posteriores de hooks o handlers.
4. **Integración progresiva.** Cada entrega es independiente y BookingCore puede adoptarla sin esperar a las demás. Una corrección crítica de seguridad puede publicarse sola.
5. **Alcance cerrado de 1.0.** Son obligatorias para BookingCore 1.0 las entregas **DSH-A, DSH-B, DSH-C y DSH-D**. Las mejoras posteriores (**DSH-E**) no amplían el alcance obligatorio ni deben retrasar la ruta crítica.
6. **Compatibilidad documentada.** Los cambios incompatibles necesarios por seguridad o corrección de datos se documentan con ejemplos de migración y, cuando sea posible, avisos de `dashild doctor`.
7. **Reglas del repositorio:** las tareas de `internal/TODO.md` ya verificadas se mantienen; este roadmap añade trabajo nuevo sin duplicar ni borrar historial verificado. `internal/` no se publica; los cambios públicos irán a `docs/` cuando se implementen.

---

## 1. Mapa de entregas

| Entrega | Nombre | Prioridad | Obligatoria para BookingCore 1.0 | Puede publicarse de forma independiente | Dependencias principales |
|---|---|---|---|---|---|
| **DSH-A** | Seguridad e integridad | **P0** | Sí | Sí, incluido parche crítico de seguridad separado | Ninguna; debe iniciarse primero |
| **DSH-B** | Internacionalización declarativa | P1 | Sí | Sí | Tipos/definiciones estables de DSH-A; puede desarrollarse en paralelo con interfaces congeladas |
| **DSH-C** | Idioma dinámico y controles nullable | P1 | Sí | Sí | DSH-B para etiquetas/contexto de formato; DSH-A para integridad/autorización |
| **DSH-D** | Editor de relaciones con atributos | P1 obligatorio | Sí | Sí, por relación activada (opt-in) | DSH-A (seguridad/transacción), DSH-B (etiquetas/enums), DSH-C (locale dinámico y nullable/tri-estado) |
| **DSH-E** | Mejoras posteriores | P2 / condicionadas | No | Sí | Experiencia real de uso; fuera del gate de 1.0 |

**Gate de BookingCore 1.0:** DSH-A + DSH-B + DSH-C + DSH-D integradas y verificadas conjuntamente con BookingCore, sin dejar behavior inseguro pendiente.

---

## 2. DSH-A — P0: Seguridad e integridad

**Objetivo:** eliminar defectos de integridad de datos y de autorización que permitan leer o escribir datos sin permiso o alterar datos no modificados.

**Estado de la entrega:** completada y publicada en `0.1.0-alpha.23` (2026-12-25).

### 2.1 Tareas

| ID | Tarea | Prioridad | Dependencias | Estado |
|---|---|---|---|---|
| **DSH-A-01** | Centralizar inicialización modo-aware (`create` vs `edit`) compartida por `ResourceForm` y `PageForm`; `field.default` solo en creación; `undefined` en edición no inventa valor | P0 | Ninguna | Hecho en `0.1.0-alpha.23` |
| **DSH-A-02** | Conservar `null`, `0`, `false` y `""` en edición; enviar solo cambios explícitos o mecanismo equivalente; omitir campos no tocados y enviar `null` explícito al limpiar nullable; compatibilidad de hooks con actualizaciones parciales | P0 | A-01 | Hecho en `0.1.0-alpha.23` |
| **DSH-A-03** | Corregir precisión y zona horaria de `date`/`datetime` (sin truncar a minutos; conversión coherente con timezone; omitir si no cambia) | P0 | A-01 | Hecho en `0.1.0-alpha.23` |
| **DSH-A-04** | Autorización sobre valores normalizados y **finales** que se escriben; revalidar si hooks/handlers transforman antes de persistir; ordenar pipeline transformar → validar → autorizar → validar relaciones → escribir | P0 | Ninguna | Hecho en `0.1.0-alpha.23` |
| **DSH-A-05** | Proteger `include`/relaciones: aplicar o bloquear políticas del modelo relacionado; fail-closed si una relación editable apunta a modelo sin recurso/política; mantener validación de ambos extremos en `save`, CSV y `relationAction` | P0 | Ninguna | Hecho en `0.1.0-alpha.23` |
| **DSH-A-06** | Ownership/scope seguro en `create`, `createMany` y rama `create` de `upsert`; impedir inserciones sin ownership verificable; cliente scopeado fail-closed si no hay `$extends` efectivo o sobre modelos fuera de política; no devolver cliente sin scope silenciosamente | P0 | Ninguna | Hecho en `0.1.0-alpha.23` |
| **DSH-A-07** | Corregir plantillas y ejemplos distribuidos con configuraciones inseguras (shop, blog, playground y generadores/scaffolds); mantener neutralización de fórmulas CSV y regresiones de relaciones; pruebas de seguridad del framework | P0 | A-04, A-05, A-06 | Hecho en `0.1.0-alpha.23` |
| **DSH-A-08** | Diagnóstico y documentación de seguridad: avisos en `dashild doctor` cuando aplique, guía de actualización EN/ES con cambios de comportamiento y adaptaciones obligatorias, changelog | P0 | A-01..A-07 | Hecho en `0.1.0-alpha.23` |

### 2.2 Criterios de aceptación

- Crear con `field.default` lo aplica; editar un `null` no muestra default ni lo convierte en `false`/`0`/`""`.
- Un campo no modificado no viaja en el payload (o no se altera), incluido `datetime` con segundos/zona, `Bytes`, JSON, listas, relaciones, `Decimal` y minor units.
- `null` explícito limpia nullable; campo requerido con `null` se rechaza; `0` y `false` se conservan.
- `ResourceForm` y `PageForm` se comportan igual en creación y edición.
- Toda escritura autorizada corresponde a los valores finales persistidos; una transformación posterior a la autorización que cambie el valor debe revalidarse o rechazarse antes de escribir.
- `include` no permite acceder a `id`/`display` de un registro fuera de la política aplicable; relaciones sin recurso/política destino fallan cerrado si son editables.
- `create`/`createMany`/`upsert` sobre recurso con scope no permiten escribir sin ownership verificable ni usar un tenant/owner proveniente del navegador.
- El cliente scopeado no cae silenciosamente a un cliente plano si no puede aplicar scope.
- Plantillas/ejemplos seguros por defecto; no hay alta pública con políticas allow-all ni campos privilegiados escribibles sin protección.
- Suites existentes de `mapping`, `write`, `relation-security`, `scope`, `policy`, `csv`, `common-fields`, `field-values` en verde.

### 2.3 Pruebas obligatorias

- Unitarias: inicialización crear/editar; round-trip de todos los tipos; envío parcial; defaults; hooks con parche; `datetime` con segundos/zona; limpieza nullable; campos requeridos.
- Seguridad: cross-tenant en `save`, CSV, `relationAction`, `include`, `create`/`upsert`; ids `Int`/`BigInt`/`String`; relaciones sin destino; autorización con transformación de hook/handler; cliente sin `$extends`; fail-closed por política ausente/entrada ausente/scope nulo; plantillas; fórmula CSV.
- Regresión UI/componentes para `ResourceForm` y `PageForm`; E2E de edición sin cambios.
- Gates de release: `build`, `typecheck`, `test`, `smoke:scaffold`, `smoke:upgrade`, `smoke:opennext`, `release:verify`.

### 2.4 Compatibilidad, riesgos e integración

- **Compatibilidad:** sin migraciones de esquema ni cambio obligatorio de la API del servidor. Los cambios de comportamiento por defectos de formulario y seguridad se documentan; los hooks deben aceptar actualizaciones parciales. Las opciones de transición solo pueden ser no inseguras.
- **Riesgos:** hooks que asumían payload completo; tests/plantillas que dependían de allow-all; predicados que comparan strings crudos; orden de pipeline; clientes sin `$extends`. Mitigación: adaptar plantillas, documentar, aportar ejemplos de migración, avisos `doctor`.
- **Integración Jaime:** puede dividir la adopción en (1) parche crítico de seguridad DSH-A-04..A-07 y (2) integridad de formularios DSH-A-01..A-03, o aplicar A completa. Revisar políticas de recursos relacionados, ownership en hooks/acciones, `include` en listados/detalles, plantillas propias y tests de seguridad de BookingCore.

---

## 3. DSH-B — P1: Internacionalización declarativa

**Objetivo:** que cualquier texto declarativo de los metadatos pueda localizarse sin duplicar definiciones, manteniendo compatibilidad con strings actuales, y separar idioma de formato regional.

**Estado de la entrega:** completada y publicada en `0.1.0-alpha.24` (2026-12-25).

### 3.1 Tareas

| ID | Tarea | Prioridad | Dependencias | Estado |
|---|---|---|---|---|
| **DSH-B-01** | Introducir `LocalizedText = string \| Partial<Record<Locale, string>>` y resolutor puro con fallback (locale exacto → idioma base → inglés → primer valor → fallback) | P1 | A (definiciones estables) | Hecho en `0.1.0-alpha.24` |
| **DSH-B-02** | Aceptar `LocalizedText` en columnas, campos, filtros, acciones (`label`/`confirm`), navegación/grupos, panel/home/sidebar, páginas y widgets (`title`, `description`, `empty`, `StatWidgetItem`, opciones de campo) | P1 | B-01 | Hecho en `0.1.0-alpha.24` |
| **DSH-B-03** | Etiquetas localizadas de opciones enum en formularios, filtros, acciones y páginas (`optionLabels`/`labels`); el valor persistido sigue siendo el valor Prisma; etiquetas de relación siguen viniendo del registro (`display`) | P1 | B-01 | Hecho en `0.1.0-alpha.24` |
| **DSH-B-04** | Separar idioma de interfaz (`language`/`uiLocale`) de formato regional (`formatLocale`), manteniendo `timezone` y `currency` independientes; compatibilidad con `panel.locale` actual (`es`→`es-ES`, `en`→`en-US`) | P1 | B-01 | Hecho en `0.1.0-alpha.24` |
| **DSH-B-05** | Validaciones `doctor`, pruebas de compatibilidad, documentación y ejemplos EN/ES (widgets, páginas, resources, customización, server API) | P1 | B-01..B-04 | Hecho en `0.1.0-alpha.24` |

### 3.2 Criterios de aceptación

- Definiciones existentes con `label: "Texto"` siguen compilando y renderizan igual.
- Mapas `{ en, es }` funcionan en todos los metadatos listados, con fallback determinista y sin mutar la definición compartida.
- Opciones de enum se muestran traducidas en formularios/filtros/acciones/páginas sin cambiar el valor guardado.
- Idioma y formato regional son independientes: inglés de UI con `es-ES` de moneda/fecha/número y viceversa; `currency` de columna y `timezone` no cambian por el locale.
- Con solo `panel.locale`, el formato actual no cambia.
- `doctor` no produce falsos positivos con etiquetas localizadas/opciones enum; documentación bilingüe actualizada.

### 3.3 Pruebas obligatorias y compatibilidad

- Tests del resolutor: string, mapa, locale exacto, idioma base, inglés, fallback final, mapa vacío, valor inválido.
- Tests de render/format de todos los metadatos; serialización servidor→cliente; ausencia de funciones; tipos compilados para definiciones antiguas y nuevas.
- Tests de formato `Intl` con `language`/`formatLocale` cruzados; servidor y cliente.
- Compatibilidad TypeScript: documentar helper `resolveLocalized` y tipos resueltos; no romper runtime de apps existentes.
- **Riesgo:** ampliación del payload de definiciones por mapas y cambio de lectura de label en código de app; mitigación con helpers y documentación.

---

## 4. DSH-C — P1: Idioma dinámico y controles nullable

**Objetivo:** permitir que cada usuario o petición use un idioma distinto sin reconstruir recursos ni compartir estado mutable, y representar booleanos nullable de tres estados.

**Estado de la entrega:** completada y publicada en `0.1.0-alpha.25` (2026-12-25).

### 4.1 Tareas

| ID | Tarea | Prioridad | Dependencias | Estado |
|---|---|---|---|---|
| **DSH-C-01** | Resolución de locale por petición/usuario con precedencia: preferencia usuario → cookie/sesión → `Accept-Language` (si aplica) → `panel.locale` → `en`; `CurrentUser.locale`/prop configuración; validación contra locales soportados | P1 | B-01, A | Hecho en `0.1.0-alpha.25` |
| **DSH-C-02** | Runtime sin estado global de idioma: vista/fachada por petición (`withLocale`/contexto) compartiendo dependencias sin mutar singleton; `createDashildRuntime({ locale })` y `panel.locale` como fallback | P1 | C-01 | Hecho en `0.1.0-alpha.25` |
| **DSH-C-03** | Server Actions, validaciones de servidor, mensajes Prisma, `runAction`, páginas/widgets y props cliente usan el locale de la petición; handlers reciben el locale efectivo | P1 | C-02 | Hecho en `0.1.0-alpha.25` |
| **DSH-C-04** | Booleano nullable tri-estado opt-in (`null`/`true`/`false`) con etiquetas configurables, sin romper booleanos existentes; validación servidor/cliente y round-trip | P1 | A-01/A-02 | Hecho en `0.1.0-alpha.25` |
| **DSH-C-05** | Pruebas de concurrencia E2E y documentación EN/ES (customización, server API, guía de actualización) | P1 | C-01..C-04 | Hecho en `0.1.0-alpha.25` |

### 4.2 Criterios de aceptación

- Dos peticiones concurrentes con idiomas distintos sobre el mismo runtime/definiciones producen respuestas correctas sin contaminación y sin mutar recursos.
- El runtime singleton con locale por defecto sigue funcionando; `panel.locale` fijo mantiene comportamiento.
- Errores de validación/Prisma y respuestas de acciones se devuelven en el idioma de la petición.
- Booleanos tri-estado: `null`, `true`, `false` se muestran, validan y guardan sin colapsar `null` a `false`; campos no opt-in conservan su control actual.
- Tests de concurrencia, E2E de dos usuarios/idiomas, round-trip UI/servidor y compatibilidad de apps existentes.

### 4.3 Riesgos e integración

- **Riesgos:** estado mutable accidental en runtime/handlers; server actions con locale incorrecto; doble campo de formato; compatibilidad de hooks/actions. Mitigación: paso explícito por petición, tests de concurrencia, prohibición de caches sin locale en datos presentacionales.
- **Integración Jaime:** resolver locale en la ruta/acciones de BookingCore y pasarlo; activar tri-estado en campos de override/herencia; verificar que coexistencia con `panel.locale` y páginas propias sea correcta.

---

## 5. DSH-D — P1 obligatorio: Editor de relaciones con atributos

**Objetivo:** soporte nativo para entidades intermedias explícitas con atributos, editable desde el panel, con autorización y validación transaccional y delegación de mutaciones al dominio de BookingCore.

**Estado de la entrega:** completada y publicada en `0.1.0-alpha.26` (2026-12-25).

### 5.1 Tareas

| ID | Tarea | Prioridad | Dependencias | Estado |
|---|---|---|---|---|
| **DSH-D-01** | Modelo declarativo de relación con entidad intermedia/pivote: campos adicionales/nullable, orden, operaciones, etiquetas; metadata/runtime compatible con generador de metadatos actual o extensión controlada | P1 obligatorio | A, B | Hecho en `0.1.0-alpha.26` |
| **DSH-D-02** | Pipeline transaccional: plan de cambios normalizado; preautorización de padre/hijo/pivote y permisos por operación; apertura de transacción interactiva; carga de estado actual en `tx` scopeado; **writer transaccional** que valida y autoriza valores finales; revalidación final antes de commit; error centinela para rollback ante `ok:false` o excepción; errores localizados | P1 obligatorio | A-04..A-06, D-01 | Hecho en `0.1.0-alpha.26` |
| **DSH-D-03** | Contrato de handler de dominio (crear/actualizar/reordenar/asociar/desasociar/eliminar) con `tx` compartido, contexto de usuario/política/locale, estado actual y plan; handler por defecto para relaciones simples; delegación de casos de uso BookingCore; prohibición de escritura fuera de `tx`/writer | P1 obligatorio | D-02 | Hecho en `0.1.0-alpha.26` |
| **DSH-D-04** | Orden de locks y concurrencia: el runtime no impone orden de negocio incompatible; handler adquiere locks en orden BookingCore dentro de `tx`; conflicto/deadlock controlado con rollback; pruebas de concurrencia y versión/conflicto si aplica | P1 obligatorio | D-02, D-03 | Hecho en `0.1.0-alpha.26` |
| **DSH-D-05** | UI nativa del editor: crear/modificar/ordenar/asociar/desasociar/eliminar, campos nullable/tri-estado, búsqueda y paginación cuando corresponda, i18n (B/C), accesibilidad y móvil; convivencia con RelationManager existente | P1 obligatorio | D-01, B, C | Hecho en `0.1.0-alpha.26` |
| **DSH-D-06** | Importación CSV de entidades intermedias por el mismo contrato de mutación (no escritura directa a tabla puente); compatibilidad con `save`/hoces/RelationManager actuales y no duplicación de caminos de autorización | P1 obligatorio | D-02, D-03 | Hecho en `0.1.0-alpha.26` |
| **DSH-D-07** | Pruebas de aceptación completas (rollback, locks, cross-tenant, permisos, dominio, CSV, UI/E2E, accesibilidad), documentación EN/ES, ejemplos y guía de integración | P1 obligatorio | D-01..D-06 | Hecho en `0.1.0-alpha.26` |

### 5.2 Criterios de aceptación clave

- Entidades intermedias explícitas (`StaffService`, `StaffServiceVariant`, `PackItem` como casos de BookingCore) con atributos nullable y orden, CRUD/asociación/desasociación completo.
- Permisos específicos por operación (`create`, `update`, `reorder`, `attach`, `detach`, `delete` o mapeo acordado), validados en servidor con valores normalizados/finales.
- **Rollback efectivo:** si el handler escribe total o parcialmente y devuelve `{ ok:false }` o lanza error, la transacción revierte todo y el estado de la base queda intacto.
- **Locks:** el handler gestiona los locks en el orden definido por BookingCore; pruebas concurrentes sin interbloqueos ni estados parciales.
- El handler solo escribe mediante `tx` y el writer transaccional gestionado por Dashild; no puede saltarse autorización, validación ni rollback.
- Delegación a casos de uso de BookingCore (cálculo de precio/duración/margen/orden, ocupación/disponibilidad, reglas de negocio, auditoría transaccional) dentro de la misma transacción.
- Búsqueda/paginación operativas cuando el volumen lo requiera; i18n y accesibilidad móvil (teclado, foco, etiquetas, tamaños táctiles).
- Importación CSV de pivotes pasa por el contrato; pruebas de cross-tenant en ambos extremos y pivote.

### 5.3 Riesgos e integración

- **Riesgos:** rollback incompleto si el handler usa Prisma global; orden de locks incompatible; handler que transforma después de autorizar; duplicidad de caminos con RelationManager; complejidad de UI/accesibilidad; tests de concurrencia no deterministas.
- **Mitigación:** API que solo expone `tx`/writer para escrituras gestionadas, revalidación final, error centinela, pruebas de rollback con escrituras parciales y locks simulados/reales, activación opt-in por relación y documentación de contrato.
- **Integración Jaime:** definir modelos intermedios y handlers de dominio contra el contrato antes de activar el editor; asignar permisos por operación; pruebas conjuntas de rollback, locks, concurrencia, doble reserva/ocupación y migración de workarounds de recursos intermedios.

---

## 6. Secuencia de entregas y paralelización

### 6.1 Secuencia conceptual (sin fechas)

1. **DSH-A — Seguridad e integridad (P0).**
   - Orden interno recomendado: A-04..A-06 seguridad crítica → A-07 plantillas/regresiones → A-01..A-03 formularios → A-08 docs/gates.
   - El parche de seguridad crítico puede publicarse antes de terminar las tareas de formularios si el alcance queda aislado y verificado.
2. **DSH-B — Internacionalización declarativa (P1).**
   - Puede diseñarse/desarrollarse en paralelo con la fase final de A una vez congelados los tipos de recursos y la API de etiquetas/formato.
3. **DSH-C — Idioma dinámico y nullable (P1).**
   - Puede desarrollarse en paralelo con B fijando interfaces comunes; su integración de UI/acciones se valida contra B. No debe publicarse antes de que A y B estén disponibles.
4. **DSH-D — Editor de relaciones (P1 obligatorio).**
   - Contrato/tipos y handlers de dominio pueden diseñarse mientras se completan A/B/C; la implementación e integración final requieren A, B y C estables. Es gate de BookingCore 1.0.
5. **DSH-E — Mejoras posteriores.**
   - Después de experiencia real con BookingCore 1.0 o cuando el producto lo justifique; nunca bloquea A–D.

### 6.2 Matriz de dependencias

| Necesita → | A | B | C | D | E |
|---|---|---|---|---|---|
| **A** | — | No | No | No | No |
| **B** | Tipos base (puede iniciar tras congelar A) | — | Interfaz de formato/etiquetas | — | No |
| **C** | Formularios/autorización | Etiquetas/formatLocale | — | — | No |
| **D** | Seguridad/autorización/transacción | Etiquetas/enums | Locale dinámico/nullable | — | No |
| **E** | No | No | No | No | — |

---

## 7. Compatibilidad, actualización y publicación

### 7.1 Estrategia por entrega

- **DSH-A:** corrección de bugs/seguridad; sin migración de esquema; documentar cambios de comportamiento (defaults solo creación, envío parcial, fails-closed, ownership, include) en guía de actualización EN/ES y changelog. Compatibilidad solo en aspectos no inseguros.
- **DSH-B:** aditiva; strings actuales válidos; mapas optional; `formatLocale` opcional con fallback actual; no mutación de definiciones.
- **DSH-C:** aditiva y opt-in; `panel.locale` fijo y runtime con locale por defecto siguen funcionando; tri-estado opt-in; sin migración de base de datos.
- **DSH-D:** opt-in por relación; RelationManager actual intacto para quien no active el editor; cambios de esquema/migraciones son responsabilidad de la aplicación; documentar activación progresiva y contrato de handler.

### 7.2 Publicación

- Stack en lockstep (`@dashild/core`, `@dashild/prisma`, `@dashild/admin`, `@dashild/cli`, `create-dashild`); seguir `internal/Releasing.md` y verificación de tarballs.
- Gates mínimos por release: `pnpm build`, `pnpm typecheck`, `pnpm test`, `smoke:scaffold`, `smoke:upgrade`, `smoke:opennext`, `release:verify`, docs EN/ES y changelog actualizados.
- Una corrección crítica de seguridad de DSH-A puede ir en release independiente sin esperar B/C/D, manteniendo versiones alineadas del stack.
- No se asigna número de versión ni fecha desde este documento; cada release se decidirá al completar sus gates.

### 7.3 Cambios de documentación y ejemplos previstos

- **Docs EN/ES:** `getting-started/upgrading.mdx`, `guides/resources.mdx`, `guides/policies.mdx`, `guides/multi-tenancy.mdx`, `guides/customization.mdx`, `guides/widgets.mdx`, `guides/custom-pages.mdx`, `reference/server-api.mdx`, `reference/cli.mdx`; nueva guía de editor de relaciones/entidades intermedias y guía/notas de seguridad.
- **Ejemplos/plantillas:** revisar `examples/vet-clinic`, `examples/blog`, `examples/shop`, `apps/playground`, templates de `packages/create-dashild` y scaffolds de `packages/cli`; corregir configuraciones allow-all/alta pública/privilegios y añadir ejemplos de etiquetas, tri-estado y pivote.
- **Skill de agente:** actualizar `packages/cli/skills/dashild` cuando cambien contratos de formularios/relaciones/i18n.
- **Interno:** mantener `internal/Architecture.md`, `internal/security-report.md`, `internal/doc-report.md` trazables con las decisiones de auditoría; `internal/TODO.md` conserva historial y referencia este roadmap.

---

## 8. Primer bloque de trabajo recomendado

**Bloque 0/1 — DSH-A P0: Seguridad crítica e integridad de formularios.**

Orden propuesto sin fechas:

1. **Cerrar especificación y pruebas rojas de DSH-A-04, A-05 y A-06:** autorización sobre valores finales (incluidas transformaciones), protección de `include`/destinos sin política, ownership en `create`/`createMany`/`upsert`, cliente scopeado fail-closed.
2. **Implementar y verificar el parche crítico de seguridad** con pruebas cross-tenant, de transformación por hooks/handlers, de `include`, de plantillas/ejemplos; preparar release independiente si procede.
3. **Implementar DSH-A-01, A-02 y A-03:** inicialización modo-aware compartida, envío por cambios, preservación de `null`/`0`/`false`/`""`, precisión de `datetime`, paridad `ResourceForm`/`PageForm`.
4. **Cerrar DSH-A-07/A-08:** plantillas y ejemplos seguros, suite de regresión completa, avisos `doctor` y guía de actualización/changelog EN/ES.
5. **Gate de salida de A:** todas las pruebas de seguridad e integridad en verde, documentación actualizada y análisis de integración con BookingCore; liberar A aunque B/C/D sigan en desarrollo.

**Preparación paralela mientras se implementa A:**
- Congelar API de `LocalizedText`/`formatLocale` para iniciar DSH-B.
- Diseñar con Jaime los modelos intermedios y el contrato de handler de dominio DSH-D contra las primitivas de transacción de A.
- Especificar campos de BookingCore que usarán tri-estado nullable y resolución dinámica de idioma (C).

---

## 9. DSH-E — Mejoras posteriores (no obligatorias para BookingCore 1.0)

Se mantienen fuera de las entregas A–D y no deben retrasar la ruta crítica. Implementadas como mejoras opcionales en `0.1.0-alpha.27` (filtros globales, preferencias persistentes de widgets, slot de cabecera, autorización asíncrona/por registro, filtros de relación lista, `registerLocaleMessages` y refresco de widgets):

- **DSH-E-01:** filtros globales del dashboard y parámetros compartidos entre widgets.
- **DSH-E-02:** preferencias nativas persistentes de widgets (orden, tamaño, visibilidad por usuario; IDs estables).
- **DSH-E-03:** slot genérico en la cabecera del panel para componentes propios/campana de notificaciones (solo presentación; sin motor de notificaciones).
- **DSH-E-04:** autorización avanzada: `scope` asíncrono, contratos/adaptadores más flexibles y autorización específica por registro cuando no baste `where`/predicados.
- **DSH-E-05:** escalabilidad adicional de gestores/selectores de relaciones más allá de lo necesario para D (p. ej. filtros o2m/m2m, catálogos grandes, optimizaciones).
- **DSH-E-06:** mejoras de presentación/otros idiomas: catálogos adicionales, pluralización/ICU, polling/lazy loading de widgets, personalización nativa de layout y rendimiento.

No se incorporarán motores de RBAC, CRM, notificaciones, reservas, pagos ni calendario.

---

## 10. Trazabilidad con el roadmap existente

- Las tareas verificadas en `internal/TODO.md` (bloques 0–8, fases 0–5, widgets, i18n base, políticas, scope, CSV, plantillas, CLI, docs) se mantienen como base completada.
- Las deudas abiertas existentes no se eliminan: dominio propio, deploy Vercel/Astro por AVX2, traducción de comentarios de tests, catálogos adicionales, etc., permanecen en `internal/TODO.md` y no se mezclan con el gate de BookingCore 1.0 salvo que una tarea lo requiera.
- Las tareas DSH-A..D se añaden como trabajo nuevo consolidado; cuando una tarea nueva solape una existente (por ejemplo documentación EN/ES o tests), se referencia la existente y se amplía su alcance sin duplicar el item.
- Requisitos ya planteados durante la auditoría (defaults solo creación, `null`/`0`/`false`, parcial updates, datetime, i18n declarativa, locale dinámico, tri-estado, editor de relaciones con atributos, delegación transaccional, rollback, locks, autorización final, documentación bilingüe) quedan cubiertos en DSH-A a DSH-D.

---

## 11. Fase de estabilización y distribución (aprobada el 28/12/2026)

Tras la auditoría de la tercera reunión, `0.1.0-alpha.28` queda rechazada como base de beta y se aprueba una fase de estabilidad sin funcionalidades nuevas:

| Versión | Objetivo | Gate de salida |
|---|---|---|
| `0.1.0-alpha.29` | Corrección urgente: tipos/scaffolder, seguridad (`create-dashild`/`tar` y triaje), reforma del pipeline de publicación y avisos a consumidores | Commit definitivo + CI completa en verde + tag + publicación de artefactos verificados + smoke de instalación limpia desde npm; sin promoción a `latest` |
| `0.1.0-beta.1` | Validación de estabilidad: integración real con bases de datos, E2E/axe, compatibilidad de tipos/exports y validación conjunta con BookingCore | Matriz acotada declarada (npm/pnpm × sqlite/postgresql/mysql × plantillas × Node 22/26), upgrades desde npm, auditoría con triaje y evidencia conjunta con BookingCore |
| `0.1.0-beta.N` | Solo si hace falta: defectos y regresiones, sin funcionalidades nuevas | Prueba de regresión + gates de beta |
| `0.1.0-rc.1` | Candidato definitivo con contratos congelados | Sin bloqueantes abiertos; validación completa con BookingCore; canal `rc` sin `latest` |
| `0.1.0-rc.2` | Candidato con diagnóstico de overrides Prisma en `doctor`, toolchain docs Astro 7/auditoría 0 y release tooling; sin funcionalidades nuevas | CI verde en commit etiquetado, artefactos verificados en staging, smoke npm exacto, promoción separada a `rc`, matriz de release y cierre BookingCore RC.1; sin `latest` |
| `0.1.0-rc.3` | Candidato con corrección de hidratación de formularios nativos (gate + `method="post"` + auth generada) y pruebas de hidratación; sin funcionalidades nuevas | CI verde en commit etiquetado con job `hydration`, artefactos verificados en staging, smoke npm exacto, promoción separada a `rc`, matriz de release con upgrade `rc.2 → rc.3`; sin `latest` |
| `0.1.0` | Primera versión estable (SemVer `0.x` explícito) | Todos los gates, aprobación expresa de Daljomar y promoción separada de `latest` |

Reglas aprobadas: publicación y promoción son acciones separadas; `latest` solo se reserva a estables (excepción temporal en `alpha.28` por R3-09, **cerrada** con la promoción de `0.1.0`); ninguna publicación usa el procedimiento anterior; BookingCore 1.0 exige Dashild `0.1.0` estable; no hay nuevas funcionalidades ni motores de negocio en esta fase.

**Estado a 28/12/2026:** `0.1.0-alpha.29` publicada en `alpha`; `0.1.0-beta.1` publicada en `beta`; `0.1.0-rc.1` publicada y promovida al canal `rc` en los cinco paquetes (tag `v0.1.0-rc.1` sobre `f97aa4a`; CI `ci.yml` run `52387109296` verde en 17 jobs; `publish.yml` run `52387742472` con staging `staging-0-1-0-rc-1`, artefactos verificados y smoke; `promote.yml` run `52389040435` con `verify` y `promote` correctos). Canales: `rc`=`0.1.0-rc.1`, `beta`=`0.1.0-beta.1`, `alpha`=`0.1.0-alpha.29`, `latest`=`0.1.0-alpha.28` (R3-09, sin tocar). La integración de BookingCore con `0.1.0-beta.1` quedó cerrada en el commit `8eaabd2` (`origin/develop`), con BC-02…BC-06 cerrados con evidencia (`internal/reunion3/rc1-cierre-bookingcore.md`); no requiere otra integración de beta.1. **`0.1.0` estable no está autorizada ni publicada.** Pendientes antes de estable: aprobación expresa de Daljomar (aceptación residual de los 21 avisos `docs` y estable/`latest`), retirada manual de `staging-0-1-0-beta-1` y `staging-0-1-0-rc-1` con 2FA/OTP, verificación/plan de Astro 7/AVX2, protección de `main`/revisores, decisión sobre overrides Prisma en apps existentes, y la matriz completa de 48 combinaciones no ejecutada (límite/gate de estable).

**Estado a 29/12/2026:** `0.1.0-rc.2` publicada y promovida al canal `rc` en los cinco paquetes (tag `v0.1.0-rc.2` sobre `de0bd81`; CI `ci.yml` run `52486508997` verde 17/17 con docs Astro 7/Pagefind, `publish.yml` run `52489097130` con staging `staging-0-1-0-rc-2`, tarballs 5/5 y smoke exacto, `promote.yml` run `52490622410` con `verify` y `promote` correctos). Canales: `rc`=`0.1.0-rc.2`, `beta`=`0.1.0-beta.1`, `alpha`=`0.1.0-alpha.29`, `latest`=`0.1.0-alpha.28` (R3-09, sin tocar); `0.1.0` estable no autorizada ni publicada. `pnpm audit --prod` y `pnpm audit` en RC.2: **0 avisos** (21 avisos `docs` cerrados con Astro 7.5.4/Starlight 0.43.4, PR #29 `5a13989`, overrides `css-select`/`css-what`/`domutils` + `effect`/`mysql2` `2ca82f8`, build/Pagefind verificados en CI y Vercel con AVX2). `dashild doctor` incorpora diagnóstico de overrides Prisma (`7b225cd`, docs `d3fa00c`; warning-only, `diagnostics` aditivo). Integración BookingCore RC.1 cerrada en commit `143effd` (`origin/develop`; docs/quality/upstream-feedback registra `0.1.0-rc.1` integrada, doctor 0/0, audit limpio, unit 256/256, integration 143/143, E2E final 51 passed/2 skipped demo/0 failed, builds OK, sin parches locales). Protección de `main`/tags y entornos `npm-release`/`npm-latest` configurada (`internal/reunion3/rc2-proteccion-github.md`). `release-matrix.yml` run `52491128648` success 54/54 y run `52493299873` success 56/56 (48 combinaciones + 4 upgrades + verify + declare, ampliado con upgrade exacto `rc.1 → rc.2` en npm y pnpm). Integración BookingCore RC.2 cerrada y aceptada por Álex en `origin/develop` `a783e25` (doctor 0/0 `diagnostics: []`, unit 256/256, integración 143/143, E2E 51/2 skips demo/0, builds OK, audit high limpio, sin parches locales ni cambios en `src/`/`prisma/`). Revisión de hidratación de formularios nativos: limitación real preexistente de UX bajo hidratación retrasada, no regresión de RC.2 ni problema de seguridad/integridad (`internal/reunion3/rc2-hidratacion-formularios.md`). Informe final consolidado para `0.1.0`: `internal/reunion3/informe-final-aceptacion-0.1.0.md`. **Sin impedimento técnico/seguridad/distribución/integración para publicar `0.1.0`**; pendientes: autorización expresa de Daljomar para `0.1.0`/`latest` (y aceptación de la limitación de hidratación como deuda conocida); retirada manual con 2FA/OTP de `staging-0-1-0-rc-2`, `staging-0-1-0-rc-1` y `staging-0-1-0-beta-1`.

**Estado a 29/12/2026 — RC.3:** `0.1.0-rc.3` publicada y promovida al canal `rc` en los cinco paquetes desde el tag `v0.1.0-rc.3` sobre el commit `17680c2` (`17680c271c55a773109bb7b567c5236f4bd4f31b`). Corrección exclusiva de hidratación: gate `<fieldset disabled>` + `aria-busy`/`aria-describedby`/`aria-label`, estado `role=status` con `form.loading`/`form.ready` (EN/ES) y `Spinner`, `useSyncExternalStore`, `method="post"`, guardas `if (!hydrated) return`, opacidad 0.8 solo sin hidratar; cubre `ResourceForm`, `PageForm`, `ActionForm` y `RelationEditor` creación/edición; formularios GET intencionales intactos y `WidgetPreferencesForm` sin gate; plantillas auth generadas (`login`, `signup`, `forgot-password`, `reset-password`) con gate+POST y ejemplos `blog`/`shop`/`vet-clinic` y `apps/playground` actualizados; claves aditivas `form.label`, `form.loading`, `form.ready`; estilos disabled en selects/checkboxes/switch. Verificación: 334/334 tests unitarios (141 core + 83 cli + 42 create-dashild + 61 admin + 7 prisma), release tooling 3/3, `api:surface` sin diferencias, `DOCS_PAGEFIND=false pnpm release:preflight` OK, audit prod/full 0 avisos; CI `ci.yml` run `52544832178` success 18/18 con nuevo job `hydration` (Playwright Chromium, CPU 4x + chunks retrasados, `scripts/e2e-hydration.mjs` 7/7 pasos; gate desbloquea 166 ms en red normal; auth sin query leak, `ResourceForm` edit/create persistencia y foco, `PageForm` fixture select, `ActionForm` dialog, clear body/empty/false); `publish.yml` run `52545602120` success (`preflight`/`build`/`publish`/`smoke`, tarballs 5/5 en `staging-0-1-0-rc-3`, `verify-release --version 0.1.0-rc.3 --tag rc` 5/5, `npx create-dashild@rc --version` = `0.1.0-rc.3`, provenance SLSA v1 en 5 paquetes con `gitCommit` `17680c2`); `promote.yml` run `52547250720` success (`verify`/`promote`). Canales: `rc`=`0.1.0-rc.3`, `beta`=`0.1.0-beta.1`, `alpha`=`0.1.0-alpha.29`, `latest`=`0.1.0-alpha.28` (R3-09, sin tocar); `0.1.0` estable no autorizada ni publicada. Staging tags pendientes de retirada manual con 2FA/OTP: `staging-0-1-0-rc-3`, `staging-0-1-0-rc-2`, `staging-0-1-0-rc-1` y `staging-0-1-0-beta-1`. `release-matrix.yml` run `52547931971` sobre `main` (`17680c2`) con `version=0.1.0-rc.3` y `tag=rc`: **success 58/58** (48 scaffolds + 8 upgrades desde `alpha.29`/`beta.1`/`rc.1`/`rc.2` npm/pnpm, incluido `rc.2 → rc.3`, + `verify` + `declare`). Limitaciones residuales documentadas: el gate deshabilita controles mientras hidrata (autofill/gestor de contraseñas puede retrasarse en el login generado), sin JS/fallo de hidratación el formulario JS-dependiente queda deshabilitado mostrando «Preparando el formulario…» (los GET nativos siguen funcionando), CLS menor al cambiar el estado, y las apps generadas antes de RC.3 conservan sus auth forms antiguas hasta regenerarlas/actualizarlas manualmente.

**Estado a 29/12/2026 — `0.1.0` estable publicada:** `0.1.0` quedó **publicada y promovida a `latest`** en los cinco paquetes (`@dashild/core`, `@dashild/prisma`, `@dashild/admin`, `@dashild/cli`, `create-dashild`) desde el tag `v0.1.0` sobre el commit `812e249` (`812e249b9488026acd0afc9e66bd8b8530d7fd00`). CI `ci.yml` run `52587841449` **success 18/18** (check, hydration, integration-db, opennext, upgrade desde `alpha.29`/`beta.1`, 12 scaffold; tests 334/334, release tooling 3/3, `api:surface` OK, audit prod/full 0 avisos, docs/Pagefind). `publish.yml` run `52588555067` (`tag=v0.1.0`, `channel=stable`, `provenance=true`): success `preflight`, `build` sin OIDC, `publish` OIDC y `smoke`; tarballs 5/5 en `staging-0-1-0`; `verify-release --version 0.1.0 --tag staging-0-1-0` 5/5; `npx create-dashild@0.1.0 --version`=`0.1.0`; provenance SLSA v1 en 5 paquetes con `gitCommit 812e249...` y workflow `.github/workflows/publish.yml`. `release-matrix.yml` run `52589561164` **antes de la promoción** (`version=0.1.0`, `tag=staging-0-1-0`): **success 60/60** = 48 scaffolds desde npm exacto + 10 upgrades (`alpha.29`, `beta.1`, `rc.1`, `rc.2`, `rc.3` × npm/pnpm, incluido `0.1.0-rc.3 → 0.1.0`) + `verify` + `declare`. `promote.yml` run `52590728838` (`version=0.1.0`, `tag=latest`, confirmación literal, entorno `npm-latest` aprobado por revisor `daljo25` tras verificar gates): success `verify` y `promote`. Canales: **`latest`=`0.1.0`**, `rc`=`0.1.0-rc.3`, `beta`=`0.1.0-beta.1`, `alpha`=`0.1.0-alpha.29`; `verify-release --version 0.1.0 --tag latest` 5/5; `npx create-dashild@latest --version`=`0.1.0`. Instalación limpia desde `latest`: `npx --yes create-dashild@latest app-stable --template demo --database sqlite --pm npm --no-git --yes` OK, `dashild.json` `stackVersion: 0.1.0`, dependencias `@dashild/*: 0.1.0` y overrides, `npm run dashild -- doctor` 0 errores/0 avisos en 3 recursos demo, `npm run build` OK. **R3-09 cerrado:** `latest` ya no apunta a `0.1.0-alpha.28` (histórico en `CHANGELOG.md`); avisos temporales retirados de README/docs. Sin cambios funcionales respecto a RC.3; sin migraciones ni cambios incompatibles; limitaciones residuales documentadas (autofill/no-JS/CLS, apps anteriores a RC.3 conservan auth antigua, cobertura E2E parcial). Aceptación final: BookingCore integró RC.3 en `origin/develop` `1985ed7` (`5131536`, `42d60a4` gate auth propia, `d0fbbeb` upgrade rc.3, `6659aca` BC-OPT-01 integrado) con validaciones locales y CI `52582405949` en verde (unit 256/256, integración 143/143, E2E 53 passed/2 skipped, cross-browser 2/2, reference-node, builds); `dashild doctor` 0/0; sin incompatibilidades, parches locales ni defectos atribuibles a Dashild; Daljomar y Álex aceptaron y autorizaron `0.1.0`. Política confirmada por Daljomar: Dashild permanece en la serie `0.x` hasta madurez suficiente para `1.0`; `0.1.0` es la primera estable y no cierre definitivo de arquitectura; BookingCore es la app de referencia. `0.1.x`: correcciones, seguridad y mantenimiento compatible; nuevas funcionalidades relevantes en minors posteriores; cambios incompatibles documentados con guía de actualización; no iniciar nuevo roadmap funcional sin autorización; incidencias BC evaluadas por impacto/prioridad. Pendiente: retirada manual con 2FA/OTP de `staging-0-1-0`, `staging-0-1-0-rc-3`, `staging-0-1-0-rc-2`, `staging-0-1-0-rc-1` y `staging-0-1-0-beta-1` (403 con token CI; no afectan a canales). Deudas/limitaciones residuales no reabiertas: A8, A11, resto A13, R1–R8 sin medición, autofill/no-JS/CLS, cobertura E2E parcial y residuales de seguridad previos ya triados.

---

## 12. Deuda planificada post-beta.1 — accesibilidad y rendimiento (A6–A12, R1–R8)

**Origen:** `internal/reunion3/accesibilidad-rendimiento-beta1.md` (revisión de Oleada 2 en la rama `release/0.1.0-beta.1`, 28/12/2026) y revisión RC.1 `internal/reunion3/rc1-accesibilidad-revision.md` (28/12/2026). A1–A5 se corrigieron y publicaron en `0.1.0-beta.1` (commits `9822a64` y `a182b98`). En RC.1 (integrada en `main` en `02b8dc1`, `b1e3e6a` y `95608a9` y publicada en `0.1.0-rc.1` sobre `f97aa4a`) se corrigen **A6, A7, A9, A10, A12** y los puntos A13 de toast/breadcrumb; **A8, A11 y el resto de A13** pasan a deuda post-0.1.0. La tabla siguiente conserva el detalle de la deuda planificada; las filas corregidas se marcan en la nota de estado.

**Regla de alcance y medición:** ninguno de los ítems A6–A12 ni R1–R8 bloqueó `0.1.0-beta.1`. Las correcciones de accesibilidad A6/A7/A9/A10/A12/A13 puntuales de RC.1 son defectos WCAG AA/A con prueba de regresión, no funcionalidades nuevas. **R1–R8 no se implementan sin medición/perfilado previo** que demuestre un coste relevante con comparación antes/después en la app generada o contra PostgreSQL real; las optimizaciones motivadas únicamente por inspección estática no se aceptan. Lo que quede abierto (A8, A11, resto de A13) permanece como deuda post-0.1.0. Verificación E2E RC.1 en app generada: demo EN (22/0) y ES×oscuro (25/0) y fixture shop (6/0) con A6/A7/A9/A10/A13 verdes (`rc1-e2e-a11y.md`); axe/lector/WebKit/zoom y A12 en gráfico real quedan como límites documentados.

**Estado tras RC.1 (28/12/2026):** A6, A7, A9, A10 y A12 están corregidos y publicados en `0.1.0-rc.1` (A13 parcial: toast y breadcrumb); A8, A11 y el resto de A13 siguen abiertos como deuda post-0.1.0; R1–R8 siguen sin medición y fuera de alcance. No se declara conformidad WCAG completa. La RC.2 publicada (29/12/2026) mantiene estas correcciones sin cambios de accesibilidad. A esta deuda se añade la limitación de hidratación de formularios nativos bajo red lenta (`internal/reunion3/rc2-hidratacion-formularios.md`), preexistente y no bloqueante de seguridad, a corregir post-`0.1.0`. **Actualización RC.3 (29/12/2026):** la hidratación de formularios nativos se corrige en `0.1.0-rc.3` (gate + `useSyncExternalStore` + `method="post"` + auth generada; `internal/reunion3/rc3-postpublicacion.md`); quedan como limitaciones residuales documentadas el retraso posible de autofill/gestor de contraseñas durante el gate, el formulario JS-dependiente deshabilitado sin JS/fallo de hidratación mostrando «Preparando el formulario…», un CLS menor y regenerar/actualizar auth forms en apps anteriores a RC.3. Los formularios GET nativos siguen funcionando sin JS y `WidgetPreferencesForm` mantiene su comportamiento sin gate. **Actualización `0.1.0` (29/12/2026):** la estable `0.1.0` (tag `v0.1.0`, commit `812e249`, publicada y promovida a `latest`) conserva las mismas limitaciones residuales y la misma deuda abierta (A8, A11, resto A13, R1–R8 sin medición); no se reabren residuales de seguridad previos y queda todo como deuda de mantenimiento `0.1.x`.

### 12.1 Hallazgos de accesibilidad (A6–A12)

| ID | Prioridad / severidad | Hallazgo y descripción breve | Criterio de validación / prueba | Condición para abordarlo |
|---|---|---|---|---|
| **A6** | P2 — impacto medio (semántica AA) | `DataTable` sin `<caption>`/`aria-labelledby` ni `scope` en `<th>`; cabecera ordenable sin `aria-sort` ni texto de estado. `RelationManager` sin caption/scope y su `<section>` no se asocia al `h2`. | Ampliar tests SSR de `accessibility.test.tsx` para caption, `scope` col/row y `aria-sort` (asc/desc/none) en `DataTable` y `RelationManager`; verificar con axe/E2E. | No bloquea beta.1. Corregir tras beta.1 con regresión; adelanto solo si la validación axe/E2E lo justifica. |
| **A7** | P2 — impacto medio (teclado/diálogo) | Eliminación en relaciones con `window.confirm` (`RelationManager`/`RelationEditor`) en vez de `AlertDialog`; botón Editar inline sin `aria-expanded`/`aria-controls` ni foco al abrir el formulario. | Test de componente/E2E: confirmación con `AlertDialog` (foco, Escape, teclado) y `aria-expanded`/`aria-controls` con foco en el formulario al abrir. | No bloquea beta.1. Corregir tras beta.1 con prueba de interacción. |
| **A8** | P2 — impacto medio (movimiento reducido) | Ausencia de `prefers-reduced-motion` en plantilla y primitivas (transiciones, `animate-pulse`, rotaciones; spinner aceptable solo con texto de estado). | Añadir regla CSS global o variantes `motion-reduce:`; validar CSS computado y animaciones en E2E con emulación de movimiento reducido; conservar spinner acompañado de estado. | No bloquea beta.1; requiere E2E/CSS computado para darlo por verificado. |
| **A9** | P2 — impacto medio (etiquetas/landmarks) | Etiquetas mejorables: `RelationMultiSelect` (`label` apunta a un `div`, `aria-label` genérico), `PhoneField` (label/aria-label sustituidos), `ColorField` (trigger sin nombre de campo), `FilterBar` (`rangeTo` sin `id`) y búsqueda de `ResourceTable` sin `role="search"`. | Tests SSR de nombre accesible, `role="group"`/`aria-labelledby` y `role="search"`; comprobación con axe/E2E. | No bloquea beta.1. Corregir tras beta.1 con regresión. |
| **A10** | P2 — impacto medio (idioma del lector) | `<main>` sin `lang`; el layout de la app fija `lang="es"` aunque el locale resuelto del panel sea otro. | Test/E2E con locale distinto al `lang` de la app; aplicar `lang={locale}` en el contenedor raíz o layout y documentar `document.documentElement.lang`; verificación con lector/axe. | No bloquea beta.1. Corregir con validación de lector/E2E. |
| **A11** | P2 — impacto medio (móvil 320–430 px) | Objetivos táctiles por debajo de la convención de 44 px en export/import, detalle, acciones, guardar/cancelar, `RelationManager`, `DashboardHome`, `ColorField`, `RelationMultiSelect`, `Switch`, `RowActions` en tablas sin cards, sidebar móvil y preferencias de widgets. | Fijar política de 44 px y comprobarla en Playwright a 320–430 px; revisar con axe; coordinar con Francisco en E2E. | No bloquea beta.1 (WCAG 2.5.8 24 px se cumple en la mayoría). Tras beta.1 con medición/E2E móvil. |
| **A12** | P2 — impacto medio (contraste de gráficos, 1.4.11) | `--chart-1..5` con ratios medidos <3:1 frente a la tarjeta y series monocromas con poca diferenciación; mitigado por resumen `role="img"` y tabla de datos alternativa. | Medir contraste de tokens con axe/DevTools sobre estilos compilados; paleta ≥3:1 y diferenciación entre series o patrones/etiquetas; mantener resumen y tabla; test de tokens. | No bloquea beta.1 dada la alternativa textual; corregir tras beta.1 con verificación de contraste. |

### 12.2 Riesgos de rendimiento (R1–R8)

> Los R* son riesgos estáticos: no hay benchmarks, Lighthouse, Core Web Vitals ni perfilado de PostgreSQL ejecutados en la revisión. **No optimizar sin medición/perfilado previo** que cuantifique el coste y permita comparar antes/después.

| ID | Prioridad / severidad | Hallazgo y descripción breve | Criterio de validación / prueba | Condición de medición (obligatoria) |
|---|---|---|---|---|
| **R1** | P2 — coste de render por celda | `formatCell` construye `Intl.NumberFormat`/`Intl.DateTimeFormat` por celda y render (duplicado si aplica R2); con 25/100 filas son cientos de construcciones. | Benchmark de listado o React Profiler antes/después con 25 y 100 filas; test unitario de reutilización si se expone caché/helper; mantener pureza y fallback. | **No optimizar sin medición/perfilado** que cuantifique el coste; si no hay impacto apreciable, mantener y documentar. |
| **R2** | P2 — render/DOM duplicado | `ResourceTable` y `TableWidgetTable` renderizan a la vez cards y tabla (una oculta por CSS), duplicando `CellValue`, `RowActions`, estado y formateadores (hasta ~2× DOM/render). | Medir render/DOM y tiempo con 25/100 filas (React Profiler/benchmark/Lighthouse); evaluar representación única o evitar montar la rama oculta; si se mantiene, documentar el límite con cifras. | **No optimizar sin medición** que demuestre impacto relevante con `perPage` reales. |
| **R3** | P2 — latencia aditiva en servidor | Carga secuencial de widgets (`for … await`), `relationEditor`, `canView` de páginas y `relationManagers` (consultas secuenciales, `take` 100/200 sin paginación en el manager). | Perfilado real contra PostgreSQL de latencia y consultas del dashboard y detalle con varias relaciones (captura N+1 / `analyze_queries`/`optimize_route` o equivalente; coordinar con Benjamín/Débora); comparar antes/después y revisar pool/concurrencia de Prisma. | **No paralelizar ni paginar sin medición** que demuestre latencia aditiva; validar concurrencia antes de adoptar. |
| **R4** | P2 — INP/servidor del dashboard | Un `setInterval` y un `router.refresh()` por widget; refrescos simultáneos recalculan toda la página, sin pausa en pestaña oculta ni control de solapamiento. | Medir INP y coste de refrescos con varios widgets (Lighthouse/Core Web Vitals y trazas); prueba de planificador único, pausa con `visibilityState` y sin solapes; documentar que refresca la página. | **No cambiar sin medición** de INP o coste de refrescos con varios widgets. |
| **R5** | P2/P3 — re-renders de tabla | `columns` y las funciones `header`/`cell` de TanStack se recrean en cada render de `DataTable`; `useReactTable` recibe referencias nuevas. | React Profiler/render count antes/después al cambiar filtros/acciones; test de estabilidad de referencias si se memoiza, cuidando dependencias/cierres sobre `params`. | **No optimizar sin medición** de re-renders o coste de tabla. |
| **R6** | P3 — re-renders de consumidores | `RegistryProvider` e `IconProvider` crean objetos nuevos en cada render (no reutilizan vacío ni memoizan), invalidando consumidores (celdas, campos, iconos). | React Profiler de consumidores antes/después; test de estabilidad de contexto con `useMemo`/constantes. | **No optimizar sin medición**; cambio acotado solo si el perfilado muestra re-renders evitables. |
| **R7** | P3 — peso de bundle/ruta dashboard | `widget-chart` importa `recharts` estáticamente y `ResponsiveContainer` no renderiza SVG en SSR (pintado en cliente); impacto de bundle sin medir. | Analizar bundle de la ruta dashboard (Next build/bundle analyzer) y medir antes/después si se prueba `next/dynamic`; verificar altura fija/CLS, resumen y tabla alternativa. | **No aplicar carga diferida sin medir** tamaño del chunk e impacto real; mantener si el coste no se justifica. |
| **R8** | P3 — micro-costes varios | `panel-theme` regenera CSS/`<style>` por render; `resolveChartData`/`applyWidgetPreferences` copian arrays; navegación/ordenación por request en `server.tsx`; conversiones de `ColorField`. | Perfilado puntual si aparecen en trazas; medir cada punto por separado antes de tocarlo; sin acción para beta.1. | **No optimizar sin medición** que lo identifique como coste relevante. |
