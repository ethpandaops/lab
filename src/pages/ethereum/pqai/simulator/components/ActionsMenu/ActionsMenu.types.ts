export interface ActionsMenuProps {
  pinned: boolean;
  onPin: () => void;
  /** The page's URL with every setting */
  link: () => string;
  onHow: () => void;
  disabled: boolean;
}
