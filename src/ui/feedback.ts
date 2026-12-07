export type ToastKind = "info" | "success" | "warning" | "error";

const toastRoot = () => document.querySelector<HTMLDivElement>("#toasts");

export function toast(message: string, kind: ToastKind = "info", duration = 3600): void {
  const root = toastRoot();
  if (!root) {
    console.log(`[toast:${kind}] ${message}`);
    return;
  }
  const element = document.createElement("div");
  element.className = `toast toast--${kind}`;
  element.setAttribute("role", kind === "error" ? "alert" : "status");
  const dot = document.createElement("span");
  dot.className = "toast__dot";
  const text = document.createElement("span");
  text.textContent = message;
  element.append(dot, text);
  root.appendChild(element);
  requestAnimationFrame(() => element.classList.add("is-visible"));
  window.setTimeout(() => {
    element.classList.remove("is-visible");
    window.setTimeout(() => element.remove(), 220);
  }, duration);
}

export interface ConfirmOptions {
  title: string;
  body: string;
  kicker?: string;
  confirmLabel?: string;
  danger?: boolean;
}

export function confirmDialog(options: ConfirmOptions): Promise<boolean> {
  const dialog = document.querySelector<HTMLDialogElement>("#confirm-dialog");
  const title = document.querySelector<HTMLElement>("#confirm-title");
  const body = document.querySelector<HTMLElement>("#confirm-body");
  const kicker = document.querySelector<HTMLElement>("#confirm-kicker");
  const ok = document.querySelector<HTMLButtonElement>("#confirm-ok");
  if (!dialog || !title || !body || !kicker || !ok) return Promise.resolve(false);

  title.textContent = options.title;
  body.textContent = options.body;
  kicker.textContent = options.kicker ?? "CONFIRM";
  ok.textContent = options.confirmLabel ?? "确认";
  ok.className = `btn ${options.danger === false ? "btn--primary" : "btn--danger"}`;

  return new Promise((resolve) => {
    const onClose = () => {
      dialog.removeEventListener("close", onClose);
      resolve(dialog.returnValue === "confirm");
    };
    dialog.returnValue = "cancel";
    dialog.addEventListener("close", onClose);
    dialog.showModal();
  });
}
