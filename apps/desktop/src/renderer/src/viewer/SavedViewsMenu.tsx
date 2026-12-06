import { IconBookmark, IconBookmarkPlus, IconChevronDown, IconPencil, IconTrash } from '@tabler/icons-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button as AriaButton, MenuTrigger } from 'react-aria-components';

import { runCommand, useCommand } from '../commands/useCommand';
import type { CommandId } from '../commands/registry';
import { useStudio } from '../state/store';
import { Button, IconButton, iconButtonClass } from '../ui/Button';
import { Dialog } from '../ui/Dialog';
import { TextField } from '../ui/Field';
import { Menu, MenuItem, MenuPopover, MenuSection } from '../ui/Menu';
import { Tip } from '../ui/Tooltip';
import { applyView, deleteView, MAX_SAVED_VIEWS, renameView, saveCurrentView, useSavedViewsLoader } from './savedViews';

const RECALL = ['view.recall1', 'view.recall2', 'view.recall3', 'view.recall4', 'view.recall5', 'view.recall6', 'view.recall7', 'view.recall8', 'view.recall9'] as const satisfies readonly CommandId[];

/** Alt+n shows the n-th saved view. */
const recall = (index: number) => () => {
  const view = useStudio.getState().savedViews[index];
  if (view) applyView(view);
};

/**
 * Named views of the project (UI 2027 B9, as Onshape's): their keys Alt+1…9, saving the view on screen and the dialog
 * to rename or delete them. Always mounted; the bar's menu (SavedViewsMenu) may sit under "More" on a narrow view.
 */
export function SavedViews() {
  const { t } = useTranslation();
  useSavedViewsLoader();
  const views = useStudio((s) => s.savedViews);
  const ready = useStudio((s) => s.model.status === 'ready');
  const [editing, setEditing] = useState(false);
  const has = (index: number) => views.length > index || 'reasons.noSavedView';
  useCommand('view.recall1', recall(0), { enabled: has(0) });
  useCommand('view.recall2', recall(1), { enabled: has(1) });
  useCommand('view.recall3', recall(2), { enabled: has(2) });
  useCommand('view.recall4', recall(3), { enabled: has(3) });
  useCommand('view.recall5', recall(4), { enabled: has(4) });
  useCommand('view.recall6', recall(5), { enabled: has(5) });
  useCommand('view.recall7', recall(6), { enabled: has(6) });
  useCommand('view.recall8', recall(7), { enabled: has(7) });
  useCommand('view.recall9', recall(8), { enabled: has(8) });
  const full = views.length >= MAX_SAVED_VIEWS;
  useCommand(
    'view.saveView',
    () => {
      saveCurrentView(t);
    },
    { enabled: !ready ? 'reasons.noProject' : full ? 'reasons.viewsFull' : true },
  );
  useCommand(
    'view.editViews',
    () => {
      setEditing(true);
    },
    { enabled: views.length > 0 || 'reasons.noSavedView' },
  );
  return editing ? <EditViews onClose={() => setEditing(false)} /> : null;
}

/** The bar's menu: the saved views with their keys, then save and edit. */
export function SavedViewsMenu() {
  const { t } = useTranslation();
  const views = useStudio((s) => s.savedViews);
  const ready = useStudio((s) => s.model.status === 'ready');
  const full = views.length >= MAX_SAVED_VIEWS;
  return (
      <MenuTrigger>
        <Tip label={t('viewer.saved.title')} placement="bottom">
          <AriaButton aria-label={t('viewer.saved.title')} className={`${iconButtonClass('md')} w-auto gap-hairline px-1`} data-testid="saved-views" data-slot="views">
            <IconBookmark className="size-icon-sm" aria-hidden />
            <IconChevronDown className="size-icon-sm text-text-subtle" aria-hidden />
          </AriaButton>
        </Tip>
        <MenuPopover placement="bottom">
          <Menu aria-label={t('viewer.saved.title')} autoFocus="first" data-testid="saved-views-menu">
            {views.length > 0 ? (
              <MenuSection heading={t('viewer.saved.title')}>
                {views.map((view, i) => (
                  <MenuItem
                    key={`${view.name}-${String(i)}`}
                    id={`view-${String(i)}`}
                    label={view.name}
                    icon={<IconBookmark className="size-icon-sm" aria-hidden />}
                    command={RECALL[i]}
                    onAction={() => {
                      applyView(view);
                    }}
                    testId="saved-view"
                  />
                ))}
              </MenuSection>
            ) : null}
            <MenuSection>
              <MenuItem
                id="save"
                label={t('commands.view.saveView.label')}
                icon={<IconBookmarkPlus className="size-icon-sm" aria-hidden />}
                command="view.saveView"
                reason={!ready ? t('reasons.noProject') : full ? t('reasons.viewsFull') : undefined}
                onAction={() => {
                  runCommand('view.saveView');
                }}
                testId="saved-view-save"
              />
              <MenuItem
                id="edit"
                label={t('commands.view.editViews.label')}
                icon={<IconPencil className="size-icon-sm" aria-hidden />}
                reason={views.length === 0 ? t('reasons.noSavedView') : undefined}
                onAction={() => {
                  runCommand('view.editViews');
                }}
                testId="saved-view-edit"
              />
            </MenuSection>
          </Menu>
        </MenuPopover>
      </MenuTrigger>
  );
}

/** Renames and deletes the saved views; a name is kept when its field loses the focus or on Enter. */
function EditViews({ onClose }: { onClose: () => void }) {
  const { t } = useTranslation();
  const views = useStudio((s) => s.savedViews);
  const [names, setNames] = useState(() => views.map((view) => view.name));
  const commit = () => {
    names.forEach((name, i) => {
      renameView(i, name, t);
    });
  };
  return (
    <Dialog
      title={t('viewer.saved.editTitle')}
      onClose={() => {
        commit();
        onClose();
      }}
      onSubmit={commit}
      testId="saved-views-dialog"
      footer={
        <Button
          variant="primary"
          onPress={() => {
            commit();
            onClose();
          }}
        >
          {t('viewer.saved.done')}
        </Button>
      }
    >
      {views.length === 0 ? <p className="text-sm text-text-muted">{t('viewer.saved.none')}</p> : null}
      <ul className="flex flex-col gap-2">
        {views.map((view, i) => (
          <li key={`${view.name}-${String(i)}`} className="flex items-end gap-2">
            <TextField
              label={t('viewer.saved.nameOf', { n: i + 1 })}
              value={names[i] ?? view.name}
              maxLength={80}
              onChange={(value) => {
                setNames((current) => current.map((name, j) => (j === i ? value : name)));
              }}
              onBlur={() => {
                renameView(i, names[i] ?? view.name, t);
              }}
              className="flex-1"
              inputTestId="saved-view-name"
            />
            <IconButton
              label={t('viewer.saved.delete', { name: view.name })}
              onPress={() => {
                setNames((current) => current.filter((_, j) => j !== i));
                deleteView(i, t);
              }}
              data-testid="saved-view-delete"
            >
              <IconTrash className="size-icon-sm" aria-hidden />
            </IconButton>
          </li>
        ))}
      </ul>
    </Dialog>
  );
}
