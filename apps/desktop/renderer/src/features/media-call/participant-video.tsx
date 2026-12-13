import { useEffect, useRef } from 'react';
import { useServices } from '../../shared/services/index';

/**
 * O vídeo de um participante (câmera ou tela), ligado à sala do LiveKit. O som dos outros toca por
 * `<audio>` próprio (livekit-room), então este `<video>` é sempre mudo.
 */
export function ParticipantVideo({ identity, label }: { identity: string; label: string }) {
  const { attachVideo } = useServices();
  const ref = useRef<HTMLVideoElement>(null);

  useEffect(() => {
    const element = ref.current;
    return element ? attachVideo(identity, element) : undefined;
  }, [attachVideo, identity]);

  return (
    <video
      ref={ref}
      autoPlay
      playsInline
      muted
      aria-label={label}
      className="max-h-64 w-full object-contain"
    />
  );
}
