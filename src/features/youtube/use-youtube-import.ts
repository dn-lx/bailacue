// State and actions of the YouTube screen: read a video or playlist link,
// pick videos and save them to the library.
import { useCallback, useEffect, useRef, useState } from "react";
import { AppState } from "react-native";
import { useFocusEffect } from "expo-router";
import { useLibrary } from "../../services/store";
import {
  beginnerYouTube,
  importYouTube,
  parseYouTubeLink,
  type YouTubeLink,
  type YouTubeMetadata,
} from "../../core/youtube";
import { uid } from "../../core/types";
import {
  embeddedPlaylistMetadata,
  readPlaylist,
  videoMetadata,
} from "../../services/youtube";

export function useYouTubeImport() {
  const { library, update, commit } = useLibrary();
  const [previewPlaying, setPreviewPlaying] = useState(false);
  const [url, setUrl] = useState(""),
    [choiceUrl, setChoiceUrl] = useState(""),
    [link, setLink] = useState<YouTubeLink>(),
    [items, setItems] = useState<YouTubeMetadata[]>([]),
    [selected, setSelected] = useState<string[]>([]);
  const [previewLimit, setPreviewLimit] = useState(50);
  const [attempt, setAttempt] = useState(0);
  const [complete, setComplete] = useState(false);
  const [saving, setSaving] = useState(false);
  const [playbackError, setPlaybackError] = useState("");
  const [saved, setSaved] = useState<{ count: number; sourceId?: string }>();
  const [title, setTitle] = useState(""),
    [style, setStyle] = useState("Bachata"),
    [labels, setLabels] = useState<string[]>([]);
  const [busy, setBusy] = useState(false),
    [message, setMessage] = useState(""),
    [error, setError] = useState(""),
    [waiting, setWaiting] = useState(false),
    [showSuggestions, setShowSuggestions] = useState(true);
  const [key, setKey] = useState(
    library.youtubeSettings?.apiKey ??
      process.env.EXPO_PUBLIC_YOUTUBE_API_KEY ??
      "",
  );
  const request = useRef<AbortController | undefined>(undefined),
    loadedPlaylist = useRef(""),
    discoveryVersion = useRef(0),
    discoveredRows = useRef<YouTubeMetadata[]>([]),
    discoveryMode = useRef<"none" | "api" | "player">("none");
  useEffect(() => {
    if (!waiting) return;
    const timeout = setTimeout(() => {
      setWaiting(false);
      setError(
        "The player did not return playlist contents. Retry discovery or use a YouTube Data API v3 key for a complete import. Playing the preview is not required.",
      );
    }, 25000);
    return () => clearTimeout(timeout);
  }, [waiting]);
  useEffect(() => () => request.current?.abort(), []);
  useFocusEffect(
    useCallback(
      () => () => {
        setPreviewPlaying(false);
        request.current?.abort();
        setBusy(false);
      },
      [],
    ),
  );
  useEffect(() => {
    const sub = AppState.addEventListener("change", (state) => {
      if (state !== "active") setPreviewPlaying(false);
    });
    return () => sub.remove();
  }, []);
  async function preview(input = url, choice?: "video" | "playlist") {
    request.current?.abort();
    const controller = new AbortController();
    request.current = controller;
    setError("");
    setPlaybackError("");
    setSaved(undefined);
    setComplete(false);
    discoveryVersion.current++;
    discoveryMode.current = "none";
    setAttempt((n) => n + 1);
    setLink(undefined);
    setPreviewPlaying(false);
    setChoiceUrl("");
    setMessage("");
    setItems([]);
    setPreviewLimit(50);
    setSelected([]);
    setWaiting(false);
    loadedPlaylist.current = "";
    discoveredRows.current = [];
    try {
      const parsed = parseYouTubeLink(input, choice);
      setUrl(input);
      discoveryMode.current =
        parsed.kind === "playlist" ? (key.trim() ? "api" : "player") : "none";
      setLink(parsed);
      setBusy(true);
      const existing =
        parsed.kind === "playlist"
          ? library.youtubeSources?.find((s) => s.playlistId === parsed.id)
          : undefined;
      if (existing) {
        setStyle(existing.defaultStyle);
        setLabels(existing.defaultLabels);
      }
      if (parsed.kind === "video") {
        const item = await videoMetadata(parsed.id, controller.signal);
        if (controller.signal.aborted) return;
        setItems([item]);
        setSelected([item.id]);
        setTitle(item.title);
      } else if (key.trim()) {
        try {
          const result = await readPlaylist(
            parsed.id,
            key.trim(),
            controller.signal,
            (n) => {
              if (!controller.signal.aborted)
                setMessage(`Reading playlist · ${n} videos`);
            },
          );
          if (controller.signal.aborted) return;
          setTitle(
            result.title ??
              existing?.name ??
              beginnerYouTube.find((s) => s.playlistId === parsed.id)?.title ??
              "YouTube playlist",
          );
          setItems(result.items);
          setSelected(result.items.filter((x) => x.available).map((x) => x.id));
          setComplete(true);
          setMessage(`${result.items.length} videos read in playlist order.`);
        } catch (e) {
          if (controller.signal.aborted) return;
          setTitle(
            existing?.name ??
              beginnerYouTube.find((s) => s.playlistId === parsed.id)?.title ??
              "YouTube playlist",
          );
          discoveryMode.current = "player";
          setAttempt((n) => n + 1);
          setWaiting(true);
          setError(
            `${(e as Error).message.replaceAll(key.trim(), "[API key]")} Check that the key allows YouTube Data API v3. We will also try the player's visible list below.`,
          );
        }
      } else {
        setTitle(
          existing?.name ??
            beginnerYouTube.find((s) => s.playlistId === parsed.id)?.title ??
            "YouTube playlist",
        );
        setWaiting(true);
        setMessage(
          "Reading the playlist from the official player without starting playback. Its visible list may be limited. A YouTube Data API v3 key enables complete paginated imports.",
        );
      }
    } catch (e) {
      if (!controller.signal.aborted) {
        setError((e as Error).message);
        if ((e as Error).message.includes("contains a video and a playlist"))
          setChoiceUrl(input);
      }
    } finally {
      if (!controller.signal.aborted) setBusy(false);
    }
  }
  async function fromPlayer(ids: string[]) {
    if (
      discoveryMode.current !== "player" ||
      complete ||
      !link ||
      link.kind !== "playlist" ||
      loadedPlaylist.current === `${link.id}:${ids.join(",")}` ||
      !ids.length
    )
      return;
    loadedPlaylist.current = `${link.id}:${ids.join(",")}`;
    const version = ++discoveryVersion.current;
    const controller = request.current;
    if (!controller || controller.signal.aborted) return;
    setBusy(true);
    setWaiting(false);
    try {
      const rows = await embeddedPlaylistMetadata(
        ids,
        controller.signal,
        (done, total) => {
          if (
            !controller.signal.aborted &&
            version === discoveryVersion.current
          )
            setMessage(`Reading video details · ${done} / ${total}`);
        },
      );
      if (controller.signal.aborted || version !== discoveryVersion.current)
        return;
      const previous = discoveredRows.current;
      const previousIds = new Set(previous.map((x) => x.id));
      const merged = [
        ...rows,
        ...previous.filter((old) => !rows.some((x) => x.id === old.id)),
      ];
      discoveredRows.current = merged;
      setItems(merged);
      setSelected((old) => [
        ...new Set([
          ...old,
          ...rows
            .filter((x) => x.available && !previousIds.has(x.id))
            .map((x) => x.id),
        ]),
      ]);
      setError("");
      setMessage(
        `The embedded player returned ${merged.length} videos. YouTube may limit this list; an API-key refresh reads all pages.`,
      );
    } catch (e) {
      if (!controller.signal.aborted && version === discoveryVersion.current)
        setError((e as Error).message);
    } finally {
      if (!controller.signal.aborted && version === discoveryVersion.current)
        setBusy(false);
    }
  }
  async function save() {
    if (!link || !selected.length || busy) return;
    setSaving(true);
    discoveryMode.current = "none";
    discoveryVersion.current++;
    request.current?.abort();
    const rows = items.filter(
      (item) => item.available && selected.includes(item.id),
    );
    const unavailable = items.filter((item) => !item.available);
    setBusy(true);
    setError("");
    let savedSourceId: string | undefined;
    try {
      await commit((l) => {
        const previous =
          link.kind === "playlist"
            ? l.youtubeSources?.find((s) => s.playlistId === link.id)
            : undefined;
        const source =
          link.kind === "playlist"
            ? {
                id: previous?.id ?? uid(),
                playlistId: link.id,
                name: title.trim() || "YouTube playlist",
                defaultStyle: style,
                defaultDanceId: l.danceTypes?.find((d) => d.name === style)?.id,
                defaultLabels: labels,
                videoIds: [
                  ...new Set([
                    ...rows.map((x) => x.id),
                    ...(!complete ? (previous?.videoIds ?? []) : []),
                  ]),
                ],
                limited: !complete,
                lastSyncedAt: new Date().toISOString(),
              }
            : undefined;
        savedSourceId = source?.id;
        return importYouTube(
          l,
          [
            ...rows,
            ...unavailable.filter((item) =>
              l.videos.some((v) => v.youtube?.id === item.id),
            ),
          ],
          style,
          labels,
          source,
          complete,
        );
      });
      request.current?.abort();
      discoveryMode.current = "none";
      discoveryVersion.current++;
      setItems([]);
      setLink(undefined);
      setWaiting(false);
      setSaved({ count: rows.length, sourceId: savedSourceId });
      setMessage("Existing ratings, notes and labels were kept.");
    } catch {
      setError(
        "The videos could not be saved on this phone. Free some storage and try Add again. Your selection is kept.",
      );
    } finally {
      setBusy(false);
      setSaving(false);
    }
  }
  function cancelImport() {
    request.current?.abort();
    setBusy(false);
    setWaiting(false);
    discoveryVersion.current++;
    setMessage("Cancelled. Your library has not changed.");
  }
  return {
    library,
    update,
    previewPlaying,
    setPreviewPlaying,
    url,
    setUrl,
    choiceUrl,
    link,
    items,
    selected,
    setSelected,
    previewLimit,
    setPreviewLimit,
    attempt,
    complete,
    saving,
    playbackError,
    setPlaybackError,
    saved,
    title,
    setTitle,
    style,
    setStyle,
    labels,
    setLabels,
    busy,
    setBusy,
    message,
    setMessage,
    error,
    waiting,
    setWaiting,
    showSuggestions,
    setShowSuggestions,
    key,
    setKey,
    request,
    discoveryVersion,
    preview,
    fromPlayer,
    save,
    cancelImport,
  };
}

export type YouTubeState = ReturnType<typeof useYouTubeImport>;
