/**
 * @dashild/admin — client runtime.
 *
 * Presentational shell for the panel. It receives serializable data and server
 * actions as props; it never imports Prisma, policies or the app's panel
 * config. The mount route owns the server-only work.
 */

export { AdminShell, type AdminShellProps } from "./components/admin-shell.js";
export { IconProvider, useIcons } from "./icon-context.js";
export { AppSidebar, type AppSidebarProps } from "./components/app-sidebar.js";
export {
  DashboardHome,
} from "./components/dashboard-home.js";
export { DashboardWidgets } from "./components/dashboard-widgets.js";
export type {
  DashboardChartWidget,
  DashboardStatsWidget,
  DashboardTableWidget,
  DashboardWidget,
  DashboardWidgetError,
} from "./widgets.js";
export { formatCell } from "./components/format-cell.js";
export {
  resolveIcon,
  resourceIcon,
  type IconMap,
} from "./components/icon-map.js";
export { NavMain, type NavGroup, type NavResource } from "./components/nav-main.js";
export { BrandMark } from "./components/brand-mark.js";
export { PanelTheme } from "./components/panel-theme.js";
export { RelationManager } from "./components/relation-manager.js";
export { RelationEditor } from "./components/relation-editor.js";
export { ResourceDetail } from "./components/resource-detail.js";
export { ResourceForm } from "./components/resource-form.js";
export { ActionForm } from "./components/action-form.js";
export { PageForm } from "./components/page-form.js";
export { defineFormPage, type FormPageOptions } from "./form-page.js";
export {
  RegistryProvider,
  useRegistry,
  type CellRendererProps,
  type FieldRendererProps,
  type Registry,
  type WidgetRendererProps,
} from "./registry.js";
export { ResourceTable } from "./components/resource-table.js";
export {
  resolveCardLayout,
  type ResolvedCardLayout,
} from "./components/card-layout.js";
export { ResourceCards } from "./components/resource-cards.js";
export { ThemeSync } from "./components/theme-sync.js";
export { ThemeScript, type ThemeScriptProps } from "./theme-script.js";
export { TimezoneProvider, useTimezone } from "./timezone-context.js";
export {
  FormatLocaleProvider,
  useFormatLocale,
} from "./format-locale-context.js";

export { buildFieldsSchema, buildFormSchema } from "./forms/schema.js";
export { toMajorUnits, toMinorUnits, unitScale } from "./units.js";
export {
  DEFAULT_PANEL_PRIMARY,
  DEFAULT_THEME_MODE,
  maxWidthClass,
  panelThemeStyle,
  type ThemeMode,
} from "./theme.js";

export type {
  DeleteAction,
  FieldErrors,
  RunAction,
  RunActionInput,
  RunActionResult,
  SaveAction,
  WidgetPreferencesAction,
  FormOption,
  SaveInput,
  SaveResult,
} from "./types.js";
