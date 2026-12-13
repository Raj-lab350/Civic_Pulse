import React from 'react';
import { UiFeedbackProvider } from './ToastContext';

export function ToastProviderWrapper({ children }: { children: React.ReactNode }) {
  return <UiFeedbackProvider>{children}</UiFeedbackProvider>;
}
