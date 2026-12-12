// Follows the player: saves the place, loops a section and restores the resume point.
import { useEffect } from "react";
import { VideoPlayer } from "expo-video";
import { seek } from "../../services/playback";
import { parseTime } from "../../core/practice";
import { type Video } from "../../core/types";
import type { RefObject, Dispatch, SetStateAction } from "react";

export function usePlayerEvents({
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
}: {
  player: VideoPlayer;
  current: RefObject<number>;
  setTime: Dispatch<SetStateAction<number>>;
  loop: boolean;
  start: string;
  end: string;
  lastSaved: RefObject<number>;
  updateVideo: (id: string, changes: Partial<Video>) => void;
  video: Video;
  setError: Dispatch<SetStateAction<string>>;
  setPlaying: Dispatch<SetStateAction<boolean>>;
}) {
  useEffect(() => {
    const timer = player.addListener("timeUpdate", (event) => {
      current.current = event.currentTime;
      setTime(event.currentTime);
      if (loop) {
        const a = parseTime(start),
          b = parseTime(end);
        if (event.currentTime >= b || event.currentTime < a) seek(player, a);
      }
      if (Date.now() - lastSaved.current > 5000) {
        lastSaved.current = Date.now();
        updateVideo(video.id, { resume: event.currentTime });
      }
    });
    const status = player.addListener("statusChange", (event) => {
      if (event.status === "error")
        setError(
          event.error?.message ??
            "The video cannot be played. Try an H.264 MP4.",
        );
    });
    const play = player.addListener("playingChange", (event) =>
      setPlaying(event.isPlaying),
    );
    return () => {
      timer.remove();
      status.remove();
      play.remove();
    };
  }, [
    player,
    loop,
    start,
    end,
    video.id,
    updateVideo,
    current,
    lastSaved,
    setTime,
    setError,
    setPlaying,
  ]);
  useEffect(
    () => () => {
      updateVideo(video.id, { resume: current.current });
    },
    [video.id, updateVideo, current],
  );
}
