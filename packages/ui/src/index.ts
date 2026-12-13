/**
 * @myrooms/ui — componentes React (DOM) do design system do myrooms.
 * Desktop (renderer) e admin. Mobile (React Native) usa só `@myrooms/design-tokens` por ora.
 */
export { AccountCard, type AccountCardProps } from './account/account-card';
export {
  ChangePassphraseForm,
  type ChangePassphraseFormProps,
} from './account/change-passphrase-form';
export {
  type AllowlistEntry,
  AllowlistScreen,
  type AllowlistScreenProps,
} from './allowlist/allowlist-screen';
export type { AllowlistRole } from './allowlist/invite-form';
export { AsciiAvatar, type AsciiAvatarProps } from './ascii-avatar/ascii-avatar';
export { AVATARS, getAvatar } from './ascii-avatar/avatars';
export { AuthLayout, type AuthLayoutProps } from './auth/auth-layout';
export {
  LoginPanel,
  type LoginPanelProps,
  ProviderButtons,
  type ProviderButtonsProps,
} from './auth/login-panel';
export { PassphraseSetupForm, type PassphraseSetupFormProps } from './auth/passphrase-setup-form';
export { AUTH_PROVIDERS, type AuthProvider } from './auth/providers';
export { RegisterPanel, type RegisterPanelProps } from './auth/register-panel';
export { UnlockForm, type UnlockFormProps } from './auth/unlock-form';
export { Backdrop, type BackdropProps } from './backdrop/backdrop';
export {
  Button,
  type ButtonProps,
  type ButtonSize,
  type ButtonTone,
  type ButtonVariant,
} from './button/button';
export { CallBanner, type CallBannerProps } from './call/call-banner';
export {
  CallBar,
  type CallBarProps,
  type CallBarStatus,
  CallStatus,
  type CallStatusProps,
} from './call/call-bar';
export { splitFeatured } from './call/call-format';
export { CallIcon } from './call/call-icon';
export {
  ParticipantGrid,
  type ParticipantGridProps,
  type ParticipantItem,
} from './call/participant-grid';
export {
  type ScreenSource,
  ScreenSourcePicker,
  type ScreenSourcePickerProps,
} from './call/screen-source-picker';
export { Card, type CardProps } from './card/card';
export {
  AttachmentCard,
  type AttachmentCardProps,
  type AttachmentItem,
  type AttachmentTransfer,
} from './chat/attachment-card';
export { AttachmentChip, type AttachmentChipProps } from './chat/attachment-chip';
export {
  attachmentIssue,
  type ComposerState,
  charCount,
  composerState,
  fileSizeLabel,
  isSendKey,
  MAX_FILE_BYTES,
  MESSAGE_LIMIT,
  messageTime,
  unreadLabel,
} from './chat/chat-format';
export { ChatPanel, type ChatPanelProps, type ChatPanelState } from './chat/chat-panel';
export { Composer, type ComposerProps } from './chat/composer';
export {
  type MessageItem,
  MessageList,
  type MessageListProps,
  type MessageState,
} from './chat/message-list';
export { NewRoomForm, type NewRoomFormProps, type PersonOption } from './chat/new-room-form';
export {
  RoomList,
  type RoomListItem,
  type RoomListProps,
  type RoomPresence,
} from './chat/room-list';
export {
  type RoomMemberRow,
  RoomMembersPanel,
  type RoomMembersPanelProps,
} from './chat/room-members-panel';
export { Chip, ChipGroup, type ChipGroupProps, type ChipProps } from './chip/chip';
export { CipherRain, type CipherRainProps } from './cipher-rain/cipher-rain';
export { ConfirmDialog, type ConfirmDialogProps } from './dialog/confirm-dialog';
export { Dialog, type DialogProps } from './dialog/dialog';
export {
  type FriendPresence,
  type FriendRowData,
  FriendsPanel,
  type FriendsPanelProps,
  type FriendWithPresence,
  type OwnPresence,
} from './friends/friends-panel';
export { Heading, type HeadingProps } from './heading/heading';
export { Input, type InputProps } from './input/input';
export { TextArea, type TextAreaProps } from './input/text-area';
export { Intro, type IntroProps } from './intro/intro';
export { cx } from './lib/cx';
export { Loading, type LoadingProps } from './loading/loading';
export {
  type SessionRowData,
  SessionsList,
  type SessionsListProps,
} from './sessions/sessions-list';
export { AppShell, type AppShellProps } from './shell/app-shell';
export { Badge, type BadgeProps } from './shell/badge';
export { NavItem, type NavItemProps } from './shell/nav-item';
export {
  type OwnPresenceChoice,
  PresenceChip,
  type PresenceChipProps,
} from './shell/presence-chip';
export { ProfileOverview, type ProfileOverviewProps } from './shell/profile-overview';
export { SubNav, type SubNavItem, type SubNavProps } from './shell/sub-nav';
export {
  TerminalLine,
  type TerminalLineProps,
  type TerminalTone,
} from './terminal-line/terminal-line';
export {
  applyThemePreference,
  isThemePreference,
  readThemePreference,
  THEME_STORAGE_KEY,
} from './theme/theme';
export { ThemeSwitcher, type ThemeSwitcherProps } from './theme/theme-switcher';
export { useThemePreference } from './theme/use-theme-preference';
export {
  Wordmark,
  type WordmarkMode,
  type WordmarkProps,
  type WordmarkSize,
} from './wordmark/wordmark';
