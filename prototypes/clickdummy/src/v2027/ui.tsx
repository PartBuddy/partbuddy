import {
  IconAlertCircle,
  IconAlertTriangle,
  IconCheck,
  IconChevronDown,
  IconChevronRight,
  IconCircleCheck,
  IconCircleX,
  IconDownload,
  IconInfoCircle,
  IconRefresh,
  IconX,
  type Icon,
} from '@tabler/icons-react';
import { type ReactNode } from 'react';
import {
  Button as AriaButton,
  CheckboxButton,
  CheckboxField,
  Dialog,
  FieldError,
  Focusable,
  Group,
  Header,
  Heading,
  Input,
  Label,
  ListBox,
  ListBoxItem,
  Menu as AriaMenu,
  MenuItem as AriaMenuItem,
  MenuSection as AriaMenuSection,
  Modal as AriaModal,
  MenuTrigger,
  ModalOverlay,
  NumberField as AriaNumberField,
  Popover,
  Select as AriaSelect,
  SelectValue,
  Separator,
  Slider as AriaSlider,
  SliderOutput,
  SliderThumb,
  SliderTrack,
  SwitchButton,
  SwitchField,
  Text,
  TextField as AriaTextField,
  ToggleButton,
  ToggleButtonGroup,
  Tooltip,
  TooltipTrigger,
  UNSTABLE_Toast as Toast,
  UNSTABLE_ToastContent as ToastContent,
  UNSTABLE_ToastQueue as ToastQueue,
  UNSTABLE_ToastRegion as ToastRegion,
  type ButtonProps,
  type Key,
  type MenuProps,
} from 'react-aria-components';
import { useTranslation } from 'react-i18next';

import { useV } from './store';

export const ring = 'outline-none data-focus-visible:focus-ring';
const ringPlain = 'outline-none focus-visible:focus-ring';

// ——— Keys ————————————————————————————————————————————————————————————————————

/** Keycaps, one per key ("Strg" + "K"), localised (concept §11). */
export function Keys({ keys, quiet = false, hidden = false }: { keys: readonly string[]; quiet?: boolean; hidden?: boolean }) {
  const { t } = useTranslation();
  const names = keys.map((k) => t(`key.${k}`, { defaultValue: k }));
  // `hidden` inside menu rows and list rows: the row is named by its label, the caps are decoration there.
  return (
    <span className="inline-flex shrink-0 items-center gap-1" aria-hidden={hidden || undefined}>
      {hidden ? null : <span className="sr-only">{names.join('+')}</span>}
      {keys.map((k) => (
        <kbd
          key={k}
          aria-hidden
          className={`inline-flex h-5 min-w-5 items-center justify-center rounded-xs border px-1 font-sans text-xs ${quiet ? 'border-separator text-text-muted' : 'border-border bg-surface text-text-muted'}`}
        >
          {t(`key.${k}`, { defaultValue: k })}
        </kbd>
      ))}
    </span>
  );
}

// ——— Buttons —————————————————————————————————————————————————————————————————

type Variant = 'primary' | 'secondary' | 'quiet' | 'danger';
const variants: Record<Variant, string> = {
  primary:
    'bg-accent text-on-accent data-hovered:bg-accent-hover data-pressed:bg-accent-pressed data-disabled:bg-surface-sunken data-disabled:text-text-disabled',
  secondary:
    'border border-border bg-surface text-text data-hovered:bg-surface-hover data-hovered:border-border-hover data-pressed:bg-surface-pressed data-disabled:text-text-disabled',
  quiet: 'text-text data-hovered:bg-surface-hover data-pressed:bg-surface-pressed data-disabled:text-text-disabled',
  danger: 'bg-danger-solid text-on-accent data-hovered:brightness-110 data-pressed:brightness-95',
};
const sizes = { sm: 'h-control-sm px-2 text-sm', md: 'h-control-md px-3', lg: 'h-control-lg px-4' };

export function Button({
  variant = 'secondary',
  size = 'md',
  icon: I,
  className = '',
  children,
  ...props
}: Omit<ButtonProps, 'className' | 'children'> & { variant?: Variant; size?: keyof typeof sizes; icon?: Icon; className?: string; children?: ReactNode }) {
  return (
    <AriaButton
      {...props}
      className={`inline-flex shrink-0 cursor-default items-center justify-center gap-2 whitespace-nowrap rounded-sm font-medium transition-colors ${ring} ${variants[variant]} ${sizes[size]} ${className}`}
    >
      {I ? <I size={16} stroke={1.5} aria-hidden /> : null}
      {children}
    </AriaButton>
  );
}

const tipClass =
  'z-70 max-w-tooltip-max rounded-sm bg-surface-overlay px-2 py-1 text-sm text-text shadow-tooltip data-entering:animate-fade-in data-exiting:animate-fade-out';

export function TipBody({ label, keys, reason }: { label: string; keys?: readonly string[] | undefined; reason?: string | undefined }) {
  return (
    <>
      <span className="flex items-center gap-2">
        <span className="font-medium">{label}</span>
        {keys ? <Keys keys={keys} /> : null}
      </span>
      {reason ? <span className="block text-text-muted">{reason}</span> : null}
    </>
  );
}

/**
 * Icon button: the name is the tooltip (with keys). A disabled one stays focusable and says why
 * (React Aria hides tooltips on disabled buttons, concept §1).
 */
export function IconButton({
  label,
  icon: I,
  keys,
  reason,
  selected,
  onPress,
  size = 'md',
  placement = 'bottom',
  className = '',
}: {
  label: string;
  icon: Icon;
  keys?: readonly string[] | undefined;
  reason?: string | undefined;
  selected?: boolean | undefined;
  onPress?: (() => void) | undefined;
  size?: 'sm' | 'md' | 'lg';
  placement?: 'bottom' | 'top' | 'left' | 'right';
  className?: string;
}) {
  const box = size === 'sm' ? 'size-control-sm' : size === 'lg' ? 'size-control-lg' : 'size-control-md';
  const look = `inline-flex ${box} shrink-0 cursor-default items-center justify-center rounded-sm transition-colors ${className}`;
  return (
    <TooltipTrigger delay={500} closeDelay={0}>
      {reason ? (
        <Focusable>
          <span role="button" tabIndex={0} aria-disabled="true" aria-label={label} className={`${look} text-text-disabled ${ringPlain}`}>
            <I size={size === 'sm' ? 16 : 18} stroke={1.5} aria-hidden />
          </span>
        </Focusable>
      ) : (
        <AriaButton
          aria-label={label}
          {...(selected === undefined ? {} : { 'aria-pressed': selected })}
          {...(onPress ? { onPress } : {})}
          className={`${look} ${ring} ${selected ? 'bg-surface-selected text-accent-text' : 'text-text-muted data-hovered:bg-surface-hover data-hovered:text-text data-pressed:bg-surface-pressed'}`}
        >
          <I size={size === 'sm' ? 16 : 18} stroke={1.5} aria-hidden />
        </AriaButton>
      )}
      <Tooltip placement={placement} offset={6} className={tipClass}>
        <TipBody label={label} keys={keys} reason={reason} />
      </Tooltip>
    </TooltipTrigger>
  );
}

// ——— Menus ———————————————————————————————————————————————————————————————————

export const popoverClass =
  'z-40 min-w-menu-min max-w-menu-wide overflow-auto rounded-lg border border-separator bg-surface-overlay p-1 shadow-popover outline-none data-entering:animate-pop-in data-exiting:animate-pop-out';

export function Menu<T extends object>({ className = '', ...props }: MenuProps<T> & { className?: string }) {
  return <AriaMenu {...props} className={`outline-none ${className}`} />;
}

export function MenuItem({
  id,
  icon: I,
  label,
  keys,
  reason,
  danger,
  checked,
  submenu,
  onAction,
}: {
  id: Key;
  icon?: Icon | undefined;
  label: string;
  keys?: readonly string[] | undefined;
  reason?: string | undefined;
  danger?: boolean | undefined;
  checked?: boolean | undefined;
  submenu?: boolean;
  onAction?: (() => void) | undefined;
}) {
  return (
    <AriaMenuItem
      id={id}
      textValue={label}
      isDisabled={Boolean(reason)}
      {...(onAction ? { onAction } : {})}
      className={`group flex min-h-control-md cursor-default items-center gap-2 rounded-sm px-2 py-1 outline-none data-focused:bg-surface-hover data-open:bg-surface-hover data-disabled:text-text-disabled data-focus-visible:focus-ring-inset ${danger ? 'text-danger' : 'text-text'}`}
    >
      {checked !== undefined ? (
        <span className="flex size-4 items-center justify-center text-accent-text">{checked ? <IconCheck size={16} stroke={2} aria-hidden /> : null}</span>
      ) : null}
      {I ? <I size={16} stroke={1.5} aria-hidden className={reason ? '' : danger ? 'text-danger' : 'text-text-muted'} /> : null}
      <span className="flex min-w-0 flex-1 flex-col">
        <span>{label}</span>
        {reason ? (
          <Text slot="description" className="text-xs text-text-muted">
            {reason}
          </Text>
        ) : null}
      </span>
      {keys && !reason ? <Keys keys={keys} quiet hidden /> : null}
      {submenu ? <IconChevronRight size={16} stroke={1.5} aria-hidden className="text-text-muted" /> : null}
    </AriaMenuItem>
  );
}

export function MenuSection({ title, children, className = '' }: { title?: string; children: ReactNode; className?: string }) {
  return (
    <AriaMenuSection className={className}>
      {title ? <Header className="px-2 pt-2 pb-1 text-sm font-semibold text-text">{title}</Header> : null}
      {children}
    </AriaMenuSection>
  );
}

export function MenuSeparator() {
  return <Separator className="mx-1 my-1 border-t border-separator" />;
}

/** Context menu at the pointer (or at the focused row); opened by right click, Menu key or Shift+F10. */
export function ContextMenu({ at, onClose, label, children }: { at: { x: number; y: number } | null; onClose: () => void; label: string; children: ReactNode }) {
  const zoom = useV((s) => s.zoom);
  // A controlled MenuTrigger (not a bare Popover), so submenus get their root menu state.
  return (
    <MenuTrigger isOpen={at !== null} onOpenChange={(open) => !open && onClose()}>
      <AriaButton excludeFromTabOrder aria-label={label} className="pointer-events-none fixed size-px" style={{ left: (at?.x ?? 0) / zoom, top: (at?.y ?? 0) / zoom }} />
      <Popover placement="bottom start" offset={2} className={`${popoverClass} w-menu-wide`}>
        <Menu aria-label={label} autoFocus="first">
          {children}
        </Menu>
      </Popover>
    </MenuTrigger>
  );
}

// ——— Dialogs —————————————————————————————————————————————————————————————————

export function Modal({
  isOpen,
  onClose,
  title,
  children,
  footer,
  size = 'md',
  alert = false,
  icon: I,
}: {
  isOpen: boolean;
  onClose: () => void;
  title: string;
  children: ReactNode;
  footer: ReactNode;
  size?: 'sm' | 'md' | 'lg' | 'xl';
  alert?: boolean;
  icon?: Icon;
}) {
  const { t } = useTranslation();
  const width = { sm: 'max-w-dialog-sm', md: 'max-w-dialog-md', lg: 'max-w-dialog-lg', xl: 'max-w-dialog-xl' }[size];
  return (
    <ModalOverlay
      isOpen={isOpen}
      onOpenChange={(open) => !open && onClose()}
      isDismissable={!alert}
      className="fixed inset-0 z-50 flex items-center justify-center bg-scrim p-6 data-entering:animate-fade-in data-exiting:animate-fade-out"
    >
      <AriaModal className={`w-full ${width} rounded-lg bg-surface shadow-dialog data-entering:animate-dialog-in`}>
        <Dialog role={alert ? 'alertdialog' : 'dialog'} className="flex max-h-dialog-max flex-col outline-none">
          <header className="flex items-center gap-2 border-b border-separator py-3 pr-3 pl-5">
            {I ? <I size={22} stroke={1.5} aria-hidden className="text-danger" /> : null}
            <Heading slot="title" className="m-0 flex-1 text-lg font-semibold">
              {title}
            </Heading>
            {alert ? null : <IconButton label={t('common.close')} keys={['Esc']} icon={IconX} onPress={onClose} />}
          </header>
          <div className="overflow-auto px-5 py-4">{children}</div>
          <footer className="flex items-center justify-end gap-2 border-t border-separator px-5 py-3">{footer}</footer>
        </Dialog>
      </AriaModal>
    </ModalOverlay>
  );
}

// ——— Toasts —————————————————————————————————————————————————————————————————

export interface ToastData {
  tone: 'success' | 'info' | 'warning' | 'danger' | 'progress';
  title: string;
  actions?: { label: string; onPress: () => void }[];
}

export const toasts = new ToastQueue<ToastData>({ maxVisibleToasts: 4 });

const toneStyle: Record<ToastData['tone'], { icon: Icon; box: string; iconColor: string }> = {
  success: { icon: IconCircleCheck, box: 'border-success-border bg-success-subtle', iconColor: 'text-success' },
  info: { icon: IconInfoCircle, box: 'border-separator bg-surface-overlay', iconColor: 'text-info' },
  warning: { icon: IconAlertTriangle, box: 'border-warning-border bg-warning-subtle', iconColor: 'text-warning' },
  danger: { icon: IconCircleX, box: 'border-danger-border bg-danger-subtle', iconColor: 'text-danger' },
  progress: { icon: IconDownload, box: 'border-separator bg-surface-overlay', iconColor: 'text-text-muted' },
};

function ProgressBar({ value, label }: { value: number; label: string }) {
  return (
    <div role="progressbar" aria-label={label} aria-valuenow={Math.round(value)} aria-valuemin={0} aria-valuemax={100} className="mt-2 h-1 overflow-hidden rounded-full bg-surface-hover">
      <div className="h-full rounded-full bg-accent transition-[width]" style={{ width: `${value}%` }} />
    </div>
  );
}

export function Toasts() {
  const { t } = useTranslation();
  const progress = useV((s) => s.exportProgress);
  return (
    <ToastRegion queue={toasts} aria-label={t('toast.region')} className="fixed right-4 bottom-8 z-60 flex w-toast flex-col-reverse gap-2 outline-none">
      {({ toast }) => {
        const s = toneStyle[toast.content.tone];
        return (
          <Toast toast={toast} className={`pb-toast-in flex items-start gap-3 rounded-md border py-2 pr-2 pl-3 shadow-popover ${ring} ${s.box}`}>
            <s.icon size={20} stroke={1.5} aria-hidden className={`mt-0_5 shrink-0 ${s.iconColor}`} />
            <ToastContent className="min-w-0 flex-1 py-0_5">
              <Text slot="title" className="block">
                {toast.content.title}
                {toast.content.tone === 'progress' ? <span className="whitespace-nowrap tabular-nums"> … {progress} %</span> : null}
              </Text>
              {toast.content.tone === 'progress' ? <ProgressBar value={progress} label={toast.content.title} /> : null}
              {toast.content.actions ? (
                <span className="mt-1 flex flex-wrap gap-1">
                  {toast.content.actions.map((a) => (
                    <Button key={a.label} variant="quiet" size="sm" className="-ml-2 underline underline-offset-2" onPress={a.onPress}>
                      {a.label}
                    </Button>
                  ))}
                </span>
              ) : null}
            </ToastContent>
            <AriaButton slot="close" aria-label={t('common.close')} className={`flex size-control-sm items-center justify-center rounded-sm text-text-muted data-hovered:bg-surface-hover ${ring}`}>
              <IconX size={16} stroke={1.5} aria-hidden />
            </AriaButton>
          </Toast>
        );
      }}
    </ToastRegion>
  );
}

// ——— Form fields ——————————————————————————————————————————————————————————————

const fieldBox =
  'flex h-control-md w-full items-center rounded-sm border border-border bg-surface text-text transition-colors data-hovered:border-border-hover data-focus-within:border-accent data-invalid:border-danger';
const labelClass = 'mb-1 block text-sm font-medium text-text';
const helpClass = 'mt-1 block text-sm text-text-muted';
const errorClass = 'mt-1 flex items-center gap-1 text-sm text-danger';

function FieldErr({ children }: { children?: ReactNode }) {
  return (
    <FieldError className={errorClass}>
      <IconAlertCircle size={14} stroke={1.5} aria-hidden />
      {children}
    </FieldError>
  );
}

export function TextField({
  label,
  help,
  error,
  value,
  onChange,
  placeholder,
  optional,
}: {
  label: string;
  help?: string;
  error?: string | undefined;
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
  optional?: string;
}) {
  return (
    <AriaTextField value={value} onChange={onChange} isInvalid={Boolean(error)} className="flex flex-col">
      <Label className={labelClass}>
        {label}
        {optional ? <span className="ml-2 font-normal text-text-muted">{optional}</span> : null}
      </Label>
      <Input
        {...(placeholder ? { placeholder } : {})}
        className={`h-control-md rounded-sm border border-border bg-surface px-2 text-text placeholder:text-text-subtle data-hovered:border-border-hover data-invalid:border-danger ${ring}`}
      />
      {help && !error ? (
        <Text slot="description" className={helpClass}>
          {help}
        </Text>
      ) : null}
      <FieldErr>{error}</FieldErr>
    </AriaTextField>
  );
}

export function NumberField({
  label,
  unit,
  value,
  onChange,
  min,
  max,
  step = 1,
  help,
  error,
  hideLabel = false,
  className = '',
}: {
  label: string;
  unit: string;
  value: number;
  onChange: (v: number) => void;
  min?: number;
  max?: number;
  step?: number;
  help?: string | undefined;
  error?: string | undefined;
  hideLabel?: boolean;
  className?: string;
}) {
  const lang = useV((s) => s.lang);
  return (
    <AriaNumberField
      value={value}
      onChange={onChange}
      {...(min === undefined ? {} : { minValue: min })}
      {...(max === undefined ? {} : { maxValue: max })}
      step={step}
      isInvalid={Boolean(error)}
      formatOptions={{ maximumFractionDigits: 2 }}
      {...(hideLabel ? { 'aria-label': label } : {})}
      className={`flex flex-col ${className}`}
    >
      {hideLabel ? null : <Label className={labelClass}>{label}</Label>}
      <Group className={`${fieldBox} has-[input[data-focus-visible]]:focus-ring`}>
        <Input lang={lang} className="min-w-0 flex-1 bg-transparent px-2 text-right tabular-nums outline-none" />
        <span className="pr-2 text-text-muted">{unit}</span>
      </Group>
      {help && !error ? (
        <Text slot="description" className={helpClass}>
          {help}
        </Text>
      ) : null}
      <FieldErr>{error}</FieldErr>
    </AriaNumberField>
  );
}

export function Select<K extends string>({
  label,
  options,
  value,
  onChange,
  help,
  hideLabel = false,
  className = '',
}: {
  label: string;
  options: { id: K; label: string }[];
  value: K;
  onChange: (v: K) => void;
  help?: string;
  hideLabel?: boolean;
  className?: string;
}) {
  return (
    <AriaSelect
      value={value}
      onChange={(k) => k !== null && onChange(String(k) as K)}
      {...(hideLabel ? { 'aria-label': label } : {})}
      className={`flex flex-col ${className}`}
    >
      {hideLabel ? null : <Label className={labelClass}>{label}</Label>}
      <AriaButton className={`${fieldBox} justify-between gap-2 px-2 text-left ${ring}`}>
        <SelectValue className="truncate">{({ selectedText }) => selectedText}</SelectValue>
        <IconChevronDown size={16} stroke={1.5} aria-hidden className="text-text-muted" />
      </AriaButton>
      {help ? (
        <Text slot="description" className={helpClass}>
          {help}
        </Text>
      ) : null}
      <Popover className={`${popoverClass} w-(--trigger-width)`} offset={4}>
        <ListBox className="outline-none" items={options}>
          {(o) => (
            <ListBoxItem
              id={o.id}
              textValue={o.label}
              className="group flex min-h-control-md cursor-default items-center gap-2 rounded-sm px-2 outline-none data-focused:bg-surface-hover data-focus-visible:focus-ring-inset"
            >
              <span className="flex size-4 items-center text-accent-text">
                <IconCheck size={16} stroke={2} aria-hidden className="hidden group-data-selected:block" />
              </span>
              {o.label}
            </ListBoxItem>
          )}
        </ListBox>
      </Popover>
    </AriaSelect>
  );
}

/** Segmented control: neutral, the chosen segment raised (zielbilder-bewertung: not blue). */
export function Segment<K extends string>({
  label,
  options,
  value,
  onChange,
  size = 'md',
}: {
  label: string;
  options: { id: K; label: string; icon?: Icon; iconOnly?: boolean }[];
  value: K;
  onChange: (v: K) => void;
  size?: 'sm' | 'md';
}) {
  return (
    <ToggleButtonGroup
      aria-label={label}
      selectionMode="single"
      disallowEmptySelection
      selectedKeys={[value]}
      onSelectionChange={(keys) => {
        const k = [...keys][0];
        if (k !== undefined) onChange(String(k) as K);
      }}
      className="inline-flex rounded-sm border border-border bg-surface-sunken p-0_5"
    >
      {options.map((o) => (
        <ToggleButton
          key={o.id}
          id={o.id}
          {...(o.iconOnly ? { 'aria-label': o.label } : {})}
          className={`inline-flex ${size === 'sm' ? 'h-5 px-2 text-sm' : 'h-6 px-3'} cursor-default items-center gap-1 rounded-xs whitespace-nowrap text-text-muted transition-colors data-hovered:text-text data-selected:bg-surface data-selected:font-medium data-selected:text-text data-selected:shadow-tooltip ${ring}`}
        >
          {o.icon ? <o.icon size={16} stroke={1.5} aria-hidden /> : null}
          {o.iconOnly ? null : o.label}
        </ToggleButton>
      ))}
    </ToggleButtonGroup>
  );
}

export function Checkbox({ children, isSelected, onChange }: { children: ReactNode; isSelected: boolean; onChange: (v: boolean) => void }) {
  return (
    <CheckboxField isSelected={isSelected} onChange={onChange}>
      <CheckboxButton className="group flex cursor-default items-center gap-2 outline-none">
      <span className="flex size-4 items-center justify-center rounded-xs border border-border-strong bg-surface text-on-accent group-data-selected:border-accent group-data-selected:bg-accent group-data-focus-visible:focus-ring">
        <IconCheck size={12} stroke={3} aria-hidden className="hidden group-data-selected:block" />
      </span>
      {children}
      </CheckboxButton>
    </CheckboxField>
  );
}

export function Switch({ children, isSelected, onChange, hideLabel = false }: { children: ReactNode; isSelected: boolean; onChange: (v: boolean) => void; hideLabel?: boolean }) {
  return (
    <SwitchField isSelected={isSelected} onChange={onChange}>
      <SwitchButton className="group flex cursor-default items-center gap-2 outline-none">
      <span className="flex h-5 w-9 items-center rounded-full border border-border-strong bg-surface-hover p-0_5 transition-colors group-data-selected:border-accent group-data-selected:bg-accent group-data-focus-visible:focus-ring">
        <span className="size-3_5 rounded-full bg-surface shadow-tooltip transition-transform group-data-selected:translate-x-4" />
      </span>
      <span className={hideLabel ? 'sr-only' : ''}>{children}</span>
      </SwitchButton>
    </SwitchField>
  );
}

export function Slider({
  label,
  value,
  onChange,
  min,
  max,
  step,
  unit,
  help,
}: {
  label: string;
  value: number;
  onChange: (v: number) => void;
  min: number;
  max: number;
  step: number;
  unit: string;
  help?: string;
}) {
  return (
    <AriaSlider value={value} onChange={onChange} minValue={min} maxValue={max} step={step} formatOptions={{ maximumFractionDigits: 1 }} className="flex flex-col">
      <span className="mb-1 flex justify-between">
        <Label className="text-sm font-medium">{label}</Label>
        <SliderOutput className="text-sm text-text-muted tabular-nums">{({ state }) => `${state.getThumbValueLabel(0)} ${unit}`}</SliderOutput>
      </span>
      <SliderTrack className="relative h-6 w-full">
        {({ state }) => (
          <>
            <span className="absolute top-1/2 h-1 w-full -translate-y-1/2 rounded-full bg-surface-hover" />
            <span className="absolute top-1/2 h-1 -translate-y-1/2 rounded-full bg-accent" style={{ width: `${state.getThumbPercent(0) * 100}%` }} />
            <SliderThumb className="top-1/2 size-4 rounded-full border-2 border-accent bg-surface shadow-tooltip data-dragging:bg-accent-subtle data-focus-visible:focus-ring" />
          </>
        )}
      </SliderTrack>
      {help ? <span className={helpClass}>{help}</span> : null}
    </AriaSlider>
  );
}

// ——— States ——————————————————————————————————————————————————————————————————

export function EmptyState({ icon: I, title, body, children }: { icon: Icon; title?: string; body: string; children?: ReactNode }) {
  return (
    <div className="flex flex-col items-start gap-3 p-4">
      <I size={24} stroke={1.5} aria-hidden className="text-text-muted" />
      {title ? <p className="m-0 font-semibold">{title}</p> : null}
      <p className="m-0 text-text-muted">{body}</p>
      {children ? <div className="flex flex-wrap gap-2">{children}</div> : null}
    </div>
  );
}

export function ErrorState({ title, cause, onRetry, details }: { title: string; cause: string; onRetry: () => void; details: string }) {
  const { t } = useTranslation();
  return (
    <div role="alert" className="flex flex-col items-start gap-3 p-4">
      <span className="flex items-center gap-2 font-semibold">
        <IconAlertCircle size={20} stroke={1.5} aria-hidden className="text-danger" />
        {title}
      </span>
      <p className="m-0 text-text-muted">{cause}</p>
      <div className="flex gap-2">
        <Button icon={IconRefresh} onPress={onRetry}>
          {t('common.retry')}
        </Button>
        <details className="self-center text-sm text-text-muted">
          <summary className="cursor-default rounded-xs underline underline-offset-2 focus-visible:focus-ring outline-none">{t('common.details')}</summary>
          <span className="mt-1 block">{details}</span>
        </details>
      </div>
    </div>
  );
}

export function Skeleton({ rows = 4, label }: { rows?: number; label: string }) {
  return (
    <div role="status" aria-label={label} aria-busy="true" className="flex flex-col gap-3 p-4">
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className="flex items-center gap-3">
          <span className="pb-skeleton size-10 rounded-sm" />
          <span className="flex flex-1 flex-col gap-2">
            <span className="pb-skeleton h-3 w-3/5 rounded-xs" />
            <span className="pb-skeleton h-3 w-1/4 rounded-xs" />
          </span>
        </div>
      ))}
    </div>
  );
}

export function Spinner({ label, size = 16 }: { label?: string; size?: number }) {
  return (
    <span role={label ? 'status' : undefined} aria-label={label} className="inline-flex shrink-0">
      <span
        aria-hidden
        className="pb-spin inline-block rounded-full border-2 border-surface-hover border-t-accent"
        style={{ width: size, height: size }}
      />
    </span>
  );
}

/** Inline banner inside a panel (taken from zielbild toast-status C). */
export function Banner({ tone, children }: { tone: 'warning' | 'danger' | 'success' | 'info'; children: ReactNode }) {
  const s = toneStyle[tone];
  return (
    <div className={`flex items-center gap-2 rounded-sm border px-3 py-2 ${s.box}`}>
      <s.icon size={20} stroke={1.5} aria-hidden className={`shrink-0 ${s.iconColor}`} />
      <span className="min-w-0 flex-1 font-medium">{children}</span>
    </div>
  );
}

export function Badge({ children }: { children: ReactNode }) {
  return <span className="inline-flex h-5 items-center rounded-xs bg-surface-sunken px-1_5 text-xs text-text-muted">{children}</span>;
}
