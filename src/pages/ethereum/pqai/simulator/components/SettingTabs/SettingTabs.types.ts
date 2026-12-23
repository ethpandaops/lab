export interface SettingTabsProps<T extends string> {
  label: string;
  /** Each tab, and how many of its settings differ from the default */
  tabs: Array<{ id: T; label: string; changed: number }>;
  value: T;
  onChange: (value: T) => void;
}
