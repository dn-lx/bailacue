// Mirror, loop and speed buttons.
import { VideoPlayer } from "expo-video";
import { setRate } from "../../services/playback";
import { Row, Chip } from "../ui";
import type { Dispatch, SetStateAction } from "react";

export function PracticeControls({
  speed,
  setSpeed,
  player,
  mirror,
  setMirror,
  setFullscreen,
}: {
  speed: number;
  setSpeed: Dispatch<SetStateAction<number>>;
  player: VideoPlayer;
  mirror: boolean;
  setMirror: Dispatch<SetStateAction<boolean>>;
  setFullscreen: Dispatch<SetStateAction<boolean>>;
}) {
  return (
    <Row style={{ flexWrap: "wrap", justifyContent: "center" }}>
      {[0.5, 0.75, 1, 1.25].map((rate) => (
        <Chip
          key={rate}
          selected={speed === rate}
          onPress={() => {
            setSpeed(rate);
            setRate(player, rate);
          }}
        >
          {rate}×
        </Chip>
      ))}
      <Chip selected={mirror} onPress={() => setMirror(!mirror)}>
        Mirror
      </Chip>
      <Chip onPress={() => setFullscreen(true)}>Full screen</Chip>
    </Row>
  );
}
