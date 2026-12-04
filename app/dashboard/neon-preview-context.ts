'use client';

import { createContext, createElement, type ReactNode } from 'react';

export const NeonMidPreview = createContext(false);

export function NeonMidPreviewProvider({ children }: { children: ReactNode }) {
  return createElement(NeonMidPreview.Provider, { value: true }, children);
}
