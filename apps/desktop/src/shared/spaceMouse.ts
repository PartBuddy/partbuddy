/**
 * The 3D mice of 3Dconnexion PartBuddy opens over WebHID (UI 2027, B15), by USB vendor and product id; Logitech
 * (0x046d) built the older ones. Sources per id: docs/ui-2027/viewport.md (B15). No other HID device is let in.
 */
const LOGITECH = 0x046d;
const CONNEXION = 0x256f;

export interface SpaceMouseId {
  vendorId: number;
  productId: number;
  /** Only the collection with this usage (HID Usage Tables: Generic Desktop 0x01, Multi-axis Controller 0x08). */
  usagePage?: number;
  usage?: number;
  /** The keys of the Pro family: Menu, Fit, Top … (bit 0, 1, 2); the others have a left and a right key. */
  pro?: boolean;
}

export const SPACE_MICE: readonly SpaceMouseId[] = [
  { vendorId: LOGITECH, productId: 0xc623 }, // SpaceTraveler
  { vendorId: LOGITECH, productId: 0xc625 }, // SpacePilot
  { vendorId: LOGITECH, productId: 0xc626 }, // SpaceNavigator
  { vendorId: LOGITECH, productId: 0xc627 }, // SpaceExplorer
  { vendorId: LOGITECH, productId: 0xc628 }, // SpaceNavigator for Notebooks
  { vendorId: LOGITECH, productId: 0xc629, pro: true }, // SpacePilot Pro
  { vendorId: LOGITECH, productId: 0xc62b, pro: true }, // SpaceMouse Pro
  { vendorId: CONNEXION, productId: 0xc62e }, // SpaceMouse Wireless (cable)
  { vendorId: CONNEXION, productId: 0xc62f }, // SpaceMouse Wireless (receiver)
  { vendorId: CONNEXION, productId: 0xc631, pro: true }, // SpaceMouse Pro Wireless (cable)
  { vendorId: CONNEXION, productId: 0xc632, pro: true }, // SpaceMouse Pro Wireless (receiver)
  { vendorId: CONNEXION, productId: 0xc633, pro: true }, // SpaceMouse Enterprise
  { vendorId: CONNEXION, productId: 0xc635 }, // SpaceMouse Compact
  { vendorId: CONNEXION, productId: 0xc636 }, // SpaceMouse Module
  { vendorId: CONNEXION, productId: 0xc638, pro: true }, // SpaceMouse Pro Wireless (Bluetooth)
  { vendorId: CONNEXION, productId: 0xc63a }, // SpaceMouse Wireless (Bluetooth)
  // The Universal Receiver also carries a CadMouse or keyboard paired to it: only its 3D mouse collection.
  { vendorId: CONNEXION, productId: 0xc652, usagePage: 0x01, usage: 0x08, pro: true },
];

/** The entry of a HID device (or interface) if it is one of the 3D mice, else undefined. */
export function spaceMouseOf(device: { vendorId: number; productId: number; collections?: readonly { usagePage?: number; usage?: number }[] }): SpaceMouseId | undefined {
  return SPACE_MICE.find(
    (id) =>
      id.vendorId === device.vendorId &&
      id.productId === device.productId &&
      (id.usage === undefined || (device.collections ?? []).some((collection) => collection.usagePage === id.usagePage && collection.usage === id.usage)),
  );
}
