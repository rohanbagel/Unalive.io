"use client";

import { useEffect, useRef } from "react";

export function ConfirmLeave({ title, detail, action, onCancel, onLeave }: {
  title: string; detail: string; action: string; onCancel: () => void; onLeave: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    dialog.current?.showModal();
  }, []);

  return (
    <dialog ref={dialog} className="leave-dialog" aria-labelledby="leave-title" onClose={onCancel}>
      <h2 id="leave-title">{title}</h2>
      <p>{detail}</p>
      <form method="dialog" className="dialog-actions">
        <button className="button button-secondary" value="cancel">Stay</button>
        <button className="button button-primary" type="button" onClick={onLeave}>{action}</button>
      </form>
    </dialog>
  );
}
