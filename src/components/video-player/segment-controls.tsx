// Set, save and loop a practice section.
import { VideoPlayer } from "expo-video";
import { seek } from "../../services/playback";
import { Row, Button } from "../ui";
import { type Video } from "../../core/types";

export function SegmentControls({
  player,
  time,
  playing,
  playerReady,
  updateVideo,
  video,
}: {
  player: VideoPlayer;
  time: number;
  playing: boolean;
  playerReady: boolean;
  updateVideo: (id: string, changes: Partial<Video>) => void;
  video: Video;
}) {
  return (
    <Row style={{ justifyContent: "center", flexWrap: "wrap" }}>
      <Button
        variant="soft"
        onPress={() => {
          seek(player, Math.max(0, time - 5));
        }}
      >
        −5 sec
      </Button>
      <Button
        icon={playing ? "clock" : "play"}
        disabled={!playerReady}
        onPress={() => {
          if (playing) player.pause();
          else {
            player.play();
            updateVideo(video.id, {
              lastPractisedAt: new Date().toISOString(),
            });
          }
        }}
      >
        {playing ? "Pause" : "Play"}
      </Button>
      <Button
        variant="soft"
        onPress={() => {
          seek(player, Math.min(video.duration, time + 5));
        }}
      >
        +5 sec
      </Button>
    </Row>
  );
}
