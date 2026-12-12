import { describe, expect, it } from "vitest";
import { emptyLibrary } from "../src/core/types";
import { migrateLibrary } from "../src/core/dances";
import { practiceDefaults, practiceQueue } from "../src/core/practice-queue";
import { choosePicks } from "../src/core/recommendations";
import {
  importYouTube,
  parseYouTubeLink,
  beginnerYouTube,
} from "../src/core/youtube";
import { metadataSnapshot, restoreSnapshot } from "../src/core/sync";
import {
  handleYouTubeMessage,
  youtubeHtml,
} from "../src/components/youtube-bridge";

describe("YouTube", () => {
  it("parses single videos, shorts and playlist URLs without importing tracking parameters", () => {
    expect(parseYouTubeLink("https://youtu.be/Zb2lLo90a14?si=abc")).toEqual({
      kind: "video",
      id: "Zb2lLo90a14",
    });
    expect(parseYouTubeLink(beginnerYouTube[0].url)).toEqual({
      kind: "playlist",
      id: beginnerYouTube[0].playlistId,
    });
    expect(
      parseYouTubeLink("https://www.youtube.com/shorts/Zb2lLo90a14").kind,
    ).toBe("video");
  });
  it("requires a deliberate choice for combined video/playlist links", () => {
    const url =
      "https://www.youtube.com/watch?v=Zb2lLo90a14&list=" +
      beginnerYouTube[0].playlistId;
    expect(() => parseYouTubeLink(url)).toThrow(/Choose/);
    expect(parseYouTubeLink(url, "video").id).toBe("Zb2lLo90a14");
    expect(parseYouTubeLink(url, "playlist").id).toBe(
      beginnerYouTube[0].playlistId,
    );
  });
  it("does not add YouTube to Daily Picks or Practice until explicitly included", () => {
    const l = importYouTube(
      emptyLibrary(),
      [
        {
          id: "Zb2lLo90a14",
          title: "Lesson",
          available: true,
          embedAllowed: true,
        },
      ],
      "Bachata",
      [],
    );
    expect(choosePicks(l)).toEqual([]);
    expect(practiceQueue(l, practiceDefaults(l))).toEqual([]);
  });
  it("preserves edits when a refreshed YouTube item becomes private", () => {
    let l = importYouTube(
      emptyLibrary(),
      [
        {
          id: "Zb2lLo90a14",
          title: "Lesson",
          available: true,
          embedAllowed: true,
        },
      ],
      "Bachata",
      ["My label"],
    );
    const id = l.videos[0].id;
    l = importYouTube(
      l,
      [
        {
          id: "Zb2lLo90a14",
          title: "Private video",
          available: false,
          embedAllowed: false,
          error: "Private video",
        },
      ],
      "Bachata",
      [],
    );
    expect(l.videos[0].id).toBe(id);
    expect(l.videos[0].available).toBe(false);
    expect(l.videos[0].title).toBe("Lesson");
    expect(l.videos[0].labels).toEqual(["My label"]);
  });
  it("rejects non-YouTube, scripts and unsupported channel URLs", () => {
    for (const url of [
      "javascript:alert(1)",
      "https://youtube.com.evil.com/watch?v=Zb2lLo90a14",
      "https://www.youtube.com/@artist",
    ])
      expect(() => parseYouTubeLink(url)).toThrow();
  });
  it("deduplicates videos across sources while preserving personal edits and source order", () => {
    const source = {
      id: "p1",
      name: "Playlist",
      playlistId: beginnerYouTube[0].playlistId,
      defaultStyle: "Bachata",
      defaultLabels: [],
      videoIds: ["Zb2lLo90a14"],
    };
    const item = {
      id: "Zb2lLo90a14",
      title: "Original",
      available: true,
      embedAllowed: true,
    };
    let l = importYouTube(emptyLibrary(), [item], "Bachata", [], source);
    l.videos[0] = {
      ...l.videos[0],
      importance: 2,
      ratingSet: true,
      labels: ["My label"],
      notes: [{ id: "n", text: "Remember", createdAt: "2020" }],
    };
    l = importYouTube(l, [{ ...item, title: "Updated" }], "Salsa", [], {
      ...source,
      id: "p2",
    });
    expect(l.videos).toHaveLength(1);
    expect(l.videos[0].youtube?.sourceIds).toEqual(["p1", "p2"]);
    expect(l.videos[0].importance).toBe(2);
    expect(l.videos[0].style).toBe("Bachata");
    expect(l.videos[0].notes).toHaveLength(1);
    expect(l.videos[0].labels).toEqual(["My label"]);
    const refreshed = importYouTube(l, [], "Bachata", [], {
      ...source,
      videoIds: [],
    });
    expect(refreshed.videos[0].youtube?.sourceIds).toEqual(["p2"]);
  });
  it("syncs memberships and dance catalog without API keys, local paths or active-session state", () => {
    let l = importYouTube(
      migrateLibrary(emptyLibrary()),
      [
        {
          id: "Zb2lLo90a14",
          title: "Test",
          available: true,
          embedAllowed: true,
        },
      ],
      "Bachata",
      [],
    );
    l.youtubeSettings = { apiKey: "PRIVATE_DEVICE_KEY" };
    const snapshot = metadataSnapshot(l);
    expect(JSON.stringify(snapshot)).not.toContain("PRIVATE_DEVICE_KEY");
    const restored = restoreSnapshot(snapshot, emptyLibrary());
    expect(restored.videos[0].available).toBe(true);
    expect(restored.videos[0].youtube?.id).toBe("Zb2lLo90a14");
    expect(restored.youtubeSettings).toBeUndefined();
  });
  it("validates bridge identity and playlist IDs, and never embeds a supplied URL", () => {
    let ids: string[] = [];
    handleYouTubeMessage(
      { token: "wrong", kind: "playlist", ids: ["Zb2lLo90a14"] },
      "right",
      { onPlaylist: (x) => (ids = x) },
    );
    expect(ids).toEqual([]);
    handleYouTubeMessage(
      {
        token: "right",
        kind: "playlist",
        ids: ["Zb2lLo90a14", "bad", "Zb2lLo90a14"],
      },
      "right",
      { onPlaylist: (x) => (ids = x) },
    );
    expect(ids).toEqual(["Zb2lLo90a14"]);
    expect(() => youtubeHtml("token", "<script>bad</script>")).toThrow();
    expect(youtubeHtml("token", "Zb2lLo90a14")).toContain(
      "https://www.youtube.com/iframe_api",
    );
  });
});
