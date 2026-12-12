// The practice player: video, timeline, section loop, speed, trim and notes.
import { VideoDetails } from "../video-details";
import { useCallback, useEffect, useRef, useState } from "react";
import { useEvent } from "expo";
import { View, AppState, ScrollView, Alert } from "react-native";
import { useFocusEffect, router } from "expo-router";
import { useVideoPlayer, VideoView, type VideoSource } from "expo-video";
import { SafeAreaView } from "react-native-safe-area-context";
import { seek } from "../../services/playback";
import { useLibrary } from "../../services/store";
import { exportClip, deleteMedia } from "../../services/media";
import { Txt, Row, Button, Card, Badge } from "../ui";
import { useTheme } from "../theme";
import Timeline from "../timeline";
import { VideoArea } from "../video-area";
import { SaveDestinationPicker } from "../save-destination-picker";
import { clipDestination, uploadDestination } from "../../core/destination";
import { trimRange } from "../../core/editing";
import { formatTime, parseTime, validateSegment } from "../../core/practice";
import { type Video } from "../../core/types";
import { removeVideo, videoFromExport } from "../../core/library";
import { FullscreenModal } from "./fullscreen-modal";
import { DeleteDialog } from "./delete-dialog";
import { ExtraOptions } from "./extra-options";
import { PracticeControls } from "./practice-controls";
import { SegmentControls } from "./segment-controls";
import { usePlayerEvents } from "./use-player-events";

// The player screen, used once we know where the video file or stream is.
export function Player({ video, uri }: { video: Video; uri: VideoSource }) {
  const { library, update, updateVideo } = useLibrary();
  const t = useTheme();
  const [fullscreen, setFullscreen] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [trimming, setTrimming] = useState(false);
  const [destination, setDestination] = useState(() => clipDestination(video));
  const [error, setError] = useState("");
  const [time, setTime] = useState(video.resume);
  const [playing, setPlaying] = useState(false);
  const [mirror, setMirror] = useState(false);
  const [speed, setSpeed] = useState(1);
  const [start, setStart] = useState("0:00");
  const [end, setEnd] = useState(video.duration.toFixed(2));
  const [loop, setLoop] = useState(false);
  const [segmentName, setSegmentName] = useState("");
  const [busy, setBusy] = useState(false);
  const [exported, setExported] = useState<string>();
  const [exportedId, setExportedId] = useState<string>();
  const [deleteOpen, setDeleteOpen] = useState(false);
  const lastSaved = useRef(0);
  const current = useRef(video.resume);
  const resolved = useRef(
    video.remote ? video.offlineUri : typeof uri === "string" ? uri : video.uri,
  );
  const resumeAtOpen = useRef(video.resume);
  const player = useVideoPlayer(uri, (p) => {
    p.timeUpdateEventInterval = 0.1;
    p.preservesPitch = true;
  });
  useFocusEffect(useCallback(() => () => player.pause(), [player]));
  useEffect(() => {
    const sub = AppState.addEventListener("change", (state) => {
      if (state !== "active") player.pause();
    });
    return () => sub.remove();
  }, [player]);
  const { status: playerStatus } = useEvent(player, "statusChange", {
    status: player.status,
  });
  const playerReady = playerStatus === "readyToPlay";
  useEffect(() => {
    const loaded = player.addListener("sourceLoad", (event) => {
      if (
        Number.isFinite(event.duration) &&
        event.duration > 0 &&
        Math.abs(event.duration - video.duration) > 0.1
      ) {
        updateVideo(video.id, { duration: event.duration });
        setEnd(event.duration.toFixed(2));
      }
      seek(
        player,
        Math.min(resumeAtOpen.current, Math.max(0, video.duration - 0.1)),
      );
    });
    if (player.status === "readyToPlay")
      seek(
        player,
        Math.min(resumeAtOpen.current, Math.max(0, video.duration - 0.1)),
      );
    return () => loaded.remove();
  }, [video.duration, video.id, player, updateVideo]);
  usePlayerEvents({
    player,
    current,
    setTime,
    loop,
    start,
    end,
    lastSaved,
    updateVideo,
    video,
    setError,
    setPlaying,
  });
  function section() {
    const a = parseTime(start),
      b = parseTime(end);
    validateSegment(a, b, video.duration);
    return { start: a, end: b };
  }
  function enableLoop() {
    try {
      const range = section();
      if (!loop) seek(player, range.start);
      setLoop(!loop);
      setError("");
    } catch (e) {
      setError((e as Error).message);
    }
  }
  // Makes a new, shorter video file. The original is never changed.
  async function trim() {
    try {
      const range = section();
      if (destination.mode === "cloud")
        uploadDestination(library, destination.sourceId);
      if (!resolved.current)
        throw new Error(
          "Download this cloud video to your phone before exporting a new clip.",
        );
      player.pause();
      setBusy(true);
      setError("");
      const result = await exportClip(
        resolved.current,
        range.start,
        range.end,
        video.duration,
      );
      const clip = videoFromExport(video, result);
      update((l) => ({ ...l, videos: [clip, ...l.videos] }));
      setExported(result.uri);
      setExportedId(clip.id);
      if (destination.mode === "cloud") {
        setExported(undefined);
        router.push({
          pathname: "/transfer/[id]",
          params: {
            id: clip.id,
            destination: destination.sourceId,
            keepCopy: destination.keepCopy ? "1" : "0",
            autoUpload: "1",
          },
        });
      }
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  async function deleteCopy() {
    try {
      player.pause();
      await player.replaceAsync(null);
      if (video.remote) {
        if (video.offlineUri) await deleteMedia(video.offlineUri);
      } else await deleteMedia(video.uri);
      if (video.thumbnail?.startsWith("file:"))
        await deleteMedia(video.thumbnail);
      update((l) => removeVideo(l, video.id));
      router.replace("/library");
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setDeleteOpen(false);
    }
  }
  const handle = async (action: () => Promise<unknown>, message?: string) => {
    try {
      await action();
      if (message) Alert.alert("BailaCue", message);
    } catch (e) {
      setError((e as Error).message);
    }
  };
  return (
    <SafeAreaView
      edges={["top", "left", "right"]}
      style={{ flex: 1, backgroundColor: t.background }}
    >
      <ScrollView
        scrollEnabled={!dragging}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{
          paddingBottom: 40,
          maxWidth: 850,
          width: "100%",
          alignSelf: "center",
        }}
      >
        <View style={{ paddingHorizontal: 20, paddingVertical: 10 }}>
          <Row style={{ justifyContent: "space-between" }}>
            <Button variant="ghost" icon="back" onPress={() => router.back()}>
              Library
            </Button>
            <Badge tone={video.style === "Bachata" ? "accent" : "primary"}>
              {video.style.toUpperCase()}
            </Badge>
          </Row>
        </View>
        <VideoArea onDragging={setDragging}>
          <View style={{ flex: 1, transform: [{ scaleX: mirror ? -1 : 1 }] }}>
            {!fullscreen ? (
              <VideoView
                player={player}
                surfaceType="textureView"
                style={{ width: "100%", height: "100%" }}
                nativeControls={false}
                contentFit="contain"
                fullscreenOptions={{ enable: true }}
              />
            ) : null}
          </View>
        </VideoArea>
        <View style={{ padding: 20, gap: 22 }}>
          <Row style={{ justifyContent: "space-between" }}>
            <Txt size={13} color={t.muted}>
              {formatTime(time)} / {formatTime(video.duration)}
            </Txt>
            <Txt size={12} color={t.muted}>
              {speed}× · {mirror ? "Mirrored" : "Original view"}
            </Txt>
          </Row>
          <Timeline
            duration={video.duration}
            position={time}
            disabled={!playerReady || busy}
            onDragging={setDragging}
            trim={
              trimming
                ? {
                    ...trimRange(
                      video.duration,
                      parseTime(start),
                      parseTime(end),
                    ),
                    onChange: (range, edge) => {
                      setStart(range.start.toFixed(2));
                      setEnd(range.end.toFixed(2));
                      setLoop(false);
                      player.pause();
                      seek(player, range[edge]);
                    },
                  }
                : undefined
            }
            onSeek={(seconds) => {
              setLoop(false);
              seek(player, seconds);
            }}
          />
          <Row style={{ flexWrap: "wrap", justifyContent: "center" }}>
            <Button
              variant={trimming ? "primary" : "soft"}
              disabled={busy}
              onPress={() => {
                if (!trimming) {
                  const range = trimRange(
                    video.duration,
                    parseTime(start),
                    parseTime(end),
                  );
                  setStart(range.start.toFixed(2));
                  setEnd(range.end.toFixed(2));
                  player.pause();
                }
                setTrimming(!trimming);
              }}
            >
              {trimming ? "Done trimming" : "Trim on timeline"}
            </Button>
          </Row>
          {trimming ? (
            <Card>
              <Txt>
                Drag the two handles on the playback line to choose your clip.
              </Txt>
              <Txt accessibilityLiveRegion="polite">
                Selected: {start}s → {end}s
              </Txt>
              <SaveDestinationPicker
                value={destination}
                onChange={setDestination}
                label="Save trimmed clip to"
              />
              <Button onPress={trim} loading={busy}>
                Save selected clip
              </Button>
            </Card>
          ) : null}
          <SegmentControls
            player={player}
            time={time}
            playing={playing}
            playerReady={playerReady}
            updateVideo={updateVideo}
            video={video}
          />
          <PracticeControls
            speed={speed}
            setSpeed={setSpeed}
            player={player}
            mirror={mirror}
            setMirror={setMirror}
            setFullscreen={setFullscreen}
          />
          <VideoDetails video={video} />
          {error ? (
            <Card>
              <Txt color={t.primary} accessibilityRole="alert">
                {error}
              </Txt>
              <Button variant="ghost" onPress={() => setError("")}>
                Dismiss
              </Button>
            </Card>
          ) : null}
          <ExtraOptions
            player={player}
            video={video}
            t={t}
            start={start}
            setStart={setStart}
            setLoop={setLoop}
            end={end}
            setEnd={setEnd}
            time={time}
            loop={loop}
            enableLoop={enableLoop}
            segmentName={segmentName}
            setSegmentName={setSegmentName}
            section={section}
            updateVideo={updateVideo}
            setError={setError}
            trimming={trimming}
            destination={destination}
            setDestination={setDestination}
            trim={trim}
            busy={busy}
            exported={exported}
            handle={handle}
            exportedId={exportedId}
            setDeleteOpen={setDeleteOpen}
          />
        </View>
      </ScrollView>
      <DeleteDialog
        deleteOpen={deleteOpen}
        setDeleteOpen={setDeleteOpen}
        deleteCopy={deleteCopy}
      />
      <FullscreenModal
        fullscreen={fullscreen}
        setFullscreen={setFullscreen}
        player={player}
        mirror={mirror}
        t={t}
        video={video}
        time={time}
        playerReady={playerReady}
        playing={playing}
        setMirror={setMirror}
      />
    </SafeAreaView>
  );
}
