import { IconAdjustmentsHorizontal, IconAlertCircle, IconLoader2, IconPrinter } from '@tabler/icons-react';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button as AriaButton, MenuTrigger, Tooltip, TooltipTrigger } from 'react-aria-components';

import type { MaterialProfile } from '../../../shared/contract';
import { platform } from '../platform';
import { useStudio } from '../state/store';
import { Menu, MenuItem, MenuPopover, MenuSection } from '../ui/Menu';
import { tooltipClass } from '../ui/Tooltip';
import { rawMessage } from '../ui/failure';

/**
 * The part's material in the status bar (M7): what the part is printed with, always in sight, and
 * one click to change it. The printer and the profiles themselves are edited in the dialog.
 */
export function MaterialMenu() {
  const { t } = useTranslation();
  const print = useStudio((s) => s.print);
  const setSettingsSection = useStudio((s) => s.setSettingsSection);
  const setNotice = useStudio((s) => s.setNotice);
  // null while the list loads; the failure is said in the menu instead of an empty one (audit DR-003).
  const [materials, setMaterials] = useState<MaterialProfile[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [loads, setLoads] = useState(0);
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (!open) return;
    let live = true;
    void platform()
      .print.settings()
      .then((settings) => {
        if (!live) return;
        setMaterials(settings.materials);
        setFailed(false);
      })
      .catch((error: unknown) => {
        console.warn('PartBuddy: reading the materials failed', error);
        if (live) setFailed(true);
      });
    return () => {
      live = false;
    };
  }, [open, print, loads]);
  if (!print) return null;

  return (
    <MenuTrigger isOpen={open} onOpenChange={setOpen}>
      {/* The visible text is the name (WCAG 2.5.3); what the button does is its tooltip. */}
      <TooltipTrigger delay={500} closeDelay={0}>
        <AriaButton
          className="inline-flex h-full shrink-0 items-center gap-1 rounded-sm px-1 text-text-muted outline-none hover:bg-surface-hover hover:text-text pressed:bg-surface-pressed focus-visible:focus-ring"
          data-testid="material-chip"
          data-material={print.material.id}
        >
          <IconPrinter className="size-icon-sm" aria-hidden />
          <span>{print.material.name}</span>
          <span>· {print.printer.name}</span>
        </AriaButton>
        <Tooltip placement="top" offset={6} className={tooltipClass}>
          {t('print.chipHint')}
        </Tooltip>
      </TooltipTrigger>
      <MenuPopover placement="top start">
        <Menu aria-label={t('print.menuLabel')}>
          <MenuSection
            heading={t('print.partMaterial')}
            selectionMode="single"
            disallowEmptySelection
            selectedKeys={[print.material.id]}
            onSelectionChange={(keys) => {
              if (keys === 'all') return;
              const [key] = [...keys];
              if (typeof key !== 'string' || key === print.material.id) return;
              void platform()
                .print.setMaterial(key)
                .catch((error: unknown) => {
                  setNotice({ tone: 'danger', text: t('print.materialFailed'), detail: rawMessage(error) });
                });
            }}
          >
            {(failed ? [] : (materials ?? [])).map((material) => (
              <MenuItem key={material.id} id={material.id} label={material.name} detail={t('print.overhangShort', { degrees: material.overhang })} testId="material-option" />
            ))}
          </MenuSection>
          {materials === null || failed ? (
            <MenuSection>
              {failed ? (
                <MenuItem
                  id="retry"
                  icon={<IconAlertCircle className="size-icon-sm text-danger" aria-hidden />}
                  label={t('print.materialsFailed')}
                  description={t('errors.retry')}
                  onAction={() => {
                    setFailed(false);
                    setLoads((count) => count + 1);
                    // The menu closes after an action; open it again on the new list.
                    setTimeout(() => setOpen(true));
                  }}
                  testId="material-retry"
                />
              ) : (
                <MenuItem id="loading" icon={<IconLoader2 className="size-icon-sm animate-spin" aria-hidden />} label={t('print.loading')} isDisabled testId="material-loading" />
              )}
            </MenuSection>
          ) : null}
          <MenuSection>
            <MenuItem
              id="edit"
              icon={<IconAdjustmentsHorizontal className="size-icon-sm" aria-hidden />}
              label={t('print.edit')}
              onAction={() => {
                setSettingsSection('print', 'printers');
              }}
              testId="print-profiles-open"
            />
          </MenuSection>
        </Menu>
      </MenuPopover>
    </MenuTrigger>
  );
}
