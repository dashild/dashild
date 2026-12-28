"use client";

import { translate, type Locale } from "@dashild/core";

import { useRegistry } from "../registry.js";

export function CustomWidgetSlot({
  component,
  data,
  title,
  description,
  locale,
}: {
  component: string;
  data: Record<string, unknown>;
  title?: string;
  description?: string;
  locale?: Locale;
}) {
  const { widgets } = useRegistry();
  const Renderer = widgets[component];
  if (!Renderer) {
    return (
      <p className="text-sm text-muted-foreground">
        {translate(locale, "widget.notRegistered", { name: component })}
      </p>
    );
  }
  return (
    <Renderer
      data={data}
      title={title}
      description={description}
      locale={locale}
    />
  );
}
