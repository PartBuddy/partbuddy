import { IconHistory, IconMessagePlus } from '@tabler/icons-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { MenuTrigger } from 'react-aria-components';

import type { EarlierChat } from '../../../shared/contract';
import { useCommand } from '../commands/useCommand';
import { platform } from '../platform';
import { useStudio } from '../state/store';
import { IconButton } from '../ui/Button';
import { showFailure } from '../ui/failure';
import { Menu, MenuItem, MenuPopover } from '../ui/Menu';
import { selectedStatus, useAssistant } from './store';
import { reopenChat, startNewChat } from './useAssistantBridge';

/**
 * "New chat" and the earlier chats in the assistant panel's head (A15a, target picture `assistent.webp`): a new one puts
 * the open conversation away in the project, with an undo; an earlier one comes back in its place.
 */
export function ChatActions() {
  const { t } = useTranslation();
  const busy = useAssistant((s) => selectedStatus(s.state).state === 'busy');
  const empty = useAssistant((s) => s.items.length === 0);
  const [earlier, setEarlier] = useState<EarlierChat[] | null>(null);
  const reopen = (id: string) => {
    reopenChat(id).catch((error: unknown) => {
      showFailure(error, t);
    });
  };
  const startNew = () => {
    startNewChat()
      .then((id) => {
        if (id) useStudio.getState().setNotice({ tone: 'info', text: t('assistant.history.started'), action: { label: t('dialog.undo'), testId: 'notice-undo', run: () => reopen(id) } });
      })
      .catch((error: unknown) => {
        showFailure(error, t);
      });
  };
  // A turn in work belongs to this conversation: stopped first, then a new one.
  const newReason = busy ? t('reasons.assistantWorking') : empty ? t('reasons.chatEmpty') : true;
  useCommand('assistant.newChat', startNew, { enabled: newReason });
  return (
    <>
      <IconButton command="assistant.newChat" label={t('commands.assistant.newChat.label')} size="md" tooltipPlacement="bottom" isDisabled={newReason !== true} disabledReason={newReason === true ? undefined : newReason} onPress={startNew} data-testid="chat-new">
        <IconMessagePlus className="size-icon" aria-hidden />
      </IconButton>
      <MenuTrigger
        onOpenChange={(open) => {
          if (open) void platform().chat.earlier().then(setEarlier);
        }}
      >
        <IconButton size="md" tooltipPlacement="bottom" label={t('assistant.history.label')} isDisabled={busy} disabledReason={t('reasons.assistantWorking')} data-testid="chat-history">
          <IconHistory className="size-icon" aria-hidden />
        </IconButton>
        <MenuPopover placement="bottom end">
          <Menu
            aria-label={t('assistant.history.label')}
            items={earlier ?? []}
            renderEmptyState={() => <p className="px-2 py-1 text-sm text-text-muted">{t(earlier ? 'assistant.history.none' : 'assistant.history.loading')}</p>}
          >
            {(entry) => (
              <MenuItem
                id={entry.id}
                label={entry.title || t('assistant.history.untitled')}
                description={t('assistant.history.date', { date: new Date(entry.savedAt) })}
                onAction={() => reopen(entry.id)}
                testId="chat-history-entry"
              />
            )}
          </Menu>
        </MenuPopover>
      </MenuTrigger>
    </>
  );
}
