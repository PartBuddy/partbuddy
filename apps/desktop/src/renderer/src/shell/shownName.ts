import { useTranslation } from 'react-i18next';

/**
 * SolidCraft names a new sketch "Sketch1". Such a default is shown in the interface's words ("Sketch 1", "Skizze 1");
 * the project keeps SolidCraft's name, and any other name is shown as it is (SKZ-1).
 */
export function useShownName(): (name: string) => string {
  const { t } = useTranslation();
  return (name) => {
    const number = /^Sketch(\d+)$/.exec(name)?.[1];
    return number ? t('structure.sketchNumber', { id: Number(number) }) : name;
  };
}
