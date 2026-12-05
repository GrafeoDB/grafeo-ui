import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { Toast, ToastRegion, ToastTitle, createToaster } from "@ui-sdk/react/toast";

export interface ToastApi {
  /** Shows a message; it replaces the one showing and hides after 4 seconds, unless hovered or focused. */
  show(message: string): void;
}

const ToastContext = createContext<ToastApi | null>(null);

/** Short messages ("Link copied."): one at a time, announced politely, never a tab stop. */
export function ToastProvider({ children }: { children: ReactNode }) {
  const [toaster] = useState(() => createToaster({ duration: 4000 }));
  useEffect(() => () => void toaster.dismiss(), [toaster]);
  const api = useMemo<ToastApi>(
    () => ({
      show(message) {
        toaster.dismiss();
        toaster(message);
      },
    }),
    [toaster],
  );
  // UI SDK makes each toast a tab stop; this one has no action, so F6 is its only way in
  const untab = (el: HTMLElement | null) => el?.setAttribute("tabindex", "-1");
  return (
    <ToastContext.Provider value={api}>
      {children}
      <ToastRegion toaster={toaster} maxVisible={1} className="gu-toast-region">
        {() => (
          <Toast className="gu-toast" ref={untab}>
            <ToastTitle />
          </Toast>
        )}
      </ToastRegion>
    </ToastContext.Provider>
  );
}

export function useToast(): ToastApi {
  const api = useContext(ToastContext);
  if (!api) throw new Error("useToast must be used inside a ToastProvider");
  return api;
}
