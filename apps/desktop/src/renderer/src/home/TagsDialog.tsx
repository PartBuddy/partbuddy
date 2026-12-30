import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import type { ProjectEntry } from '../../../shared/contract';
import { platform } from '../platform';
import { Button } from '../ui/Button';
import { parseTags } from './projectTiles';
import { TextField } from '../ui/Field';
import { Dialog } from '../ui/Dialog';
import { failureText } from '../ui/failure';

/** The tags of a start page project (P5), typed in one field and separated by commas. */
export function TagsDialog({ project, onClose, onDone }: { project: ProjectEntry; onClose: () => void; onDone: () => void }) {
  const { t } = useTranslation();
  const [value, setValue] = useState(project.tags.join(', '));
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const save = () => {
    if (saving) return;
    setSaving(true);
    void platform()
      .project.setMeta(project.folder, { tags: parseTags(value) })
      .then(() => {
        onClose();
        onDone();
      })
      .catch((failure: unknown) => {
        setError(failureText(failure, t));
      })
      .finally(() => {
        setSaving(false);
      });
  };
  return (
    <Dialog
      onClose={onClose}
      onSubmit={save}
      title={t('home.tags.title', { name: project.name })}
      testId="project-tags-dialog"
      footer={
        <>
          <Button onPress={onClose}>{t('project.cancel')}</Button>
          <Button type="submit" variant="primary" isPending={saving} data-testid="project-tags-save">
            {t('home.tags.save')}
          </Button>
        </>
      }
    >
      <TextField
        label={t('home.tags.label')}
        value={value}
        onChange={setValue}
        autoFocus
        placeholder={t('home.tags.placeholder')}
        error={error}
        hint={t('home.tags.hint')}
        inputTestId="project-tags-input"
      />
    </Dialog>
  );
}
