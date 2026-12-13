import type { TransportParticipant } from '@myrooms/client-core';
import {
  DisconnectReason,
  ExternalE2EEKeyProvider,
  type Participant,
  Room,
  RoomEvent,
  Track,
} from 'livekit-client';
import { cameraOptions, microphoneOptions, publishOptions } from './capture-options';
import type { RoomPort, RoomSignal } from './room-port';

/** Eventos do SDK que mudam algo que a tela mostra (lista, microfone, câmera, tela, falando). */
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

export interface LiveKitRoom extends RoomPort {
  /** Põe a câmera ou a tela de um participante num `<video>`; devolve quem solta. */
  attachVideo(identity: string, element: HTMLVideoElement): () => void;
}

/**
 * A sala do LiveKit de verdade (E2EE com chave externa, num worker próprio). Traduz o SDK para a
 * porta `RoomPort`; não tem regra: isso é do `createCallStore` e do `createLiveKitTransport`.
 */
export function createLiveKitRoom(): LiveKitRoom {
  const keyProvider = new ExternalE2EEKeyProvider();
  const worker = new Worker(new URL('livekit-client/e2ee-worker', import.meta.url), {
    type: 'module',
  });
  const room = new Room({
    adaptiveStream: true,
    dynacast: true,
    encryption: { keyProvider, worker },
    audioCaptureDefaults: microphoneOptions(),
    videoCaptureDefaults: cameraOptions(),
    publishDefaults: publishOptions(),
  });
  /** Quem mandou mídia que não decifra com a nossa chave. */
  const keyless = new Set<string>();
  const sounds = document.createElement('div');
  sounds.hidden = true;
  document.body.append(sounds);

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
      await keyProvider.setKey(key);
      await room.setE2EEEnabled(true);
      return room.localParticipant.isE2EEEnabled;
    },

    async connect(url, token) {
      await room.connect(url, token);
    },

    async setMicrophone(on) {
      await room.localParticipant.setMicrophoneEnabled(on, microphoneOptions(), publishOptions());
    },

    async setCamera(on) {
      await room.localParticipant.setCameraEnabled(on, cameraOptions(), publishOptions());
    },

    async disconnect() {
      await room.disconnect();
      sounds.remove();
      worker.terminate();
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
      room.on(RoomEvent.EncryptionError, (_error, who) => {
        if (who) {
          keyless.add(who.identity);
          refresh();
        }
      });
      // O som dos outros: cada faixa de áudio recebida toca num `<audio>` escondido.
      room.on(RoomEvent.TrackSubscribed, (track) => {
        if (track.kind === Track.Kind.Audio) {
          sounds.append(track.attach());
        }
      });
      room.on(RoomEvent.TrackUnsubscribed, (track) => {
        track.detach().forEach((element) => {
          element.remove();
        });
      });
      return () => {
        room.removeAllListeners();
      };
    },

    attachVideo(identity, element) {
      const who =
        identity === room.localParticipant.identity
          ? room.localParticipant
          : room.remoteParticipants.get(identity);
      const publication =
        who?.getTrackPublication(Track.Source.ScreenShare) ??
        who?.getTrackPublication(Track.Source.Camera);
      const track = publication?.videoTrack;
      track?.attach(element);
      return () => {
        track?.detach(element);
      };
    },
  };
}
