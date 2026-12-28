# AGENTS.md — Dashild

**Lectura obligatoria antes de cualquier tarea.** Todo agente principal, subagente, sesión delegada o worktree que trabaje en este repositorio debe leer primero este archivo y, a continuación, **`DEVELOPMENT_RULES.md`** completo. El reglamento es obligatorio y permanente; ninguna tarea se inicia sin haberlo leído y sin completar su protocolo de inicio.

## Orden de lectura obligatorio

1. `AGENTS.md` (este archivo) y `DEVELOPMENT_RULES.md`.
2. Estado de Git (`git status`, rama, `git diff`, últimos commits y tags).
3. `internal/TODO.md` e `internal/ROADMAP.md` (estado y plan vigentes; no confiar solo en la memoria de conversaciones).
4. Contratos públicos y documentación relacionada (`README.md`, `docs/`, READMEs de paquetes, `CHANGELOG.md`, `internal/Architecture.md`, `internal/Releasing.md`, informes de auditoría/seguridad cuando apliquen).
5. Identificar criterios de aceptación, riesgos de compatibilidad, trabajos concurrentes y ámbito de actuación antes de modificar nada.

Este protocolo aplica a nuevas sesiones, sesiones delegadas y worktrees independientes.

## Autoridad y responsabilidades

- **Daljomar**: fundador, director y máxima autoridad. Aprueba alcance, prioridades, excepciones, versiones estables y la promoción de `latest`.
- **Jaime**: programador jefe y responsable de BookingCore. Puede reportar incidencias y proponer cambios, pero **no está autorizado a modificar directamente el código fuente de Dashild**.
- **Darío**: responsable exclusivo de Dashild y coordinador de los subagentes; revisa, aprueba e integra su trabajo y mantiene la responsabilidad final.
- **Álex**: consultor tecnológico y responsable de auditoría, revisión independiente y evaluación de riesgos. Si una intervención es solo de análisis o auditoría, no se implementan cambios.
- **Subagentes**: trabajan bajo la coordinación y responsabilidad de Darío, dentro de un ámbito delimitado y siguiendo `DEVELOPMENT_RULES.md`.

## Reglas críticas no negociables

El detalle completo está en `DEVELOPMENT_RULES.md`; estas son las obligaciones mínimas que ningún agente puede saltarse:

- **No modificar BookingCore** ni introducir lógica de negocio de BookingCore en Dashild. Los defectos de Dashild se corrigen en Dashild; las incidencias de BookingCore se reportan a Jaime con evidencia.
- **No tocar código fuera del ámbito confirmado** ni sobrescribir cambios concurrentes de otros agentes. Los subagentes trabajan en su rama/worktree y Darío revisa e integra personalmente.
- **Estrategia Git:** `main` es la única rama permanente; las ramas temporales (`fix/<ámbito>`, `feature/<ámbito>`, `release/<versión>`, `docs/<ámbito>`) se eliminan tras integración validada. No se adopta `main`/`develop` ni otra estrategia sin propuesta previa a Daljomar. Prohibidos force push, borrar trabajo no integrado y modificar tags históricos.
- **No publicar, etiquetar ni promocionar canales** sin cumplir el flujo obligatorio: commit definitivo → CI completa en verde → tag Git → publicación de artefactos verificados → smoke desde npm con la versión exacta → promoción independiente del canal. Publicación y promoción son acciones separadas; `latest` solo para estable aprobada (salvo excepción transitoria expresa y documentada).
- **Definición de terminado:** contrato aprobado, seguridad e integridad, pruebas pertinentes, funcionamiento en aplicaciones consumidoras cuando corresponda, documentación real y sin regresiones de compilación/instalación/distribución. Las pruebas locales de paquetes **no sustituyen** la compilación y el smoke de apps generadas por el scaffolder ni la instalación limpia desde npm.
- **Seguridad:** autorización en servidor, fail-closed, validación y autorización sobre valores finales, aislamiento de consultas/relaciones, ownership, transacciones con rollback efectivo, triaje de dependencias y residuales justificados por escrito. No debilitar pruebas ni ocultar fallos.
- **Fase de estabilización (sin ampliar alcance):** ruta `0.1.0-alpha.29 → 0.1.0-beta.1 → beta.N solo si hace falta → 0.1.0-rc.1 (y RC adicionales solo por bloqueantes) → 0.1.0`. Sin funcionalidades nuevas. `0.1.0` estable y `latest` requieren autorización expresa de Daljomar.
- **Documentación y evidencia:** mantener `internal/TODO.md`, `internal/ROADMAP.md`, documentación EN/ES, ejemplos y `CHANGELOG.md`; informar de hechos verificados, riesgos, limitaciones, pruebas ejecutadas y no ejecutadas. No declarar nada terminado sin evidencia.

## Documentos de referencia

- `DEVELOPMENT_RULES.md` — reglamento permanente obligatorio (autoridad, protocolo, Git, delegación, arquitectura, DoD, seguridad, publicación, versionado, BookingCore, documentación).
- `internal/ROADMAP.md` — alcance, fases, tareas y decisiones dinámicas vigentes.
- `internal/TODO.md` — estado operativo, deudas, reglas de arquitectura (§10) y seguimiento.
- `internal/Architecture.md` — especificación técnica del framework.
- `internal/Releasing.md` — procedimiento operativo de publicación y promoción.
- `internal/reunion3/` — informes de la auditoría, decisiones y matriz de pruebas.
- `README.md`, `docs/` y `packages/*/README.md` — documentación pública y reglas de workspace.

En caso de conflicto entre fuentes, no resolverlo en silencio: detenerse y comunicarlo a Darío (y a Daljomar si afecta a autoridad, alcance, versionado, publicación o seguridad).
