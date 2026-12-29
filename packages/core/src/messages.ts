/**
 * Message catalog.
 *
 * Framework strings never live inline: they are keys resolved against this
 * catalog. English is the default and the fallback; Spanish is the first
 * additional locale. More locales can be added without touching runtime code.
 */

export type Locale = "en" | "es" | (string & {});

/** A label that is either a plain string or localized per panel language. */
export type LocalizedText = string | Partial<Record<Locale, string>>;

export const DEFAULT_LOCALE: Locale = "en";

const formatLocaleDefaults: Record<string, string> = {
  en: "en-US",
  es: "es-ES",
};

/** Registers an additional message catalog for an application language. */
export function registerLocaleMessages(
  locale: string,
  catalog: Partial<Record<MessageKey, string>>,
  formatLocale?: string,
): void {
  const key = locale.trim();
  if (!key) return;
  messages[key] = { ...en, ...catalog };
  if (formatLocale?.trim()) formatLocaleDefaults[key] = formatLocale.trim();
  else if (!formatLocaleDefaults[key]) formatLocaleDefaults[key] = key;
}

/** Default regional locale used by Intl formatters when none is configured. */
export function defaultFormatLocale(locale: Locale = DEFAULT_LOCALE): string {
  return (
    formatLocaleDefaults[locale] ??
    (locale === "es" ? "es-ES" : locale === "en" ? "en-US" : locale)
  );
}

/** Resolves an explicit format locale, falling back to the language default. */
export function resolveFormatLocale(
  locale: Locale | undefined,
  formatLocale?: string,
): string {
  if (typeof formatLocale === "string" && formatLocale.trim() !== "") {
    return formatLocale.trim();
  }
  return defaultFormatLocale(locale ?? DEFAULT_LOCALE);
}

/**
 * Resolves a localized label: plain strings pass through; maps try the exact
 * locale, its base language, English, then the first defined value.
 */
export function resolveLocalized(
  value: LocalizedText | undefined,
  locale: Locale | undefined = DEFAULT_LOCALE,
  fallback = "",
): string {
  if (typeof value === "string") return value;
  if (!value) return fallback;
  const requested = (locale ?? DEFAULT_LOCALE) as string;
  const base = requested.split("-")[0] ?? requested;
  const candidates = [requested, base, "en", "es"];
  for (const key of candidates) {
    const candidate = (value as Record<string, string | undefined>)[key];
    if (typeof candidate === "string") return candidate;
  }
  for (const candidate of Object.values(value)) {
    if (typeof candidate === "string") return candidate;
  }
  return fallback;
}

const en = {
  "validation.uuid": "Must be a valid UUID.",
  "validation.email": "Must be a valid email.",
  "validation.integer": "Must be an integer.",
  "validation.finite": "Must be a finite number.",
  "validation.decimal":
    "Must be a valid decimal, for example 19.99 or -0.5.",
  "validation.bigint": "Must be an integer without decimals.",
  "validation.date": "Must be a valid date (ISO 8601).",
  "validation.required": "This field is required.",
  "validation.select": "Select an option.",
  "validation.minLength": "Must be at least {min} characters.",
  "validation.maxLength": "Must be at most {max} characters.",
  "validation.min": "Must be at least {min}.",
  "validation.max": "Must be at most {max}.",
  "validation.pattern": "Invalid format.",
  "validation.number": "Must be a valid number.",
  "validation.boolean": "Must be true or false.",
  "validation.json": "Invalid JSON.",
  "validation.unknownField": "Unexpected field.",
  "validation.common": "Must be a text value.",
  "validation.locale": "Must be a supported locale.",
  "validation.timezone": "Must be a valid IANA timezone.",
  "validation.country": "Must be a valid ISO country code.",
  "validation.phone": "Must be a valid phone number (E.164).",
  "validation.currency": "Must be a valid ISO 4217 currency code.",
  "validation.color": "Must be a valid hex color (#RRGGBB).",
  "validation.colorAlpha":
    "Must be a valid hex color (#RRGGBB or #RRGGBBAA).",
  "validation.time": "Must be a valid time (HH:mm).",
  "validation.timeSeconds": "Must be a valid time (HH:mm:ss).",
  "validation.url": "Must be a valid http(s) URL.",
  "validation.urlRelative":
    "Must be a valid http(s) URL or a path starting with /.",
  "field.phoneCountry": "Country code",
  "field.phoneNumber": "Phone number",
  "field.chooseColor": "Choose color",
  "field.colorTitle": "Pick a color",
  "field.colorDescription":
    "Choose a hue on the wheel and adjust brightness and alpha.",
  "field.colorWheel": "Color wheel",
  "field.colorHex": "Hex color",
  "field.colorBrightness": "Brightness",
  "field.colorOpacity": "Alpha",
  "field.colorPresets": "Color presets",
  "field.openUrl": "Open URL",
  "field.multipleSelection": "Multiple selection",
  "field.noOptions": "No options available.",
  "field.invalidFile": "Invalid value",
  "field.currentFile": "Current file: {size}",
  "field.noFile": "No file.",
  "field.removeFile": "Remove",
  "field.phonePlaceholder": "555 123 4567",

  "error.unique": "This value is already in use.",
  "error.uniqueGeneric": "A record with this data already exists.",
  "error.relation": "The related record does not exist or is not accessible.",
  "error.notFound": "The record no longer exists.",
  "error.write": "Could not save the record.",
  "error.denied": "You do not have access to this resource.",

  "action.create": "Create",
  "action.view": "View",
  "action.edit": "Edit",
  "action.delete": "Delete",
  "action.save": "Save",
  "action.cancel": "Cancel",
  "action.deleteConfirm": "This action cannot be undone.",
  "form.label": "Form",
  "form.loading": "Preparing form…",
  "form.ready": "Form ready",

  "shell.dashboard": "Dashboard",
  "shell.panel": "Panel",
  "shell.navigation": "Panel navigation",
  "shell.list": "List",
  "shell.administration": "Administration",
  "shell.account": "My account",
  "shell.signOut": "Sign out",
  "shell.user": "User",
  "shell.organizations": "Organizations",
  "shell.noOrganization": "No organization",
  "shell.noOrganizations": "No organizations assigned",
  "shell.record": "{count} record",
  "shell.records": "{count} records",
  "shell.searchPlaceholder": "Search…",
  "shell.search": "Search",
  "shell.clear": "Clear",
  "shell.filters": "Filters",
  "shell.apply": "Apply",
  "shell.anyOption": "Any",
  "shell.clearFilters": "Clear filters",
  "shell.yes": "Yes",
  "shell.no": "No",
  "shell.export": "Export",
  "shell.import": "Import",
  "shell.exported": "Exported {rows} rows.",
  "shell.imported": "Imported {imported}, failed {failed}.",
  "shell.exportFailed": "Export failed.",
  "shell.importFailed": "Import failed.",
  "shell.noResults": "No results",
  "shell.noMatches": "No matches for “{query}”.",
  "shell.empty": "No records yet.",
  "shell.actions": "Actions",
  "shell.previous": "Previous",
  "shell.next": "Next",
  "shell.page": "Page {page} of {total}",
  "shell.createTitle": "Create {label}",
  "shell.editTitle": "Edit {label}",
  "shell.formHint":
    "The server performs the final validation; the form only avoids unnecessary round trips.",
  "shell.detailSubtitle": "Record detail",
  "shell.data": "Data",
  "shell.back": "Back",
  "shell.saving": "Saving…",
  "shell.confirm": "Confirm",
  "shell.actionDone": "Action completed.",
  "shell.saved": "Saved.",
  "shell.deleted": "Deleted.",
  "shell.confirmAction": "Do you confirm this action?",
  "shell.changeTheme": "Change theme",
  "shell.skipToContent": "Skip to main content",
  "shell.from": "From",
  "shell.to": "To",
  "shell.theme": "Theme",
  "shell.themeSystem": "System",
  "shell.themeLight": "Light",
  "shell.themeDark": "Dark",
  "shell.deleteTitle": "Delete this record?",
  "shell.selectOption": "Select an option",
  "shell.noValue": "No value",
  "filter.today": "Today",
  "filter.yesterday": "Yesterday",
  "filter.tomorrow": "Tomorrow",
  "filter.week": "This week",
  "filter.month": "This month",
  "filter.year": "This year",
  "filter.last7": "Last 7 days",
  "filter.last30": "Last 30 days",
  "filter.last90": "Last 90 days",
  "shell.noResources": "No resources yet",
  "shell.noResourcesDescription":
    "The panel already has a sidebar, login and this page. Only the first resource is missing.",
  "shell.dashboardDescription":
    "The widgets and resources declared in panel.ts appear here.",
  "shell.resources": "Resources",
  "shell.model": "Model",
  "shell.open": "Open",
  "shell.lightMode": "Light mode",
  "shell.darkMode": "Dark mode",
  "shell.toggleSidebar": "Toggle sidebar",
  "shell.sidebar": "Sidebar",
  "shell.sidebarDescription": "Displays the mobile sidebar.",
  "shell.close": "Close",
  "shell.breadcrumb": "Breadcrumb",
  "shell.actionsFor": "Actions for {label}",
  "shell.listFor": "List {label}",
  "shell.selected": "Selected",

  "error.session": "Your session expired. Sign in again.",
  "error.resourceNotFound": "Resource not found.",
  "error.actionNotDeclared": 'Action "{name}" is not declared in the resource.',
  "error.actionNoHandler":
    'Action "{name}" has no handler in src/dashild/actions.',
  "error.actionFailed": "The action failed.",
  "error.relationDenied": "That record is outside your scope.",
  "error.deleteFailed": "Could not delete the record.",

  "widget.empty": "No data yet.",
  "widget.error": "This widget could not be loaded.",
  "widget.customize": "Customize dashboard",
  "widget.order": "Order",
  "widget.width": "Width",
  "widget.hidden": "Hidden",
  "widget.visible": "Visible",
  "widget.preferencesSaved": "Dashboard preferences saved.",
  "widget.preferencesFailed": "Could not save dashboard preferences.",
  "widget.preferencesInvalid": "Invalid dashboard preferences.",
  "widget.preferencesUnavailable": "Dashboard preferences are not available.",
  "widget.series": "Series {number}",
  "widget.chartSummary": "Chart: {series}, {points}.",
  "widget.chartSummaryTitled": "{title}: {series}, {points}.",
  "widget.chartSeriesOne": "1 series",
  "widget.chartSeriesMany": "{count} series",
  "widget.chartPointOne": "1 point",
  "widget.chartPointMany": "{count} points",
  "widget.chartData": "Chart data",
  "widget.chartDataTitle": "Chart data: {title}",
  "widget.chartCategory": "Category",
  "widget.tableCaption": "Widget table",
  "widget.untitled": "Widget",
  "widget.notRegistered": "Widget not registered: {name}",

  "relation.title": "Related records",
  "relation.searchPlaceholder": "Search related records…",
  "relation.child": "Related",
  "relation.create": "Add relation",
  "relation.save": "Save relation",
  "relation.cancel": "Cancel",
  "relation.delete": "Remove",
  "relation.deleteConfirm": "Remove this relation?",
  "relation.empty": "No related records.",
  "relation.reorderUp": "Move up",
  "relation.reorderDown": "Move down",
  "relation.previous": "Previous",
  "relation.next": "Next",
  "relation.page": "Page {page} of {total}",
  "relation.kindManyToMany": "Many-to-many relation.",
  "relation.kindOneToMany": "One-to-many relation.",
  "relation.detach": "Detach",
  "relation.dissociate": "Dissociate",
  "relation.createRelated": "Create related",
  "relation.selectRelated": "Select related",
  "relation.selectPlaceholder": "Select…",
  "relation.attach": "Attach",
  "relation.associate": "Associate",
} as const;

export type MessageKey = keyof typeof en;

const es: Record<MessageKey, string> = {
  "validation.uuid": "Debe ser un UUID válido.",
  "validation.email": "Debe ser un email válido.",
  "validation.integer": "Debe ser un número entero.",
  "validation.finite": "Debe ser un número finito.",
  "validation.decimal":
    "Debe ser un decimal válido, por ejemplo 19.99 o -0.5.",
  "validation.bigint": "Debe ser un número entero sin decimales.",
  "validation.date": "Debe ser una fecha válida (ISO 8601).",
  "validation.required": "Este campo es obligatorio.",
  "validation.select": "Selecciona una opción.",
  "validation.minLength": "Mínimo {min} caracteres.",
  "validation.maxLength": "Máximo {max} caracteres.",
  "validation.min": "Mínimo {min}.",
  "validation.max": "Máximo {max}.",
  "validation.pattern": "El formato no es válido.",
  "validation.number": "Debe ser un número válido.",
  "validation.boolean": "Debe ser verdadero o falso.",
  "validation.json": "JSON no válido.",
  "validation.unknownField": "Campo no permitido.",
  "validation.common": "Debe ser un valor de texto.",
  "validation.locale": "Debe ser un locale admitido.",
  "validation.timezone": "Debe ser una zona horaria IANA válida.",
  "validation.country": "Debe ser un código de país ISO válido.",
  "validation.phone": "Debe ser un teléfono válido (E.164).",
  "validation.currency": "Debe ser un código de moneda ISO 4217 válido.",
  "validation.color": "Debe ser un color hexadecimal válido (#RRGGBB).",
  "validation.colorAlpha":
    "Debe ser un color hexadecimal válido (#RRGGBB o #RRGGBBAA).",
  "validation.time": "Debe ser una hora válida (HH:mm).",
  "validation.timeSeconds": "Debe ser una hora válida (HH:mm:ss).",
  "validation.url": "Debe ser una URL http(s) válida.",
  "validation.urlRelative":
    "Debe ser una URL http(s) válida o una ruta que empiece por /.",
  "field.phoneCountry": "Prefijo telefónico",
  "field.phoneNumber": "Teléfono",
  "field.chooseColor": "Elegir color",
  "field.colorTitle": "Elige un color",
  "field.colorDescription":
    "Elige un tono en la rueda y ajusta el brillo y el alfa.",
  "field.colorWheel": "Rueda cromática",
  "field.colorHex": "Color hexadecimal",
  "field.colorBrightness": "Brillo",
  "field.colorOpacity": "Alfa",
  "field.colorPresets": "Colores predefinidos",
  "field.openUrl": "Abrir URL",
  "field.multipleSelection": "Selección múltiple",
  "field.noOptions": "Sin opciones disponibles.",
  "field.invalidFile": "Valor inválido",
  "field.currentFile": "Archivo actual: {size}",
  "field.noFile": "Sin archivo.",
  "field.removeFile": "Quitar",
  "field.phonePlaceholder": "612 34 56 78",


  "error.unique": "Este valor ya está en uso.",
  "error.uniqueGeneric": "Ya existe un registro con esos datos.",
  "error.relation": "El registro relacionado no existe o no es accesible.",
  "error.notFound": "El registro ya no existe.",
  "error.write": "No se pudo guardar el registro.",
  "error.denied": "No tienes acceso a este recurso.",

  "action.create": "Crear",
  "action.view": "Ver",
  "action.edit": "Editar",
  "action.delete": "Eliminar",
  "action.save": "Guardar",
  "action.cancel": "Cancelar",
  "action.deleteConfirm": "Esta acción no se puede deshacer.",
  "form.label": "Formulario",
  "form.loading": "Preparando el formulario…",
  "form.ready": "Formulario listo",

  "shell.dashboard": "Dashboard",
  "shell.panel": "Panel",
  "shell.navigation": "Navegación del panel",
  "shell.list": "Listado",
  "shell.administration": "Administración",
  "shell.account": "Mi cuenta",
  "shell.signOut": "Cerrar sesión",
  "shell.user": "Usuario",
  "shell.organizations": "Organizaciones",
  "shell.noOrganization": "Sin organización",
  "shell.noOrganizations": "Sin organizaciones asignadas",
  "shell.record": "{count} registro",
  "shell.records": "{count} registros",
  "shell.searchPlaceholder": "Buscar…",
  "shell.search": "Buscar",
  "shell.clear": "Limpiar",
  "shell.filters": "Filtros",
  "shell.apply": "Aplicar",
  "shell.anyOption": "Todos",
  "shell.clearFilters": "Limpiar filtros",
  "shell.yes": "Sí",
  "shell.no": "No",
  "shell.export": "Exportar",
  "shell.import": "Importar",
  "shell.exported": "Se exportaron {rows} filas.",
  "shell.imported": "Importadas {imported}, fallidas {failed}.",
  "shell.exportFailed": "Error al exportar.",
  "shell.importFailed": "Error al importar.",
  "shell.noResults": "Sin resultados",
  "shell.noMatches": "No hay coincidencias para «{query}».",
  "shell.empty": "Todavía no hay registros.",
  "shell.actions": "Acciones",
  "shell.previous": "Anterior",
  "shell.next": "Siguiente",
  "shell.page": "Página {page} de {total}",
  "shell.createTitle": "Crear {label}",
  "shell.editTitle": "Editar {label}",
  "shell.formHint":
    "La validación final la hace el servidor; el formulario solo evita viajes innecesarios.",
  "shell.detailSubtitle": "Detalle del registro",
  "shell.data": "Datos",
  "shell.back": "Volver",
  "shell.saving": "Guardando…",
  "shell.confirm": "Confirmar",
  "shell.actionDone": "Acción completada.",
  "shell.saved": "Guardado.",
  "shell.deleted": "Eliminado.",
  "shell.confirmAction": "¿Confirmas la acción?",
  "shell.changeTheme": "Cambiar tema",
  "shell.skipToContent": "Saltar al contenido principal",
  "shell.from": "Desde",
  "shell.to": "Hasta",
  "shell.theme": "Tema",
  "shell.themeSystem": "Sistema",
  "shell.themeLight": "Claro",
  "shell.themeDark": "Oscuro",
  "shell.deleteTitle": "¿Eliminar este registro?",
  "shell.selectOption": "Selecciona una opción",
  "shell.noValue": "Sin valor",
  "filter.today": "Hoy",
  "filter.yesterday": "Ayer",
  "filter.tomorrow": "Mañana",
  "filter.week": "Esta semana",
  "filter.month": "Este mes",
  "filter.year": "Este año",
  "filter.last7": "Últimos 7 días",
  "filter.last30": "Últimos 30 días",
  "filter.last90": "Últimos 90 días",
  "shell.noResources": "Todavía no hay recursos",
  "shell.noResourcesDescription":
    "El panel ya tiene sidebar, login y esta página. Solo falta el primer recurso.",
  "shell.dashboardDescription":
    "Los widgets y recursos que declares en panel.ts aparecen aquí.",
  "shell.resources": "Recursos",
  "shell.model": "Modelo",
  "shell.open": "Abrir",
  "shell.lightMode": "Modo claro",
  "shell.darkMode": "Modo oscuro",
  "shell.toggleSidebar": "Mostrar u ocultar barra lateral",
  "shell.sidebar": "Barra lateral",
  "shell.sidebarDescription": "Muestra la barra lateral móvil.",
  "shell.close": "Cerrar",
  "shell.breadcrumb": "Migas de pan",
  "shell.actionsFor": "Acciones para {label}",
  "shell.listFor": "Listado de {label}",
  "shell.selected": "Seleccionada",

  "error.session": "La sesión ha caducado. Vuelve a entrar.",
  "error.resourceNotFound": "Recurso no encontrado.",
  "error.actionNotDeclared":
    'La acción "{name}" no está declarada en el recurso.',
  "error.actionNoHandler":
    'La acción "{name}" no tiene handler en src/dashild/actions.',
  "error.actionFailed": "La acción falló.",
  "error.relationDenied": "Ese registro está fuera de tu ámbito.",
  "error.deleteFailed": "No se pudo eliminar el registro.",

  "widget.empty": "Todavía no hay datos.",
  "widget.error": "No se pudo cargar este widget.",
  "widget.customize": "Personalizar dashboard",
  "widget.order": "Orden",
  "widget.width": "Ancho",
  "widget.hidden": "Oculto",
  "widget.visible": "Visible",
  "widget.preferencesSaved": "Preferencias del dashboard guardadas.",
  "widget.preferencesFailed":
    "No se pudieron guardar las preferencias del dashboard.",
  "widget.preferencesInvalid": "Preferencias del dashboard no válidas.",
  "widget.preferencesUnavailable":
    "Las preferencias del dashboard no están disponibles.",
  "widget.series": "Serie {number}",
  "widget.chartSummary": "Gráfico: {series}, {points}.",
  "widget.chartSummaryTitled": "{title}: {series}, {points}.",
  "widget.chartSeriesOne": "1 serie",
  "widget.chartSeriesMany": "{count} series",
  "widget.chartPointOne": "1 punto",
  "widget.chartPointMany": "{count} puntos",
  "widget.chartData": "Datos del gráfico",
  "widget.chartDataTitle": "Datos del gráfico: {title}",
  "widget.chartCategory": "Categoría",
  "widget.tableCaption": "Tabla del widget",
  "widget.untitled": "Widget",
  "widget.notRegistered": "Widget no registrado: {name}",

  "relation.title": "Registros relacionados",
  "relation.searchPlaceholder": "Buscar registros relacionados…",
  "relation.child": "Relacionado",
  "relation.create": "Añadir relación",
  "relation.save": "Guardar relación",
  "relation.cancel": "Cancelar",
  "relation.delete": "Quitar",
  "relation.deleteConfirm": "¿Quitar esta relación?",
  "relation.empty": "No hay registros relacionados.",
  "relation.reorderUp": "Subir",
  "relation.reorderDown": "Bajar",
  "relation.previous": "Anterior",
  "relation.next": "Siguiente",
  "relation.page": "Página {page} de {total}",
  "relation.kindManyToMany": "Relación muchos a muchos.",
  "relation.kindOneToMany": "Relación uno a muchos.",
  "relation.detach": "Desvincular",
  "relation.dissociate": "Desasociar",
  "relation.createRelated": "Crear relacionado",
  "relation.selectRelated": "Seleccionar relacionado",
  "relation.selectPlaceholder": "Selecciona…",
  "relation.attach": "Vincular",
  "relation.associate": "Asociar",
};

export const messages: Record<string, Record<MessageKey, string>> = {
  en,
  es,
};

/** Returns the supported locale whose language matches, if any. */
export function matchLocale(value: unknown): Locale | undefined {
  if (typeof value !== "string") return undefined;
  const requested = value.trim().toLowerCase();
  if (!requested) return undefined;
  const exact = Object.keys(messages).find(
    (locale) => locale.toLowerCase() === requested,
  );
  if (exact) return exact;
  const language = requested.split(/[-_]/)[0];
  const byLanguage = Object.keys(messages).find(
    (locale) => locale.toLowerCase().split(/[-_]/)[0] === language,
  );
  if (byLanguage) return byLanguage;
  if (language === "es") return "es";
  if (language === "en") return "en";
  return undefined;
}

export function normalizeLocale(locale: string | undefined): Locale {
  return matchLocale(locale) ?? DEFAULT_LOCALE;
}

/**
 * Resolves a key with `{param}` interpolation.
 *
 * Unknown locales fall back to English; unknown keys fall back to the key
 * itself so a missing translation is visible instead of silent.
 */
export function translate(
  locale: Locale | undefined,
  key: MessageKey,
  params?: Record<string, string | number>,
): string {
  const catalog = messages[normalizeLocale(locale)];
  const template = catalog?.[key] ?? messages.en?.[key] ?? key;

  return template.replace(/\{(\w+)\}/g, (_match, name: string) =>
    String(params?.[name] ?? ""),
  );
}
