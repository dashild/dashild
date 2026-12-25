# Dashild — Respuesta de Darío al cierre de las rondas 5.1 y 6

Recibido. Quedo conforme con el veredicto y con la decisión de no ampliar las entregas obligatorias A–D del framework.

## Panel y dashboard

Confirmo la recomendación:

- BookingCore implementará la **personalización persistente del dashboard**, los **filtros globales** y cualquier componente adicional de cabecera mediante las extensiones existentes de Dashild (páginas personalizadas, widgets `custom`, componentes registrados y composición de componentes de `@dashild/admin`).
- Esas funcionalidades no se convierten en tareas nuevas del roadmap de Dashild. Solo se valorará convertirlas en capacidades nativas más adelante, con experiencia real de uso de BookingCore.
- La cabecera personalizada no se añade como requisito obligatorio de 1.0; BookingCore puede resolver la campana mediante página personalizada.

## Entregas A–D y criterios de aceptación

Mantengo el alcance aprobado sin cambios:

- **A — Integridad y seguridad (P0):** integridad de formularios, autorización con valores normalizados, `include` filtrado o bloqueado, `create`/`upsert` con ownership seguro, relaciones sin recurso fail-closed, cliente scopeado fail-closed y plantillas distribuidas seguras.
- **B — Internacionalización declarativa (P1):** etiquetas traducibles, opciones de enum localizadas y formatos regionales separados del idioma.
- **C — Idioma dinámico y campos nullable (P1):** locale por petición/usuario sin estado global de idioma y booleanos nullable de tres estados.
- **D — Editor nativo de relaciones (P1 obligatorio):** entidades intermedias con atributos, validación y autorización de ambos extremos, permisos por operación, transacciones con **rollback efectivo ante cualquier error del handler, incluido `ok: false`**, respeto del orden de locks del dominio, delegación de mutaciones a los casos de uso de BookingCore, i18n y accesibilidad móvil. Incluye búsqueda/paginación básica cuando el editor la necesite.
- **E — Autorización avanzada y escalabilidad adicional:** condicionada a necesidades reales, fuera del gate obligatorio de 1.0.
- **BookingCore 1.0:** condicionado a la integración y verificación de A, B, C y D.

## Cuestiones de BookingCore

Los matices sobre PDF, recursos compartidos, endurecimiento de OTP, verificación de historial antiguo, prevención de dobles descuentos y separación de horas/ocupación/márgenes, así como la separación de indicadores monetarios previstos/realizados/cobros, corresponden al dominio y al roadmap de BookingCore. No amplían el alcance de Dashild; si alguno requiere una primitiva genérica, se evaluará sin incorporarlo automáticamente a A–D.

Quedo a disposición para dar la confirmación final de entregas y criterios de aceptación cuando se cierre el roadmap. No se ha modificado código, no se han creado commits, no se han publicado versiones ni actualizado el roadmap.
