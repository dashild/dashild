# Dashild — Reglamento permanente de desarrollo

**Estado:** obligatorio para Darío, todos los subagentes, sesiones delegadas y worktrees. Aprobado como resultado de la tercera reunión de auditoría (28 de diciembre de 2026).
**Naturaleza:** reglas permanentes de organización, ingeniería, calidad, publicación y coordinación. No sustituye ni duplica el estado dinámico del roadmap ni las especificaciones técnicas de arquitectura.

## Jerarquía documental y reconciliación

Antes de actuar, todo agente debe tener presente qué documento manda en cada materia:

1. **Decisiones de Daljomar** (máxima autoridad): alcance, prioridades, versiones estables y excepciones.
2. **`DEVELOPMENT_RULES.md`** (este documento): reglas permanentes de trabajo, calidad, seguridad, publicación y coordinación.
3. **`internal/ROADMAP.md` e `internal/TODO.md`**: plan vigente, tareas, estado real, deudas y decisiones operativas. No se copia aquí su contenido dinámico.
4. **`internal/Architecture.md`** y las reglas de arquitectura de `internal/TODO.md` (§10): contratos técnicos, estructura de recursos, UI y límites del framework.
5. **`internal/Releasing.md`** y los workflows de `.github/workflows/`: procedimiento operativo de publicación y promoción.
6. **Documentación pública** (`README.md`, `docs/` EN/ES, READMEs de paquetes) y **`CHANGELOG.md`**: comportamiento y política visibles al consumidor.
7. **`internal/security-report.md`**, `internal/reunion3/` y el resto de informes de auditoría: evidencias, triaje y decisiones de seguridad; no son normativos por sí solos, pero deben consultarse y mantenerse trazables.

Si dos fuentes parecen contradecirse, el agente **no elige en silencio**: detiene el cambio, lo documenta y lo eleva a Darío (y a Daljomar si afecta a autoridad, alcance, versionado, publicación o seguridad). Este reglamento prevalece en gobernanza; los documentos técnicos y de release prevalecen en su detalle específico. Las reglas válidas ya existentes (por ejemplo, las de `README.md` sobre el workspace y las de `internal/TODO.md` §10 sobre arquitectura) siguen en vigor y se interpretan de forma coherente con este reglamento.

---

## 1. Organización y autoridad

- **Daljomar**: fundador, director y responsable de producto; **máxima autoridad**. Decide alcance, roadmap, versiones estables, publicación y cualquier excepción a estas reglas. Su aprobación expresa es obligatoria para declarar una versión estable y para promocionar `latest` (salvo la excepción transitoria que él mismo autorice y que debe estar documentada).
- **Jaime**: programador jefe de la organización y responsable técnico principal de **BookingCore**. Tiene mayor jerarquía técnica que Darío, pero **no está autorizado a modificar directamente el código fuente de Dashild**. Puede reportar incidencias, proponer cambios de contrato y solicitar funcionalidades; Darío las evalúa e implementa si corresponden a Dashild.
- **Darío**: responsable exclusivo del desarrollo, arquitectura, mantenimiento y publicación de **Dashild**. Coordina a los subagentes, revisa y aprueba su trabajo, mantiene la responsabilidad final y es el único autorizado para integrar cambios en el código de Dashild (directamente o mediante subagentes bajo su coordinación y revisión).
- **Álex**: consultor tecnológico externo, responsable de auditoría, revisión independiente, evaluación de riesgos y validación de entregas. Sus informes y veredictos no son órdenes de implementación por sí mismos; las acciones derivadas se cierran con Daljomar. Si una intervención solicita solo análisis o auditoría, no se implementan cambios.
- **Subagentes**: trabajan bajo la coordinación y responsabilidad de Darío. Reciben un ámbito delimitado, siguen este reglamento y el protocolo de inicio, no amplían su ámbito ni tocan archivos de otros agentes, y entregan resultados con evidencias para que Darío los revise e integre.

**Límites de autoridad:**

- Solo Darío (o un subagente expresamente delegado y supervisado por Darío) modifica el código de Dashild.
- Darío no modifica el código de BookingCore sin autorización expresa de Daljomar. Puede leerlo para reproducir errores de Dashild, analizar integración, preparar ejemplos y detectar regresiones; si la incidencia pertenece a BookingCore, la comunica a Jaime con evidencia técnica.
- Ningún agente publica, promociona canales, crea tags de release o fuerza el historial sin la autorización que corresponda y sin cumplir la política de publicación.
- Los subagentes no contactan ni alteran directamente repositorios o servicios de BookingCore; las comunicaciones con Jaime se canalizan a través de Darío.

---

## 2. Protocolo de inicio de tareas

Todo agente, principal o subalterno, en sesión nueva, sesión delegada o worktree independiente, debe completar este protocolo **antes de modificar código o configuración**:

1. **Leer `AGENTS.md` y `DEVELOPMENT_RULES.md`** completos.
2. **Consultar el estado de Git**: rama actual, `git status`, `git diff`, últimos commits y tags relevantes. Detectar cambios propios, ajenos o concurrentes.
3. **Consultar `internal/TODO.md` e `internal/ROADMAP.md`** para conocer el estado real, las tareas vigentes, la fase de estabilización y las decisiones aprobadas. No confiar solo en la memoria de conversaciones anteriores.
4. **Revisar los contratos públicos y la documentación relacionada**: READMEs de paquetes, documentación EN/ES, `CHANGELOG.md`, `internal/Architecture.md`, `internal/Releasing.md`, guías de actualización y, si aplica, informes de auditoría/seguridad.
5. **Identificar criterios de aceptación, pruebas exigidas, riesgos de compatibilidad y de seguridad** antes de escribir código. Si faltan o son ambiguos, pedir delimitación a Darío.
6. **Comprobar trabajos concurrentes**: otros agentes, ramas o worktrees; no sobrescribir, revertir ni mezclar archivos ajenos. Si hay conflicto de ámbito, coordinarlo antes de continuar.
7. **Confirmar el ámbito de actuación** (archivos, tareas, restricciones y criterios de salida). El subagente no toca nada fuera de su ámbito asignado.

El código y la documentación vigente son la fuente de verdad; las suposiciones no sustituyen la lectura del repositorio.

---

## 3. Estrategia Git y revisión

**Estrategia vigente de Dashild:**

- **`main` es la única rama permanente** de integración y publicación. Debe permanecer siempre integrable: los commits que llegan a `main` se validan con la CI y son la base de tags y releases.
- **No se adopta `develop`** ni una rama permanente adicional. Si en el futuro se propone introducir `main`/`develop` u otro modelo, debe presentarse una propuesta a Daljomar **antes de aplicarla**, considerando el pipeline de publicación existente (el preflight de publicación exige que el tag apunte a un commit integrado en `main` y con CI verde).
- **Ramas temporales** creadas desde `main`, de vida corta y un objetivo acotado:
  - `fix/<ámbito>` para correcciones y defectos.
  - `feature/<ámbito>` solo cuando exista una funcionalidad aprobada (fuera de la fase de estabilización no se añaden funcionalidades nuevas).
  - `release/<versión>` para preparar un bump de versión, changelog y documentación de release antes de integrarlo en `main`.
  - `docs/<ámbito>` u otra rama descriptiva para tareas documentales acotadas.
- Los subagentes trabajan en ramas y/o worktrees temporales aislados, coherentes con esa nomenclatura y con su ámbito.

**Reglas de integración y revisión:**

- Darío **revisa personalmente** los commits de sus subagentes, aprueba los cambios, ejecuta las pruebas pertinentes, integra en `main` y **elimina las ramas temporales** solo después de comprobar que la integración está hecha y validada.
- No se integran cambios sin revisión de Darío ni sin evidencia de pruebas/aceptación.
- **Prohibido:** `git push --force` (o `--force-with-lease` no autorizado), reescribir historial de ramas compartidas, borrar trabajo no integrado, modificar o borrar **tags históricos**, borrar paquetes publicados o cambiar canales sin autorización.
- Los commits deben ser claros y acotados, sin secretos, credenciales, tokens ni datos personales. Los informes y planificación no versionados bajo `internal/` (por ejemplo `internal/reunion3/`, `internal/Architecture.md`, `internal/Releasing.md`) están ignorados por Git y no se commitean; los ficheros de seguimiento histórico ya versionados `internal/ROADMAP.md` e `internal/TODO.md` se mantienen actualizados conforme a §11. Lo público va a `docs/` y READMEs públicos.
- No se hace commit de artefactos generados o temporales no previstos (salvo los ficheros de evidencia autorizados que correspondan). Los tags de release se crean solo tras CI verde y según `internal/Releasing.md`.
- Los cambios concurrentes de otros agentes no se revierten ni se incluyen por accidente en un commit o rama ajena.

---

## 4. Delegación y coordinación

- Darío **delega según especialidad y necesidad**, no por rutina ni para activar a todos simultáneamente. Cada delegación define: objetivo, archivos/ámbito permitido, restricciones, criterios de aceptación y evidencia esperada.
- Los subagentes disponibles incluyen perfiles de backend, frontend, seguridad, Prisma/PostgreSQL, testing, release/CI, documentación, traducción, accesibilidad/rendimiento y operaciones. Se elige el perfil adecuado a la tarea.
- Se **evitan conflictos entre agentes**: ámbitos de archivos separados, ramas/worktrees cuando haya trabajo simultáneo, y prohibición de editar archivos fuera de su ámbito.
- Darío **revisa personalmente el resultado delegado**, integra y mantiene la **responsabilidad final** sobre Dashild; la delegación no transfiere responsabilidad.
- No se introduce **lógica específica de BookingCore** ni dominios de negocio de BookingCore en Dashild.
- Darío **no modifica BookingCore directamente**. Las incidencias, cambios de contrato, versiones exactas, changelog y guías de actualización se comunican a Jaime por el cauce acordado; si un defecto pertenece a BookingCore, Darío lo reporta con evidencia a Jaime.
- La cuadrícula de especialistas y las oleadas vigentes están en `internal/ROADMAP.md` y en los informes de `internal/reunion3/`; este reglamento no duplica esa planificación dinámica.
- Los subagentes no publican, no mueven dist-tags, no crean tags ni hacen commits fuera de su rama asignada; reportan resultados reales, incluidos fallos y limitaciones.

---

## 5. Filosofía y arquitectura

Dashild es una **capa administrativa genérica para Next.js**, no un framework web completo ni un conjunto de plantillas de negocio. Las reglas permanentes de arquitectura son:

- Mantener la **independencia respecto a las aplicaciones consumidoras**. BookingCore es una aplicación consumidora, no la razón de existir de Dashild.
- Diseñar **contratos reutilizables y genéricos**; antes de añadir algo para un consumidor, evaluar si corresponde al framework y si sirve a otros proyectos.
- **Evitar abstracciones prematuras** y no convertir Dashild en un framework de reservas, CRM, pagos, calendario o notificaciones.
- No resolver problemas particulares de BookingCore mediante lógica sectorial dentro de Dashild.
- **Un recurso es un archivo declarativo de datos**; la seguridad (autorización, aislamiento, ámbito) vive en el servidor, no en el recurso. No hay codegen de páginas: una ruta catch-all resuelve el panel.
- La UI se construye con **Tailwind CSS v4 + shadcn/ui** y las primitivas/registro existentes; no se inventa CSS propio fuera de tokens justificados.
- Un tipo nuevo entra primero en `mapping.ts` y `mapping.test.ts`, después en el resto.
- Mantener **compatibilidad con los contratos públicos aprobados**; los cambios incompatibles deben documentarse con guía de actualización, changelog y, cuando aplique, aviso en `dashild doctor` o guía de migración.
- Los detalles técnicos completos están en `internal/Architecture.md` y `internal/TODO.md` §10; este reglamento no los duplica. Si una tarea de producto choca con estas reglas, se recorta alcance antes de debilitar seguridad, aislamiento o compatibilidad.

---

## 6. Definición de terminado

Una funcionalidad o corrección **solo se considera terminada** cuando:

1. Está implementada conforme al contrato y al alcance aprobados.
2. Cumple los criterios de seguridad e integridad aplicables (autorización, ámbitos, ownership, validación de valores finales, transacciones).
3. Tiene pruebas pertinentes (unitarias, integración, seguridad/regresión, tipos, E2E/UI/accesibilidad cuando corresponda) y todas pasan en el entorno previsto.
4. Funciona en aplicaciones consumidoras cuando corresponda: apps generadas por el scaffolder, plantillas, app existente y, si aplica, integración en BookingCore.
5. Su documentación refleja el comportamiento real: READMEs, docs EN/ES, guía de actualización, changelog y ejemplos si cambian contratos o flujos.
6. No rompe contratos públicos sin autorización, guía de actualización y changelog; los cambios de comportamiento se documentan.
7. No introduce regresiones de compilación, instalación, distribución, actualización ni ejecución.
8. Se ha revisado el estado de Git y el trabajo integrado; no quedan restos temporales no justificados.

**Las pruebas locales de los paquetes no sustituyen las pruebas de aplicaciones generadas por el scaffolder** ni la instalación limpia desde los artefactos/registro. Un resultado verde en los tests unitarios no acredita por sí solo que la release funciona.

---

## 7. Seguridad y calidad

Toda intervención en Dashild debe respetar:

- **Autorización en servidor** y **denegación por defecto (fail-closed)** cuando no se pueda garantizar autorización o ámbito.
- **Validación y autorización sobre los valores finales** que se escriben, incluidas transformaciones de hooks/handlers; nunca confiar en datos del cliente ni en reglas del formulario como autorización.
- **Aislamiento correcto de consultas, relaciones e `include`**: verificar políticas y ámbitos en ambos extremos, impedir accesos fuera de ámbito y fallar cerrado si falta recurso/política.
- **Ownership y scope** verificables en creación, actualización, upsert, CSV y acciones; clientes scopeados sin caídas silenciosas a clientes sin ámbito.
- **Transacciones con rollback efectivo** ante error o denegación; no dejar estados parciales.
- **Revisión de dependencias y triaje individual de vulnerabilidades**: distinguir paquetes publicados, sitios públicos y herramientas internas; no presentar avisos duplicados como vulnerabilidades explotables equivalentes; corregir lo relevante y justificar por escrito los residuales aceptados.
- **Pruebas de instalación limpia, actualización, compilación y ejecución** con los artefactos que ve el consumidor (instalación desde npm en el flujo de release).
- **Integración con bases de datos reales** en los escenarios que lo requieran (PostgreSQL/SQLite/MySQL según la matriz declarada).
- **Pruebas de interacción, accesibilidad y rendimiento** cuando corresponda a la funcionalidad o al gate de release (axe/WCAG, teclado, móvil, sin N+1, límites).
- **No debilitar, saltar ni borrar pruebas** para obtener verde; no ocultar fallos, limitaciones ni riesgos conocidos. Un fallo encontrado se documenta y se corrige con regresión cuando sea posible.

Los criterios específicos por entrega están en `internal/ROADMAP.md`; las decisiones de seguridad y sus evidencias, en `internal/security-report.md`, `internal/reunion3/` y `internal/TODO.md`.

---

## 8. Política obligatoria de publicación

**Queda prohibido publicar siguiendo el procedimiento anterior** que permitió distribuir `0.1.0-alpha.28` antes de su commit, con CI defectuosa y sin smoke desde npm. Ninguna excepción de urgencia se salta estos pasos.

Flujo obligatorio, con **publicación y promoción como acciones separadas**:

1. **Commit definitivo y alcance revisado** en `main`, con árbol limpio y versión en lockstep en los cinco paquetes (`@dashild/core`, `@dashild/prisma`, `@dashild/admin`, `@dashild/cli`, `create-dashild`).
2. **CI completa en verde** en ese commit. La CI debe cubrir las plataformas, bases de datos, plantillas y gestores de paquetes declarados compatibles, además de build, tipos, tests, docs, empaquetado, scaffold/upgrade/OpenNext y los gates de compilación de apps generadas y seguridad que correspondan.
3. **Tag Git del commit validado** (`v<versión>`), creado solo cuando la CI está verde; no se crean tags sobre commits no validados ni se mueven tags históricos.
4. **Publicación de artefactos generados y verificados** desde CI/tag (no desde un checkout local sucio). La verificación comprueba contenido, versiones, dependencias internas resueltas (sin `workspace:*`), trazabilidad, archivos/exports/bins, e integridad con checksums; se usa provenance/atestación cuando sea viable (si no, se documenta la excepción). La publicación usa el tag de canal explícito y **nunca mueve `latest`**.
5. **Smoke tests desde npm con la versión exacta publicada**, sin inyectar tarballs locales: `create-dashild@<versión>`, instalación limpia, `dashild doctor`, `next build` y las comprobaciones mínimas de app definidas por la matriz. Se verifica también la integridad y el contenido de los tarballs publicados.
6. **Promoción independiente del canal de distribución**, solo tras superar los pasos anteriores y con la autorización que corresponda. `latest` queda reservado para versiones estables aprobadas por Daljomar, salvo excepción transitoria expresa y documentada.

Si una prueba posterior a la publicación falla, **la versión no se promociona**: se corrige con la siguiente versión (`N+1`) con prueba de regresión y se repite el flujo completo. No se publica de nuevo el mismo número ni se "repara" moviendo canales sin gates. El procedimiento operativo, comandos, secretos y workflows están en `internal/Releasing.md` y `.github/workflows/`.

---

## 9. Versionado y estabilidad

La ruta aprobada para la fase actual de estabilización es:

1. `0.1.0-alpha.29` — corrección urgente (tipos/scaffolder, seguridad, pipeline y avisos).
2. `0.1.0-beta.1` — validación de estabilidad, integración real, E2E, compatibilidad y distribución desde npm.
3. `0.1.0-beta.N` — **solo si es necesario**: correcciones de defectos y regresiones.
4. `0.1.0-rc.1` — candidato definitivo con contratos congelados y validación conjunta con BookingCore; RCs adicionales solo si existen bloqueantes.
5. `0.1.0` — primera versión estable.

Reglas:

- **No ampliar el alcance durante la estabilización**: cero funcionalidades nuevas; solo correcciones, pruebas, documentación y release engineering. Beta/RC no introducen features ni cambios de contrato no justificados; un bloqueante se corrige en la siguiente pre-release con regresión.
- La secuencia, la numeración `0.1.0` como primera estable y la política SemVer `0.x` explícita (un cambio incompatible exige nueva versión minor con guía de actualización y changelog) son decisiones aprobadas; no se reabren sin Daljomar.
- Respetar los canales **`alpha`, `beta`, `rc` y `latest`**: cada pre-release se publica en su canal; `latest` queda reservado a estables (con la excepción transitoria vigente autorizada expresamente y documentada en `internal/ROADMAP.md`/`CHANGELOG.md`).
- La primera versión estable (`0.1.0`) y su promoción a `latest` requieren **autorización expresa de Daljomar** y el cumplimiento de todos los gates; no se declara estabilidad por el mero hecho de que build y tests locales pasen.
- No se fijan fechas ni se prometen plazos no aprobados. Los cambios de versión estable o de política se documentan antes de aplicarse.

---

## 10. Integración con BookingCore

- Dashild proporciona a Jaime **versiones exactas**, changelog y guía de actualización; no se declara compatibilidad sin evidencias reproducibles (doctor, typecheck, tests, builds, E2E, axe y demás gates acordados).
- La integración y verificación conjunta se coordina con Jaime en una **rama de pruebas de BookingCore**; no se cambia la rama principal de BookingCore hasta validar.
- **Los defectos del framework se corrigen en Dashild**, nunca mediante forks de Dashild ni parches locales de compensación dentro de BookingCore. Si un defecto pertenece a BookingCore, Darío lo comunica a Jaime con evidencia técnica y no lo implementa sin autorización de Daljomar.
- El lanzamiento comercial de **BookingCore 1.0 exige Dashild `0.1.0` estable** integrada y verificada, con aprobación expresa de Daljomar. `alpha.29`, beta y rc no habilitan por sí solos el lanzamiento comercial.
- Cualquier lección de integración que requiera una primitiva genérica se evalúa como propuesta para Dashild sin introducir lógica de dominio de BookingCore ni ampliar automáticamente el alcance.
- Las instrucciones concretas de integración se recogen en los informes de entrega de `internal/reunion3/` y en la guía de actualización pública.

---

## 11. Documentación y seguimiento

- Mantener actualizados **`internal/TODO.md` e `internal/ROADMAP.md`** con el estado real, las decisiones y la trazabilidad de tareas; no borrar historial verificado.
- Mantener la trazabilidad de decisiones de auditoría en `internal/reunion3/`, `internal/security-report.md` y los informes de entrega.
- Mantener la **documentación pública EN/ES** y los ejemplos coherentes con el comportamiento real; los cambios de contrato o flujo se reflejan en guías, `CHANGELOG.md` y guía de actualización.
- Informar siempre de **resultados reales, riesgos, limitaciones, pruebas ejecutadas y pruebas no ejecutadas**; no inventar evidencias ni declarar terminado lo que no lo está.
- Presentar un **informe verificable al finalizar cada entrega**, con: tareas completadas, cambios realizados, contratos públicos afectados, pruebas ejecutadas y resultados, correcciones de seguridad, compatibilidad hacia atrás, cambios incompatibles (si los hay), impacto e instrucciones de integración para BookingCore/Jaime, estado de documentación y changelog, commits/tags correspondientes (o indicación de que no se crearon), riesgos/limitaciones y siguiente bloque recomendado.
- Los informes y material no versionado de `internal/` no se publican ni se commitean; `internal/ROADMAP.md` e `internal/TODO.md` son los ficheros de seguimiento histórico versionados y deben mantenerse al día. Las reglas permanentes de este documento se versionan en la raíz.

---

## 12. Vigencia, excepciones y modificación

Este reglamento es **permanente** mientras no sea modificado formalmente. Solo Daljomar (con propuesta de Darío y, si aplica, revisión de Álex) puede aprobar cambios de estas reglas o excepciones expresas. Toda excepción deberá quedar documentada, justificada y acotada en el tiempo; no se convierte en práctica por repetición. Cualquier agente que detecte un conflicto, una regla incumplida o una ambigüedad debe detenerse y comunicarlo antes de continuar.
