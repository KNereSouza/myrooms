import { AudioSession, RNE2EEManager, RNKeyProvider } from '@livekit/react-native';
import type { RoomPort, RoomSignal, TransportParticipant } from '@myrooms/client-core';
import {
  cameraOptions,
  microphoneOptions,
  publishOptions,
  screenVideoOptions,
} from '@myrooms/media-core';
import { DisconnectReason, type Participant, Room, RoomEvent, Track } from 'livekit-client';

/** Eventos do SDK que mudam algo que a tela mostra (lista, microfone, câmera, falando). */
const REFRESH_EVENTS = [
  RoomEvent.ParticipantConnected,
  RoomEvent.ParticipantDisconnected,
  RoomEvent.TrackMuted,
  RoomEvent.TrackUnmuted,
  RoomEvent.TrackPublished,
  RoomEvent.TrackUnpublished,
  RoomEvent.TrackSubscribed,
  RoomEvent.TrackUnsubscribed,
  RoomEvent.LocalTrackPublished,
  RoomEvent.LocalTrackUnpublished,
  RoomEvent.ActiveSpeakersChanged,
] as const;

function disconnectReason(reason: DisconnectReason | undefined): 'left' | 'duplicate' | 'lost' {
  if (reason === DisconnectReason.CLIENT_INITIATED) {
    return 'left';
  }
  return reason === DisconnectReason.DUPLICATE_IDENTITY ? 'duplicate' : 'lost';
}

export interface MobileRoom extends RoomPort {
  /** A câmera de um participante, no formato que o `VideoTrack` do SDK recebe; `undefined` sem vídeo. */
  videoRef(
    identity: string,
    source: 'camera' | 'screen',
  ):
    | {
        participant: Participant;
        publication: NonNullable<ReturnType<Participant['getTrackPublication']>>;
        source: Track.Source;
      }
    | undefined;
}

/**
 * A sala do LiveKit no celular: E2EE com chave externa pelo `RNKeyProvider` e `RNE2EEManager`
 * (nativos; não há worker), ligado **antes** de conectar. O som dos outros toca pela sessão de
 * áudio nativa (`AudioSession`). Sem regra aqui: ela é do `createCallStore` e do `createRoomTransport`.
 */
export function createMobileRoom(): MobileRoom {
  const keyProvider = new RNKeyProvider({});
  const room = new Room({
    adaptiveStream: true,
    dynacast: true,
    e2ee: { e2eeManager: new RNE2EEManager(keyProvider) },
    audioCaptureDefaults: microphoneOptions(),
    videoCaptureDefaults: cameraOptions(),
    publishDefaults: publishOptions(),
  });
  /** Quem mandou mídia que não decifra com a nossa chave. */
  const keyless = new Set<string>();

  const participant = (p: Participant): TransportParticipant => ({
    id: p.identity,
    microphone: p.isMicrophoneEnabled,
    camera: p.isCameraEnabled,
    screen: p.isScreenShareEnabled,
    speaking: p.isSpeaking,
    keyless: keyless.has(p.identity),
  });
  const snapshot = (): TransportParticipant[] =>
    [room.localParticipant, ...room.remoteParticipants.values()].map(participant);

  return {
    async prepareE2ee(key) {
      await keyProvider.setSharedKey(new Uint8Array(key));
      await room.setE2EEEnabled(true);
      return room.localParticipant.isE2EEEnabled;
    },

    async connect(url, token) {
      await AudioSession.startAudioSession();
      try {
        await room.connect(url, token);
      } catch (error) {
        await AudioSession.stopAudioSession();
        throw error;
      }
    },

    async setMicrophone(on) {
      await room.localParticipant.setMicrophoneEnabled(on, microphoneOptions(), publishOptions());
    },

    async setCamera(on) {
      await room.localParticipant.setCameraEnabled(on, cameraOptions(), publishOptions());
    },

    // Android: o SDK abre o pedido do sistema (MediaProjection) e cuida do serviço da tela. Só vídeo:
    // o WebRTC nativo não captura o áudio do sistema (item 73). No iOS a tela não existe (C8).
    async startScreen() {
      await room.localParticipant.setScreenShareEnabled(true, screenVideoOptions());
      return 'ok-without-system-audio';
    },

    async stopScreen() {
      await room.localParticipant.setScreenShareEnabled(false);
    },

    async disconnect() {
      await room.disconnect();
      await AudioSession.stopAudioSession();
      keyProvider.dispose();
    },

    subscribe(listener) {
      const send = (signal: RoomSignal) => listener(signal);
      const refresh = () => send({ type: 'participants', participants: snapshot() });
      for (const event of REFRESH_EVENTS) {
        room.on(event, refresh);
      }
      room.on(RoomEvent.Connected, refresh);
      room.on(RoomEvent.Reconnecting, () => send({ type: 'reconnecting' }));
      room.on(RoomEvent.Reconnected, () => send({ type: 'reconnected' }));
      room.on(RoomEvent.Disconnected, (reason) =>
        send({ type: 'disconnected', reason: disconnectReason(reason) }),
      );
      // A tela parada pelo sistema (o botão de parar da barra do Android) volta o estado a desligado.
      room.on(RoomEvent.LocalTrackUnpublished, (publication) => {
        if (publication.source === Track.Source.ScreenShare) {
          send({ type: 'screen-ended' });
        }
      });
      room.on(RoomEvent.EncryptionError, (error, who) => {
        // Diagnóstico: quem não decifrou, e por quê (chave ausente, inválida ou erro interno).
        console.warn(
          `[e2ee celular] erro de cifra de ${who?.identity ?? 'ninguém'} (${
            who?.identity === room.localParticipant.identity ? 'eu' : 'outro'
          }): ${error.message} (motivo ${String((error as { reason?: unknown }).reason)})`,
        );
        if (who) {
          keyless.add(who.identity);
          refresh();
        }
      });
      return () => {
        room.removeAllListeners();
      };
    },

    videoRef(identity, source) {
      const who =
        identity === room.localParticipant.identity
          ? room.localParticipant
          : room.remoteParticipants.get(identity);
      const wanted = source === 'screen' ? Track.Source.ScreenShare : Track.Source.Camera;
      const publication = who?.getTrackPublication(wanted);
      return who && publication?.videoTrack
        ? { participant: who, publication, source: wanted }
        : undefined;
    },
  };
}
