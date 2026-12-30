import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { useStudio, type ScanChoice } from '../state/store';
import { Button } from '../ui/Button';
import { Radio, RadioGroup } from '../ui/Choice';
import { Dialog } from '../ui/Dialog';

/** Asks which part of a 3MF with several is the template; the largest is chosen already. */
export function ScanPartDialog() {
  const choice = useStudio((s) => s.scanChoices[0]);
  return choice ? <Choice key={choice.scan} choice={choice} /> : null;
}

function Choice({ choice }: { choice: ScanChoice }) {
  const { t, i18n } = useTranslation();
  const [part, setPart] = useState(String(choice.parts[0]?.part));
  const number = (value: number) => new Intl.NumberFormat(i18n.language, { maximumFractionDigits: 1 }).format(value);
  const answer = (chosen: string) => {
    useStudio.setState((state) => ({ scanChoices: state.scanChoices.filter((entry) => entry !== choice) }));
    choice.done(chosen === 'all' ? 'all' : Number(chosen));
  };
  return (
    <Dialog
      onClose={() => answer(String(choice.parts[0]?.part))}
      closeButton={false}
      isDismissable={false}
      title={t('scan.parts.title')}
      testId="scan-parts"
      onSubmit={() => answer(part)}
      footer={
        <Button type="submit" variant="primary" data-testid="scan-parts-load">
          {t('scan.parts.load')}
        </Button>
      }
    >
      <p className="text-sm text-text">{t('scan.parts.text', { name: choice.name })}</p>
      <RadioGroup aria-label={t('scan.parts.title')} value={part} onChange={setPart}>
        {choice.parts.map(({ part: id, name, size }, i) => (
          <Radio key={id} value={String(id)} testId="scan-part">
            <span className="flex min-w-0 flex-1 flex-wrap justify-between gap-x-3">
              <span className="min-w-0 break-words">{name || t('scan.parts.unnamed', { number: i + 1 })}</span>
              <span className="text-text-muted tabular-nums">{size.map(number).join(' × ')} mm</span>
            </span>
          </Radio>
        ))}
        <Radio value="all" testId="scan-part-all">
          {t('scan.parts.all')}
        </Radio>
      </RadioGroup>
    </Dialog>
  );
}
