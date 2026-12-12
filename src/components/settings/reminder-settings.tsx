// Practice reminder times and quiet hours.
import { Button, Card, Txt, Row, Chip, Field } from "../ui";
import {
  requestReminderPermission,
  syncReminders,
} from "../../services/reminders";
import { reminderSchedule } from "../../core/reminders";
import type { Library } from "../../core/types";
import type { Dispatch, SetStateAction } from "react";

export function ReminderSettings({
  library,
  update,
  reminderTime,
  setReminderTime,
  quietStart,
  setQuietStart,
  quietEnd,
  setQuietEnd,
  setNotice,
  t,
}: {
  library: Library;
  update: (action: (l: Library) => Library) => void;
  reminderTime: string;
  setReminderTime: Dispatch<SetStateAction<string>>;
  quietStart: string;
  setQuietStart: Dispatch<SetStateAction<string>>;
  quietEnd: string;
  setQuietEnd: Dispatch<SetStateAction<string>>;
  setNotice: Dispatch<SetStateAction<string>>;
  t:
    | {
        dark: boolean;
        background: string;
        surface: string;
        soft: string;
        ink: string;
        muted: string;
        border: string;
        primary: string;
        onPrimary: string;
        brandBlue: string;
        brandBlack: string;
        onBrand: string;
        accent: string;
        onAccent: string;
        heroStart: string;
        heroMuted: string;
        videoSalsa: string;
        videoBachata: string;
      }
    | {
        dark: boolean;
        background: string;
        surface: string;
        soft: string;
        ink: string;
        muted: string;
        border: string;
        primary: string;
        onPrimary: string;
        brandBlue: string;
        brandBlack: string;
        onBrand: string;
        accent: string;
        onAccent: string;
        heroStart: string;
        heroMuted: string;
        videoSalsa: string;
        videoBachata: string;
      };
}) {
  return (
    <Card>
      <Txt size={21} weight="display">
        A gentle nudge to practise
      </Txt>
      <Txt>
        Choose local reminders. Quiet hours move reminders to the next allowed
        time.
      </Txt>
      <Row style={{ flexWrap: "wrap", justifyContent: "center" }}>
        {["S", "M", "T", "W", "T", "F", "S"].map((day, index) => (
          <Chip
            key={index}
            selected={library.reminders.weekdays.includes(index + 1)}
            onPress={() =>
              update((l) => ({
                ...l,
                reminders: {
                  ...l.reminders,
                  weekdays: l.reminders.weekdays.includes(index + 1)
                    ? l.reminders.weekdays.filter((d) => d !== index + 1)
                    : [...l.reminders.weekdays, index + 1],
                },
              }))
            }
          >
            {day}
          </Chip>
        ))}
      </Row>
      <Field
        label="Reminder time (HH:MM)"
        value={reminderTime}
        onChangeText={setReminderTime}
      />
      <Row>
        <Field
          label="Quiet hours start"
          value={quietStart}
          onChangeText={setQuietStart}
        />
        <Field
          label="Quiet hours end"
          value={quietEnd}
          onChangeText={setQuietEnd}
        />
      </Row>
      <Row style={{ justifyContent: "center" }}>
        {(["practice", "picks"] as const).map((kind) => (
          <Chip
            key={kind}
            selected={library.reminders.kind === kind}
            onPress={() =>
              update((l) => ({ ...l, reminders: { ...l.reminders, kind } }))
            }
          >
            {kind === "practice" ? "Practice" : "Daily Picks"}
          </Chip>
        ))}
      </Row>
      <Button
        onPress={async () => {
          try {
            const reminders = {
              ...library.reminders,
              enabled: true,
              time: reminderTime,
              quietStart,
              quietEnd,
            };
            reminderSchedule(reminders);
            if (!reminders.weekdays.length)
              throw new Error("Choose at least one day.");
            if (!(await requestReminderPermission()))
              throw new Error(
                "Notifications are disabled in your phone’s settings. Daily Picks are still available in the app.",
              );
            await syncReminders(reminders);
            update((l) => ({ ...l, reminders }));
            setNotice("Reminders saved in your phone’s local timezone.");
          } catch (e) {
            setNotice((e as Error).message);
          }
        }}
      >
        Save & enable reminders
      </Button>
      {library.reminders.enabled ? (
        <Button
          variant="ghost"
          onPress={async () => {
            const reminders = { ...library.reminders, enabled: false };
            await syncReminders(reminders);
            update((l) => ({ ...l, reminders }));
            setNotice("Reminders cancelled.");
          }}
        >
          Turn reminders off
        </Button>
      ) : null}
      <Txt size={12} color={t.muted}>
        Your phone schedules these offline reminders in local time. Delivery may
        be delayed by battery settings or Do Not Disturb. Open the app to
        refresh today’s picks. New-video push alerts require the server
        scheduler and are not enabled in this preview.
      </Txt>
    </Card>
  );
}
