// The screen for one video: play, speed, mirror, loop a section, trim a new clip, notes and delete.
// YouTube videos are shown by components/youtube-detail.tsx instead.
import { YouTubeDetail } from "../../components/youtube-detail";
import { useEffect, useState } from "react";
import { useLocalSearchParams, router } from "expo-router";
import { type VideoSource } from "expo-video";
import { SafeAreaView } from "react-native-safe-area-context";
import { useLibrary } from "../../services/store";
import { Txt, Button } from "../../components/ui";
import { CloudVideoControls } from "../../components/cloud-video-controls";
import { resolveVideo, RevokedAccess } from "../../services/cloud/playback";
import { Player } from "../../components/video-player/player";
// First finds where to play the video from (phone or cloud), then shows the player.
export default function VideoDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { library, updateVideo } = useLibrary();
  const video = library.videos.find((v) => v.id === id);
  const [source, setSource] = useState<{ key: string; uri: VideoSource }>();
  const [failure, setFailure] = useState<{ key: string; message: string }>();
  const videoId = video?.id;
  const videoUri = video?.uri;
  const offlineUri = video?.offlineUri;
  const preference = video?.storagePreference;
  const connections = library.connections;
  const playbackKey = JSON.stringify([
    videoId,
    videoUri,
    offlineUri,
    preference,
    connections.map((c) => [c.id, c.connected]),
  ]);
  const error = failure?.key === playbackKey ? failure.message : "";
  useEffect(() => {
    let alive = true;
    if (video && videoId && !video.youtube)
      resolveVideo(video, library)
        .then((uri) => {
          if (alive) {
            setSource({ key: playbackKey, uri });
            setFailure(undefined);
          }
        })
        .catch((e) => {
          if (alive) {
            if (e instanceof RevokedAccess)
              updateVideo(videoId, {
                offlineUri: undefined,
                thumbnail: undefined,
                storagePreference: "online",
                available: false,
              });
            setFailure({ key: playbackKey, message: e.message });
          }
        });
    return () => {
      alive = false;
    };
    // Metadata edits do not reopen a playing video.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [playbackKey]);
  if (video?.youtube) return <YouTubeDetail key={video.id} video={video} />;
  if (!video || error)
    return (
      <SafeAreaView style={{ flex: 1, padding: 24, gap: 18 }}>
        <Txt size={24} weight="display">
          {error || "This video is unavailable"}
        </Txt>
        <Button onPress={() => router.replace("/library")}>
          Back to library
        </Button>
        {video ? <CloudVideoControls video={video} /> : null}
        <Button variant="soft" onPress={() => router.push("/storage")}>
          Manage storage
        </Button>
      </SafeAreaView>
    );
  if (!source || source.key !== playbackKey)
    return (
      <SafeAreaView style={{ flex: 1, padding: 24 }}>
        <Txt>Opening your video…</Txt>
      </SafeAreaView>
    );
  return <Player key={playbackKey} video={video} uri={source.uri} />;
}
