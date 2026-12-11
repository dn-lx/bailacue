// Countdown of the running session with pause, break and finish buttons.
import { Card, Txt, Button, Row } from "../../components/ui";
import { formatTime } from "../../core/practice";
import { type PracticeState } from "./use-practice-session";

export function SessionTimer({ practice }: { practice: PracticeState }) {
  const { active, setExhausted, live, write, requestPlaying, finish } =
    practice;
  return active ? (
    <Card>
      <Txt size={13} weight="bold">
        {active.stage === "break" ? "BREATHE & RESET" : "TIME TO PRACTISE"}
      </Txt>
      <Txt size={48} weight="display">
        {formatTime(Math.ceil(active.remainingMs / 1000))}
      </Txt>
      <Txt>
        {Math.floor(active.activeMs / 1000)} active seconds · cycle{" "}
        {active.cycle}
      </Txt>
      <Row>
        {active.remainingMs > 0 ? (
          <Button
            onPress={() => {
              const state = live.current;
              if (state) requestPlaying(!state.running);
            }}
          >
            {active.running ? "Pause practice" : "Resume practice"}
          </Button>
        ) : (
          <>
            {active.stage === "focus" && active.preferences.breakMinutes > 0 ? (
              <Button
                variant="soft"
                onPress={() =>
                  write(
                    {
                      ...active,
                      stage: "break",
                      remainingMs: active.preferences.breakMinutes * 60000,
                      running: true,
                    },
                    true,
                  )
                }
              >
                Start break
              </Button>
            ) : null}
            <Button
              onPress={() => {
                setExhausted(false);
                write(
                  {
                    ...active,
                    stage: "focus",
                    remainingMs: active.preferences.minutes * 60000,
                    running: true,
                  },
                  true,
                );
              }}
            >
              Continue focus
            </Button>
          </>
        )}
        <Button variant="soft" onPress={finish}>
          Finish & save
        </Button>
      </Row>
      <Txt size={12}>
        Focus time counts only while your video plays. Pauses, loading, breaks
        and leaving the app do not count. Returning never starts playback
        automatically.
      </Txt>
    </Card>
  ) : null;
}
