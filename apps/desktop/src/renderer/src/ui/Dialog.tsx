import { IconAlertTriangle, IconX } from '@tabler/icons-react';
import { createContext, useContext, useEffect, useRef, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Dialog as AriaDialog, Heading, Modal, ModalOverlay, OverlayTriggerStateContext } from 'react-aria-components';

import { Button, IconButton } from './Button';

export type DialogSize = 'sm' | 'lg' | 'xl' | 'settings';

const backdrop = 'fixed inset-0 flex items-start justify-center px-4 pt-dialog-offset entering:animate-fade-in';

/** The dimmed backdrop: fades in, closes at once (like menus, so a click after Esc never meets a closing layer); the dialog sits a little above the middle (macOS, Fluent 2). */
export const overlayClass = `${backdrop} bg-overlay z-(--cs-z-dialog)`;

/** The same backdrop on the raised layer (token `z-dialog-raised`), for a dialog that stays above the others. */
export const raisedOverlayClass = `${backdrop} bg-overlay z-(--cs-z-dialog-raised)`;

/** Inside a raised dialog every dialog it opens is raised too, so a question never hides beneath it. */
const RaisedLayer = createContext(false);

const widths: Record<DialogSize, string> = { sm: 'w-dialog-sm', lg: 'w-dialog-lg', xl: 'w-dialog-xl', settings: 'w-dialog-settings' };

/** The dialog surface: corners `xl` (UI 2027 concept, section 8), the floating shadow; grows in slightly from 97 %. */
export function modalClass(size: DialogSize = 'sm'): string {
  return `${widths[size]} max-w-full overflow-hidden rounded-xl border border-border bg-surface-raised shadow-3 outline-none entering:animate-dialog-in`;
}

export const dialogTitleClass = 'text-lg font-semibold text-text';

/** The close button of a dialog's head; Escape does the same. */
export function DialogClose({ onPress }: { onPress?: () => void }) {
  const { t } = useTranslation();
  const state = useContext(OverlayTriggerStateContext);
  const button = useRef<HTMLButtonElement>(null);
  const close = onPress ?? (() => state?.close());
  // Focused, the button shows its tooltip, and React Aria's tooltip takes the Escape on the document in the capture
  // phase: the dialog never saw it (usability U-03). The window hears it first.
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || document.activeElement !== button.current) return;
      event.stopPropagation();
      if (onPress) onPress();
      else state?.close();
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [onPress, state]);
  return (
    <IconButton ref={button} label={t('dialog.close')} command="app.closeOverlay" onPress={close} data-testid="dialog-close">
      <IconX className="size-icon-sm" aria-hidden />
    </IconButton>
  );
}

export interface DialogProps {
  /** Open or not; a dialog mounted only while open leaves it out. */
  isOpen?: boolean | undefined;
  onClose: () => void;
  title: ReactNode;
  /** Before the title, e.g. the warning sign of an alert. */
  icon?: ReactNode | undefined;
  /** In the head between the title and the close button (a search field, a state). */
  headExtra?: ReactNode | undefined;
  /** Above the title, e.g. the steps of the first start; the head then has no line below it. */
  lead?: ReactNode | undefined;
  size?: DialogSize | undefined;
  /** The buttons, secondary first, primary last (right); a danger button in red. */
  footer?: ReactNode | undefined;
  /** Makes head, body and foot one form: Enter in a field submits it. */
  onSubmit?: (() => void) | undefined;
  role?: 'dialog' | 'alertdialog' | undefined;
  /** No close button in the head (alerts: Cancel and Escape close). */
  closeButton?: boolean | undefined;
  /** Above another dialog (the first start sits over the settings); the dialogs it opens follow. */
  raised?: boolean | undefined;
  /** On a calm page of its own instead of the dimmed window behind it (the first start: nothing there to see yet, A19a). */
  page?: boolean | undefined;
  /** Centred in the window and scrolling with it, for a tall editor (the sketch pad, audit N-03). */
  centered?: boolean | undefined;
  /** Clicks on the backdrop close it; off for dialogs that hold unsaved work. */
  isDismissable?: boolean | undefined;
  /** Height of the dialog box; at most the dialog height by default, the settings have a fixed one. */
  className?: string | undefined;
  /** Layout of the body (it scrolls by default); `flex p-0` for a body with its own columns and scrolling. */
  bodyClassName?: string | undefined;
  testId?: string | undefined;
  /** Data attributes on the dialog (`{ 'data-step': … }`), for tests and styles. */
  data?: Record<`data-${string}`, string> | undefined;
  children?: ReactNode | undefined;
}

/**
 * The one dialog of the app (UI 2027 concept, section 10): a head with the title and the close button, the body,
 * a foot with the buttons right-aligned, between them hairlines. React Aria holds the focus inside, Escape closes,
 * and the focus goes back to what opened it.
 */
export function Dialog({
  isOpen = true,
  onClose,
  title,
  icon,
  headExtra,
  lead,
  size = 'sm',
  footer,
  onSubmit,
  role,
  closeButton = true,
  raised = false,
  page = false,
  centered = false,
  isDismissable = true,
  className = 'max-h-dialog-max',
  bodyClassName = 'flex flex-col gap-4 overflow-y-auto px-5 py-4',
  testId,
  data,
  children,
}: DialogProps) {
  const up = useContext(RaisedLayer) || raised;
  const parts = (
    <>
      {lead ? <div className="shrink-0 px-5 pt-4">{lead}</div> : null}
      <div className={`flex shrink-0 items-center gap-2 pl-5 ${lead ? 'pt-4 pr-5 pb-2' : 'border-b border-border py-2 pr-2'}`}>
        {icon}
        {/* Under steps the title is the page's heading, a step larger than a dialog's; so is a question's (target picture `dialog.webp`). */}
        <Heading slot="title" className={`mr-auto min-w-0 py-1 ${lead || role === 'alertdialog' ? 'text-xl font-semibold text-text' : dialogTitleClass}`}>
          {title}
        </Heading>
        {headExtra}
        {closeButton ? <DialogClose onPress={onClose} /> : null}
      </div>
      {children === undefined ? null : <div className={`min-h-0 flex-1 ${bodyClassName}`}>{children}</div>}
      {footer ? <div className="flex shrink-0 flex-wrap items-center justify-end gap-2 border-t border-border px-5 py-3">{footer}</div> : null}
    </>
  );
  return (
    <ModalOverlay
      isOpen={isOpen}
      onOpenChange={(next) => {
        if (!next) onClose();
      }}
      isDismissable={isDismissable}
      className={`${backdrop} ${page ? 'bg-canvas' : 'bg-overlay'} ${up ? 'z-(--cs-z-dialog-raised)' : 'z-(--cs-z-dialog)'} ${centered ? 'items-center! overflow-y-auto py-4!' : ''}`}
    >
      <Modal className={modalClass(size)}>
        <AriaDialog {...(role ? { role } : {})} className={`flex flex-col outline-none ${className}`} data-testid={testId} {...data}>
          <RaisedLayer.Provider value={up}>
            {onSubmit ? (
              <form
                className="flex min-h-0 flex-1 flex-col"
                onSubmit={(event) => {
                  event.preventDefault();
                  onSubmit();
                }}
              >
                {parts}
              </form>
            ) : (
              parts
            )}
          </RaisedLayer.Provider>
        </AriaDialog>
      </Modal>
    </ModalOverlay>
  );
}

export interface AlertDialogProps {
  isOpen?: boolean | undefined;
  onClose: () => void;
  title: string;
  /** What happens, and whether it can be undone. */
  body: ReactNode;
  confirmLabel: string;
  onConfirm: () => void;
  cancelLabel?: string | undefined;
  /** `danger` for what cannot be undone (red button), `primary` for a plain question. */
  tone?: 'danger' | 'primary' | undefined;
  testId?: string | undefined;
  confirmTestId?: string | undefined;
  cancelTestId?: string | undefined;
}

/**
 * A question before something that cannot be undone (WAI-ARIA alertdialog): the focus starts on Cancel, the safe
 * choice, so Enter right after opening never deletes; the confirming button sits right, red when it destroys.
 */
export function AlertDialog({
  isOpen = true,
  onClose,
  title,
  body,
  confirmLabel,
  onConfirm,
  cancelLabel,
  tone = 'danger',
  testId,
  confirmTestId,
  cancelTestId,
}: AlertDialogProps) {
  const { t } = useTranslation();
  return (
    <Dialog
      isOpen={isOpen}
      onClose={onClose}
      // Centred, so a question over another dialog leaves that one's head in sight (target picture).
      centered
      role="alertdialog"
      closeButton={false}
      title={title}
      icon={tone === 'danger' ? <IconAlertTriangle className="size-icon-xl shrink-0 text-danger" aria-hidden /> : undefined}
      testId={testId}
      // The text a step larger and its lines close together, as in the target picture.
      bodyClassName="flex flex-col gap-1 overflow-y-auto px-5 py-4 text-md text-text"
      footer={
        <>
          {/* The ring shows where Enter goes also after a click opened the question (target picture). */}
          <Button onPress={onClose} autoFocus className="data-[focused]:focus-ring" data-testid={cancelTestId}>
            {cancelLabel ?? t('dialog.cancel')}
          </Button>
          <Button
            variant={tone}
            onPress={() => {
              onClose();
              onConfirm();
            }}
            data-testid={confirmTestId}
          >
            {confirmLabel}
          </Button>
        </>
      }
    >
      {body}
    </Dialog>
  );
}
