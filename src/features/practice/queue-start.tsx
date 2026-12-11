// Preview of the queue and the button that starts or applies it.
import { Txt, Button } from "../../components/ui";
import { type PracticeState } from "./use-practice-session";

export function QueueStart({ practice }: { practice: PracticeState }) {
  const {
    library,
    update,
    preferences,
    active,
    editing,
    setEditing,
    setError,
    preview,
    write,
    startPractice,
  } = practice;
  return (
    <>
      <Txt size={13}>
        Higher ratings appear earlier more often. Unrated counts as 5★. Your
        dances take balanced turns; no video repeats within a queue cycle.
      </Txt>
      <Txt weight="bold">Queue preview · {preview.length} videos</Txt>
      {preview.slice(0, 3).map((id) => (
        <Txt key={id}>{library.videos.find((v) => v.id === id)?.title}</Txt>
      ))}
      {editing && active ? (
        <>
          <Txt>
            Apply only to the remaining queue. The current video and timer are
            kept.
          </Txt>
          <Button
            disabled={!preview.length}
            onPress={() => {
              const history = active.queue.slice(0, active.index + 1);
              write(
                {
                  ...active,
                  preferences,
                  queue: [
                    ...history,
                    ...preview.filter((id) => !history.includes(id)),
                  ],
                  running: false,
                },
                true,
              );
              update((l) => ({ ...l, practicePreferences: preferences }));
              setEditing(false);
              setError("");
            }}
          >
            Apply remaining queue
          </Button>
        </>
      ) : (
        <Button disabled={!preview.length} icon="play" onPress={startPractice}>
          Start practice
        </Button>
      )}
      {!preview.length ? (
        <Txt>
          No available videos match. Adjust the dance, label, source or minimum
          stars.
        </Txt>
      ) : null}
    </>
  );
}
