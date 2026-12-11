// The current video of the queue, with previous and next buttons.
import { View } from "react-native";
import { router } from "expo-router";
import { Card, Txt, Button, Row } from "../../components/ui";
import { PracticeVideo } from "../../components/practice-video";
import { matchesPlayback } from "../../core/practice-queue";
import { type PracticeState } from "./use-practice-session";

export function SessionVideo({ practice }: { practice: PracticeState }) {
  const {
    active,
    phase,
    rate,
    setRateState,
    mirror,
    setMirror,
    dragging,
    setDragging,
    live,
    pause,
    requestPlaying,
    observation,
    advance,
    finish,
    source,
    current,
  } = practice;
  return active && current ? (
    <View style={{ gap: 16 }}>
      <Txt size={23} weight="display">
        {current.title}
      </Txt>
      <Txt>
        {current.style} · video {active.index + 1} of {active.queue.length}
      </Txt>
      <PracticeVideo
        key={`${active.id}:${active.playbackEpoch ?? 0}:${active.index}:${current.id}`}
        video={current}
        playing={
          active.running && active.stage === "focus" && active.remainingMs > 0
        }
        canResume={active.stage === "focus" && active.remainingMs > 0}
        initialPosition={active.position}
        rate={rate}
        mirror={mirror}
        onRate={setRateState}
        onMirror={() => setMirror((x) => !x)}
        onPlayingRequest={(run) => requestPlaying(run, source!)}
        onState={(state) => observation(source!, state)}
        onEnd={() => {
          if (matchesPlayback(live.current, source!) && live.current.running)
            advance(1, source!);
        }}
        onDragging={setDragging}
      />
      <Row>
        <Button
          variant="soft"
          disabled={active.index === 0}
          onPress={() => advance(-1, source!)}
        >
          Previous video
        </Button>
        <Button onPress={() => advance(1, source!)}>Next video</Button>
        <Button
          variant="ghost"
          onPress={() => {
            pause();
            router.push({
              pathname: "/video/[id]",
              params: { id: current.id },
            });
          }}
        >
          Open video details
        </Button>
      </Row>
      {active.running && active.stage === "focus" && phase !== "playing" ? (
        <Txt accessibilityLiveRegion="polite">
          Waiting for playback · timer paused
        </Txt>
      ) : null}
      {dragging ? <Txt size={12}>Resizing video</Txt> : null}
    </View>
  ) : active ? (
    <Card>
      <Txt>
        This queued video is no longer available. Your practice time is kept.
      </Txt>
      <Button onPress={() => advance(1, source!)}>Skip missing video</Button>
      <Button variant="soft" onPress={finish}>
        Finish & save
      </Button>
    </Card>
  ) : null;
}
