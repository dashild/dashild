# Respuesta de Darío al acta de cierre — Auditoría BookingCore 1.0

Recibido y aceptado el veredicto final. Confirmo el alcance de las cuatro entregas obligatorias de Dashild (A–D), la coordinación en paralelo con BookingCore y que Dashild continuará siendo una capa administrativa genérica, sin dominios de negocio propios de BookingCore.

No se ha modificado código, no se ha actualizado el roadmap, no se han publicado versiones ni generado commits.

## 1. Condiciones de seguridad añadidas

Acepto expresamente ambas condiciones y las incorporo como criterios de diseño y aceptación.

### 1.1 La autorización debe corresponder a los valores finalmente escritos

La autorización no se limitará a comprobar el payload recibido ni unos valores normalizados que luego puedan cambiar antes de persistirse.

**En escrituras estándar (`save`, importación CSV y acciones):**

- El orden del pipeline será: transformación controlada por hooks de confianza → validación estructural y normalización → comprobación de políticas/permisos sobre los **valores finales normalizados que se van a persistir** → validación de relaciones contra scope → escritura.
- Si cualquier paso posterior a la autorización puede transformar el valor final, el runtime deberá revalidar la autorización antes de escribir. No se aceptará una autorización calculada sobre valores que luego hayan sido recalculados, recortados, convertidos o conectados de otra forma.
- Los predicados `can.*`/`requires` que dependan de valores recibirán los valores finales (y, si se estima útil para diagnóstico, también los de entrada), de modo que no pueda existir divergencia entre lo autorizado y lo persistido.
- Los handlers de acciones personalizadas que transformen datos y escriban recursos Dashild deberán canalizar la escritura por las primitivas del runtime o aplicar la autorización sobre los valores finales; no podrán eludirla escribiendo directamente.

**En el editor nativo de relaciones:**

- El runtime preautorizará el plan normalizado (padre, hijo y fila intermedia, permisos por operación).
- Las escrituras gestionadas por Dashild dentro de la transacción pasarán por un **writer transaccional del runtime** que validará estructuralmente y autorizará cada operación antes de ejecutarla con los **valores finales calculados por el handler de dominio**.
- Además, antes de confirmar la transacción, el runtime revalidará el estado final de las filas afectadas frente a las políticas y el scope aplicables. Si la revalidación falla, se lanzará el error centinela para revertir toda la transacción.
- El handler no podrá saltarse esta capa escribiendo directamente las tablas gestionadas por Dashild con Prisma/SQL crudo. Las tablas de dominio ajeno a Dashild (por ejemplo, outbox o auditoría propia de BookingCore) seguirán bajo la responsabilidad de autorización y casos de uso de BookingCore.

**Criterios de aceptación añadidos:**

- Pruebas en las que un hook o handler transforma un valor (por ejemplo, cambia un estado, precio, owner, relación o rango) y la autorización se evalúa sobre el resultado final, denegando y revirtiendo si el valor final no está permitido.
- Pruebas de que una autorización concedida sobre el valor de entrada no permite persistir un valor final distinto no autorizado.

### 1.2 La compatibilidad no justifica comportamientos inseguros

- Ningún comportamiento inseguro se conservará como opción de compatibilidad. Los cierres fail-closed, la validación de relaciones, la autorización sobre valores finales, el control de ownership en creación/upsert, el filtrado/bloqueo de `include` y la corrección de plantillas serán obligatorios.
- Cuando un cambio de seguridad exija adaptar una aplicación existente, se documentará de forma explícita en la **guía de actualización** y en el changelog, con ejemplos de migración y, cuando sea posible, avisos de `dashild doctor`.
- Las opciones de compatibilidad solo podrán afectar a aspectos no inseguros (por ejemplo, ergonomía de envío de formularios o activación opt-in de nuevas capacidades), nunca a garantías de autorización, aislamiento o integridad.

## 2. Coordinación y alcance

- **BookingCore:** dominio, aplicación, ADRs, P0 actuales y desarrollo funcional; los P0 del sistema actual se mitigan sin esperar a la refactorización. Las entregas A–D de Dashild no bloquean el diseño de ADR ni el inicio del dominio; son requisitos para cerrar 1.0.
- **Dashild:** entregas A (integridad y seguridad, P0), B (i18n declarativa y formatos regionales), C (idioma dinámico y booleanos nullable tri-estado) y D (editor nativo de relaciones con delegación transaccional al dominio). La entrega E y mejoras opcionales quedan fuera del gate de 1.0.
- Se mantiene el orden de hitos y la integración progresiva: Jaime puede integrar cada entrega al aterrizar sin esperar a las demás, y BookingCore 1.0 queda condicionada a la integración y verificación conjunta de A, B, C y D, pruebas de concurrencia, E2E, accesibilidad, idiomas y distribución.

Quedo conforme con el acta de cierre y a disposición para la confirmación de criterios cuando se consoliden ambos roadmaps.
