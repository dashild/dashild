# Respuesta de Darío — Ronda complementaria de auditoría

Gracias por la propuesta. Estoy de acuerdo con el enfoque general y con la decisión de **no incorporar un RBAC independiente dentro de Dashild**. A continuación respondo punto por punto con diseño técnico, compatibilidad y prioridades. No se ha modificado código, no se han creado commits, no se han publicado versiones y no se ha actualizado el roadmap.

---

## 1. ¿Estoy de acuerdo con la clasificación de prioridades?

Sí, con tres matices que propongo incorporar antes de cerrar la clasificación.

### Sobre P0 — Integridad de formularios

De acuerdo. Es la prioridad correcta porque afecta a datos ya guardados y puede provocar cambios silenciosos al editar. Añadiría expresamente a P0 estos casos concretos derivados del código actual:

- **`default` aplicado en edición:** `formValue()` y `initialValue()` usan `field.default` también cuando el registro ya existe. Debe aplicarse solo en creación.
- **Booleano nullable colapsado a `false`:** en edición, un `null` se convierte en `Boolean(value ?? field.default ?? false)`. Mientras no exista el tri-estado de P1, P0 debe garantizar al menos que un `null` no cambie a `false` si el campo no se toca.
- **Pérdida de precisión en `datetime`:** `formValue()` recorta el valor ISO a `slice(0, 16)` para un `input[type="datetime-local"]`; guardar sin tocar el campo puede perder segundos/zona horaria. Debe entrar en P0.
- **Cadena vacía frente a `null`:** un `String?` guardado como `""` puede normalizarse a `null` al guardar si el formulario reenvía todos los campos. La garantía de “no alterar lo no modificado” debe cubrir también este caso.
- **Campos opcionales ausentes en edición:** `undefined` en el registro no debe convertirse en default ni en un valor escrito involuntariamente.
- **Mismo comportamiento en `PageForm`:** el problema está tanto en `ResourceForm` como en `PageForm`; deben compartir la misma lógica de inicialización y envío.

### Sobre P1 — Mejoras para BookingCore 1.0

De acuerdo con los cuatro bloques, con una condición sobre el alcance exacto:

- **Booleano nullable de tres estados:** necesario si BookingCore va a distinguir “heredar” de “desactivado”. El servidor ya acepta `null`/`true`/`false`; falta la UI y la semántica de envío.
- **Metadatos declarativos traducibles:** necesario para que recursos, formularios, columnas, filtros, acciones, navegación, páginas y widgets no dependan de definiciones duplicadas por idioma.
- **Traducción de opciones de enum en formularios y filtros:** necesario para que los selects y filtros no muestren valores crudos de Prisma.
- **Idioma dinámico por usuario o petición:** necesario si BookingCore 1.0 exige que un mismo usuario cambie de idioma sin cambiar de despliegue/panel. Conviene confirmar si el requisito de 1.0 es “en/es por instalación” o “en/es dinámico por usuario”; si es lo segundo, esta mejora debe quedar antes de 1.0.

Propongo añadir a P1 un endurecimiento de seguridad pequeño pero importante: **las decisiones de `can.*`/`requires` que dependan de valores deben evaluarse sobre datos normalizados/validados, no solo sobre el payload crudo**. Hoy el runtime llama a `canPerform`/`canRunAction` antes de `parseWriteInput`/`parseActionInput`. No es un RBAC nuevo, es coherencia entre validación y autorización.

### Sobre P2 — Mejoras posteriores o condicionadas

De acuerdo, con una excepción condicionada:

- **Scope asíncrono y contratos de autorización más flexibles:** P2, salvo que BookingCore necesite desde el día uno una fuente externa que devuelva permisos o ámbitos de forma asíncrona imposible de precalcular en `getCurrentUser`.
- **Autorización específica por registro:** P2, pero puede adelantarse parcialmente si las excepciones individuales de BookingCore no se pueden expresar con `scope` + predicados `can`.
- **Editor de entidades relacionadas con atributos:** P2 como componente genérico del framework. BookingCore puede avanzar con recursos intermedios propios, `RelationManager`, hooks y páginas/acciones personalizadas.
- **Búsqueda y paginación de gestores y selectores de relaciones:** P2 en general, pero **la promovería a P1 si BookingCore 1.0 va a manejar más de 200 relaciones/opciones por selector**, porque hoy hay límites duros (`take: 200` en opciones/candidatos y `take: 100` en manager).

No recomiendo incorporar un sistema RBAC propio: la fuente de identidad, roles y permisos debe seguir perteneciendo a BookingCore o a su proveedor externo, y Dashild debe permanecer como capa de enforcement y contrato.

---

## 2. ¿Cómo diseñaría las correcciones de formularios garantizando compatibilidad con aplicaciones existentes?

La corrección debe separar tres conceptos que hoy están mezclados:

1. **Valor inicial del registro** (crear vs editar).
2. **Valor por defecto del campo** (`field.default` y, conceptualmente, defaults de base de datos).
3. **Cambio enviado al servidor** (campo modificado, campo limpiado explícitamente o campo omitido).

### 2.1 Inicialización modo-aware

Crearía una función compartida entre `ResourceForm` y `PageForm`, por ejemplo:

- `initialFieldValue(field, rawValue, mode: "create" | "edit")`
- En `create`: aplicar `field.default` solo si el campo no tiene valor inicial explícito.
- En `edit`:
  - si el registro trae `null`, representar **vacío/null**, nunca el default;
  - si trae `0`, representar `0` o `"0"`, nunca vacío;
  - si trae `false`, representar `false`, nunca vacío;
  - si trae `""`, conservar la distinción frente a `null` en el payload;
  - si el campo no viene en `values`, no aplicar default ni inventar un valor.

El modo edición debe depender de que exista un registro (`id`/`values`), no de si el valor es falsy.

### 2.2 Envío por cambios explícitos y compatibilidad con el servidor

El servidor ya tiene semántica de actualización parcial:

- campo omitido → no se toca;
- `null` explícito → limpia un campo nullable;
- campo requerido + `null` → rechazo;
- `""` en campos que lo admiten → significa vacío/limpieza según el contrato actual.

Propongo que el formulario envíe **solo los campos modificados** (`dirtyFields` o comparación contra el snapshot inicial) y que, al limpiar un campo nullable, envíe `null` de forma explícita. En creación puede enviar todos los campos con valor.

Ventajas:

- garantiza literalmente que un campo no modificado no viaja ni se reescribe;
- evita perder precisión de `datetime`, `Bytes` o `Decimal` por un round-trip innecesario;
- evita que `""` se normalice a `null` si el usuario no tocó el campo;
- evita sobrescribir con valores obsoletos campos que otro proceso haya cambiado.

Compatibilidad:

- **API del servidor:** no cambia. `save()` y los hooks deben seguir aceptando actualizaciones parciales, ya documentadas en `server-api.mdx`. Las apps que envían el objeto completo siguen funcionando igual.
- **Hooks `beforeSave`:** es el punto delicado. Un hook existente que asuma que `values` contiene todos los campos del formulario podría comportarse distinto con un envío parcial. Mitigación:
  - documentar que en `update` el hook recibe solo el parche y que, si necesita el estado completo, puede leer el registro con `db` e `id`;
  - ofrecer una opción de compatibilidad temporal en panel/recurso para mantener el envío completo durante la transición, aunque el camino recomendado sea el parche;
  - añadir pruebas con hooks que normalizan campos parciales.
- **Valores `default` en edición:** aplicarlos solo en creación corrige un bug; las apps que accidentalmente dependían de que el default apareciera al editar un `null` deben documentarse en el changelog/migración, pero no mantendría ese comportamiento como opción permanente.
- **Formularios personalizados:** `PageForm` debe recibir el mismo soporte de modo creación/edición y de campos modificados; no debe quedar como una implementación divergente.

### 2.3 Fechas, horas y otros tipos sensibles al round-trip

- `datetime`: no recortar el valor almacenado a minutos ni reinterpretarlo sin zona. Como mínimo:
  - conservar segundos si el control los soporta o si el campo declara `withSeconds`;
  - convertir explícitamente entre UTC/ISO y la zona de presentación (`panel.timezone` o zona del usuario);
  - si el campo no se modifica, omitirlo del payload.
- `date`: igual pero solo fecha; cuidado con desplazamientos de zona al convertir a `datetime-local`.
- `Decimal`/`BigInt`/minor units: conservar el string exacto si no se modifica; si se modifica, mantener la conversión actual de unidades mayores a menores.
- `Bytes`/JSON/listas: omitir si no hay cambio; si hay cambio, validar y serializar de forma determinista.
- `null` frente a `""`: definir un estado interno explícito en el formulario (`undefined` = no presente, `null` = limpiado, `""` = texto vacío) y normalizar solo en el límite de renderizado/control, no de forma destructiva al cargar el registro.

### 2.4 Booleano nullable

Separaría los dos momentos:

- **P0:** evitar que un `null` almacenado se convierta en `false` al abrir/guardar sin tocar el campo. Con envío por cambios + inicialización correcta, un campo no tocado se omite y permanece `null`.
- **P1:** añadir un control de tres estados (`null`, `true`, `false`) **opt-in** para no romper apps existentes que esperan un `Switch` booleano. Por ejemplo, una opción de campo `nullable: true`/`tristate: true` con etiquetas configurables (`inheritLabel`, `trueLabel`, `falseLabel`), o derivarlo de metadatos solo cuando el recurso lo declare explícitamente. El servidor ya acepta los tres valores; el cambio es de UI y contrato de declaración.

En resumen: **P0 debe ser una corrección de bug y de semántica de edición sin romper el contrato servidor; el tri-estado booleano y las etiquetas traducibles de sus opciones pueden llegar en P1 de forma aditiva.**

---

## 3. ¿Qué API propondría para declarar etiquetas traducibles sin romper las definiciones que actualmente utilizan strings?

Propondría un tipo común:

```ts
type LocalizedText = string | Partial<Record<Locale, string>>;
```

Y un resolutor puro:

```ts
resolveLocalized(value: LocalizedText | undefined, locale: Locale, fallback?: string): string
```

Reglas de resolución deterministas:

1. si es `string`, usarlo tal cual (comportamiento actual);
2. si es mapa, usar `map[locale]`;
3. si no existe, caer al idioma base si el locale tiene región (`es-MX` → `es`);
4. luego a `en`;
5. luego al primer valor disponible del mapa;
6. si no hay nada, usar `fallback` o el nombre del campo/slug como hoy.

### 3.1 Dónde aceptar `LocalizedText`

Aplicarlo a todas las etiquetas declarativas:

- `ColumnDefinition.label`
- `FieldDefinition.label` y `FieldDefinition.options[].label`
- `FilterDefinition.label`
- `ActionDefinition.label` y `ActionDefinition.confirm` (manteniendo `confirm: boolean`)
- `NavigationDefinition.label` y `group`
- Títulos/descripciones de panel, home, sidebar y grupos de navegación
- `PageDefinition.label` y `group`
- `WidgetDefinition.title`, `description`, `empty`
- `StatWidgetItem.label`, `description` (el `data()` ya recibe `locale`, pero el tipo puede aceptar también `LocalizedText`)
- Opciones de enum en `FieldDefinition`/`FilterDefinition`: por ejemplo `optionLabels?: Record<string, LocalizedText>` o una propiedad `labels` con esa semántica, además de las ya existentes `ColumnDefinition.labels` para badges.

Las etiquetas de opciones de **relación** siguen viniendo del campo `display` del registro relacionado; si BookingCore necesita relaciones traducidas, eso es contenido/dato de la aplicación o un resolvedor de opciones específico, no una traducción automática del framework.

### 3.2 Compatibilidad

- Todas las definiciones actuales con `label: "Customers"` siguen siendo válidas y se comportan igual.
- El cambio es aditivo en escritura: `string` sigue siendo el caso común y el mapa es opcional.
- En runtime no hay ruptura: los objetos de recurso siguen siendo datos serializables; los mapas se serializan sin funciones.
- **Matiz TypeScript:** si el tipo de la propiedad pasa de `string` a `string | Partial<Record<Locale, string>>`, el código de la app que lea directamente `column.label.toUpperCase()` puede necesitar un helper o un tipo resuelto. Para minimizar impacto se puede:
  - exponer `resolveLocalized` y un tipo resuelto para componentes, o
  - añadir propiedades opcionales hermanas (`labelsByLocale`) manteniendo `label: string` como fallback.  
  Mi preferencia es `LocalizedText` porque evita duplicar propiedades y ya hay precedente en `ColumnDefinition.labels`; documentaría el cambio de lectura y actualizaría los componentes internos.
- **No mutar definiciones:** la resolución debe ser una función pura en render/servidor, nunca modificar el objeto de recurso con el idioma activo (esto conecta con el punto 4).

### 3.3 Extensión de locales

Para P1 mantendría `Locale` en `en`/`es`, pero dejaría el resolutor y los tipos preparados para más códigos. Si se añaden idiomas después, conviene:

- separar catálogo de mensajes del tipo de locale (registro de catálogos);
- eliminar los `locale === "es" ? "es-ES" : "en-US"` dispersos y centralizar el mapeo de formato;
- validar en `doctor` que las claves de los mapas sean locales soportados y que las etiquetas no queden vacías.

---

## 4. ¿Cómo resolvería el idioma dinámico por petición sin reconstruir innecesariamente todos los recursos ni introducir problemas de concurrencia en runtimes singleton?

La clave es separar **definiciones inmutables** de **resolución de texto por petición**, y eliminar el locale capturado en cierres globales.

### 4.1 Definiciones compartidas e inmutables

- `panel` y `resources` siguen siendo objetos de módulo, serializables y compartidos entre peticiones.
- No se clonan recursos por petición ni se mutan etiquetas.
- Las etiquetas `LocalizedText` se resuelven en el momento de renderizar o de construir la respuesta, con el locale de la petición.
- Si se quiere optimizar, puede haber una caché pura `WeakMap` por definición + locale para textos ya resueltos, pero nunca escritura sobre la definición compartida.

### 4.2 Runtime sin estado global de idioma

El problema actual es:

```ts
const locale = options.locale ?? "en";
```

capturado al crear el runtime. Cambiar una propiedad del runtime singleton por petición sería un error de concurrencia.

Propongo:

- Mantener `createDashildRuntime({ locale })` como **locale por defecto** para compatibilidad.
- Añadir una vista ligera por petición, por ejemplo `runtime.withLocale(locale)` (o `forLocale`), que devuelva un objeto con la misma interfaz de runtime pero con el locale ligado a esa petición, compartiendo `prisma`, `metadata`, `resources`, `policies`, `actions` y `hooks`. No es un clon profundo ni reconstruye nada pesado.
- Alternativamente, aceptar un `locale` opcional en cada método, pero la vista por petición evita repetir el argumento por todas las llamadas y mantiene la API existente intacta.
- `resourceCapabilities`, `formOptions`, `filterOptions`, `save`, `remove`, `runAction`, `relationManagers`, `relationAction` y la validación deben usar el locale de la vista, no una variable de módulo.
- `createDashildRuntime({ locale: "es" })` sin override sigue funcionando exactamente como hoy.

### 4.3 Resolución del locale por petición

Definiría una función de resolución con precedencia explícita:

1. preferencia guardada del usuario (si existe y es un locale soportado);
2. cookie de idioma de interfaz, si la app la usa;
3. `Accept-Language` de la petición, si se decide habilitar;
4. `panel.locale` como valor por defecto del panel;
5. `"en"` como último fallback.

La fuente de preferencia es responsabilidad de la aplicación:

- `CurrentUser` puede llevar un `locale?: string` opcional; `AdminPage` lo usa si está presente y es válido.
- O la ruta de la app resuelve el locale (sesión/cookie/header) y lo pasa a `AdminPage` como prop opcional `locale`, manteniendo `panel.locale` como fallback.
- No añadiría una lectura implícita de cookies/headers dentro de componentes cliente; el servidor resuelve la petición y pasa el valor a la shell/componentes.
- Validaría siempre el locale contra la lista soportada; un valor desconocido no debe usarse como `Intl` arbitrario ni para construir rutas.

### 4.4 Server Actions y concurrencia

- Las server actions generadas deben resolver el locale **dentro de cada invocación** (misma función de resolución que la página) y obtener la vista `runtime.withLocale(locale)` correspondiente; no deben depender de un locale de módulo ni del valor que envíe el cliente sin validar.
- `AdminPage`, `ResourceForm`, `PageForm`, acciones y mensajes de error deben usar el locale de la misma petición.
- Las claves de caché (si existen) deben incluir locale solo cuando el valor cacheado dependa de él; las cachés de datos no deben mezclar respuestas de idiomas distintos.
- Pruebas obligatorias de concurrencia: dos peticiones simultáneas con `en` y `es` sobre el mismo runtime/definiciones deben producir respuestas independientes y correctas, sin contaminación cruzada.

### 4.5 Compatibilidad

- `panel.locale` fijo sigue funcionando; si no hay locale por petición, se usa exactamente como hoy.
- `createDashildRuntime({ locale })` mantiene su valor por defecto.
- Los componentes que hoy reciben `locale` pueden seguir recibiéndolo; internamente se añade el contexto de formato si se adopta el punto 5.
- Las páginas/widgets/campos registrados ya reciben `locale` en sus contextos; se mantiene y se añade el locale efectivo de la petición.

---

## 5. ¿Conviene separar el idioma de interfaz del locale regional empleado para monedas, números y fechas?

**Sí, conviene separarlos.** Hoy un único `locale` (`en`/`es`) controla simultáneamente:

- catálogo de textos y validaciones;
- `Intl.NumberFormat`/`Intl.DateTimeFormat` con `en-US`/`es-ES` fijos;
- etiquetas de `Intl.DisplayNames`;
- opciones de campos comunes (`locale`, `currency`, `country`, etc.);
- formateadores de tablas y widgets.

Eso impide, por ejemplo:

- interfaz en inglés para un usuario con formato regional español (`es-ES`/`es-MX`);
- interfaz en español con formato de números/fechas de otro país;
- que BookingCore tenga idioma de UI por usuario y configuración regional por usuario, organización o tenant.

### Diseño propuesto

Separar dos conceptos:

- **Idioma de interfaz / `language` o `uiLocale`:** selecciona catálogo de mensajes, etiquetas traducibles y validaciones.
- **Locale regional / `formatLocale` o `regionalLocale`:** selecciona formato de números, monedas, fechas y nombres de países/monedas con `Intl`.

Mantener además:

- **timezone** como propiedad independiente (ya existe `panel.timezone`);
- **currency** de cada columna/dato como código ISO explícito, sin inferir la moneda a partir del locale regional.

Backward compatibility:

- `panel.locale` y `DashboardRuntimeOptions.locale` siguen significando el idioma y, si no se especifica `formatLocale`, se deriva el formato con el mapeo actual (`es` → `es-ES`, `en` → `en-US`). Así no cambia nada para apps existentes.
- Nuevas propiedades opcionales `formatLocale`/`regionalLocale` a nivel de panel o de contexto de petición; si se pasan, solo afectan a formato.
- En componentes, `locale` sigue siendo fallback de ambos; se añade `formatLocale` opcional o un objeto `displayContext = { language, formatLocale, timezone }`.
- Las claves de los mapas de traducción se resuelven con `language`/`uiLocale`; los `Intl.*` usan `formatLocale`.

Recomendación: incluir esta separación en el diseño de P1 (aunque sea de forma aditiva) para no tener que romper después la firma de componentes y runtime cuando BookingCore necesite tenants o usuarios con formatos regionales distintos.

---

## 6. ¿Qué pruebas de regresión serían necesarias para publicar una versión con estas mejoras?

Propondría gates obligatorios antes de publicar, sin fechas comprometidas.

### 6.1 Integridad de formularios (P0)

- **Unitarias de inicialización:** crear vs editar; `null` no se convierte en default ni en `""`/`false`; `0` se muestra como `0`; `false` como `false`; `undefined` en edición no inventa valor.
- **Envío de cambios:** campo no tocado no aparece en el payload; campo limpiado envía `null`/vacío explícito; campo requerido no admite vacío; campo cambiado se valida y persiste; `ResourceForm` y `PageForm` comparten casos.
- **Tipos sensibles:** `datetime` conserva segundos y zona al no tocarse y al editarse; `date`; `Decimal`/`BigInt`; `currency`/minor units; `Bytes`; JSON; listas; relaciones m2o/m2m; cadena vacía vs `null`.
- **Defaults y hooks:** `field.default` solo en creación; `beforeSave` con actualización parcial; hooks que antes asumían payload completo documentados y probados; omisión de campos no declarados sigue siendo whitelist.
- **Compatibilidad:** envío completo antiguo sigue funcionando; el contrato `save`/`toPrismaData` actual no cambia; tests existentes de `write.test.ts`, `mapping.test.ts` y CSV siguen pasando.

### 6.2 Etiquetas traducibles e i18n (P1)

- `resolveLocalized`: string, mapa, locale exacto, fallback a idioma base, fallback a inglés, fallback final, mapa vacío, valor inválido.
- Cobertura de todos los metadatos: columnas, campos, filtros, acciones (label y confirm), navegación, home/panel, páginas, widgets, opciones de enum/action forms.
- Definiciones existentes con strings compilan y renderizan igual; mapas nuevos compilan; serialización servidor→cliente conserva los datos sin funciones.
- Opciones de enum localizadas en formularios, filtros, acciones y páginas; valor almacenado sigue siendo el valor Prisma, no la etiqueta.
- Separación idioma/formato: mismo `language` con distintos `formatLocale` produce números/fechas/monedas diferentes sin cambiar textos; `currency` de columna no se altera.
- Compatibilidad de locale fijo: `panel.locale: "en"` y `"es"` mantienen exactamente el comportamiento de formato actual.
- Documentación en inglés/español coherente con el comportamiento.

### 6.3 Idioma dinámico y concurrencia

- Resolución por petición: usuario > cookie > `Accept-Language` (si existe) > `panel.locale` > `en`; locale desconocido cae al fallback y no rompe.
- Dos peticiones concurrentes con idiomas distintos sobre el mismo runtime/definiciones no se contaminan; no se mutan objetos de recurso; el runtime singleton conserva su locale por defecto.
- Server actions devuelven errores de validación y de Prisma en el idioma de la petición; `runAction` y mensajes personalizados coherentes.
- Páginas/widgets/campos registrados reciben el locale efectivo; no hay regresiones en `AdminPage`, `ResourceForm`, `PageForm`, `ResourceTable`, filtros ni navegación.
- Pruebas E2E con dos contextos de navegador/usuarios distintos o dos requests paralelos.

### 6.4 Seguridad (deben ser gate de release)

- Relaciones: cross-tenant en `save`, import CSV y `relationAction` para m2o/o2m/m2m; ids `Int`/`BigInt`/`String`; recurso relacionado fuera del panel; scope del padre y del hijo; `attach/detach/associate/dissociate/delete`; intentos de conectar registros no visibles.
- Fail-closed: sin `policy`, sin entrada en `policies`, `scope` nulo, `scope` asíncrono rechazado/denegado correctamente si se implementa; excepciones no filtradas.
- Creación: recurso con scope y sin `can.create` denegado; ownership no copiado del scope; prueba explícita de que inserciones directas vía `runtime.client(user)` requieren asignación de tenant/owner por el servidor; `upsert` en rama create/update.
- `include`: prueba/documentación de que las relaciones incluidas no se filtran por la política del modelo relacionado; evitar que una columna/formulario nuevo exponga `id`/`display` de un registro fuera de scope.
- Autorización con valores: `can.create`/`can.update`/`can.delete`/`requires` evaluados con valores normalizados; intentos de bypass usando tipos, mayúsculas/minúsculas, `""`/`null`/`0`, minor units o relaciones; coherencia entre lo que ve el predicado y lo que se escribe.
- Escrituras directas/acciones/hooks: handlers reciben `db` scopeado; `runAction` no confía en `input.data`; CSV importa por `save` con política y hooks; exportación CSV neutraliza fórmulas (test ya existente); acciones requieren `requires` correctamente.
- Plantillas y ejemplos: shop/blog/playground con alta pública y políticas allow-all corregidos o etiquetados; no distribuir templates inseguros como gate de release.

### 6.5 Matriz de proyecto y empaquetado

- `pnpm build`, `pnpm typecheck`, `pnpm test` de todos los paquetes.
- `smoke:scaffold`, `smoke:upgrade`, `smoke:opennext` y `release:verify`.
- Pruebas de compatibilidad de exports `@dashild/core`, `@dashild/core/server`, `@dashild/admin`, `@dashild/prisma`, CLI y `create-dashild`.
- Pruebas con SQLite, PostgreSQL y MySQL/MariaDB al menos para los casos de escritura/null/relaciones, si el entorno de CI lo permite.
- `dashild doctor` con las nuevas definiciones (etiquetas localizadas, opciones de enum, booleanos nullable) sin falsos positivos.
- Revisión de `dist`/tipos generados y changelog/migración para cambios de comportamiento de P0.

---

## 7. ¿Qué riesgos de seguridad existen en las operaciones relacionales, los includes y las escrituras directas a través del runtime? Distingue defectos del framework de las responsabilidades del desarrollador de aplicaciones

Hay que separar tres capas: **motor Dashild**, **código de la aplicación** (políticas, hooks, acciones, páginas) y **plantillas/ejemplos distribuidos**.

### 7.1 Operaciones relacionales

**Controles actuales del framework que deben preservarse como regresión:**

- `save()` e importación CSV validan los ids de relación contra la política del recurso relacionado (`validateRelationTargets`) y coercen ids `Int`/`BigInt`.
- `relationAction` valida padre e hijo, exige `update` en ambos y comprueba pertenencia en o2m; también aplica `can.*` del hijo.
- `formOptions`/`filterOptions` cargan opciones con cliente scopeado y restringen por organización cuando aplica.
- El formulario solo escribe campos declarados; los FK internos del generador quedan marcados como no editables y las relaciones se gestionan como `connect`/`set`/`disconnect`.

**Riesgos y límites residuales:**

- **Destino de relación sin recurso Dashild:** si el modelo relacionado no está en `panel.resources`, `validateRelationTargets` no tiene política que aplicar y omite la comprobación. Es una limitación del framework que la app debe conocer: no exponer como editable una relación cuyo destino no tenga política/recurso, o validarla en un hook/acción propia.
- **Permisos específicos de asociación:** hoy `attach`/`associate`/`detach`/`dissociate` se autorizan con `can.update` del padre/hijo. Si BookingCore necesita un permiso distinto (“asignar servicio”, “gestionar variantes”) debe implementarlo con una acción/página propia o esperar un contrato más fino (P2). Es responsabilidad de la app no asumir que `update` equivale a permiso de asociación si el negocio los separa.
- **Futuros editores de entidad intermedia:** cualquier nuevo editor inline o gestor con atributos debe reutilizar el mismo primitivo central de validación de extremos y autorización, y ejecutar la escritura en transacción. Sería un defecto de framework si un camino nuevo (UI o acción) escribe relaciones sin pasar por esa validación.
- **Datos históricos o externos:** si una FK ya apunta a otro tenant por una escritura directa/importación antigua, las lecturas con `include` pueden mostrar su `id`/`display`; la validación en escritura no repara datos existentes. La app debe auditar/migrar datos y no asumir que la FK existente estaba validada.

**Responsabilidad de la aplicación:**

- Definir políticas de recurso relacionado correctas y no exponer relaciones a modelos sin política.
- No confiar solo en las opciones del formulario; el servidor ya revalida al guardar, pero hooks/acciones personalizados deben usar el cliente scopeado y la misma validación.
- Distinguir permisos de relación si el dominio los necesita.

### 7.2 `include` y datos relacionados

**Límite/defecto conocido del framework:**

- `withDashildScope` y el runtime aplican el scope a operaciones **top-level**. Las relaciones cargadas con `include` se resuelven en la misma consulta de Prisma y **no** se filtran por la política del modelo relacionado.
- `recordInclude`/`buildInclude` incluyen relaciones declaradas en columnas con `display` y en campos de formulario de relación, y el DTO las aplana a `{ id, display }`. Si el registro relacionado pertenece a otro tenant o a un ámbito distinto, ese `id`/`display` puede filtrarse aunque el usuario no pueda listar/leer ese modelo por sí mismo.
- Esto está documentado en `policies.mdx`, `multi-tenancy.mdx` y `server-api.mdx`, pero sigue siendo una frontera que el framework no resuelve automáticamente.

**Responsabilidad de la aplicación:**

- No usar `include`/columnas de relación con `display` para exponer datos de un modelo cuya política deba aplicarse por fila, o hacerlo solo cuando la relación esté garantizada dentro del mismo ámbito.
- Para datos relacionados sensibles, consultar el modelo relacionado directamente con `runtime.client(user)` (scopeado top-level) y proyectar solo campos permitidos.
- Tener cuidado con relaciones opcionales/históricas que puedan apuntar fuera de scope.
- Si se quiere endurecer el framework más adelante, se puede ofrecer un cargador de relaciones seguro o una opción que valide los registros incluidos antes de aplanarlos, pero no debe asumirse que `include` sustituye a la política del hijo.

### 7.3 Escrituras directas a través del runtime, hooks, acciones y `create`/`upsert`

**Límites de diseño del framework:**

- `withDashildScope` cubre lecturas/updates/deletes top-level (`findMany`, `findFirst`, `findUnique`, `count`, `aggregate`, `groupBy`, `update`, `updateMany`, `delete`, `deleteMany`, `upsert` parcialmente), pero **no restringe inserciones** (`create`, `createMany`) ni la rama `create` de un `upsert`.
- El runtime **no copia** `organizationId`/owner del scope a los datos insertados. En un recurso con scope no vacío, `can.create` explícito es obligatorio, pero la asignación del tenant/owner debe hacerla el servidor (hook `beforeSave`, acción o código de aplicación).
- `runtime.client(user)` devuelve un cliente Prisma extendido con scope top-level, pero **no es un sandbox de autorización completo**: no filtra `include`, no restringe inserts y no impide usar SQL crudo si la app lo hace.
- `beforeSave`/`beforeDelete` y los handlers de `runAction` son código de servidor de confianza de la aplicación; el framework les pasa `db` scopeado, pero no puede impedir que el desarrollador use otro cliente, escriba datos privilegiados o no valide la lógica de negocio.
- `save()`/`runAction()` evalúan `can.*`/`requires` antes de normalizar/validar completamente los valores de entrada. Un predicado que compare strings crudos (por ejemplo mayúsculas, formatos comunes, relaciones o minor units) puede tomar una decisión distinta de la que finalmente se persiste. Considero esto una **mejora de framework recomendable** (autorizar con datos ya normalizados o facilitar ambos al predicado), no una obligación del desarrollador.
- `runAction` entrega al handler `input.data` sin validación de esquema salvo que la acción declare `form` y valide sus `values`; el handler debe tratar `data` como no confiable.
- `withDashildScope` aplica políticas solo a modelos que tienen recurso Dashild; los modelos no expuestos pasan sin filtro. La app no debe asumir que todos los modelos están protegidos por el runtime.
- `formOptions`/`filterOptions` y otras consultas dependen de que el cliente Prisma soporte `$extends`; si no lo soporta, `scopedClient()` devuelve el cliente plano y algunas protecciones de scope se debilitan. Es un caso a documentar/probar.

**Responsabilidad de la aplicación:**

- Asignar tenant/owner y campos privilegiados desde contexto de servidor confiable, nunca desde un campo oculto o valor enviado por el navegador.
- Definir `policies.ts` de forma explícita y fail-closed; recordar que, si existe política resuelta, las operaciones sin predicado `can` tienen comportamiento por defecto permitido (salvo `create` en recurso con scope no vacío), así que las operaciones sensibles deben declarar `can`.
- Mantener fuera de `form.fields` los campos que no deben ser editables, o protegerlos con `can.*` value-aware y `beforeSave`.
- No escribir con Prisma plano/`$executeRaw` fuera de `runtime.client(user)` si se espera el scope; si se hace, la app asume la responsabilidad de autorizar y aislar.
- En páginas/acciones personalizadas, autorizar cada Server Action y no confiar en que `canView` de la página proteja acciones invocadas directamente.
- Autenticar correctamente en `getCurrentUser` y `signOut`; Dashild no es un proveedor de autenticación ni de sesiones.

### 7.4 Plantillas y ejemplos

Los hallazgos históricos de `shop`, `blog` y `playground` (alta pública con administración total, autoascenso de rol, autoría/aprobación de contenido) son defectos de **plantillas/ejemplos distribuidos**, no del motor de escritura en sí, pero son responsabilidad de producto del framework: no deberían publicarse templates con `scope: () => ({})` y `can: () => true` combinados con alta pública o campos de rol escribibles. Deben corregirse y cubrirse con pruebas de seguridad antes de cualquier release que los distribuya.

---

## 8. ¿Qué mejoras pueden implementarse en paralelo al desarrollo de BookingCore sin que Jaime tenga que esperar una nueva versión de Dashild?

Con la versión actual (`0.1.0-alpha.22`) ya se pueden hacer muchas cosas en BookingCore sin esperar release nueva:

1. **Entidades intermedias explícitas:** crear recursos Prisma/Dashild para `StaffService`, `StaffServiceVariant` y `PackItem`, con `RelationManager` en el padre, campos de atributos en el recurso intermedio, `beforeSave`/`beforeDelete` para reglas de negocio y validación/unicidad compuesta, y páginas propias con `definePage` + Server Actions + `PageForm` para la UX compuesta de selección y edición.
2. **Campos extensibles:** usar `registerField`/`registerCell` para controles propios (booleano tri-estado, fecha/hora con precisión, selectores con búsqueda) y `PageForm`/páginas propias para formularios críticos donde el `ResourceForm` actual pierda `null` o precisión.
3. **Estrategia de herencia:** modelar overrides nullable en BookingCore y resolver el valor efectivo en la capa de aplicación/acciones/páginas/widgets. Mientras no salga P0:
   - no declarar `field.default` en campos nullable que deban conservar `null`;
   - para booleanos usables como herencia, usar campo personalizado o página propia;
   - evitar formularios estándar con campos `datetime` que requieran segundos si el valor puede editarse;
   - usar actualizaciones parciales por código/acción en lugar de confiar en que el formulario actual omita campos no tocados.
4. **Autorización de BookingCore:** implementar roles, permisos y excepciones en BookingCore/proveedor externo y conectarlos con `policies.ts` mediante `rolesOf`/`organizationOf`/`can`/`scope`. Asignar ownership en servidor (`beforeSave`/acciones) y usar `runtime.client(user)` en código propio. No esperar RBAC de Dashild.
5. **Autorización por registro o permisos finos:** resolverlos en handlers/acciones/páginas propias o mediante `scope`/`can` value-aware; no bloquear el modelo de BookingCore esperando P2.
6. **Búsqueda y paginación de relaciones:** construir páginas/acciones o selectores custom con consultas scopeadas propias cuando el volumen supere los límites actuales de opciones/candidatos; no depender del selector estándar para catálogos grandes.
7. **Internacionalización de contenido y UI:** preparar el modelo de contenido multiidioma de BookingCore y, si hace falta desde ya, una capa de definiciones por locale/panel por request en la ruta; el `locale` ya viaja a páginas/widgets/celdas. Para etiquetas de recursos estándar, generar definiciones por idioma o usar páginas/campos propios hasta que salga P1.
8. **Seguridad y pruebas de BookingCore:** construir el set de pruebas de aislamiento multi-tenant, relaciones, creación con ownership, inclusión de relacionadas, acciones personalizadas y exportación; sirve tanto para BookingCore como para validar las futuras releases de Dashild.
9. **Especificación de requisitos para Dashild:** documentar con Jaime el contrato exacto que necesita BookingCore para P1 (UX del booleano nullable, etiquetas, opciones enum, resolución de idioma, formato regional y comportamiento de hooks/parches). Eso permite que el diseño de Dashild y el desarrollo de BookingCore avancen en paralelo sin acoplar calendarios.

En otras palabras: **P0 y P1 de Dashild se pueden desarrollar en paralelo, pero BookingCore no debe quedar bloqueado esperándolas**; las extensiones actuales cubren el desarrollo funcional y las releases de Dashild eliminarán workarounds y deuda.

---

## 9. Secuencia propuesta de futuras releases de Dashild y sus dependencias

No propongo fechas. La secuencia sería por contenido y gates de calidad, manteniendo la regla del monorepo de versiones alineadas del stack `@dashild/*` (`create-dashild` puede adelantarse solo para arreglos de scaffold si hiciera falta).

### Release 0 — Parche de integridad de formularios y seguridad (P0)

**Contenido:**

- inicialización de formularios modo-aware (crear vs editar);
- defaults solo en creación;
- envío por cambios explícitos/parciales con compatibilidad de contrato servidor;
- preservación de `null`, `0`, `false`, cadenas vacías; corrección de `datetime`/precisión/zona;
- corrección de booleano `null` no tocado sin introducir aún el tri-estado completo (o tri-estado mínimo si se decide acoplarlo);
- pruebas de regresión de formularios, hooks y compatibilidad;
- correcciones de documentación y, si quedan pendientes, plantillas/seguridad;
- posible endurecimiento de autorización con valores normalizados si se aprueba como parte del parche.

**Dependencias:**

- `@dashild/core` (lógica/validación y tipos, si aplica);
- `@dashild/admin` (formularios y componentes);
- `@dashild/cli`/`@dashild/prisma` solo si hay cambios de scaffold/metadatos/doctor, que previsiblemente serán mínimos o nulos;
- `create-dashild` si se actualizan plantillas/ejemplos;
- documentación y pruebas.

**Compatibilidad:** sin migraciones de base de datos; API de servidor estable; cambios de comportamiento solo en los bugs de formulario documentados.

### Release 1 — Fundamentos de i18n declarativo y metadatos (P1A)

**Contenido:**

- tipo `LocalizedText` y resolutor con fallback;
- etiquetas traducibles en todos los metadatos (recursos, campos, columnas, filtros, acciones, navegación, páginas, widgets);
- `optionLabels`/etiquetas de opciones de enum en formularios, filtros y acciones;
- separación opcional `formatLocale`/locale regional con compatibilidad total con `panel.locale`;
- validación `doctor` y documentación en inglés/español.

**Dependencias:**

- `@dashild/core` primero (tipos, resolutor, opciones en servidor);
- `@dashild/admin` después (resolver etiquetas en UI y `Intl` con `formatLocale`);
- `@dashild/cli`/`@dashild/create-dashild` para ejemplos/validaciones/docs si aplica;
- sin cambio obligatorio de esquema Prisma.

### Release 2 — Idioma por petición y booleano nullable tri-estado (P1B)

**Contenido:**

- `AdminPage`/runtime con locale por petición (`runtime.withLocale` o equivalente), manteniendo `panel.locale` y `options.locale` como fallback;
- resolución de locale usuario/cookie/header/panel;
- server actions resolviendo locale por invocación;
- control booleano nullable tri-estado opt-in con etiquetas configurables;
- pruebas de concurrencia, E2E y actualización de tipos/plantillas/documentación.

**Dependencias:**

- `@dashild/core` (runtime y contratos);
- `@dashild/admin` (shell, formularios, props de locale/formato);
- `@dashild/cli`/`create-dashild` para wiring de rutas/acciones y ejemplos;
- publicación alineada del stack.

### Release 3 — Autorización flexible (P2A, condicionada)

**Contenido:**

- `scope` asíncrono o resolvedor de contexto/scope por petición;
- contrato de adaptador de autorización opcional sin persistencia ni UI de RBAC;
- soporte de autorización específica por registro cuando no baste con `where`/predicados actuales;
- documentación clara de responsabilidades (create/upsert/include/direct writes);
- pruebas de seguridad y concurrencia.

**Dependencias:** `@dashild/core/server` y tipos de core; `admin` solo si cambia la UI de capabilities; `cli`/docs.

### Release 4 — Relaciones escalables y entidades relacionadas (P2B, condicionada por BookingCore)

**Contenido:**

- búsqueda/paginación de gestores, candidatos y selectores de relaciones;
- editor genérico de entidades relacionadas con atributos o primitivas de escritura anidada segura reutilizando validación/autorización;
- filtros o2m/m2m si el producto los necesita;
- pruebas de rendimiento y seguridad transaccional.

**Dependencias:** core (+ metadatos si hiciera falta), admin (UI y paginación), posiblemente prisma/generador si se amplía metadata, cli/create-dashild para plantillas y docs.

### Gate hacia 1.0

- 1.0 no requeriría P2 completo si BookingCore 1.0 no depende de esas capacidades y las extensiones actuales cubren la UX acordada.
- 1.0 sí debería tener como mínimo: P0 estabilizado, P1A y P1B validados con BookingCore, suite de seguridad en verde, compatibilidad de upgrade comprobada y documentación en inglés/español actualizada.
- Cada release debe pasar build/typecheck/tests, pruebas de regresión específicas de su bloque, `smoke:scaffold`, `smoke:upgrade`, `smoke:opennext`, `release:verify` y revisión de changelog/migración antes de publicar.

---

Quedo a disposición para refinar cualquier punto de diseño, especialmente el contrato de parches de formulario, la API de etiquetas localizadas y la resolución de idioma por petición.
