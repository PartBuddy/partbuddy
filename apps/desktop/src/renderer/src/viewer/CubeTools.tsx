import { IconFocus2, IconHome, IconPerspective } from '@tabler/icons-react';
import type { RefObject } from 'react';
import { useTranslation } from 'react-i18next';

import { useStudio } from '../state/store';
import { IconButton, IconToggle } from '../ui/Button';
import { MenuItem, MenuSection } from '../ui/Menu';

/** The cube's buttons as menu rows, for a finger that cannot hover: the start view, the projection, whether the camera follows. */
export function CameraSections() {
  const { t } = useTranslation();
  const projection = useStudio((s) => s.projection);
  const setProjection = useStudio((s) => s.setProjection);
  const follow = useStudio((s) => s.followChanges);
  const setFollow = useStudio((s) => s.setFollowChanges);
  const requestView = useStudio((s) => s.requestView);
  // The key switches to the other one, so it stands there.
  return (
    <>
      <MenuSection
        heading={t('viewer.cube.projection')}
        selectionMode="single"
        disallowEmptySelection
        selectedKeys={[projection]}
        onSelectionChange={(keys) => {
          setProjection(keys !== 'all' && keys.has('orthographic') ? 'orthographic' : 'perspective');
        }}
      >
        <MenuItem id="perspective" label={t('viewer.views.perspective')} command={projection === 'perspective' ? undefined : 'view.projection'} testId="menu-perspective" />
        <MenuItem id="orthographic" label={t('viewer.views.ortho')} command={projection === 'perspective' ? 'view.projection' : undefined} testId="menu-orthographic" />
      </MenuSection>
      <MenuSection
        aria-label={t('live.follow')}
        selectionMode="multiple"
        selectedKeys={follow ? ['follow'] : []}
        onSelectionChange={(keys) => {
          setFollow(keys === 'all' || keys.has('follow'));
        }}
      >
        <MenuItem id="follow" label={t('live.follow')} testId="menu-follow" />
      </MenuSection>
      <MenuSection aria-label={t('commands.view.iso.label')} selectionMode="none">
        <MenuItem id="home" icon={<IconHome className="size-icon-sm" aria-hidden />} label={t('commands.view.iso.label')} command="view.iso" onAction={() => requestView('iso')} testId="menu-home" />
      </MenuSection>
    </>
  );
}

/** The cube's buttons without a box, left of it under the view tools: start view, projection, camera follows. Out of sight at rest. */
export function CubeTools({ ref }: { ref: RefObject<HTMLDivElement | null> }) {
  const { t } = useTranslation();
  const projection = useStudio((s) => s.projection);
  const setProjection = useStudio((s) => s.setProjection);
  const follow = useStudio((s) => s.followChanges);
  const setFollow = useStudio((s) => s.setFollowChanges);
  const requestView = useStudio((s) => s.requestView);
  return (
    <div ref={ref} className="cube-on-hover pointer-events-auto absolute top-[46px] right-full flex flex-col gap-1" data-testid="view-cube-tools">
      <IconButton command="view.iso" tooltipPlacement="left" onPress={() => requestView('iso')} data-testid="view-home">
        <IconHome className="size-icon-sm" aria-hidden />
      </IconButton>
      <IconToggle
        label={t('viewer.views.ortho')}
        command="view.projection"
        tooltipPlacement="left"
        isSelected={projection === 'orthographic'}
        onChange={(on) => setProjection(on ? 'orthographic' : 'perspective')}
        data-testid="projection"
      >
        <IconPerspective className="size-icon-sm" aria-hidden />
      </IconToggle>
      <IconToggle label={t('live.follow')} tooltipPlacement="left" isSelected={follow} onChange={setFollow} data-testid="follow-changes">
        <IconFocus2 className="size-icon-sm" aria-hidden />
      </IconToggle>
    </div>
  );
}
