"use client";
import { useEffect, useId, useRef } from "react";
import { X } from "lucide-react";
export function Modal({
  title,
  children,
  onClose,
  wide = false,
}: {
  title: string;
  children: React.ReactNode;
  onClose: () => void;
  wide?: boolean;
}) {
  const id = useId();
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current!;
    dialog.showModal();
    return () => dialog.close();
  }, []);
  return (
    <dialog
      ref={ref}
      aria-labelledby={id}
      className={wide ? "wide" : ""}
      onCancel={onClose}
      onClick={(event) => {
        if (event.target === ref.current) onClose();
      }}
    >
      <div>
        <div className="panel-head">
          <h2 id={id}>{title}</h2>
          <button type="button" className="icon-btn" aria-label="Close dialog" onClick={onClose}>
            <X />
          </button>
        </div>
        <div className="modal-content">{children}</div>
      </div>
    </dialog>
  );
}
export function ResetConfirmation({
  id,
  onConfirm,
  onClose,
}: {
  id: string;
  onConfirm: () => void;
  onClose: () => void;
}) {
  return (
    <Modal title="Reset recipient history?" onClose={onClose}>
      <div className="stack">
        <p>
          This permanently removes all disclosures, audit records and committed facts for{" "}
          <strong>{id}</strong>. Other recipients keep their history.
        </p>
        <div className="actions end">
          <button className="btn" onClick={onClose}>
            Cancel
          </button>
          <button className="btn destructive" onClick={onConfirm}>
            Reset history
          </button>
        </div>
      </div>
    </Modal>
  );
}
