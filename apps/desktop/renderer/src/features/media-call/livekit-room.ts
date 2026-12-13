import type { RoomPort, RoomSignal, ScreenStart, TransportParticipant } from '@myrooms/client-core';
import { cameraOptions, microphoneOptions, publishOptions } from '@myrooms/media-core';
import {
  createLocalScreenTracks,
  DisconnectReason,
  type LocalAudioTrack,
  type LocalTrack,
  type LocalVideoTrack,
  type Participant,
  Room,
  RoomEvent,
  Track,
  TrackEvent,
} from 'livekit-client';
import { createRawKeyProvider } from './raw-key-provider';
import { screenAudioPlan, screenCaptureOptions } from './screen-audio';
import { bindVideo } from './video-binding';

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
  attachVideo(identity: string, element: HTMLVideoElement, source: 'camera' | 'screen'): () => void;
}

/**
 * A sala do LiveKit de verdade (E2EE com chave externa, num worker próprio). Traduz o SDK para a
 * porta `RoomPort`; não tem regra: isso é do `createCallStore` e do `createLiveKitTransport`.
 */
export function createLiveKitRoom(): LiveKitRoom {
  const keyProvider = createRawKeyProvider();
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
  let notify: (signal: RoomSignal) => void = () => undefined;
  let screenTracks: LocalTrack[] = [];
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

  const settingsOf = (track: LocalAudioTrack) =>
    track.mediaStreamTrack.getSettings() as MediaTrackSettings & { restrictOwnAudio?: boolean };

  const stopScreenTracks = async () => {
    const tracks = screenTracks;
    screenTracks = [];
    for (const track of tracks) {
      await room.localParticipant.unpublishTrack(track, true);
    }
  };

  return {
    async prepareE2ee(key) {
      await keyProvider.setRawKey(key);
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

    async startScreen(): Promise<ScreenStart> {
      const tracks = await createLocalScreenTracks(screenCaptureOptions());
      const video = tracks.find((t): t is LocalVideoTrack => t.kind === Track.Kind.Video);
      const audio = tracks.find((t): t is LocalAudioTrack => t.kind === Track.Kind.Audio);
      const plan = screenAudioPlan({
        hasAudioTrack: audio !== undefined,
        restrictOwnAudio: audio ? settingsOf(audio).restrictOwnAudio : undefined,
      });
      // Falha fechada: sem a confirmação de que a voz da chamada ficou de fora, o áudio não vai.
      if (audio && plan !== 'publish') {
        audio.stop();
      }
      if (!video) {
        audio?.stop();
        throw new Error('sem vídeo na captura de tela');
      }
      video.on(TrackEvent.Ended, () => {
        void stopScreenTracks();
        notify({ type: 'screen-ended' });
      });
      screenTracks = [video];
      await room.localParticipant.publishTrack(video, {
        source: Track.Source.ScreenShare,
        ...publishOptions(),
      });
      if (audio && plan === 'publish') {
        screenTracks.push(audio);
        await room.localParticipant.publishTrack(audio, { source: Track.Source.ScreenShareAudio });
      }
      if (plan === 'publish') {
        return 'ok';
      }
      return plan === 'unconfirmed' ? 'ok-audio-unconfirmed' : 'ok-without-system-audio';
    },

    stopScreen: stopScreenTracks,

    async disconnect() {
      await room.disconnect();
      sounds.remove();
      worker.terminate();
    },

    subscribe(listener) {
      notify = listener;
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
      room.on(RoomEvent.EncryptionError, (error, who) => {
        // Diagnóstico: quem não decifrou, e por quê (chave ausente, inválida ou erro interno).
        console.warn(
          `[e2ee desktop] erro de cifra de ${who?.identity ?? 'ninguém'} (${
            who?.identity === room.localParticipant.identity ? 'eu' : 'outro'
          }): ${error.message} (motivo ${String((error as { reason?: unknown }).reason)})`,
        );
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
        // Só o som: os `<video>` são dos quadros (`bindVideo`) e o React os remove.
        if (track.kind === Track.Kind.Audio) {
          track.detach().forEach((element) => {
            element.remove();
          });
        }
      });
      return () => {
        room.removeAllListeners();
      };
    },

    attachVideo(identity, element, source) {
      const wanted = source === 'screen' ? Track.Source.ScreenShare : Track.Source.Camera;
      return bindVideo(element, {
        find: () => {
          const who =
            identity === room.localParticipant.identity
              ? room.localParticipant
              : room.remoteParticipants.get(identity);
          return who?.getTrackPublication(wanted)?.videoTrack;
        },
        onChange: (listener) => {
          room.on(RoomEvent.TrackSubscribed, listener);
          room.on(RoomEvent.TrackUnsubscribed, listener);
          room.on(RoomEvent.LocalTrackPublished, listener);
          room.on(RoomEvent.LocalTrackUnpublished, listener);
          return () => {
            room.off(RoomEvent.TrackSubscribed, listener);
            room.off(RoomEvent.TrackUnsubscribed, listener);
            room.off(RoomEvent.LocalTrackPublished, listener);
            room.off(RoomEvent.LocalTrackUnpublished, listener);
          };
        },
      });
    },
  };
}
