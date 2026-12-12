import { describe, expect, it } from "vitest";
import { emptyLibrary } from "../src/core/types";
import { addDanceType, migrateLibrary } from "../src/core/dances";
import { filterVideos, sortVideos } from "../src/core/library";
import { matchesLabels } from "../src/core/labels";
import {
  beginPractice,
  practiceDefaults,
  practiceQueue,
  savePractice,
  tickPractice,
} from "../src/core/practice-queue";
import { choosePicks, ensureDailyPick } from "../src/core/recommendations";
import { video } from "./improvements-helpers";

describe("library upgrades", () => {
  it("migrates bookmarks exactly once and preserves free notes, IDs and times", () => {
    const l = emptyLibrary();
    l.videos = [
      video("v", {
        bookmarks: [{ id: "b", name: "Turn", time: 2 }],
        notes: [{ id: "n", text: "Note", createdAt: "2020-01-01" }],
      }),
    ];
    const m = migrateLibrary(l);
    expect(migrateLibrary(m)).toEqual(m);
    expect(m.videos[0].notes.map((n) => n.id)).toEqual(["n", "bookmark:b"]);
    expect(m.videos[0].notes[1].time).toBe(2);
    expect(l.videos[0].bookmarks).toHaveLength(1);
  });
  it("keeps custom dances stable and deduplicates whitespace/case", () => {
    const added = addDanceType(emptyLibrary(), "  Tango  ");
    const again = addDanceType(added.library, "tango");
    expect(again.dance.id).toBe(added.dance.id);
    expect(again.library.danceTypes).toHaveLength(3);
    expect(() => addDanceType(again.library, "Other")).toThrow();
  });
  it("uses an explicit source dance after a folder rename", () => {
    const l = emptyLibrary();
    l.sources = [
      {
        id: "s",
        connectionId: "c",
        provider: "google-drive",
        folderId: "f",
        name: "Salsa",
        defaultStyle: "Bachata",
        defaultDanceId: "dance:bachata",
        defaultLabels: [],
        writable: true,
      },
    ];
    l.videos = [
      video("v", {
        style: "Bachata",
        remote: {
          connectionId: "c",
          fileId: "f",
          sourceIds: ["s"],
          canDownload: true,
        },
      }),
    ];
    expect(migrateLibrary(l).videos[0].style).toBe("Bachata");
  });
});

describe("filters and sorting", () => {
  const videos = [
    video("one", { importance: 1 }),
    video("three", { importance: 3 }),
    video("unrated", { importance: 5, ratingSet: false }),
    video("five"),
  ];
  it("combines exact ratings separately from Unrated", () => {
    expect(filterVideos(videos, { ratings: [1, 3] }).map((v) => v.id)).toEqual([
      "one",
      "three",
    ]);
    expect(
      filterVideos(videos, { ratings: [1], includeUnrated: true }).map(
        (v) => v.id,
      ),
    ).toEqual(["one", "unrated"]);
    expect(
      filterVideos(videos, { includeUnrated: true }).map((v) => v.id),
    ).toEqual(["unrated"]);
    expect(filterVideos(videos, {})).toHaveLength(4);
  });
  it("matches suggested aliases without rewriting original labels", () => {
    expect(
      matchesLabels(
        ["Footwork", "Daniel & Désirée"],
        ["Footwork / Shines", "daniel & désirée"],
        "all",
      ),
    ).toBe(true);
    expect(matchesLabels(["Sensual"], ["Sensual", "Partnerwork"], "all")).toBe(
      false,
    );
  });
  it("sorts numbers numerically, unnumbered last and ties consistently", () => {
    const items = [
      video("b", { title: "0010" }),
      video("z", { title: "0002" }),
      video("a", { title: "0002" }),
      video("n", { title: "Warmup" }),
    ];
    expect(sortVideos(items, "number-up").map((v) => v.id)).toEqual([
      "a",
      "z",
      "b",
      "n",
    ]);
    expect(sortVideos(items, "number-down").map((v) => v.id)).toEqual([
      "b",
      "a",
      "z",
      "n",
    ]);
    expect(items[0].id).toBe("b");
  });
  it("sorts added time independently of a numeric title", () => {
    expect(
      sortVideos([
        video("old", { title: "9999", createdAt: "2020-01-01" }),
        video("new", { title: "0001" }),
      ]).map((v) => v.id),
    ).toEqual(["new", "old"]);
  });
});

describe("daily mix", () => {
  it("defaults to two dance slots even with multiple folders of one dance", () => {
    const l = emptyLibrary();
    l.videos = [
      video("s1"),
      video("s2"),
      video("b", { style: "Bachata", ratingSet: false }),
    ];
    expect(choosePicks(l)).toEqual(["b", "s1"]);
  });
  it("gates labels only when explicitly enabled and rechecks cached picks", () => {
    let l = emptyLibrary();
    l.videos = [video("s", { labels: ["Sensual"] })];
    l.preferences.labels = ["Partnerwork"];
    l = ensureDailyPick(l);
    expect(l.picks.at(-1)?.videoIds).toEqual(["s"]);
    l.preferences.requirePickLabels = true;
    expect(ensureDailyPick(l).picks.at(-1)?.videoIds).toEqual([]);
  });
  it("includes playable YouTube and excludes non-embeddable entries", () => {
    const l = emptyLibrary();
    l.preferences.includeYouTube = true;
    l.videos = [
      video("yt", {
        source: "youtube",
        uri: "",
        youtube: { id: "Zb2lLo90a14", sourceIds: [], embedAllowed: true },
      }),
    ];
    expect(choosePicks(l)).toEqual(["yt"]);
    l.videos[0].youtube!.embedAllowed = false;
    expect(choosePicks(l)).toEqual([]);
  });
});

describe("continuous practice", () => {
  const l = emptyLibrary();
  l.videos = [
    video("s1"),
    video("s2", { importance: 1 }),
    video("b1", { style: "Bachata" }),
    video("b2", { style: "Bachata", available: false }),
    video("yt", {
      source: "youtube",
      uri: "",
      youtube: {
        id: "Zb2lLo90a14",
        sourceIds: ["playlist"],
        embedAllowed: true,
      },
    }),
  ];
  it("makes a weighted, balanced permutation without repeats", () => {
    const p = { ...practiceDefaults(l), includeYouTube: true };
    const queue = practiceQueue(l, p, () => 0);
    expect(queue).toEqual(["s1", "b1", "s2", "yt"]);
    expect(new Set(queue).size).toBe(queue.length);
  });
  it("uses star weights to alter the draw instead of always choosing highest", () => {
    const p = { ...practiceDefaults(l), includeYouTube: true };
    p.styles = ["Salsa"];
    expect(practiceQueue(l, p, () => 0.99)[0]).toBe("yt");
    expect(practiceQueue(l, p, () => 0)[0]).toBe("s1");
  });
  it("filters offline, source, labels and minimum stars together", () => {
    const p = {
      ...practiceDefaults(l),
      includeYouTube: true,
      offlineOnly: true,
      minRating: 5,
    };
    expect(practiceQueue(l, p, () => 0)).toEqual(["s1", "b1"]);
    expect(
      practiceQueue(
        l,
        { ...p, offlineOnly: false, sourceIds: ["playlist"] },
        () => 0,
      ),
    ).toEqual(["yt"]);
    expect(practiceQueue(l, { ...p, labels: ["missing"] })).toEqual([]);
  });
  it("never starts an empty queue", () =>
    expect(() =>
      beginPractice({ ...l, videos: [] }, practiceDefaults(l)),
    ).toThrow(/No available/));
  it("excludes buffering, pause and break time from active focus time", () => {
    const state = { ...beginPractice(l, practiceDefaults(l)), running: true };
    expect(tickPractice(state, 2000, false)).toBe(state);
    const tick = tickPractice(state, 2000, true);
    expect(tick.activeMs).toBe(2000);
    expect(tickPractice({ ...tick, running: false }, 5000, true).activeMs).toBe(
      2000,
    );
    const rest = tickPractice({ ...tick, stage: "break" }, 1000, false);
    expect(rest.activeMs).toBe(2000);
    expect(rest.remainingMs).toBe(tick.remainingMs - 1000);
  });
  it("caps at focus end and saves idempotently without double counting", () => {
    const state = {
      ...beginPractice(l, practiceDefaults(l)),
      running: true,
      remainingMs: 1000,
      visited: ["s1"],
    };
    const done = tickPractice(state, 5000, true);
    expect(done.running).toBe(false);
    expect(done.activeMs).toBe(1000);
    const saved = savePractice(savePractice(l, done), done);
    expect(saved.sessions).toHaveLength(1);
    expect(saved.sessions[0].seconds).toBe(1);
    expect(saved.sessions[0].videoIds).toEqual(["s1"]);
  });
});
