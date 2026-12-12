// The full-screen video view.
import { View, Modal, Pressable } from "react-native";
import { VideoPlayer, VideoView } from "expo-video";
import { seek } from "../../services/playback";
import { Txt, Row, Button } from "../ui";
import Timeline from "../timeline";
import { type Video } from "../../core/types";
import type { Dispatch, SetStateAction } from "react";

export function FullscreenModal({
  fullscreen,
  setFullscreen,
  player,
  mirror,
  t,
  video,
  time,
  playerReady,
  playing,
  setMirror,
}: {
  fullscreen: boolean;
  setFullscreen: Dispatch<SetStateAction<boolean>>;
  player: VideoPlayer;
  mirror: boolean;
  t:
    | {
        dark: boolean;
        background: string;
        surface: string;
        soft: string;
        ink: string;
        muted: string;
        border: string;
        primary: string;
        onPrimary: string;
        brandBlue: string;
        brandBlack: string;
        onBrand: string;
        accent: string;
        onAccent: string;
        heroStart: string;
        heroMuted: string;
        videoSalsa: string;
        videoBachata: string;
      }
    | {
        dark: boolean;
        background: string;
        surface: string;
        soft: string;
        ink: string;
        muted: string;
        border: string;
        primary: string;
        onPrimary: string;
        brandBlue: string;
        brandBlack: string;
        onBrand: string;
        accent: string;
        onAccent: string;
        heroStart: string;
        heroMuted: string;
        videoSalsa: string;
        videoBachata: string;
      };
  video: Video;
  time: number;
  playerReady: boolean;
  playing: boolean;
  setMirror: Dispatch<SetStateAction<boolean>>;
}) {
  return (
    <Modal
      visible={fullscreen}
      animationType="fade"
      onRequestClose={() => setFullscreen(false)}
    >
      <View
        style={{
          flex: 1,
          backgroundColor: "#080D18",
          justifyContent: "center",
        }}
      >
        {fullscreen ? (
          <VideoView
            player={player}
            surfaceType="textureView"
            style={{
              width: "100%",
              flex: 1,
              transform: [{ scaleX: mirror ? -1 : 1 }],
            }}
            nativeControls={false}
            contentFit="contain"
          />
        ) : null}
        <View style={{ padding: 12, gap: 8, backgroundColor: t.surface }}>
          <Timeline
            duration={video.duration}
            position={time}
            disabled={!playerReady}
            onSeek={(seconds) => seek(player, seconds)}
          />
          <Row style={{ justifyContent: "center" }}>
            <Button
              variant="soft"
              onPress={() => seek(player, Math.max(0, time - 5))}
            >
              −5 sec
            </Button>
            <Button onPress={() => (playing ? player.pause() : player.play())}>
              {playing ? "Pause" : "Play"}
            </Button>
            <Button
              variant="soft"
              onPress={() => seek(player, Math.min(video.duration, time + 5))}
            >
              +5 sec
            </Button>
            <Button variant="soft" onPress={() => setMirror(!mirror)}>
              Mirror {mirror ? "on" : "off"}
            </Button>
          </Row>
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Close full screen"
          onPress={() => setFullscreen(false)}
          style={{
            position: "absolute",
            top: 50,
            right: 20,
            padding: 16,
            backgroundColor: "#080D18",
            borderRadius: 30,
          }}
        >
          <Txt color="#FFFFFF">Close</Txt>
        </Pressable>
      </View>
    </Modal>
  );
}
