// "Practice" tab: builds a queue of videos and runs a timed session with breaks.
import { Screen, Button } from "../../components/ui";
import { SessionTimer } from "./session-timer";
import { SessionVideo } from "./session-video";
import { SessionNotices } from "./session-notices";
import { QueueBuilder } from "./queue-builder";
import { PracticeJournal } from "./practice-journal";
import { usePracticeSession } from "./use-practice-session";

export default function Practice() {
  const practice = usePracticeSession();
  const { active, editing, setEditing, dragging, pause } = practice;
  return (
    <Screen
      scrollEnabled={!dragging}
      title="Your practice flow"
      subtitle="Choose your focus. Keep moving at your own pace."
    >
      <SessionTimer practice={practice} />
      <SessionVideo practice={practice} />
      <SessionNotices practice={practice} />
      {active ? (
        <Button
          variant="soft"
          onPress={() => {
            pause();
            setEditing(!editing);
          }}
        >
          {editing ? "Cancel queue changes" : "Edit remaining queue"}
        </Button>
      ) : null}
      <QueueBuilder practice={practice} />
      <PracticeJournal practice={practice} />
    </Screen>
  );
}
