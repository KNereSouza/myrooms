/**
 * @myrooms/ui-native — componentes React Native do design system (ADR 005).
 * Mesmos tokens e mesma voz do `@myrooms/ui` (web).
 */

export { AccountCard, type AccountCardProps } from './account/account-card';
export {
  ChangePassphraseForm,
  type ChangePassphraseFormProps,
} from './account/change-passphrase-form';
export { type SessionRowData, SessionsList, type SessionsListProps } from './account/sessions-list';
export { AuthLayout } from './auth/auth-layout';
export { AUTH_PROVIDERS, type AuthProvider } from './auth/auth-providers';
export { LoginPanel, type LoginPanelProps } from './auth/login-panel';
export { PassphraseSetupForm, type PassphraseSetupFormProps } from './auth/passphrase-setup-form';
export { RegisterPanel, type RegisterPanelProps } from './auth/register-panel';
export { UnlockForm, type UnlockFormProps } from './auth/unlock-form';
export { Backdrop, type BackdropProps } from './backdrop/backdrop';
export { Button, type ButtonProps } from './button/button';
export { type AutoHide, createAutoHide } from './call/auto-hide';
export { CallBanner, type CallBannerProps } from './call/call-banner';
export {
  CallBar,
  type CallBarProps,
  CallIconButton,
  CallStatus,
  type CallStatusProps,
} from './call/call-bar';
export { type CallBarStatus, callControls, TOUCH_TARGET } from './call/call-format';
export { CallIcon } from './call/call-icon';
export {
  ParticipantGrid,
  type ParticipantGridProps,
  type ParticipantItem,
} from './call/participant-grid';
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
export { CipherRain, type CipherRainProps } from './cipher-rain/cipher-rain';
export { MonoText, type MonoTextProps } from './foundations/mono-text';
export { FONT, type Palette, SCREEN_GUTTER, spacing, usePalette } from './foundations/theme';
export { setForcedReducedMotion } from './foundations/use-reduced-motion';
export {
  type FriendPresence,
  type FriendRowData,
  FriendsPanel,
  type FriendsPanelProps,
  type FriendWithPresence,
  type OwnPresence,
} from './friends/friends-panel';
export {
  type OwnPresenceChoice,
  PresenceChip,
  type PresenceChipProps,
} from './friends/presence-chip';
export { Heading, type HeadingProps } from './heading/heading';
export { Input, type InputProps } from './input/input';
export { Intro, type IntroProps } from './intro/intro';
export { Loading } from './loading/loading';
export { type MenuItem, MenuList, type MenuListProps } from './shell/menu-list';
export { ScreenHeader, type ScreenHeaderProps } from './shell/screen-header';
export { TabBar, type TabBarItem, type TabBarProps } from './shell/tab-bar';
export { TerminalLine, type TerminalLineProps } from './terminal-line/terminal-line';
export {
  Wordmark,
  type WordmarkMode,
  type WordmarkProps,
  type WordmarkSize,
} from './wordmark/wordmark';
