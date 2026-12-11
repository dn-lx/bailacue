// Playback error and end-of-queue messages.
import { Card, Txt, Button } from "../../components/ui";
import { type PracticeState } from "./use-practice-session";

export function SessionNotices({ practice }: { practice: PracticeState }) {
  const { exhausted, error, setError, repeat, finish } = practice;
  return (
    <>
      {error ? (
        <Card>
          <Txt accessibilityRole="alert">{error}</Txt>
          <Button variant="ghost" onPress={() => setError("")}>
            Dismiss
          </Button>
        </Card>
      ) : null}
      {exhausted ? (
        <Card>
          <Txt weight="bold">You reached the end of this practice mix</Txt>
          <Txt>
            Repeat eligible videos with a fresh order, or save your session.
          </Txt>
          <Button onPress={repeat}>Repeat eligible videos</Button>
          <Button variant="soft" onPress={finish}>
            Finish & save
          </Button>
        </Card>
      ) : null}
    </>
  );
}
