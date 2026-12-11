import { useRef, type FormEvent } from "react";
import { Folder as FolderIcon, X } from "lucide-react";
import { motion } from "motion/react";
import { type FolderEditDraft } from "../../domain/drafts";
import { useDialogFocus } from "./useDialogFocus";

type FolderModalProps = {
  draft: FolderEditDraft;
  onChangeDraft: (draft: FolderEditDraft) => void;
  onClose: () => void;
  onDelete: () => void;
  onSave: (event: FormEvent<HTMLFormElement>) => void;
};

export function FolderModal({ draft, onChangeDraft, onClose, onDelete, onSave }: FolderModalProps) {
  const modalRef = useRef<HTMLElement | null>(null);
  useDialogFocus(modalRef);

  return (
    <motion.div
      animate={{ opacity: 1 }}
      className="modal-backdrop"
      exit={{ opacity: 0 }}
      initial={{ opacity: 0 }}
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) {
          onClose();
        }
      }}
      role="presentation"
      transition={{ duration: 0.16, ease: "easeOut" }}
    >
      <motion.section
        animate={{ opacity: 1, scale: 1, y: 0 }}
        aria-labelledby="folder-title"
        aria-modal="true"
        className="quick-link-modal"
        exit={{ opacity: 0, scale: 0.97, y: 8 }}
        initial={{ opacity: 0, scale: 0.97, y: 12 }}
        ref={modalRef}
        role="dialog"
        transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
      >
        <div className="modal-header">
          <h1 id="folder-title">Edit folder</h1>
          <button className="modal-close" type="button" onClick={onClose} aria-label="Close">
            <span>Close</span>
            <span className="modal-close-icon" aria-hidden="true">
              <X size={13} strokeWidth={2.5} />
            </span>
          </button>
        </div>

        <form className="quick-link-form" onSubmit={onSave}>
          <label>
            <span>Title</span>
            <input autoFocus value={draft.title} onChange={(event) => onChangeDraft({ ...draft, title: event.target.value })} required />
          </label>

          <section className="icon-editor" aria-label="Folder icon">
            <div className="icon-preview-card">
              <span className="quick-link-icon folder-icon" style={{ backgroundColor: draft.iconBackground }} aria-hidden="true">
                <FolderIcon strokeWidth={2.25} />
              </span>
              <div>
                <strong>Folder icon</strong>
                <p>Pick a readable label and color for this folder.</p>
              </div>
            </div>

            <div className="icon-control-row">
              <label>
                <span>Icon label</span>
                <input
                  maxLength={2}
                  value={draft.iconLabel}
                  onChange={(event) => onChangeDraft({ ...draft, iconLabel: event.target.value })}
                />
              </label>

              <label>
                <span>Icon color</span>
                <input
                  className="color-input"
                  type="color"
                  value={draft.iconBackground}
                  onChange={(event) => onChangeDraft({ ...draft, iconBackground: event.target.value })}
                />
              </label>
            </div>
          </section>

          <div className="modal-actions">
            <button className="danger-button" type="button" onClick={onDelete}>
              Delete
            </button>
            <button className="secondary-button" type="button" onClick={onClose}>
              Cancel
            </button>
            <button className="primary-button" type="submit">
              Save
            </button>
          </div>
        </form>
      </motion.section>
    </motion.div>
  );
}
