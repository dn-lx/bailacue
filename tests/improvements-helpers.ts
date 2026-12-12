// Shared setup for these tests.
import { type Video } from "../src/core/types";

export const video = (id: string, changes: Partial<Video> = {}): Video => ({
  id,
  title: id,
  uri: `file:///${id}.mp4`,
  duration: 10,
  size: 100,
  style: "Salsa",
  labels: [],
  importance: 5,
  ratingSet: true,
  status: "To learn",
  teacher: "",
  className: "",
  location: "",
  lessonDate: "",
  createdAt: "2026-10-20T10:00:00Z",
  resume: 0,
  segments: [],
  bookmarks: [],
  notes: [],
  available: true,
  source: "device",
  ...changes,
});
