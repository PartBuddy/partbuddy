import { IconAlertTriangle, IconCheck, IconFolderOpen, IconInfoCircle, IconMessageCircle, IconSparkles } from '@tabler/icons-react';
import { useState } from 'react';
import { Dialog, Heading, Label, Modal, ModalOverlay, RadioButton, RadioField, RadioGroup, TextArea, TextField as AriaTextField } from 'react-aria-components';
import { useTranslation } from 'react-i18next';

import { useV } from './store';
import { Button, Checkbox, Modal as Shell, NumberField, ring, Segment, Select, Slider, Switch, TextField, toasts } from './ui';
import { Logo } from './Workspace';

export function SaveVersionDialog() {
  const { t } = useTranslation();
  const open = useV((s) => s.dialog === 'saveVersion');
  const set = useV((s) => s.set);
  const [name, setName] = useState(t('mock.versionName'));
  const close = () => set({ dialog: null });
  return (
    <Shell
      isOpen={open}
      onClose={close}
      title={t('dialog.save.title')}
      footer={
        <>
          <Button onPress={close}>{t('common.cancel')}</Button>
          <Button
            variant="primary"
            isDisabled={!name.trim()}
            onPress={() => {
              close();
              toasts.add({ tone: 'success', title: t('toast.versionSaved', { name }) }, { timeout: 7000 });
            }}
          >
            {t('common.save')}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        <TextField label={t('dialog.save.name')} value={name} onChange={setName} error={name.trim() ? undefined : t('dialog.save.nameMissing')} />
        <AriaTextField className="flex flex-col">
          <Label className="mb-1 block text-sm font-medium">
            {t('dialog.save.note')}
            <span className="ml-2 font-normal text-text-muted">{t('common.optional')}</span>
          </Label>
          <TextArea rows={3} className={`resize-none rounded-sm border border-border bg-surface px-2 py-1 ${ring}`} />
        </AriaTextField>
      </div>
    </Shell>
  );
}

export function DeleteForeverDialog() {
  const { t } = useTranslation();
  const open = useV((s) => s.dialog === 'deleteForever');
  const set = useV((s) => s.set);
  const close = () => set({ dialog: null });
  return (
    <Shell
      isOpen={open}
      onClose={close}
      alert
      icon={IconAlertTriangle}
      size="sm"
      title={t('dialog.delete.title')}
      footer={
        <>
          <Button onPress={close} autoFocus>
            {t('common.cancel')}
          </Button>
          <Button
            variant="danger"
            onPress={() => {
              close();
              set({ view: 'start' });
              toasts.add({ tone: 'success', title: t('toast.deletedForever') }, { timeout: 7000 });
            }}
          >
            {t('dialog.delete.confirm')}
          </Button>
        </>
      }
    >
      <p className="m-0">{t('dialog.delete.body', { name: t('mock.project.holder'), count: 7 })}</p>
    </Shell>
  );
}

/** Form representative: adjust a template before building it (every field type, with help and errors). */
export function TemplateDialog() {
  const { t } = useTranslation();
  const open = useV((s) => s.dialog === 'template');
  const set = useV((s) => s.set);
  const [name, setName] = useState(t('template.wallHolder'));
  const [height, setHeight] = useState(80);
  const [material, setMaterial] = useState('pla');
  const [holes, setHoles] = useState('countersunk');
  const [rounded, setRounded] = useState(true);
  const [check, setCheck] = useState(true);
  const [wall, setWall] = useState(3.2);
  const close = () => set({ dialog: null });
  const nameError = name.trim() ? undefined : t('form.nameMissing');
  const heightError = height > 200 ? t('form.heightTooBig') : height < 40 ? t('form.heightTooSmall') : undefined;
  return (
    <Shell
      isOpen={open}
      onClose={close}
      title={t('form.title', { name: t('template.wallHolder') })}
      footer={
        <>
          <Button onPress={close}>{t('common.cancel')}</Button>
          <Button
            variant="primary"
            icon={IconSparkles}
            isDisabled={Boolean(nameError ?? heightError)}
            onPress={() => {
              close();
              set({ view: 'workspace', work: 'working' });
            }}
          >
            {t('form.build')}
          </Button>
        </>
      }
    >
      <div className="grid grid-cols-2 gap-x-4 gap-y-4">
        <TextField label={t('form.name')} value={name} onChange={setName} error={nameError} help={t('form.nameHelp')} />
        <NumberField label={t('param.plateHeight')} unit="mm" value={height} onChange={setHeight} step={1} help={t('form.heightHelp')} error={heightError} />
        <Select
          label={t('set.material')}
          help={t('form.materialHelp')}
          options={[
            { id: 'pla', label: 'PLA' },
            { id: 'petg', label: 'PETG' },
            { id: 'abs', label: 'ABS' },
          ]}
          value={material}
          onChange={setMaterial}
        />
        <div className="flex flex-col">
          <span className="mb-1 block text-sm font-medium" id="holes-label">
            {t('form.holes')}
          </span>
          <Segment
            label={t('form.holes')}
            options={(['countersunk', 'straight', 'none'] as const).map((id) => ({ id, label: t(`form.holes.${id}`) }))}
            value={holes}
            onChange={setHoles}
          />
        </div>
        <Slider label={t('param.wall')} value={wall} onChange={setWall} min={0.8} max={6} step={0.2} unit="mm" help={t('form.wallHelp')} />
        <div className="flex flex-col justify-center gap-3">
          <Checkbox isSelected={rounded} onChange={setRounded}>
            {t('form.rounded')}
          </Checkbox>
          <Switch isSelected={check} onChange={setCheck}>
            {t('set.checkEachStep')}
          </Switch>
        </div>
      </div>
    </Shell>
  );
}

const steps = ['solidcraft', 'assistant', 'print', 'projects'] as const;

function StepDot({ n, state }: { n: number; state: 'done' | 'current' | 'next' }) {
  return (
    <span
      aria-hidden
      className={`flex size-6 items-center justify-center rounded-full border text-sm font-semibold ${state === 'next' ? 'border-border-strong text-text-muted' : state === 'done' ? 'border-success-solid bg-success-solid text-on-accent' : 'border-accent bg-accent text-on-accent'}`}
    >
      {state === 'done' ? <IconCheck size={14} stroke={2.5} /> : n}
    </span>
  );
}

function ProviderCard({ value, name, status, icon: I }: { value: string; name: string; status: string; icon: typeof IconSparkles }) {
  return (
    <RadioField value={value}>
    <RadioButton
      className={`group flex cursor-default items-center gap-4 rounded-md border border-border p-4 outline-none data-hovered:border-border-hover data-selected:border-accent data-focus-visible:focus-ring`}
    >
      <span className="flex size-4 shrink-0 items-center justify-center rounded-full border border-border-strong group-data-selected:border-accent">
        <span className="hidden size-2 rounded-full bg-accent group-data-selected:block" />
      </span>
      <span className="flex size-control-xl items-center justify-center rounded-sm bg-surface-sunken">
        <I size={20} stroke={1.5} aria-hidden />
      </span>
      <span className="flex-1 text-lg font-semibold">{name}</span>
      <span className="text-text-muted">{status}</span>
    </RadioButton>
    </RadioField>
  );
}

export function FirstRun() {
  const { t } = useTranslation();
  const set = useV((s) => s.set);
  const [step, setStep] = useState(() => Math.min(3, Math.max(0, Number(new URLSearchParams(window.location.search).get('step') ?? 2) - 1)));
  const [provider, setProvider] = useState('claude');
  const [printer, setPrinter] = useState('p1s');
  const [folder, setFolder] = useState('Dokumente/PartBuddy');
  const current = steps[step] ?? 'assistant';
  const finish = () => set({ view: 'start', startState: 'empty' });
  return (
    <div className="flex h-full flex-col bg-canvas">
      <header className="flex h-titlebar items-center px-3">
        <Logo />
      </header>
      <ModalOverlay isOpen isDismissable={false} className="fixed inset-0 z-40 flex items-center justify-center p-6">
        <Modal className="w-full max-w-dialog-lg">
          <Dialog aria-labelledby="firstrun-title" className="flex flex-col gap-5 rounded-lg border border-separator bg-surface p-6 shadow-dialog outline-none">
            <ol aria-label={t('firstrun.progress')} className="m-0 flex list-none items-center gap-3 rounded-md bg-surface-sunken p-3">
              {steps.map((s, i) => (
                <li key={s} className="flex flex-1 items-center gap-2" aria-current={i === step ? 'step' : undefined}>
                  <StepDot n={i + 1} state={i < step ? 'done' : i === step ? 'current' : 'next'} />
                  <span className={i === step ? 'font-semibold' : 'text-text-muted'}>{t(`firstrun.step.${s}`)}</span>
                  {i < steps.length - 1 ? <span aria-hidden className="h-px flex-1 bg-border" /> : null}
                </li>
              ))}
            </ol>
            <Heading id="firstrun-title" slot="title" className="m-0 text-2xl font-semibold">
              {t(`firstrun.title.${current}`)}
            </Heading>
            {current === 'solidcraft' ? (
              <p className="m-0 flex items-center gap-2">
                <IconCheck size={18} stroke={2} aria-hidden className="text-success" />
                {t('firstrun.solidcraftFound')}
              </p>
            ) : null}
            {current === 'assistant' ? (
              <RadioGroup aria-label={t('firstrun.title.assistant')} value={provider} onChange={setProvider} className="flex flex-col gap-3">
                <ProviderCard value="claude" name={t('provider.claudeCode')} status={t('firstrun.signedIn')} icon={IconSparkles} />
                <ProviderCard value="chatgpt" name={t('provider.chatgpt')} status={t('firstrun.notInstalled')} icon={IconMessageCircle} />
              </RadioGroup>
            ) : null}
            {current === 'print' ? (
              <div className="grid grid-cols-2 gap-4">
                <Select label={t('set.printer')} options={[{ id: 'p1s', label: 'Bambu Lab P1S' }, { id: 'mk4', label: 'Prusa MK4S' }]} value={printer} onChange={setPrinter} help={t('firstrun.printerHelp')} />
                <NumberField label={t('set.nozzle')} unit="mm" value={0.4} onChange={() => undefined} step={0.2} min={0.2} max={1.2} />
              </div>
            ) : null}
            {current === 'projects' ? (
              <div className="flex items-end gap-2">
                <div className="flex-1">
                  <TextField label={t('firstrun.folder')} value={folder} onChange={setFolder} help={t('firstrun.folderHelp')} />
                </div>
                <Button icon={IconFolderOpen} className="mb-6">
                  {t('firstrun.choose')}
                </Button>
              </div>
            ) : null}
            <p className="m-0 flex items-center gap-2 text-text-muted">
              <IconInfoCircle size={18} stroke={1.5} aria-hidden />
              {t('firstrun.later')}
            </p>
            <footer className="flex items-center gap-2 border-t border-separator pt-4">
              <Button variant="quiet" onPress={finish}>
                {t('firstrun.skip')}
              </Button>
              <span className="flex-1" />
              <Button isDisabled={step === 0} onPress={() => setStep(step - 1)}>
                {t('firstrun.back')}
              </Button>
              <Button variant="primary" onPress={() => (step === steps.length - 1 ? finish() : setStep(step + 1))}>
                {t(step === steps.length - 1 ? 'firstrun.done' : 'firstrun.next')}
              </Button>
            </footer>
          </Dialog>
        </Modal>
      </ModalOverlay>
    </div>
  );
}

