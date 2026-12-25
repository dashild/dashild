# Dashild — Valoración de la propuesta de versiones

**Autor:** Darío  
**Alcance:** análisis de estrategia de versiones. No se ha modificado código, roadmap, documentación pública ni se han generado commits o publicado versiones.

## 1. Valoración general

Estoy de acuerdo con la dirección de la propuesta: **no declarar una versión estable antes de corregir los problemas de seguridad e integridad identificados**. Sería incoherente con la auditoría publicar una estable con autorización sobre valores crudos, fallos de aislamiento en relaciones/includes, ownership no verificado o formularios que alteran datos no modificados.

También estoy de acuerdo en **abandonar alpha como canal permanente** para pasar a una progresión `alpha → beta → rc → estable`:

- **alpha**: correcciones críticas y cambios de contrato todavía en curso;
- **beta**: seguridad e integridad verificadas y API en estabilización, con nuevas entregas funcionales opt-in;
- **rc**: sin cambios funcionales previstos, solo corrección de bloqueantes;
- **estable**: todas las entregas obligatorias integradas y verificadas.

Los números concretos son orientativos y no deben convertirse en compromisos de fecha. La secuencia propuesta me parece correcta.

## 2. Secuencia recomendada y gates

| Versión orientativa | Contenido | Gate de salida |
|---|---|---|
| `0.1.0-alpha.22` | Estado actual | Punto de partida publicado |
| `0.1.0-alpha.23` | Parche crítico de seguridad (DSH-A-04..A-07 y documentación/migración imprescindible) | Correcciones de seguridad aisladas, probadas y publicables sin esperar formularios; guía de actualización y changelog claros |
| `0.1.0-alpha.24` | Finalización de DSH-A: integridad de formularios, paridad `ResourceForm`/`PageForm`, pruebas completas, doctor y docs (DSH-A-01..A-08) | Toda la suite de seguridad e integridad de DSH-A en verde; sin P0 abiertos conocidos |
| `0.1.0-beta.1` | Primera versión con seguridad e integridad verificadas | DSH-A completo y estable; API base congelada salvo adiciones justificadas; `smoke` y upgrade verificados; no se admite compatibilidad que preserve comportamiento inseguro |
| `0.1.0-beta.N` | DSH-B, DSH-C y DSH-D de forma progresiva | Cada entrega entra con sus criterios de aceptación, pruebas y guía de integración; opt-in y compatible con la app que no la active |
| `0.1.0-rc.1` | Candidato a estable con A–D integradas | Sin cambios funcionales previstos; solo corrección de bloqueantes; integración y pruebas conjuntas con BookingCore; documentación bilingüe y distribución verificadas |
| `0.1.0` | Primera versión estable propuesta | Sin bloqueantes abiertos, upgrade desde alpha/beta documentado, gates completos y aprobación de Daljomar |

Consideraciones sobre los cortes:

- **alpha.23 debe ser un parche sanitario, no una acumulación de cambios funcionales.** Conviene incluir solo lo necesario para cerrar los fallos críticos y sus pruebas/documentación. Si algunos arreglos de seguridad pueden separarse con bajo riesgo, pueden ir en parches sucesivos; no se debe retrasar un fallo explotable esperando a completar todo DSH-A.
- **alpha.24 es un buen punto de control documental**, pero beta.1 podría absorberlo si el equipo prefiere reducir publicaciones. Lo importante no es el número, sino que beta.1 no salga hasta que DSH-A esté completo y verificado.
- **beta.N debe alojar DSH-B, C y D**, cada una de forma incremental y opt-in. No hace falta que BookingCore active toda B/C/D para validar una beta; Jaime puede integrar por partes.
- **rc.1 no debe ser una beta renombrada.** Solo debe abrirse cuando no haya trabajo funcional obligatorio pendiente y el foco sea estabilizar, documentar y verificar con BookingCore.

## 3. BookingCore como campo de pruebas real

La idea es valiosa: BookingCore ejercitará relaciones con atributos, permisos específicos por operación, transacciones, autorización final, i18n, formularios complejos y rendimiento real. Eso permitirá detectar problemas que las pruebas unitarias no cubren.

Condiciones para hacerlo sin convertir a BookingCore en un beta inestable:

- BookingCore debe fijar versiones exactas o lockfile de los paquetes Dashild; no debe actualizar automáticamente a cualquier prerelease.
- Cada beta de Dashild se prueba primero en una rama/entorno de integración de BookingCore; solo se adopta en la rama principal cuando sus pruebas conjuntas pasan.
- Un hallazgo P0 en una beta se corrige en el siguiente prerelease (`beta.N+1`), con prueba de regresión y nota de actualización; no se espera a una release posterior.
- Las pre-releases deben publicar sus propios tarballs/tags (por ejemplo `alpha`, `beta`, `rc`) sin mover `latest` a una versión estable inexistente. El paso a `latest` estable se hace solo con la versión final aprobada.
- Los cambios incompatibles necesarios por seguridad se documentan y no se aplazan por estar en beta; las adiciones de B/C/D deben ser opt-in para no romper la base de DSH-A.

## 4. Observación sobre semver y “0.1.0 como primera versión estable”

La propuesta cierra con `0.1.0` como primera versión estable. Conviene que Daljomar y Jaime lo tengan presente como decisión explícita de producto/versionado:

- En **SemVer**, las versiones `0.y.z` son de desarrollo inicial y la convención habitual reserva `1.0.0` para el compromiso de API estable. Muchas herramientas y consumidores interpretan `0.x` como potencialmente incompatible.
- Si el compromiso con BookingCore 1.0 y con otros consumidores es de **estabilidad de API**, mi recomendación técnica es que la primera estable sea `1.0.0` (o una decisión futura equivalente), dejando toda la línea `0.1.0-alpha/beta/rc` como pre-releases hasta ese punto.
- Si Daljomar decide que la primera estable comercial de Dashild se publique como `0.1.0` y así se documenta en la política del proyecto, no hay impedimento para hacerlo, pero conviene no prometer “API estable bajo semver” y avisar a los consumidores de que `0.x` no sigue la convención de `1.0`.

No es un impedimento para la secuencia propuesta; es una decisión de política de versionado que debe quedar escrita antes de mover `latest`.

## 5. Efecto documental

Cuando se apruebe la política, habrá que reflejar en la documentación de planificación:

- el paso de `alpha` a `beta` tras DSH-A y de `beta` a `rc`/estable tras DSH-B/C/D;
- los gates de release por hito;
- la recomendación de versiones fijadas para consumidores de pre-releases;
- la guía de actualización de alpha.22 → alpha.23 (seguridad) y de la línea beta/rc.

Este análisis no modifica todavía `internal/ROADMAP.md` ni `internal/TODO.md`; queda a la espera de la decisión final de Daljomar sobre la nomenclatura estable (`0.1.0` o `1.0.0`).
