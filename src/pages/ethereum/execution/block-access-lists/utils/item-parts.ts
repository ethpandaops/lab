/** What an access list holds */
export interface ItemCounts {
  accounts: number;
  slotsRead: number;
  slotsChanged: number;
}

/** The parts of an access list, in the order and colours every chart and bar draws them */
export const ITEM_PARTS = [
  { key: 'accounts', label: 'Addresses', hue: 'blue', className: 'bg-data-blue' },
  { key: 'slotsRead', label: 'Storage only read', hue: 'teal', className: 'bg-data-teal' },
  { key: 'slotsChanged', label: 'Storage changed', hue: 'amber', className: 'bg-data-amber' },
] as const;
