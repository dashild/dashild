# Dashild — TODO operativo

**Actualizado:** 29 de diciembre de 2026
**Versión base verificada:** `0.1.0` estable **publicada y promovida a `latest`** (tag `v0.1.0`, commit `812e249`); `rc`=`0.1.0-rc.3`, `beta`=`0.1.0-beta.1`, `alpha`=`0.1.0-alpha.29`; `latest`=`0.1.0` (R3-09 cerrado)
**Fuente de verdad:** `vision.md` (producto), `Architecture.md` (técnico), `spike.md` (validación), `ROADMAP.md` (plan consolidado de auditoría BookingCore 1.0).
Este archivo conserva el historial verificado y las deudas operativas; `ROADMAP.md` define las entregas nuevas DSH-A a DSH-E, tareas, dependencias y criterios de aceptación.

**Leyenda**

- `[x]` hecho **y verificado** (build, test o ejecución real).
- `[~]` en curso o hecho a medias.
- `[ ]` pendiente.
- `→` criterio de aceptación del spike que cubre (`spike.md` §19).

---

## Siguiente paso

**Fase de estabilización aprobada tras la auditoría del 28/12/2026.** DSH-A..E siguen completas, pero `0.1.0-alpha.28` quedó rechazada como base de beta (scaffold que no compila, CI rojo, `tar` vulnerable) y se decidió una secuencia `0.1.0-alpha.29` (corrección) → `0.1.0-beta.1` → `beta.N` si hace falta → `0.1.0-rc.1` → `0.1.0` estable (semver `0.x`, aprobación expresa de Daljomar).

- **Postpublicación de `0.1.0` estable (29/12/2026):** `0.1.0` quedó **publicada y promovida a `latest`** en los cinco paquetes (`@dashild/core`, `@dashild/prisma`, `@dashild/admin`, `@dashild/cli`, `create-dashild`) desde el tag `v0.1.0` sobre el commit `812e249` (`812e249b9488026acd0afc9e66bd8b8530d7fd00`). CI `ci.yml` run `52587841449` sobre `812e249`: **success 18/18** (check, hydration, integration-db, opennext, upgrade alpha.29/beta.1 y 12 scaffold); tests **334/334** (141 core + 83 cli + 42 create-dashild + 61 admin + 7 prisma), release tooling 3/3, `api:surface` OK, audit prod/full 0 avisos, docs/Pagefind. `publish.yml` run `52588555067` (`tag=v0.1.0`, `channel=stable`, `provenance=true`): success `preflight`, `build` sin OIDC, `publish` con OIDC y `smoke`; tarballs 5/5 en `staging-0-1-0`; `verify-release --version 0.1.0 --tag staging-0-1-0` 5/5; `npx create-dashild@0.1.0 --version` = `0.1.0`; provenance SLSA v1 en 5 paquetes con `gitCommit 812e249...` y workflow `.github/workflows/publish.yml`. `release-matrix.yml` run `52589561164` **antes de la promoción** (`version=0.1.0`, `tag=staging-0-1-0`): **success 60/60** = 48 scaffolds desde npm exacto + 10 upgrades (`alpha.29`, `beta.1`, `rc.1`, `rc.2`, `rc.3` × npm/pnpm, incluido `0.1.0-rc.3 → 0.1.0`) + `verify` + `declare`. `promote.yml` run `52590728838` (`version=0.1.0`, `tag=latest`, confirmación literal, entorno `npm-latest` aprobado por revisor `daljo25` tras verificar gates): success `verify` y `promote`. Canales verificados tras la promoción en los 5 paquetes: **`latest`=`0.1.0`**, `rc`=`0.1.0-rc.3`, `beta`=`0.1.0-beta.1`, `alpha`=`0.1.0-alpha.29`; `verify-release --version 0.1.0 --tag latest` 5/5; `npx create-dashild@latest --version` = `0.1.0`. Instalación limpia desde `latest`: `npx --yes create-dashild@latest app-stable --template demo --database sqlite --pm npm --no-git --yes` OK, `dashild.json` `stackVersion: 0.1.0`, dependencias `@dashild/*: 0.1.0` y overrides; `npm run dashild -- doctor` 0 errores/0 avisos en 3 recursos demo; `npm run build` OK. Staging tags pendientes de retirada manual con 2FA/OTP (403 con token CI): `staging-0-1-0`, `staging-0-1-0-rc-3`, `staging-0-1-0-rc-2`, `staging-0-1-0-rc-1` y `staging-0-1-0-beta-1` (no afectan a canales). Sin cambios funcionales respecto a RC.3; `0.1.0` incluye la corrección de hidratación de RC.3, el diagnóstico de overrides de Prisma en `doctor` de RC.2 y docs Astro 7/audit 0; sin migraciones ni cambios incompatibles; limitaciones residuales documentadas (autofill/no-JS/CLS, apps anteriores a RC.3 conservan auth antigua, cobertura E2E parcial).
- **Cierre R3-09 (29/12/2026):** `latest` ya no apunta a `0.1.0-alpha.28`; resuelve a `0.1.0` en los cinco paquetes. Se retiran los avisos de `latest` temporal en README/docs/CHANGELOG; `0.1.0-alpha.28` permanece solo como histórico en `CHANGELOG.md`.
- **Aceptación final `0.1.0` (29/12/2026):** BookingCore integró RC.3 en `origin/develop` `1985ed7` (`5131536`, `42d60a4` gate auth propia, `d0fbbeb` upgrade rc.3, `6659aca` BC-OPT-01 integrado) con validaciones locales y CI `52582405949` en verde (unit 256/256, integración 143/143, E2E 53 passed / 2 skipped, cross-browser 2/2, reference-node, builds); `dashild doctor` 0/0; sin incompatibilidades, parches locales ni defectos atribuibles a Dashild. Daljomar y Álex aceptaron y autorizaron `0.1.0`.
- **Política confirmada por Daljomar:** Dashild permanece en la serie `0.x` hasta madurez suficiente para `1.0`; `0.1.0` es la primera estable y no cierra definitivamente la arquitectura; BookingCore es la app de referencia. `0.1.x`: correcciones, seguridad y mantenimiento compatible; nuevas funcionalidades relevantes en minors posteriores; cambios incompatibles documentados con guía de actualización; no iniciar nuevo roadmap funcional sin autorización; incidencias de BookingCore evaluadas por impacto y prioridad.
- R3-09: **cerrado** el 29/12/2026 con la promoción de `0.1.0` a `latest`; la excepción temporal ya no existe.
- `0.1.0-alpha.29` quedó publicada en el canal `alpha` (2026-12-28) tras CI verde, verificación de artefactos y smoke de instalación limpia desde npm; no se promociona a `latest`.
- `0.1.0-beta.1` quedó **publicada en el canal `beta`** el 2026-12-28 en los cinco paquetes (`@dashild/core`, `@dashild/prisma`, `@dashild/admin`, `@dashild/cli`, `create-dashild`), desde el tag `v0.1.0-beta.1` sobre el commit `88b9948`. CI `ci.yml` run `52347768313` en verde en todos los jobs (check, integration-db, OpenNext, upgrade y 12 scaffolds); `publish.yml` run `52348424677` correcto (preflight, staging y smoke, tarballs verificados en `staging-0-1-0-beta-1`); `promote.yml` run `52350037916` con job `verify` correcto (incluido smoke npm exacto con scaffold) y job `promote` que añadió `beta` y verificó que apunta a `0.1.0-beta.1` en los 5 paquetes. El paso final de borrado del staging tag devolvió 403 por restricción de npm para tokens con bypass 2FA: no afecta a `@beta`; `staging-0-1-0-beta-1` queda pendiente de retirada manual con 2FA/OTP. `latest` sigue en `0.1.0-alpha.28` (R3-09) y `alpha` en `0.1.0-alpha.29`.
- Verificación beta.1: E2E local con 22 passed / 0 failed / 2 skipped justificados / 4 observaciones por combinación EN/ES × claro/oscuro (`internal/reunion3/e2e-admin-beta1.md`); A1–A5 corregidos; upgrade local `alpha.29 → beta.1` con `dashild doctor` 0 errores y `next build` OK; job `upgrade` de CI en verde. No se declara conformidad WCAG completa.
- Oleada 2 para `beta.1`: integración real con bases de datos, E2E/axe de interacción, compatibilidad de tipos/exportaciones y validación conjunta con BookingCore. No hay funcionalidades nuevas en el alcance.
- Deuda diferida post-beta.1: A6–A12 (accesibilidad P2) y R1–R8 (rendimiento P2/P3) documentados en `internal/ROADMAP.md` §12 y en §9.1 de este archivo. A6/A7/A9/A10/A12 y los puntos A13 de toast/breadcrumb se corrigen en la preparación de RC.1; A8, A11 y el resto de A13 quedan como deuda post-0.1.0. Los R* no se optimizan sin medición/perfilado previo que justifique el cambio.
- **Preparación RC.1 (28/12/2026, sin bump ni publicación; histórico):** completadas las revisiones de accesibilidad (`internal/reunion3/rc1-accesibilidad-revision.md`), seguridad (`rc1-seguridad-revision.md`), procedimiento de release (`rc1-procedimiento-release.md`) y matriz de cierre (`rc1-matriz-cierre-aceptacion.md`). Integrado en `main` en commits `02b8dc1`, `b1e3e6a` y `95608a9` (CI run `52359040610` verde, 17 jobs): corregidos A6, A7, A9, A10, A12 y los puntos A13 de toast/breadcrumb con tests (admin 57/57; suite total 320/320; release tooling 3/3); `bump-version.mjs` deja de reescribir el README histórico de create-dashild y tiene test de regresión; `publish.yml` admite versión estable solo por `channel=stable` hacia staging y separa `build` (sin OIDC) de `publish`; `promote.yml` valida tag/CI del commit etiquetado, hace checkout de ese SHA y usa entornos protegidos `npm-release`/`npm-latest` (revisor `daljo25` en `npm-latest`); CI prueba upgrade también desde `0.1.0-beta.1`; añadidos `release:stable` y `pnpm test:release-tooling`; `smoke-matrix` acepta perfiles `rc`/`stable` y fuentes de upgrade `alpha.29`/`beta.1`. E2E RC.1 en app generada demo EN/ES×dark (22 y 25 passed, 0 failed) y fixture shop (A7/A9 Phone/Color: 6 passed, 0 failed; `rc1-e2e-a11y.md`). No se movió ningún canal en la preparación. **Pendiente histórico de RC.1/0.1.0:** autorización expresa de Daljomar, rama/pruebas de integración de BookingCore con `0.1.0-beta.1`, matrices completas 48 combinaciones Node 22/26 y `--registry`/upgrade beta.1→rc.1, re-auditoría de los 21 avisos `docs` y aprobación de su aceptación temporal por Daljomar (más condición Astro 7/AVX2 antes de 0.1.0), retirada manual de `staging-0-1-0-beta-1` por mantenedor con 2FA/OTP, y gates documentales de release RC.1/estable. (Superado por la publicación de RC.1 y el cierre BookingCore; ver siguientes viñetas.)
- **Publicación RC.1 (28/12/2026):** `0.1.0-rc.1` quedó **publicada y promovida al canal `rc`** en los cinco paquetes (`@dashild/core`, `@dashild/prisma`, `@dashild/admin`, `@dashild/cli`, `create-dashild`) desde el tag `v0.1.0-rc.1` sobre el commit `f97aa4a`. CI `ci.yml` run `52387109296` en success en los 17 jobs (`check`, `integration-db`, `opennext`, `upgrade` desde `0.1.0-alpha.29` y `0.1.0-beta.1`, y 12 `scaffold`). `publish.yml` (nuevo flujo `Publish release`) run `52387742472` success en `preflight`, `build` sin OIDC/secretos, `publish` con OIDC/staging y `smoke`; tarballs verificados en `staging-0-1-0-rc-1`; verificación local independiente 5/5 y smoke `create-dashild@0.1.0-rc.1 --version` OK. `promote.yml` run `52389040435` success en `verify` (validó tag/CI/checkout del SHA etiquetado y smoke npm exacto con scaffold) y `promote` (añadió `rc` y verificó que apunta a `0.1.0-rc.1` en los 5 paquetes; registró dist-tags previos). El borrado del staging tag volvió a dar 403 por restricción de npm para tokens con bypass 2FA; quedan pendientes de retirada manual `staging-0-1-0-rc-1` y `staging-0-1-0-beta-1` (no afecta a `@rc` ni `@beta`). Canales: `rc`=`0.1.0-rc.1`, `beta`=`0.1.0-beta.1`, `alpha`=`0.1.0-alpha.29`, `latest`=`0.1.0-alpha.28` (R3-09; no se ha tocado).
- **Verificación RC.1:** E2E en app generada demo EN (22/0), demo ES×oscuro (25/0) y fixture shop con RelationEditor/Phone/Color (6/0), con límites documentados (sin axe-core, lector real, WebKit/Firefox, zoom/reflow, 320/430 px, A12 en gráfico real); tests unitarios 320/320; release tooling 3/3; preflight local, `api:surface` y docs build OK. Los 21 avisos `docs` siguen sin cambios (0 en el resto) y están pendientes de aprobación expresa de Daljomar para RC.1/0.1.0. La matriz completa de 48 combinaciones no se ejecutó (límite/gate de estable). `0.1.0` estable no está publicada ni autorizada; `latest` no se toca.
- **Cierre BookingCore beta.1:** integración con `0.1.0-beta.1` cerrada en commit `8eaabd2` (`origin/develop`) con BC-02…BC-06 cerrados con evidencia (`internal/reunion3/rc1-cierre-bookingcore.md`): 256 tests unitarios, 142 de integración, 50 E2E con 2 skip, `dashild doctor` 0/0, builds correctos, `pnpm audit --audit-level high` limpio y sin parches locales de `@dashild/*`. No es necesaria otra integración de beta.1.
- **Publicación RC.2 (29/12/2026):** `0.1.0-rc.2` quedó **publicada y promovida al canal `rc`** en los cinco paquetes (`@dashild/core`, `@dashild/prisma`, `@dashild/admin`, `@dashild/cli`, `create-dashild`) desde el tag `v0.1.0-rc.2` sobre el commit `de0bd81`. CI `ci.yml` run `52486508997` en success en los 17 jobs (`check` con docs Astro 7/Pagefind, `integration-db`, `opennext`, `upgrade` desde `0.1.0-alpha.29` y `0.1.0-beta.1`, y 12 `scaffold`; tests 329 + release tooling 3; api surface OK). `publish.yml` run `52489097130` success en `preflight`, `build` sin OIDC/secretos, `publish` con OIDC/staging y `smoke`; tarballs verificados 5/5 en `staging-0-1-0-rc-2`; `verify-release --version 0.1.0-rc.2 --tag rc` 5/5 y `npx create-dashild@rc --version` = `0.1.0-rc.2`. `promote.yml` run `52490622410` success en `verify` (tag/CI/checkout del SHA etiquetado y smoke npm exacto con scaffold) y `promote` (`rc`→`0.1.0-rc.2` verificado en los 5 paquetes; dist-tags previos registrados). Staging tags pendientes de retirada manual por 2FA/OTP: `staging-0-1-0-rc-2`, `staging-0-1-0-rc-1` y `staging-0-1-0-beta-1` (403 para token CI; no afecta a canales). Canales: `rc`=`0.1.0-rc.2`, `beta`=`0.1.0-beta.1`, `alpha`=`0.1.0-alpha.29`, `latest`=`0.1.0-alpha.28` (R3-09; sin tocar). `0.1.0` estable no publicada ni autorizada.
- **Verificación RC.2:** `pnpm audit --prod --json` y `pnpm audit --json` en RC.2: **0 avisos** (21 avisos `docs` cerrados con Astro 7.5.4/Starlight 0.43.4, PR #29 `5a13989`, overrides `css-select`/`css-what`/`domutils` + `effect`/`mysql2` `2ca82f8`; build/Pagefind verificados en CI y Vercel con AVX2). El cambio de toolchain de docs no afecta a las apps. `release-matrix.yml` run `52491128648` **success 54/54** (48 combinaciones desde npm + 4 upgrades desde `alpha.29`/`beta.1` + verify + declare); workflow ampliado con `0.1.0-rc.1` en `11a31f1` y run `52493299873` **success 56/56** (añade upgrade exacto `0.1.0-rc.1 → 0.1.0-rc.2` con npm y pnpm). Smoke exacto desde npm ejecutado y superado en publish/promote.
- **`dashild doctor` overrides Prisma (29/12/2026):** diagnóstico de proyecto (`Project:` en texto, `diagnostics` aditivo en JSON; warning-only, no cambia el exit code; `effect >= 3.22.1`, `mysql2 >= 3.24.7`; sugiere `effect: "^3.22.6"`, `mysql2: "^3.27.0"`; npm/Bun `overrides`, Yarn `resolutions`, pnpm `package.json`/`pnpm-workspace.yaml`), commit `7b225cd`; CLI 83/83 tests; docs `d3fa00c` (CLI README, reference/cli EN/ES, upgrading EN/ES). Apps con overrides válidos no ven warnings nuevos.
- **Cierre BookingCore RC.1 (29/12/2026):** `0.1.0-rc.1` integrada en BookingCore commit `143effd` (`origin/develop`, docs final verification; `4a04f50` docs, `eb53b34` upgrade, `1e0502f` tokens, `63edd40` tests, `c63a0dd` demo fix); docs/quality/upstream-feedback registra `0.1.0-rc.1` integrada, `pnpm dashild doctor` 0/0, `pnpm audit` limpio, unit 256/256, integration 143/143, E2E final 51 passed/2 skipped demo/0 failed, builds OK; sin parches locales de Dashild.
- **Protección GitHub (29/12/2026):** `main` con branch protection (contexto `check`, `strict: false`, sin force-push ni borrado, linear history; sin revisores obligatorios por organización de un usuario, `enforce_admins: false`), rulesets `Protect main history` (`30774361`) y `Protect release tags` (`30774339`, bloquea deletion/non_fast_forward/update de tags `v*`), entornos `npm-release` y `npm-latest` (revisor `daljo25` en `npm-latest`). Ver `internal/reunion3/rc2-proteccion-github.md`. Limitación: un solo miembro; la autorización expresa de Daljomar sigue siendo obligatoria por gobernanza.
- **Cierre BookingCore RC.2 (29/12/2026):** `0.1.0-rc.2` integrada y aceptada técnicamente por Álex en `booking-core` `origin/develop` **`a783e25`** (`831fff0` upgrade, `ad04a47` `waitForReactHydration` en tests E2E, `a783e25` docs): `dashild doctor` 0/0 y `diagnostics: []` en 6 recursos (re-verificado por Darío), unit 256/256, integración PostgreSQL 143/143, E2E 51 passed/2 skipped demo/0 failed, builds Norte/Centro OK, `pnpm audit --audit-level high` limpio, sin parches locales ni cambios en `src/`/`prisma/`. Evidencia en `docs/quality.md`/`docs/upstream-feedback.md`.
- **Revisión de hidratación (29/12/2026):** probado `ResourceForm` de `@dashild/admin@0.1.0-rc.2` exacto de npm con Playwright/Chromium, CPU 4x y retraso de chunks JS (1–3,5 s): con teclado real se pierden entradas hechas antes de hidratar y el clic en Guardar antes de hidratar hace GET nativo; en red normal se conservaron. Es una limitación preexistente de UX (no regresión de RC.2; `@dashild/admin` RC.1/RC.2 solo difiere en `package.json`; no afecta seguridad/integridad). Documentada en `internal/reunion3/rc2-hidratacion-formularios.md` como deuda post-`0.1.0`; no se implementan cambios ni RC.3 preventivo. *(Superado por RC.3: la corrección de hidratación se publica en `0.1.0-rc.3`; quedan limitaciones residuales documentadas, ver viñeta de publicación RC.3.)*
- **Aceptación `0.1.0` (29/12/2026):** informe consolidado `internal/reunion3/informe-final-aceptacion-0.1.0.md` con matriz RC.2 (runs `52491128648` 54/54 y `52493299873` 56/56, incluye upgrade `rc.1→rc.2` npm/pnpm), seguridad final (audit prod/full 0), correspondencia fuente–tag–npm y provenance SLSA v1 (`gitCommit de0bd81…`), protecciones GitHub, integración BookingCore RC.2 e integración previa RC.1, limitaciones/deuda y procedimiento definitivo de publicación estable/promoción `latest`. **No existe impedimento técnico, de seguridad, de distribución ni de integración para publicar `0.1.0`**; único gate pendiente: autorización expresa de Daljomar y aceptación de la limitación de hidratación como deuda conocida. *(Actualizado por RC.3: la hidratación de formularios nativos se corrige en `0.1.0-rc.3`; el gate de autorización expresa de Daljomar sigue abierto.)*
- **Publicación RC.3 (29/12/2026):** `0.1.0-rc.3` quedó **publicada y promovida al canal `rc`** en los cinco paquetes (`@dashild/core`, `@dashild/prisma`, `@dashild/admin`, `@dashild/cli`, `create-dashild`) desde el tag `v0.1.0-rc.3` sobre el commit `17680c2` (`17680c271c55a773109bb7b567c5236f4bd4f31b`). Corrección exclusiva de hidratación: gate en `ResourceForm`, `PageForm`, `ActionForm` y `RelationEditor` creación/edición con `<fieldset disabled>` + `aria-busy`/`aria-describedby`/`aria-label`, estado `role=status` con `form.loading`/`form.ready` (EN/ES) y `Spinner`, `useSyncExternalStore` (sin esperas fijas ni props privadas React; mounts cliente como `ActionForm` arrancan listos), `method="post"` como defensa en profundidad, guardas `if (!hydrated) return`, opacidad legible 0.8 solo sin hidratar, `WidgetPreferencesForm` sin gate (mantiene su comportamiento de acción), formularios GET intencionales intactos (filtros, búsquedas y dashboard), plantillas auth generadas por CLI (`login`, `signup`, `forgot-password`, `reset-password`) con gate+POST (cierra la fuga de credenciales a la URL antes de hidratar), formularios auth de `examples/blog`, `examples/shop`, `examples/vet-clinic` y `apps/playground` actualizados; claves nuevas aditivas `form.label`, `form.loading`, `form.ready`; estilos disabled en selects/checkboxes/switch. Verificación: tests unitarios **334/334** (141 core + 83 cli + 42 create-dashild + 61 admin + 7 prisma), `pnpm test:release-tooling` 3/3, `pnpm api:surface` sin diferencias, `DOCS_PAGEFIND=false pnpm release:preflight` OK, `pnpm audit --prod --json` y `pnpm audit --json` **0 avisos**. CI `ci.yml` run `52544832178` **success 18/18** con nuevo job `hydration` (Playwright Chromium, CPU 4x + chunks retrasados, `scripts/e2e-hydration.mjs` 7/7 pasos; gate desbloquea en 166 ms en red normal; auth sin query leak, `ResourceForm` edit/create persistencia y foco, `PageForm` fixture select, `ActionForm` dialog, clear body/empty/false). `publish.yml` run `52545602120` success en `preflight`/`build`/`publish`/`smoke`; tarballs 5/5 en `staging-0-1-0-rc-3`; `verify-release --version 0.1.0-rc.3 --tag rc` 5/5; `npx create-dashild@rc --version` = `0.1.0-rc.3`; provenance SLSA v1 en 5 paquetes con `gitCommit` `17680c2`. `promote.yml` run `52547250720` success en `verify`/`promote`. Canales: `rc`=`0.1.0-rc.3`, `beta`=`0.1.0-beta.1`, `alpha`=`0.1.0-alpha.29`, `latest`=`0.1.0-alpha.28` (R3-09, sin tocar). Staging tags pendientes de retirada manual con 2FA/OTP: `staging-0-1-0-rc-3`, `staging-0-1-0-rc-2`, `staging-0-1-0-rc-1` y `staging-0-1-0-beta-1`. `release-matrix.yml` run `52547931971` sobre `main` (`17680c2`) con `version=0.1.0-rc.3` y `tag=rc`: **success 58/58** (48 scaffolds + 8 upgrades desde `alpha.29`/`beta.1`/`rc.1`/`rc.2` npm/pnpm, incluidos `rc.2 → rc.3`, + `verify` + `declare`). **Cierra la deuda de hidratación:** RC.3 corrige la pérdida de entradas, el GET nativo y la fuga de credenciales; quedan como limitaciones residuales documentadas que el gate deshabilita controles mientras hidrata (el autofill/gestor de contraseñas puede retrasarse en el login generado), que sin JS/fallo de hidratación un formulario dependiente de JS queda deshabilitado mostrando «Preparando el formulario…» (los GET nativos siguen funcionando), un CLS menor al cambiar el estado, y que las apps generadas antes de RC.3 conservan sus auth forms antiguas hasta regenerarlas/actualizarlas manualmente; `WidgetPreferencesForm` mantiene su comportamiento actual sin gate. `0.1.0` estable sigue sin autorizar ni publicar.
- **Siguiente paso:** `0.1.0` estable ya está publicada y promovida a `latest` (tag `v0.1.0`, commit `812e249`). Próximos pasos dentro de `0.1.x`: mantenimiento, correcciones y seguridad compatibles; nuevas funcionalidades relevantes solo en minors posteriores y sin iniciar un nuevo roadmap funcional sin autorización de Daljomar; BookingCore es la aplicación de referencia y sus incidencias se evalúan por impacto y prioridad. Pendiente únicamente la retirada manual con 2FA/OTP de los staging tags `staging-0-1-0`, `staging-0-1-0-rc-3`, `staging-0-1-0-rc-2`, `staging-0-1-0-rc-1` y `staging-0-1-0-beta-1`. Deudas/limitaciones residuales no reabiertas: autofill/no-JS/CLS de formularios, cobertura E2E parcial (sin axe-core/lector real/WebKit/Firefox/zoom/reflow/320–430 px ni A12 en gráfico real), A8/A11/resto A13 y R1–R8 sin medición, residuales de seguridad previos ya triados y justificados. Cerrados: Astro 7/AVX2 verificado en CI/Vercel, protección `main`/tags configurada, overrides Prisma diagnosticados en `doctor` y documentados, 21 avisos `docs` cerrados (0 avisos de audit), integración BookingCore RC.1 (`143effd`), RC.2 (`a783e25`) y RC.3 (`1985ed7`) cerradas, revisión de hidratación concluida y corregida en `0.1.0-rc.3` (con limitaciones residuales autofill/no-JS/CLS documentadas), R3-09 cerrado, `0.1.0` publicada y promovida a `latest`.

Las deudas no bloqueantes existentes (dominio propio, deploy automático de Vercel bloqueado por la GitHub App, catálogos adicionales de idioma, **Dashild Pro**) permanecen fuera del gate de BookingCore 1.0. El procedimiento de release está en `internal/Releasing.md`; el triaje de seguridad en `internal/reunion3/seguridad-alpha29.md` y la matriz de pruebas en `internal/reunion3/matriz-pruebas-queta.md`.

---

## 0. Repositorio

- [x] Monorepo pnpm con 5 paquetes: `core`, `admin`, `prisma`, `cli`, `create-dashild`.
- [x] `examples/` fuera del workspace (se instalará desde tarballs).
- [x] `internal/` en `.gitignore`: visión, arquitectura, spike y este TODO no se publican.
- [x] `pnpm build` compila en orden topológico y `pnpm typecheck` pasa.
- [x] Exports resueltos de verdad desde `apps/playground` (`core` y `core/server`).
- [x] Bins enlazados: `dashild`, `dashild-prisma-generator`, `create-dashild`.
- [x] Tests: `pnpm test` ejecuta core y prisma.
- [x] `allowBuilds` de pnpm configurado para los engines de Prisma.
- [x] Commit inicial y repo privado `dashild/dashild`; CI verde.

---

## 0.1. i18n

- [x] Catálogo `en`/`es` en `@dashild/core` (`messages.ts`), con interpolación y fallback a inglés.
- [x] `PanelDefinition.locale`; el playground usa `locale: "es"`.
- [x] `MappingContext` lleva el locale: mensajes de validación localizados.
- [x] Labels integrados de acciones y errores de Prisma localizados.
- [x] CLI: inglés por defecto, `--lang`/`DASHILD_LANG` (`en`/`es`).
- [x] Generador de Prisma y comentarios de los paquetes en inglés.
- [x] `messages.test.ts` cubre interpolación, fallback y claves ausentes.
- [x] Traducir READMEs públicos (raíz y paquetes) a inglés.
- [ ] Traducir descripciones/comentarios de los tests (`core`, `prisma`, `cli`) a inglés. No bloquea fase 2.
- [ ] Catálogos adicionales cuando la comunidad los aporte.

## 1. Bloque 1 — Metadatos

### 1.1 Contrato y tabla de mapeo

- [x] `packages/core/src/metadata.ts`: contrato DMMF → JSON (`FieldMetadata`, `ModelMetadata`, `EnumMetadata`, `DashildMetadata`).
- [x] `packages/core/src/mapping.ts`: tabla única Prisma → Zod / campo / celda / `dto` / `toDb`.
- [x] `resolveFieldMapping` y `buildObjectSchema` (creación y actualización).
- [x] Generación total: un tipo desconocido se resuelve como texto con aviso, nunca lanza.
- [x] 21 tests en `packages/core/test/mapping.test.ts`.
- [x] Divergencias con `Architecture.md` §10 corregidas en el documento y en el código (Decimal no es currency por defecto, m2o acepta id numérico, opcionales `nullish`, Int sin coerción).
- → Tipos hostiles que nunca rompen la generación.

### 1.2 Generador de Prisma

- [x] `packages/prisma/src/generator.ts`: entrypoint con `@prisma/generator-helper` 7.10.1.
- [x] `packages/prisma/src/extract.ts`: extracción pura, separada del protocolo de Prisma.
- [x] `dashild-metadata.json` con `formatVersion`, `schemaPath`, `engineVersion`, `clientOutput`, modelos y enums.
- [x] FK escalares (`organizationId`, `authorId`, `parentId`) marcadas `isReadOnly`.
- [x] `nativeType` aplanado (`Text`, `Uuid`, `Decimal`) y auto-relación preservada por nombre.
- [x] Schema hostil en `packages/prisma/test/fixtures/hostile/schema.prisma`.
- [x] Test de integración real: `prisma generate` sobre el schema hostil, 7 tests.
- [x] **Verificado:** Prisma no resuelve `provider` como módulo; ejecuta la cadena con `/bin/sh`. El `bin` del paquete tiene que estar en el `PATH`.
- [x] **Verificado:** Prisma 7 rechaza `url` en el datasource; el fixture no la declara.
- [x] **Verificado:** `options.version` es el hash del engine, no la versión de Prisma.
- → El generador produce metadatos válidos con enum, opcionales, `Decimal`, `Json`, `BigInt` y relaciones.
- [x] Verificar `clientOutput` con un generador `prisma-client` real: verificado en `apps/playground` y en la instalación desde npm.

### 1.3 Cierre del bloque

- [x] `apps/playground`: app Next.js 16 que parece preexistente (layout, `proxy.ts`, login simulado, `/dashboard` protegido, portada propia).
- [x] Schema hostil movido a la app, con `generator client` (`prisma-client`) y `generator dashild`.
- [x] `pnpm --filter playground prisma:generate` dentro de la app: `clientOutput` = `apps/playground/src/generated/prisma`.
- [x] `@dashild/*` por `workspace:*`; `next build` y `tsc --noEmit` pasan con el cliente generado.
- [x] Rutas verificadas con el servidor en marcha: `/` 200, `/login` 200, `/dashboard` 307 sin cookie y 200 con `user-1`, `/admin` 404 (libre para Dashild).
- [x] Node 22 fijado en `.node-version` y `engines` (Node 20 está EOL y Prisma 7 lo rechaza).
- [x] **Verificado:** `app/admin/page.tsx` + `app/admin/[[...dashild]]/page.tsx` no compilan; Next rechaza la ruta opcional catch-all por colisión de especificidad. Corregido en `Architecture.md` §16.1 y `spike.md` §17.
- → La aplicación existente sigue funcionando después de la instalación (se cierra del todo en el Bloque 4).

---

## 2. Bloque 2 — Runtime de lectura

### 2.0 UI: shadcn/ui (hecho)

La tabla de `/admin/users` se construyó con CSS propio. Eso contradecía `Architecture.md` §14. Se sustituyó entero; la lógica de datos no se tocó.

- [x] Tailwind CSS v4 + `shadcn init --base radix --preset nova` en `apps/playground`.
- [x] `globals.css` generado por shadcn: tokens, `@theme inline` y variante `dark`. Sin CSS propio.
- [x] Componentes añadidos con el CLI: `button`, `input`, `table`, `badge`, `card`, `dropdown-menu`, `separator`, `avatar`, `sheet`, `tooltip`, `skeleton`, `label`, `sonner`, `field`, `collapsible`, `sidebar`, `breadcrumb`, `empty`, `spinner`.
- [x] `/admin/users` con `Table`/`Badge`/`Input`/`Button`, estados `Empty` y botones con `Spinner`.
- [x] Shell: `dashboard-01` + **`sidebar-07`**. `OrganizationSwitcher` sustituye al team switcher, `NavMain` usa `Collapsible` por recurso, y se mantienen `NavUser` y `SiteHeader`. `login-02` y `signup-02` adaptados a Better Auth.
- [x] **Selector de organización validado en servidor** (`resolveActiveOrganization` + `switchOrganization`): un admin puede cambiar a cualquiera; un usuario normal solo a la suya. Cookie `dashild_organization`, ignorada si no es válida.
- [x] Verificado: Ana (ADMIN) pasa de Acme a Beta; Carla (USER) con `dashild_organization=org-2` sigue viendo Acme; el recurso `Usuarios` aparece como colapsable y se abre en `/admin/users`.
- [x] El usuario del panel es genérico: `definePanel<TUser>` conserva `organizationId`/`roles` en la app.
- [x] Reglas de la skill: `Empty` para vacíos, `Spinner` + `data-icon` para pending, `FieldGroup`/`Field` en formularios, sin `space-y-*`, iconos sin `size-*` dentro de componentes que ya los dimensionan.
- [x] `@dashild/core` intacto: la UI es reemplazable, el runtime no.

### 2.0.b Autenticación: Better Auth (hecho)

- [x] `better-auth` 1.7 + adapter de Prisma (`better-auth/adapters/prisma`).
- [x] Schema generado con `auth generate`: `Session`, `Account`, `Verification` y campos de `User` (`emailVerified`, `image`, `name` obligatorio).
- [x] `advanced.database.generateId` con UUID para encajar con `User.id @db.Uuid`.
- [x] `BETTER_AUTH_SECRET` y `BETTER_AUTH_URL` en `.env` (ignorado); placeholders en `.env.example`.
- [x] `appName` y `trustedOrigins` configurados; `emailAndPassword` con mínimo 8.
- [x] `GET /api/auth/ok` responde.
- [x] Login, signup y signout reales; sesión leída con `auth.api.getSession` + campos de dominio desde Prisma.
- [x] Proxy con comprobación optimista de `better-auth.session_token`; la autoridad está en la página.
- [x] Seed crea las cuentas con `auth.api.signUpEmail` (hash y `Account` los pone Better Auth), no a mano.
- [x] Verificado por HTTP: sign-in 200, cookie `better-auth.session_token`, `/admin` 200 con sidebar y datos, `/admin` 307 sin sesión, `/signup` 200.
- [x] Endurecer para producción: `ALLOW_SIGNUP`, verificación por env, reset de contraseña, rate limit y stub de email.

### 2.1 Lectura

- [x] Postgres de lerd (`playground` en `127.0.0.1:5432`) + `prisma.config.ts` con `dotenv/config` + adapter `PrismaPg`.
- [x] Cliente Prisma importado desde `clientOutput` de los metadatos, no desde una ruta fija (`lib/prisma.ts`).
- [x] `db push`, seed idempotente y smoke test: Prisma devuelve `Decimal2`, `bigint`, `Date` y objetos planos.
- [x] `src/dashild/panel.ts` + `src/dashild/resources/user.ts` a mano: un archivo, solo datos, columnas/campos/filtros/acciones.
- [x] Ruta catch-all `app/admin/[[...dashild]]/page.tsx`.
- [x] Resolución del recurso por `navigation.slug` contra `panel.ts`.
- [x] Carga de lista en servidor (`server/read.ts`). En lectura no hace falta acción de cliente: el RSC consulta y renderiza.
- [x] Whitelist: ordenación, búsqueda, filtros y tamaño de página máximos.
- [x] Constructor de `where`/`orderBy`/`skip`/`take` **desde el recurso**, nunca desde el cliente.
- [x] `include` derivado de las columnas de relación.
- [x] DTO walker: aplica `dto` de la tabla a cada campo y aplana relaciones a `{ id, display }`.
- [x] Tabla en servidor: búsqueda, ordenación, paginación, celdas de relación, badge, JSON y fecha.
- [x] Verificado con el servidor en marcha: 3 usuarios, `1250.75` como string, `9001` como string, JSON visible, `organization.name` en la columna, página 1/2, `q=bruno`, filtro `organization=org-1`, `sort=password` ignorado y `perPage=99999` recortado a 100.
- [x] `make:resource <Model>` real: lee los metadatos, usa la tabla de mapeo de core, escribe un archivo, write-once y con `--dry-run`, `--cwd`, `--metadata` y `--dir`.
- [x] Generado `organization.ts` con el comando real y añadido al panel: `/admin/organizations` lista Acme y Beta. El segundo recurso sale con las mismas convenciones.
- [x] Tests del scaffold (6): navegación, columnas, formulario, filtros, omisiones de `id`/`updatedAt`/FK/`Bytes`/listas y nombres.
- [x] Verificado que `make:resource User` **no** sobrescribe el `user.ts` escrito a mano.
- [x] Filtros en la UI: barra GET con selects (enum, relation, boolean) e inputs (text, number, date), opciones resueltas en servidor.
- [x] `DataTable` con TanStack Table en cliente (la paginación, ordenación y filtros siguen en servidor).
- → Listado con datos reales; `BigInt`/`Decimal`/`DateTime` cruzan como DTO; búsqueda, ordenación y paginación en servidor; whitelist rechaza campos no declarados.

---

## 3. Bloque 3 — Escritura y relaciones

La tabla del Bloque 2 es **solo lectura** a propósito. Las acciones viven aquí.

- [x] Botón **Crear** en la cabecera del recurso.
- [x] **Acciones por fila**: menú `...` con Ver, Editar y Eliminar.
- [x] Página de detalle `/admin/<slug>/<id>`.
- [x] Acciones declarativas: `table.actions` y `form.actions`. Sin `actions` se usan las integradas; declararlas permite añadir o quitar (omitir `delete` elimina el borrado).
- [x] Handlers por recurso en `src/dashild/actions/<modelo>.ts`, registrados en `actions/index.ts`. `runResourceAction` valida que la acción esté declarada y que haya handler.
- [x] Confirmación, `variant`, `icon`, `href` y `data` como datos; feedback de éxito/error con `sonner`.
- [x] Eliminación con confirmación (`AlertDialog`).
- [x] Formulario de creación y edición (React Hook Form + Zod de cliente; el servidor manda).
- [x] Acciones de servidor: `saveResource` (`create`/`update`) y `deleteResource`.
- [x] Validación autoritativa: el servidor resuelve el recurso desde el panel, valida metadatos + reglas y descarta lo que no esté en `form.fields`.
- [x] `toDb` aplicado campo a campo (`BigInt`, `Decimal`, `DateTime`, relaciones a `connect`/`disconnect`).
- [x] Selector de organización en el formulario, alimentado desde servidor.
- [x] Columna de organización; el filtro ya se aplica por URL (control visual en el Bloque 2).
- [x] Existencia de la relación validada por Prisma (P2003). El filtrado por ámbito llega en el Bloque 4.
- [x] Mapeo de errores: P2002 → campo único, P2003 → mensaje de relación, P2025/P2007 → registro no encontrado.
- [x] Smoke real (`db:write-smoke`): crea, actualiza y borra un usuario con el mismo camino que la acción.
- → CRUD completo. Quedan el aislamiento por organización (Bloque 4), los filtros visuales y TanStack.

---

## 4. Bloque 4 — Aislamiento y cierre

### 4.1 Aislamiento (hecho)

- [x] `src/dashild/policies.ts` con `organizationOf`/`rolesOf` y `scope`/`can` por recurso.
- [x] `resolvePolicy` falla cerrado si el recurso no declara `policy` o no hay entrada en `policies.resources`.
- [x] Ámbito aplicado a listado, `count`, detalle, actualización y borrado mediante `withScope`.
- [x] Organización activa validada en servidor; el cliente no puede ampliarla.
- [x] `can.create`/`can.update` impiden asignar un registro a otra organización; `can.delete` restringe el borrado.
- [x] Opciones de relación filtradas por la organización activa.
- [x] **Fallo cerrado verificado:** quitar `policy` de `user.ts` devuelve 404; restaurarlo devuelve 200.
- [x] Pruebas A/B: `db:security-smoke` (listado, detalle, organizaciones, formulario, `can`, fail closed) y HTTP con Ana/Bruno/Carla.
- [x] Segundo recurso (`Organization`) con el mismo comando y las mismas convenciones; también aislado.
- [x] El borrado se oculta en la UI cuando `can.delete` es falso.
- [x] Edición manual del recurso (icono/grupo en `organization.ts`) reflejada sin tocar nada más.
- [x] Mover el ámbito a una extensión `$extends` de Prisma (`withDashildScope`); el runtime usa el cliente extendido y expone `runtime.client(user)`. Probado con `db:scope-smoke`.
- [x] Ocultar acciones personalizadas cuyo `requires` sea falso; el servidor también las deniega.

### 4.2 Cierre del bloque

- [x] `dashild doctor`: parsea los recursos con Babel y detecta campos inexistentes, relaciones sin `display`, `policy` ausente y slugs duplicados, con archivo y línea; `--json` y exit 1.
- [x] `doctor`: comprueba la entrada del modelo en `policies.ts`, los handlers de acciones y los predicados `requires`.
- [x] `dashild init`: escribe `panel.ts`, `policies.ts`, `actions/index.ts`, `icons.tsx`, `runtime.ts`, `server.ts`, la ruta de montaje y el script; no toca `middleware.ts`/`proxy.ts`, layout raíz, `next.config` ni autenticación; detecta un `/admin` propio y propone `/panel`, `/admin-panel` o `/dashild`.
- [x] `make:resource` añade el recurso a `panel.ts` y una política fail-closed a `policies.ts`; `--no-register` lo desactiva.
- [x] `examples/existing-next-app` fuera del workspace, instalado desde `pnpm pack` (probado en `/mnt/MAC/dev/test_dashild/existing-next-app`): init, make:resource, doctor, build, CRUD y fallo cerrado. Ver `examples/existing-next-app/README.md`.
- → Aislamiento completo; recurso sin el `where`; segundo recurso; `doctor`; `init`; app existente intacta.

---

## 5. Fase 2 — Runtime (post-spike)

- [x] Cerrar la superficie pública (`defineResource`, `definePanel`, `definePolicies`, `registerCell`, `registerField`, `IconProvider`, `AdminPage`, `RegistryProvider`).
- [x] Shell completo (layout, sidebar, navegación) en `@dashild/admin`.
- [x] `registerCell`/`registerField` con componentes reales, `RegistryProvider` y `registry.tsx`; `init` genera el provider y la ruta lo monta. Ejemplos de celda `avatar` y campo `email` en el playground.
- [x] `ui:add` para copiar celdas/campos al proyecto.
- [x] Relation manager o2m/m2m estilo Filament: tabla de hijos, crear/editar/eliminar, asociar/desasociar si la FK es opcional y attach/detach.
- [x] Escritura de `Bytes` con base64 y selector de archivo.

## 6. Fase 3 — Instalación y seguridad

- [x] `create-dashild` reutilizando el mismo core que `init` (interactivo, flags, starters, 3 bases de datos).
- [x] `AuthAdapter` documentado y scaffolder: `dashild init --auth better-auth` genera login, signup, sesión, reset y modelos.
- [x] Permisos granulares y roles: `CurrentUser` con `organizationId`/`roles`, fallback en `resolvePolicy` y `hasRole`.
- [x] Auth endurecida: rate limit, `ALLOW_SIGNUP`, verificación por env, reset de contraseña y stub de email.
- [x] `dashild eject`.

## 7. Fase 4 — MVP público

- [x] Documentación pública en `docs/` (Astro + Starlight), en/es.
- [x] Documentar recursos, acciones, iconos, políticas, auth, CLI y troubleshooting en inglés y español.
- [x] Sitio de docs con Astro + Starlight, i18n (en principal, es espejo), Pagefind y build en CI.
- [x] CI: `pnpm pack` de los 5 paquetes + scaffold real (npm/pnpm × sqlite/postgres) hasta `next build`.
- [x] Versionado y releases alpha (lockstep del stack; `create-dashild` puede adelantarse).

## 7.5 Fase 4.5 — Cierre del MVP

- [x] Filtros en la UI (barra GET, tipos enum/relation/boolean/text/number/date, opciones scopeadas por servidor).
- [x] Tenencia de primera clase: `Organization`, `User.organizationId`/`role`, sesión con organización, cookie validada, acción de cambio y selector.
- [x] Starter `saas` (organizaciones, miembros, proyectos) + flag `--tenancy` en `create-dashild` e `init`.
- [x] Guía “Multi-tenancy” (EN/ES) y enlaces desde auth, recursos y plantillas.
- [x] Referencia de `@dashild/core/server` (EN/ES): runtime, políticas, scope, listados y escrituras.
- [x] Test SQLite en el scaffold: migración del CLI y consulta directa al mismo `dev.db` sembrado por el adaptador.
- [x] Documentación sincronizada con alpha.10 y las deudas cerradas.

## 8. Fase 5 — Ecosistema (cerrada en alpha.12 salvo Pro)

- [x] `dashild upgrade`: `--check`/`--dry-run`, actualización de las 4 dependencias, `prisma generate`, `stackVersion` en `dashild.json`, marcadores `// dashild:generated` y tests.
- [x] `upgrade`: codemods del glue (CSV) y smoke real alpha.11 → alpha.12 en CI.
- [x] Example veterinaria multi-tenant con seed, README, tutorial EN/ES y build en CI.
- [x] Starter `blog` (plantilla, no example): posts, categorías, tags, comentarios, workflow editorial y políticas por autor.
- [x] Plantillas pueden sobrescribir glue generado con `overwrite` (blog).
- [x] Example y starter `shop` (inventario/pedidos) + example `blog`; ambos generados desde las plantillas con paquetes de npm.
- [x] Skill de agente (`dashild skill install`), referencias y `llms.txt` / `llms-full.txt`.
- [x] Validar la skill con un caso real generado desde cero (librería): doctor/build limpios; corregidos migrate sin generate, seeding, `db: unknown` y Decimal string.
- [x] Integraciones: Stripe (acciones y enlaces al dashboard) e import/export CSV básico; el import/export avanzado queda para Pro.
- [x] alpha.12 publicada en los 5 paquetes (`latest`/`alpha`), docs desplegadas y examples actualizados.
- [x] Post-fase 5: alpha.13 con widgets de dashboard (stats, gráficos y tablas), `make:widget`, guía EN/ES y example shop.
- [ ] Dashild Pro en repositorio privado (fuera del alcance de la fase 5 abierta).

---

## 9. Deudas y decisiones abiertas

Ordenadas por cuándo duelen:

- [x] **`clientOutput` real.** Verificado con `prisma-client` en `apps/playground`: apunta a `src/generated/prisma` resuelto desde el schema.
- [x] **Convivencia con un `/admin` propio.** `init` detecta `app/admin/page.tsx` y elige `/panel`, `/admin-panel` o `/dashild`; `--path` permite forzar la ruta.
- [ ] **Servicio Postgres e idle de lerd.** El contenedor se recreó una vez (los datos sobrevivieron por bind mount) y Prisma devolvió `P1001` hasta `lerd service start postgres`. Si vuelve a pasar, arrancar el servicio o desactivar el idle de servicios. Documentarlo en el README del playground.
- [x] **`provider` en una instalación real.** Verificado desde tarballs en `examples/existing-next-app`: `prisma generate` ejecuta `dashild-prisma-generator` desde `node_modules/.bin`.
- [x] **`createdAt`/`updatedAt` en el formulario.** Resuelto en el scaffold: `make:resource` omite `createdAt`, `updatedAt` y `deletedAt` del formulario. El generador no los marca `readOnly`; la convención vive en el scaffold.
- [x] **Aislamiento de relaciones.** `loadFormOptions` filtra por la organización activa.
- [x] **`saveResource`/`deleteResource` con `policy.can`.** Aplican ámbito y permisos; la UI oculta crear/editar/borrar/acciones denegadas.
- [x] **Acciones declarativas.** `table.actions`/`form.actions` se renderizan; las integradas se pueden quitar omitiéndolas. Los handlers viven en `src/dashild/actions/`.
- [x] **Registro de handlers.** `dashild make:action <Model> <action>` añade el stub sin tocar el recurso.
- [x] **Feedback de éxito.** Guardado y borrado redirigen con `?flash=` y muestran toast.
- [x] **`Bytes` en escritura.** Base64 + selector de archivo; `db:bytes-smoke`.
- [x] **`DateTime` sin `@db.Date`.** Sigue siendo fecha y hora; `@db.Date` se detecta y usa fecha. El recurso puede forzar `format: "date"`.
- [x] **`Decimal` y `currency`.** El default es `number`; `format: "currency"` + `currency` ya renderiza.
- [x] **Listas escalares (`String[]`).** Soportadas como array JSON en tabla y formulario.
- [x] **Runner de tests del CLI.** `@dashild/cli` tiene tests de init, register, doctor, ui:add y eject.
- [x] **Shell extraído a `@dashild/admin`.** `AdminShell`, tabla, formulario, detalle, sidebar y primitivas shadcn viven en el paquete. La app conserva login/signup, el `IconProvider` y el runtime de servidor. Tailwind escanea el build con `@source`.
- [x] **Tema `system`.** `theme.defaultMode: "system"` sigue `prefers-color-scheme` y reacciona a cambios.
- [x] **`domain` del panel.** Es metadata opcional para URLs absolutas; Next enruta por host. Documentado.
- [x] **Node.** resuelto: lerd sirve Node 22 y `engines` exige >=22 en raíz y playground.
- [x] **Release.** Tarballs, `release:verify` y scaffold smoke en CI; tag `alpha` y `create-dashild` con `latest`.
- [x] **MySQL/MariaDB E2E.** Verificado con MySQL 8.4 y añadido al CI.
- [x] **Sincronización de `dashildPackages`.** `pnpm release:bump <version>` actualiza versiones y stack.
- [x] **Proveedor de email real.** `email.ts` envía por Resend con `RESEND_API_KEY`, registra en dev y lanza en producción; documentado.
- [x] **Traducción al inglés.** Sitio en/es y todos los READMEs públicos en inglés.
- [x] **Desplegar el sitio.** `https://dashild.vercel.app` (EN y `/es`), despliegue manual desde la raíz con `vercel --prod` (Root Directory: `docs`).
- [ ] **Dominio propio.** Comprar/configurar el dominio y apuntar `SITE_URL`; el deploy automático en Vercel sigue bloqueado por la GitHub App.
- [x] **Astro 7 / Rolldown.** Resuelto: Astro 7.5.4 / Starlight 0.43.4 (PR #29 `5a13989`), build/Pagefind verificados en CI y Vercel con AVX2; overrides `css-select`/`css-what`/`domutils` y `effect`/`mysql2` (`2ca82f8`); 21 avisos `docs` cerrados, `pnpm audit` 0 avisos.
- [x] **Hidratación de formularios nativos.** Corregida en `0.1.0-rc.3` (publicada en `rc` el 29/12/2026, commit `17680c2`) y incluida en `0.1.0` estable: gate `<fieldset disabled>` + `useSyncExternalStore` en `ResourceForm`, `PageForm`, `ActionForm` y `RelationEditor`, estado `form.loading`/`form.ready`, `method="post"`, plantillas auth generadas con gate+POST y ejemplos/playground actualizados. Queda como limitación residual documentada el retraso posible de autofill/gestor de contraseñas mientras el gate está activo, el formulario JS-dependiente deshabilitado sin JS/fallo de hidratación («Preparando el formulario…»), un CLS menor y la necesidad de regenerar/actualizar auth forms en apps generadas antes de RC.3; los formularios GET nativos siguen funcionando sin JS y `WidgetPreferencesForm` conserva su comportamiento sin gate.
- [x] **Publicación `0.1.0` estable.** Publicada y promovida a `latest` el 29/12/2026 en los cinco paquetes (tag `v0.1.0`, commit `812e249`; CI `52587841449` 18/18, publish `52588555067`, matrix `52589561164` 60/60 antes de la promoción, promote `52590728838`; `latest`=`0.1.0`, `rc`=`0.1.0-rc.3`, `beta`=`0.1.0-beta.1`, `alpha`=`0.1.0-alpha.29`; instalación limpia desde `latest` OK). R3-09 cerrado. Staging tags pendientes de retirada manual con 2FA/OTP: `staging-0-1-0`, `staging-0-1-0-rc-3`, `staging-0-1-0-rc-2`, `staging-0-1-0-rc-1` y `staging-0-1-0-beta-1` (403 con token CI; no afectan a canales).

### 9.1 Deuda planificada post-beta.1 — accesibilidad y rendimiento (A6–A12, R1–R8)

**Referencia detallada:** `internal/ROADMAP.md` §12 (descripción, criterio de validación/prueba y condición de medición por ID). **Origen:** `internal/reunion3/accesibilidad-rendimiento-beta1.md` y revisión RC.1 `internal/reunion3/rc1-accesibilidad-revision.md`. **No bloqueó `0.1.0-beta.1`.** A1–A5 se corrigieron en beta.1. En RC.1 (integrada en `main` y publicada en `0.1.0-rc.1`) se corrigen **A6, A7, A9, A10, A12** y los puntos A13 de toast/breadcrumb, con regresiones SSR/tokens (admin 57/57) y E2E en app generada (demo EN/ES×oscuro y fixture shop; `rc1-e2e-a11y.md`; límites: sin axe-core, lector real, WebKit/Firefox, zoom/reflow, 320/430 px ni A12 en gráfico real). **A8, A11 y el resto de A13** quedan como deuda post-0.1.0; R1–R8 siguen sin medición y fuera de alcance. No se declara conformidad WCAG completa. La RC.2 publicada (29/12/2026) mantiene estas correcciones sin cambios de accesibilidad.

Accesibilidad (A6–A13):

- [x] **A6** — caption, `scope` y `aria-sort` en `DataTable` y `RelationManager` (preparación RC.1, publicada en `0.1.0-rc.1`; tests SSR/tokens y verificación E2E en app generada verdes; axe automático pendiente).
- [x] **A7** — confirmaciones con `AlertDialog` en relaciones y `aria-expanded`/`aria-controls` con foco en edición inline (preparación RC.1, publicada en `0.1.0-rc.1`; E2E de foco/teclado verde en fixture shop con RelationEditor).
- [ ] **A8** — `prefers-reduced-motion` en plantilla y primitivas (deuda post-0.1.0). Validación: E2E con CSS computado/movimiento reducido.
- [x] **A9** — etiquetas de controles compuestos (`RelationMultiSelect`, `PhoneField`, `ColorField`, búsqueda y formularios) (preparación RC.1, publicada en `0.1.0-rc.1`; `rangeTo` ya en A4; tests SSR y E2E en demo/fixture shop verdes; axe automático pendiente).
- [x] **A10** — `lang` del contenedor del shell y sincronización de `documentElement.lang` con el locale resuelto (preparación RC.1, publicada en `0.1.0-rc.1`; test SSR y E2E con locale de usuario distinto verdes).
- [ ] **A11** — objetivos táctiles ≥44 px en móvil 320–430 px (deuda post-0.1.0; comprobar excepción 2.5.8 en cabeceras). Validación: Playwright 320–430 px + axe.
- [x] **A12** — contraste/diferenciación de series de gráficos (`--chart-1..5`) en claro/oscuro (preparación RC.1, publicada en `0.1.0-rc.1`; tokens playground/scaffold/examples y test de contraste ≥3:1; no verificado en app con widget chart real, límite documentado).
- [~] **A13** — corregidos en RC.1 (y publicados en `0.1.0-rc.1`) el toast de `action-button` (`shell.actionDone`) y `BreadcrumbPage` (texto con `aria-current`, sin role link), con E2E en app generada; resto (indicación de nueva pestaña, `Field role=group` con nombre, región viva de error de widget) queda como deuda post-0.1.0.

Rendimiento (R1–R4 P2, R5 P2/P3, R6–R8 P3). **Condición común: no optimizar sin medición/perfilado previo y comparación antes/después; sin acción para beta.1.**

- [ ] **R1** — formateadores `Intl` por celda y render. Validación: benchmark/React Profiler a 25/100 filas.
- [ ] **R2** — render duplicado móvil/escritorio en `ResourceTable`/`TableWidgetTable`. Validación: medición de render/DOM con 25/100 filas.
- [ ] **R3** — carga secuencial de widgets y relaciones en servidor. Validación: perfilado real contra PostgreSQL (latencia/consultas/N+1) y prueba de concurrencia.
- [ ] **R4** — temporizador y `router.refresh()` por widget. Validación: medición de INP/refrescos con varios widgets.
- [ ] **R5** — columnas/configuración TanStack recreadas en cada render. Validación: React Profiler/render count antes/después.
- [ ] **R6** — contextos con valor nuevo en cada render. Validación: React Profiler de consumidores y test de estabilidad.
- [ ] **R7** — bundle de `recharts` y render cliente de gráficos. Validación: bundle analyzer de la ruta dashboard antes/después.
- [ ] **R8** — micro-costes varios (`panel-theme`, copias de widgets, navegación por request, `ColorField`). Validación: perfilado puntual por separado antes de tocar cada punto.

---

## 10. Reglas para no desviarse

1. Un recurso es **un archivo de datos**. Si necesita una función, no es un recurso: es un componente registrado.
2. **No hay codegen de páginas.** Una ruta catch-all resuelve todo.
3. La seguridad **no vive en el recurso**: políticas y ámbito se aplican en servidor.
4. Un tipo nuevo entra **primero** en `mapping.ts` y en `mapping.test.ts`, después en el resto.
5. `internal/` no se commitea. Lo público va a `docs/`.
6. Si un bloque se desborda, se recorta funcionalidad, nunca la prueba de aislamiento.
7. La UI se construye con shadcn/ui + Tailwind. Nada de CSS propio salvo los tokens del tema. Si un componente no existe, se copia del registro o se compone con primitivas; no se inventa.
