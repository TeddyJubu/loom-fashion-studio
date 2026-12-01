import React, { useState, useEffect } from "react";
import {
  AlertDialog,
  AlertDialogBackdrop,
  AlertDialogClose,
  AlertDialogContent,
  AlertDialogTitle,
  AlertDialogDescription,
  createConfirm,
} from "@ui-sdk/react/alert-dialog";
import {
  Dialog,
  DialogBackdrop,
  DialogClose,
  DialogContent,
  DialogTitle,
  DialogDescription,
  createDialogController,
} from "@ui-sdk/react/dialog";
import { Field, FieldLabel, FieldDescription } from "@ui-sdk/react/field";
import { Textarea } from "@ui-sdk/react/textarea";
import { Button } from "@ui-sdk/react/button";

const confirmation = createConfirm();
const textEntry = createDialogController();

export function StudioModal({ label, onClose, className = "", children }) {
  return (
    <Dialog
      open
      dismissible={!!onClose}
      onOpenChange={(open, details) => {
        if (!open) {
          details.cancel();
          onClose?.();
        }
      }}
    >
      <DialogBackdrop className="studio-dialog-backdrop" />
      <DialogContent
        className={`studio-modal-content ${className}`}
        data-studio-sdk=""
        render={<section />}
      >
        <DialogTitle className="sr-only">{label}</DialogTitle>
        {children}
      </DialogContent>
    </Dialog>
  );
}

export function StudioNavigation({ open, onOpenChange, children }) {
  const [desktop, setDesktop] = useState(
    () => matchMedia("(min-width: 901px)").matches,
  );
  useEffect(() => {
    const media = matchMedia("(min-width: 901px)");
    const change = () => setDesktop(media.matches);
    media.addEventListener("change", change);
    return () => media.removeEventListener("change", change);
  }, []);
  return desktop ? (
    <aside
      id="workspace-navigation"
      className="sidebar"
      aria-label="Workspace navigation"
    >
      {children}
    </aside>
  ) : (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogBackdrop className="navigation-backdrop" />
      <DialogContent
        id="workspace-navigation"
        className="sidebar mobile-open studio-navigation"
        render={<aside />}
      >
        <DialogTitle className="sr-only">Workspace navigation</DialogTitle>
        {children}
      </DialogContent>
    </Dialog>
  );
}

export function confirmAction(message) {
  const title = message.match(/^.*?\?/)?.[0] || "Confirm this change";
  const action = /^(Delete|Remove|Permanently delete)/i.test(message)
    ? "Delete"
    : /^Archive/i.test(message)
      ? "Archive"
      : /^Clear/i.test(message)
        ? "Clear history"
        : /^(Close without|Discard)/i.test(message)
          ? "Discard changes"
          : "Continue";
  return confirmation({
    title,
    description:
      message === title
        ? "You can cancel to leave your work unchanged."
        : message.replace(title, "").trim(),
    action,
  });
}

export async function requestText(message, initial = "") {
  const { returnValue } = await textEntry.open({
    payload: { message, initial, copy: !!initial },
  });
  return returnValue ?? null;
}

function TextEntry({ payload }) {
  const [value, setValue] = useState(payload?.initial || "");
  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        textEntry.close({ returnValue: value });
      }}
    >
      <DialogTitle>
        {payload?.copy ? "Copy image link" : "Report image issue"}
      </DialogTitle>
      <DialogDescription>
        {payload?.copy
          ? "Select and copy this link. The recipient needs access to your workspace."
          : "Your note is saved under Help → Workspace image issues. It isn’t sent automatically."}
      </DialogDescription>
      <Field>
        <FieldLabel>
          {payload?.copy ? "Image link" : "Describe what needs fixing"}
        </FieldLabel>
        <Textarea
          value={value}
          onValueChange={setValue}
          readOnly={payload?.copy}
          required
          minLength={5}
          maxLength={2000}
          rows={4}
        />
        {!payload?.copy && (
          <FieldDescription>5 to 2,000 characters.</FieldDescription>
        )}
      </Field>
      <div className="studio-dialog-actions">
        <DialogClose className="secondary">Cancel</DialogClose>
        <Button type="submit" className="primary">
          {payload?.copy ? "Done" : "Save issue"}
        </Button>
      </div>
    </form>
  );
}

export function StudioDialogHost() {
  return (
    <>
      <AlertDialog controller={confirmation.controller}>
        <AlertDialogBackdrop className="studio-dialog-backdrop" />
        <AlertDialogContent
          className="studio-question studio-confirm"
          data-studio-sdk=""
        >
          {(state) => (
            <>
              <AlertDialogTitle>{state.payload?.title}</AlertDialogTitle>
              <AlertDialogDescription>
                {state.payload?.description}
              </AlertDialogDescription>
              <div className="studio-dialog-actions">
                <AlertDialogClose className="secondary">
                  Cancel
                </AlertDialogClose>
                <AlertDialogClose
                  className="primary danger"
                  value="confirm"
                  data-agent-confirm="Confirms a change that removes or discards saved work"
                >
                  {state.payload?.action}
                </AlertDialogClose>
              </div>
            </>
          )}
        </AlertDialogContent>
      </AlertDialog>
      <Dialog controller={textEntry}>
        <DialogBackdrop className="studio-dialog-backdrop" />
        <DialogContent className="studio-question" data-studio-sdk="">
          {(state) => <TextEntry payload={state.payload} />}
        </DialogContent>
      </Dialog>
    </>
  );
}
