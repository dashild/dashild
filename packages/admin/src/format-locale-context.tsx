"use client";

import { createContext, useContext, type ReactNode } from "react";

const FormatLocaleContext = createContext<string | undefined>(undefined);

/** Provides the panel's regional locale to client cells and controls. */
export function FormatLocaleProvider({
  formatLocale,
  children,
}: {
  formatLocale?: string;
  children: ReactNode;
}) {
  return (
    <FormatLocaleContext.Provider value={formatLocale}>
      {children}
    </FormatLocaleContext.Provider>
  );
}

export function useFormatLocale(): string | undefined {
  return useContext(FormatLocaleContext);
}
