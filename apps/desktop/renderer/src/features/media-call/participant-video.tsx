import { useEffect, useRef } from 'react';
import { useServices } from '../../shared/services/index';

/**
 * O vídeo de um quadro (a câmera ou a tela de alguém), ligado à sala do LiveKit. O som dos outros
 * toca por `<audio>` próprio (livekit-room), então este `<video>` é sempre mudo.
 */
export function ParticipantVideo({
  identity,
  source,
  label,
}: {
  identity: string;
  source: 'camera' | 'screen';
  label: string;
}) {
  const { attachVideo } = useServices();
  const ref = useRef<HTMLVideoElement>(null);

  useEffect(() => {
    const element = ref.current;
    return element ? attachVideo(identity, element, source) : undefined;
  }, [attachVideo, identity, source]);

  return (
    <video
      ref={ref}
      autoPlay
      playsInline
      muted
      aria-label={label}
      className={`h-full w-full ${source === 'screen' ? 'object-contain' : 'object-cover'}`}
    />
  );
}
