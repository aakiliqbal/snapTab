import { useRef, type FormEvent } from "react";
import { X } from "lucide-react";
import { motion } from "motion/react";
import { type ShortcutDraft } from "../../domain/drafts";
import { ShortcutForm } from "../shortcut-editor";
import { useDialogFocus } from "./useDialogFocus";

type ShortcutModalProps = {
  draft: ShortcutDraft;
  iconMessage?: string | null;
  onChangeDraft: (draft: ShortcutDraft) => void;
  onClose: () => void;
  onDelete: () => void;
  onSave: (event: FormEvent<HTMLFormElement>) => void;
};

export function ShortcutModal({
  draft,
  iconMessage,
  onChangeDraft,
  onClose,
  onDelete,
  onSave
}: ShortcutModalProps) {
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
        aria-labelledby="quick-link-title"
        aria-modal="true"
        className="quick-link-modal"
        exit={{ opacity: 0, scale: 0.97, y: 8 }}
        initial={{ opacity: 0, scale: 0.97, y: 12 }}
        ref={modalRef}
        role="dialog"
        transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
      >
        <div className="modal-header">
          <h1 id="quick-link-title">{draft.id ? "Edit shortcut" : "Add shortcut"}</h1>
          <button className="modal-close" type="button" onClick={onClose} aria-label="Close">
            <span>Close</span>
            <span className="modal-close-icon" aria-hidden="true">
              <X size={13} strokeWidth={2.5} />
            </span>
          </button>
        </div>

        <ShortcutForm
          autoFetchWebsiteIcon={!draft.id}
          draft={draft}
          iconMessage={iconMessage}
          onCancel={onClose}
          onChangeDraft={onChangeDraft}
          onDelete={onDelete}
          onSave={onSave}
        />
      </motion.section>
    </motion.div>
  );
}
