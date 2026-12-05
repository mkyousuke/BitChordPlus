import { useEffect } from "react";
import { createPortal } from "react-dom";
import { AlertTriangle } from "lucide-react";

/**
 * In-app Liquid Glass confirmation dialog so native browser confirm() dialogs
 * ("localhost:XXXX indique...") never appear.
 */
export function ConfirmModal({ dialog, onResolve }) {
  useEffect(() => {
    if (!dialog) return;
    const onKeyDown = (e) => {
      if (e.key === "Escape") {
        e.preventDefault();
        onResolve(false);
      } else if (e.key === "Enter") {
        e.preventDefault();
        onResolve(true);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [dialog, onResolve]);

  if (!dialog) return null;

  const {
    title = "Confirmer l’action",
    message = "",
    confirmLabel = "Confirmer",
    cancelLabel = "Annuler",
    danger = false,
  } = dialog;

  return createPortal(
    <div
      className="modal-backdrop bc-glass-backdrop"
      role="presentation"
      onClick={() => onResolve(false)}
      onContextMenu={(e) => e.preventDefault()}
    >
      <div
        className="modal-card bc-confirm-card"
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="bc-confirm-title"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="bc-confirm-head">
          {danger && (
            <div className="bc-confirm-icon danger" aria-hidden="true">
              <AlertTriangle size={18} />
            </div>
          )}
          <h3 id="bc-confirm-title" className="bc-confirm-title">
            {title}
          </h3>
        </div>
        {message && <p className="bc-confirm-body">{message}</p>}
        <div className="bc-confirm-actions">
          <button
            type="button"
            className="pill bc-confirm-cancel"
            onClick={() => onResolve(false)}
          >
            {cancelLabel}
          </button>
          <button
            type="button"
            className={`pill ${danger ? "bc-confirm-danger" : "primary"}`}
            autoFocus
            onClick={() => onResolve(true)}
          >
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
