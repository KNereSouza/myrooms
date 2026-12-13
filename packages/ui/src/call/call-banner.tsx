import { Button } from '../button/button';

export interface CallBannerProps {
  /** "em chamada · Bia, Caio", já pronto. */
  label: string;
  onJoin: () => void;
  /** Já está em uma chamada: o botão fica desligado. */
  disabled?: boolean | undefined;
}

/** Faixa na conversa quando há chamada ativa: `em chamada · nomes` e `[entrar]`. */
export function CallBanner({ label, onJoin, disabled = false }: CallBannerProps) {
  return (
    <div className="flex items-center justify-between gap-3 border border-border px-3 py-2">
      <p className="m-0 min-w-0 truncate text-sm text-fg">{label}</p>
      <Button size="sm" disabled={disabled} onClick={onJoin}>
        entrar
      </Button>
    </div>
  );
}
