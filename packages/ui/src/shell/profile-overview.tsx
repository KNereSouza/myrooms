import { AsciiAvatar } from '../ascii-avatar/ascii-avatar';
import { cx } from '../lib/cx';
import { PresenceChip, type PresenceChipProps } from './presence-chip';

export interface ProfileOverviewProps extends PresenceChipProps {
  /** Id do usuário: semente do avatar. */
  userId: string;
  name: string;
  email?: string | undefined;
}

/** Resumo do perfil no rodapé da barra: avatar, nome e os controles de presença (online/ausente). */
export function ProfileOverview({
  userId,
  name,
  email,
  className,
  ...presence
}: ProfileOverviewProps) {
  return (
    <section
      aria-label="seu perfil"
      className={cx('flex flex-col gap-3 border-t border-border pt-3', className)}
    >
      <div className="flex items-center gap-2">
        <AsciiAvatar seed={userId} name={name} size="sm" active={presence.connected} />
        <div className="min-w-0">
          <p className="m-0 truncate font-mono text-sm text-fg">{name}</p>
          {email ? <p className="m-0 truncate font-mono text-xs text-muted">{email}</p> : null}
        </div>
      </div>
      <PresenceChip {...presence} />
    </section>
  );
}
