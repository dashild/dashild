"use client";

import { createContext, useContext, type ReactNode } from "react";

const TimezoneContext = createContext<string | undefined>(undefined);

/** Provides the panel timezone to client cells rendered under the shell. */
export function TimezoneProvider({
  timezone,
  children,
}: {
  timezone?: string;
  children: ReactNode;
}) {
  return (
    <TimezoneContext.Provider value={timezone}>
      {children}
    </TimezoneContext.Provider>
  );
}

export function useTimezone(): string | undefined {
  return useContext(TimezoneContext);
}
