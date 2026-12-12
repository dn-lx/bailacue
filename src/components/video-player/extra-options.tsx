// The Extra options section: save copy, trim, notes and delete.
import { VideoContext } from "../video-details";
import { NotesMoments } from "../notes-moments";
import { Disclosure } from "../disclosure";
import { View, Platform } from "react-native";
import { router } from "expo-router";
import { VideoPlayer } from "expo-video";
import { seek } from "../../services/playback";
import { saveToPhotos, shareMedia } from "../../services/media";
import { nativeMedia } from "../../../modules/baila-media";
import { Txt, Row, Button, Card, Field, Badge, Icon } from "../ui";
import { CloudVideoControls } from "../cloud-video-controls";
import { SaveDestinationPicker } from "../save-destination-picker";
import { formatTime } from "../../core/practice";
import { uid, type Video } from "../../core/types";
import type { Dispatch, SetStateAction } from "react";
import type { SaveDestination } from "../../core/destination";

export function ExtraOptions({
  player,
  video,
  t,
  start,
  setStart,
  setLoop,
  end,
  setEnd,
  time,
  loop,
  enableLoop,
  segmentName,
  setSegmentName,
  section,
  updateVideo,
  setError,
  trimming,
  destination,
  setDestination,
  trim,
  busy,
  exported,
  handle,
  exportedId,
  setDeleteOpen,
}: {
  player: VideoPlayer;
  video: Video;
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
  start: string;
  setStart: Dispatch<SetStateAction<string>>;
  setLoop: Dispatch<SetStateAction<boolean>>;
  end: string;
  setEnd: Dispatch<SetStateAction<string>>;
  time: number;
  loop: boolean;
  enableLoop: () => void;
  segmentName: string;
  setSegmentName: Dispatch<SetStateAction<string>>;
  section: () => { start: number; end: number };
  updateVideo: (id: string, changes: Partial<Video>) => void;
  setError: Dispatch<SetStateAction<string>>;
  trimming: boolean;
  destination: SaveDestination;
  setDestination: Dispatch<SetStateAction<SaveDestination>>;
  trim: () => Promise<void>;
  busy: boolean;
  exported: string | undefined;
  handle: (
    action: () => Promise<unknown>,
    message?: string | undefined,
  ) => Promise<void>;
  exportedId: string | undefined;
  setDeleteOpen: Dispatch<SetStateAction<boolean>>;
}) {
  return (
    <Disclosure title="Extra options">
      <Button
        variant="soft"
        onPress={() => {
          player.pause();
          router.push({
            pathname: "/compare",
            params: { reference: video.id },
          });
        }}
      >
        Compare with another video
      </Button>
      <CloudVideoControls video={video} />

      <Card>
        <Row style={{ justifyContent: "space-between" }}>
          <Txt size={23} weight="display">
            Keep the good part
          </Txt>
          <Icon name="loop" color={t.primary} />
        </Row>
        <Txt size={13} color={t.muted}>
          Choose your section. Loop it here, or export a separate MP4. The
          original stays intact.
        </Txt>
        <Row style={{ alignItems: "flex-start" }}>
          <Field
            label="Start (m:ss or seconds)"
            value={start}
            onChangeText={(s) => {
              setStart(s);
              setLoop(false);
            }}
            style={{ width: "100%" }}
          />
          <Field
            label="End (m:ss or seconds)"
            value={end}
            onChangeText={(s) => {
              setEnd(s);
              setLoop(false);
            }}
          />
        </Row>
        <Row style={{ flexWrap: "wrap", justifyContent: "center" }}>
          <Button
            variant="soft"
            onPress={() => {
              setStart(time.toFixed(2));
              setLoop(false);
            }}
          >
            Set start here
          </Button>
          <Button
            variant="soft"
            onPress={() => {
              setEnd(time.toFixed(2));
              setLoop(false);
            }}
          >
            Set end here
          </Button>
          <Button
            variant={loop ? "primary" : "soft"}
            icon="loop"
            onPress={enableLoop}
          >
            {loop ? "Loop on" : "Loop section"}
          </Button>
        </Row>
        <Field
          label="Section name"
          placeholder="That turn from class"
          value={segmentName}
          onChangeText={setSegmentName}
        />
        <Button
          variant="soft"
          disabled={!segmentName.trim()}
          onPress={() => {
            try {
              const range = section();
              updateVideo(video.id, {
                segments: [
                  ...video.segments,
                  { id: uid(), name: segmentName.trim(), ...range },
                ],
              });
              setSegmentName("");
              setError("");
            } catch (e) {
              setError((e as Error).message);
            }
          }}
        >
          Save practice section
        </Button>
        {!trimming ? (
          <SaveDestinationPicker
            value={destination}
            onChange={setDestination}
            label="Save trimmed clip to"
          />
        ) : null}
        <Button icon="download" onPress={trim} loading={busy}>
          Export new trimmed video
        </Button>
        {busy ? (
          <>
            <Txt size={12} color={t.muted}>
              Creating a new file on your device. Keep BailaCue open until
              export finishes.
            </Txt>
            {Platform.OS !== "web" ? (
              <Button
                variant="ghost"
                onPress={() => nativeMedia().cancelExport()}
              >
                Cancel export
              </Button>
            ) : null}
          </>
        ) : null}
        {exported ? (
          <View style={{ gap: 12 }}>
            <Badge tone="accent">NEW CLIP READY</Badge>
            <Txt size={13}>
              Your new MP4 is saved in your library. You can also save a copy to
              Photos or Files.
            </Txt>
            <Button
              icon="download"
              onPress={() =>
                handle(
                  () => saveToPhotos(exported),
                  "Your new clip was saved to Photos.",
                )
              }
            >
              Save new clip to Photos
            </Button>
            <Button
              variant="soft"
              onPress={() => handle(() => shareMedia(exported))}
            >
              Share / Save file
            </Button>
            <Button
              variant="soft"
              onPress={() => {
                if (exportedId)
                  router.push({
                    pathname: "/video/[id]",
                    params: { id: exportedId },
                  });
              }}
            >
              Open new clip in library
            </Button>
          </View>
        ) : null}
      </Card>
      {video.segments.length ? (
        <View style={{ gap: 10 }}>
          <Txt size={22} weight="display">
            Saved sections
          </Txt>
          {video.segments.map((s) => (
            <Card key={s.id}>
              <Row style={{ justifyContent: "space-between" }}>
                <View style={{ flex: 1 }}>
                  <Txt weight="bold">{s.name}</Txt>
                  <Txt size={12} color={t.muted}>
                    {formatTime(s.start)} → {formatTime(s.end)}
                  </Txt>
                </View>
                <Button
                  variant="soft"
                  onPress={() => {
                    setStart(String(s.start));
                    setEnd(String(s.end));
                    setLoop(true);
                    seek(player, s.start);
                    player.play();
                  }}
                >
                  Loop
                </Button>
                <Button
                  variant="ghost"
                  onPress={() =>
                    updateVideo(video.id, {
                      segments: video.segments.filter((x) => x.id !== s.id),
                    })
                  }
                >
                  ×
                </Button>
              </Row>
            </Card>
          ))}
        </View>
      ) : null}
      <VideoContext video={video} />
      <NotesMoments
        video={video}
        time={time}
        onSeek={(seconds) => {
          setLoop(false);
          seek(player, seconds);
        }}
      />
      <Button variant="ghost" onPress={() => setDeleteOpen(true)}>
        Remove this local video
      </Button>
      <Txt size={12} color={t.muted}>
        Only BailaCue’s copy and metadata are removed. Files in your gallery or
        other storage are preserved.
      </Txt>
    </Disclosure>
  );
}
