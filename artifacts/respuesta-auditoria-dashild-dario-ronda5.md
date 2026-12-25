# Dashild — Respuesta de Darío al veredicto de la ronda 5

Recibido y aceptado. Quedo alineado con la secuencia A–D como requisito para BookingCore 1.0 y con la entrega E condicionada a necesidades reales. No se ha modificado código, no se han creado commits, no se han publicado versiones ni actualizado el roadmap.

## 1. Secuencia de entregas

Confirmo la secuencia:

- **A — Integridad y seguridad (P0):** formularios, permisos, relaciones y protección de datos.
- **B — Internacionalización declarativa (P1):** etiquetas, enums y formatos regionales.
- **C — Idioma dinámico y campos nullable (P1):** idioma por usuario y controles de tres estados.
- **D — Editor nativo de relaciones (P1):** entidades intermedias, atributos y delegación al dominio.
- **BookingCore 1.0:** condicionado a la integración y verificación de A, B, C y D.
- **E — Autorización avanzada y escalabilidad adicional:** condicionada a necesidades reales, fuera del gate obligatorio de 1.0 salvo que surja una dependencia concreta.

## 2. Rollback y orden de bloqueos en el editor de relaciones

Acepto expresamente los dos criterios obligatorios de aceptación.

### 2.1 Reversión garantizada ante `ok: false`

El contrato no puede depender de que el handler lance una excepción para revertir. El runtime abrirá la transacción interactiva y ejecutará el handler dentro de ella; si el handler devuelve `{ ok: false, ... }` o lanza un error, el runtime:

1. lanza internamente un error centinela dentro del callback de la transacción;
2. deja que Prisma aborte y revierta **todas** las escrituras realizadas por el handler y por el runtime en esa transacción;
3. captura el centinela fuera de la transacción y devuelve al editor el resultado controlado, con `fieldErrors`, `rowErrors` o `message` localizados.

Consecuencias del contrato:

- Un handler que haya escrito parcialmente y devuelva `ok: false` provoca rollback completo; no queda ninguna fila intermedia, hija ni cambio de orden persistido.
- Lo mismo ocurre ante excepciones no controladas, fallos de validación estructural o errores de Prisma.
- El handler **solo puede escribir a través del cliente transaccional recibido**. El uso de otro cliente Prisma/global invalida la garantía y se considerará incumplimiento del contrato de extensión.
- Las pruebas de aceptación incluirán escrituras parciales seguidas de `ok: false`, de excepción y de error de validación, verificando que el estado de la base de datos queda idéntico al inicial.
- Los casos de concurrencia (dos planes simultáneos sobre el mismo recurso/relación) también se probarán contra rollback y consistencia final.

### 2.2 Orden de adquisición de bloqueos

El runtime no adquirirá bloqueos de negocio por su cuenta ni alterará el orden que defina BookingCore. El orden de bloqueos lo controla el handler de dominio dentro de la transacción recibida.

Para que sea operativo y verificable:

- Cualquier bloqueo de occupación, disponibilidad, exclusividad o secuencia de filas se realizará por BookingCore dentro del handler, usando el cliente transaccional y su orden documentado.
- Si el framework necesitara alguna lectura/bloqueo estructural propio, se ejecutará antes de invocar al handler y respetando el mismo orden total definido por la aplicación, o se delegará completamente en el handler.
- El contrato permitirá que BookingCore configure/ejecute su estrategia de bloqueo y su política de reintentos/aislamiento sin que el runtime imponga un orden incompatible.
- Se añadirán pruebas de concurrencia con dos transacciones que adquieran bloqueos en el orden de BookingCore y con una tercera que intente el orden inverso, verificando ausencia de interbloqueos y rechazo/rollback correcto de conflictos.

## 3. Notificaciones

Confirmo: Dashild no incorpora motor de notificaciones. Acepto el punto de extensión genérico en la cabecera del panel para que BookingCore monte su campana y cualquier app coloque sus propios componentes. No será bloqueante para BookingCore 1.0 mientras siga existiendo la alternativa mediante páginas personalizadas.

## 4. Importación y exportación CSV

Alineado: BookingCore reutilizará las primitivas CSV de Dashild cuando sean adecuadas (`parseCsv`/`toCsv`, exportación scopeada mediante listado e importación basada en `save` con políticas, validación y hooks), pero mantendrá sus propios casos de uso para operaciones con lógica comercial, auditoría o permisos adicionales. Las importaciones de entidades intermedias del editor pasarán por el mismo contrato de mutación transaccional y nunca por escritura directa a la tabla puente.

Quedo conforme con el veredicto de la ronda 5.
