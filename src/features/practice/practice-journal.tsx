// The last saved practice sessions.
import { Card, Txt } from "../../components/ui";
import { formatTime } from "../../core/practice";
import { type PracticeState } from "./use-practice-session";

export function PracticeJournal({ practice }: { practice: PracticeState }) {
  const { library } = practice;
  return (
    <>
      <Txt size={23} weight="display">
        Your practice journal
      </Txt>
      {library.sessions.length ? (
        library.sessions.slice(0, 10).map((s) => (
          <Card key={s.id}>
            <Txt weight="bold">{formatTime(s.seconds)} practised</Txt>
            <Txt>
              {new Date(s.startedAt).toLocaleDateString(undefined, {
                month: "short",
                day: "numeric",
              })}{" "}
              · {s.videoIds?.length ?? (s.videoId ? 1 : 0)} videos
            </Txt>
          </Card>
        ))
      ) : (
        <Txt>Your first saved session will appear here.</Txt>
      )}
    </>
  );
}
