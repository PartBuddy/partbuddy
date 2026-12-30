import { IconLoader2, IconSparkles } from '@tabler/icons-react';
import { useEffect } from 'react';
import { I18nProvider } from 'react-aria-components';
import { useTranslation } from 'react-i18next';

import { AssistantPanel } from './assistant/AssistantPanel';
import { ChatActions } from './assistant/ChatActions';
import { CommandSearch } from './commands/CommandSearch';
import { useCommand, useCommandKeys } from './commands/useCommand';
import { selectedStatus, useAssistant } from './assistant/store';
import { HomePage } from './home/HomePage';
import { useProjectPreview } from './home/useProjectPreview';
import { useAssistantBridge, useChatPersistence } from './assistant/useAssistantBridge';
import { useNotesBridge } from './notes/useNotesBridge';
import { FileDrop } from './shell/FileDrop';
import { FirstStart } from './shell/FirstStart';
import { SettingsDialog } from './shell/SettingsDialog';
import { usePrintBridge } from './print/usePrintBridge';
import { usePrintCheck } from './print/usePrintCheck';
import { StatusBar } from './shell/StatusBar';
import { cycleRegion, resolveLayout, useLayout, useWindowWidth } from './shell/layout';
import { Panel } from './shell/Panel';
import { ProjectPanel } from './shell/ProjectPanel';
import { TitleBar } from './shell/TitleBar';
import { usePresentationFullScreen } from './viewer/Presentation';
import { Toast } from './shell/Toast';
import { useStartPage } from './home/useStartPage';
import { useStudio } from './state/store';
import { useMirror } from './viewer/useMirror';
import { useSpaceMouse } from './viewer/useSpaceMouse';
import { Viewer } from './viewer/Viewer';

/** While folded, the assistant's rail still shows that it works. */
function AssistantRailBusy() {
  const { t } = useTranslation();
  const busy = selectedStatus(useAssistant((s) => s.state)).state === 'busy';
  if (!busy) return null;
  return (
    <span role="status" className="mt-2 inline-flex size-control-md items-center justify-center text-accent" data-testid="assistant-rail-busy">
      <IconLoader2 className="size-icon animate-spin motion-reduce:animate-none" aria-hidden />
      <span className="sr-only">{t('layout.assistantBusy')}</span>
    </span>
  );
}

/**
 * The work area (UI 2027 concept, sections 3 and 9): project panel, 3D view and assistant side by side, the panels
 * folding to rails; the layout commands of the register and F6 round the regions.
 */
function WorkArea() {
  const { t } = useTranslation();
  const windowWidth = useWindowWidth();
  const homeOpen = useStudio((s) => s.homeOpen);
  const setOpen = useLayout((s) => s.setOpen);
  const reset = useLayout((s) => s.reset);
  // Folds what is open on screen, opens what is a rail (a panel the narrow window folded too).
  const toggle = (id: 'project' | 'assistant') => {
    setOpen(id, !resolveLayout(useLayout.getState(), windowWidth)[id].open, windowWidth);
  };
  const workArea = !homeOpen;
  // The presentation view (B13) hides the panels but keeps them mounted: the chat and the tree keep their state.
  const side = useStudio((s) => (s.presenting ? 'hidden' : 'contents'));
  useCommand('layout.toggleProject', () => toggle('project'), { enabled: workArea });
  useCommand('layout.toggleAssistant', () => toggle('assistant'), { enabled: workArea });
  useCommand('layout.nextRegion', () => cycleRegion(false), { enabled: workArea });
  useCommand('layout.previousRegion', () => cycleRegion(true), { enabled: workArea });
  useCommand('layout.reset', reset);
  // Something asks the assistant (an empty tab's offer, the tree): its panel opens to show it.
  const request = useStudio((s) => s.assistantRequest?.serial);
  useEffect(() => {
    if (request !== undefined) useLayout.getState().setOpen('assistant', true, window.innerWidth);
  }, [request]);
  return (
    // The work area stays mounted under the start page (B3), so the view and the chat keep their state.
    <div className="flex min-h-0 min-w-0 flex-1" inert={homeOpen}>
      <div className={side}>
        <ProjectPanel />
      </div>
      <div className="flex min-h-0 min-w-0 flex-1 flex-col">
        <Viewer />
      </div>
      <div className={side}>
        <Panel
          id="assistant"
          title={t('assistant.title')}
          // Its rail names it as the project's names its tabs (A10 review round 2).
          rail={[{ id: 'chat', label: t('assistant.title'), icon: <IconSparkles className="size-icon" aria-hidden />, active: true, onPress: () => undefined }]}
          railExtra={<AssistantRailBusy />}
          actions={<ChatActions />}
        >
          <AssistantPanel />
        </Panel>
      </div>
    </div>
  );
}

export function App() {
  useCommandKeys();
  useMirror();
  useAssistantBridge();
  useChatPersistence();
  useNotesBridge();
  usePrintBridge();
  usePrintCheck();
  useProjectPreview();
  useSpaceMouse();
  const homeOpen = useStudio((s) => s.homeOpen);
  const presenting = useStudio((s) => s.presenting !== null);
  const fullScreen = usePresentationFullScreen();
  // React Aria's number fields follow the interface language, not Windows' (audit B-09).
  const { i18n } = useTranslation();
  useStartPage();
  return (
    <I18nProvider locale={i18n.language}>
      <div className="flex h-full flex-col overflow-clip bg-canvas text-text">
        {/* Out of the way while the presentation fills the screen (W5), mounted as the panels are. */}
        <div className={fullScreen ? 'hidden' : 'contents'}>
          <TitleBar />
        </div>
        <div className="relative flex min-h-0 flex-1">
          <WorkArea />
          {homeOpen ? <HomePage /> : null}
          <Toast />
        </div>
        {presenting ? null : <StatusBar />}
        <SettingsDialog />
        <FileDrop />
        <FirstStart />
        <CommandSearch />
      </div>
    </I18nProvider>
  );
}
