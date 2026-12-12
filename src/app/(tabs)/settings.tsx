import Constants from "expo-constants";
import { danceTypes } from "../../core/dances";
import { LabelPicker } from "../../components/label-picker";
import { libraryLabels } from "../../core/labels";
import { useState } from "react";
import { View, Switch } from "react-native";
import {
  Screen,
  Button,
  Card,
  Txt,
  Row,
  Chip,
  Mark,
  layout,
} from "../../components/ui";
import { useLibrary } from "../../services/store";
import { useTheme } from "../../components/theme";
import { refreshDailyPicks } from "../../core/recommendations";
import type { Preferences } from "../../core/types";
import { StorageAccountsSection } from "../../components/settings/storage-accounts-section";
import { DeviceLockSetting } from "../../components/settings/device-lock-setting";
import { ReminderSettings } from "../../components/settings/reminder-settings";
import { DailyPicksSettings } from "../../components/settings/daily-picks-settings";
import { PrivacyNote } from "../../components/settings/privacy-note";
export default function Settings() {
  const { library, update } = useLibrary();
  const t = useTheme();
  const p = library.preferences;
  const [notice, setNotice] = useState("");
  const [reminderTime, setReminderTime] = useState(library.reminders.time);
  const [quietStart, setQuietStart] = useState(library.reminders.quietStart);
  const [quietEnd, setQuietEnd] = useState(library.reminders.quietEnd);
  function set(changes: Partial<Preferences>) {
    update((l) => ({ ...l, preferences: { ...l.preferences, ...changes } }));
  }
  return (
    <Screen title="Make it your own" subtitle="Your preferences. Your pace.">
      <Card>
        <Row style={{ justifyContent: "space-between" }}>
          <DailyPicksSettings />
          <Switch
            accessibilityLabel="Daily Picks"
            value={p.picksEnabled}
            onValueChange={(picksEnabled) => set({ picksEnabled })}
            trackColor={{ false: t.border, true: t.primary }}
            thumbColor={t.onPrimary}
          />
        </Row>
        <Txt color={t.muted} size={13}>
          Your star ratings lead each new selection. Labels and recency break
          ties. Recent picks get a rest when another video is available.
        </Txt>
        <View style={layout.wrap}>
          {danceTypes(library)
            .map((d) => d.name)
            .map((s) => (
              <Chip
                key={s}
                selected={p.styles.includes(s)}
                onPress={() =>
                  set({
                    styles: p.styles.includes(s)
                      ? p.styles.filter((x) => x !== s)
                      : [...p.styles, s],
                  })
                }
              >
                {s}
              </Chip>
            ))}
        </View>
        <Row>
          <Txt style={{ flex: 1 }}>Include YouTube in Daily Picks</Txt>
          <Switch
            accessibilityLabel="Include YouTube in Daily Picks"
            value={!!p.includeYouTube}
            onValueChange={(includeYouTube) => set({ includeYouTube })}
            trackColor={{ true: t.primary, false: t.border }}
            thumbColor={t.onPrimary}
          />
        </Row>
        <LabelPicker
          label="Favourite labels"
          value={p.labels}
          options={libraryLabels(library)}
          onChange={(labels) => set({ labels })}
        />
        <Row>
          <Txt>Require selected labels</Txt>
          <Switch
            accessibilityLabel="Require selected labels"
            value={!!p.requirePickLabels}
            onValueChange={(requirePickLabels) => set({ requirePickLabels })}
            trackColor={{ true: t.primary }}
            thumbColor={t.onPrimary}
          />
        </Row>
        <View style={layout.wrap}>
          {(["any", "all"] as const).map((labelMatch) => (
            <Chip
              key={labelMatch}
              selected={(p.labelMatch ?? "any") === labelMatch}
              onPress={() => set({ labelMatch })}
            >
              Match {labelMatch} label
            </Chip>
          ))}
        </View>
        <Txt size={13} weight="bold">
          Daily mix
        </Txt>
        <View style={layout.wrap}>
          {(["dance", "source"] as const).map((pickMix) => (
            <Chip
              key={pickMix}
              selected={(p.pickMix ?? "dance") === pickMix}
              onPress={() => set({ pickMix })}
            >
              {pickMix === "dance"
                ? "One per dance"
                : "One per selected source"}
            </Chip>
          ))}
        </View>
        <View style={layout.wrap}>
          <Chip
            selected={!p.pickSourceIds?.length}
            onPress={() => set({ pickSourceIds: [] })}
          >
            All sources
          </Chip>
          {[...library.sources, ...(library.youtubeSources ?? [])].map(
            (source) => (
              <Chip
                key={source.id}
                selected={p.pickSourceIds?.includes(source.id)}
                onPress={() =>
                  set({
                    pickSourceIds: p.pickSourceIds?.includes(source.id)
                      ? p.pickSourceIds.filter((x) => x !== source.id)
                      : [...(p.pickSourceIds ?? []), source.id],
                  })
                }
              >
                {source.name}
              </Chip>
            ),
          )}
        </View>
        <Row style={{ justifyContent: "space-between" }}>
          <Txt style={{ flex: 1 }}>One video per selected dance or source</Txt>
          <Switch
            accessibilityLabel="One video per selected dance or source"
            value={p.onePerStyle !== false}
            onValueChange={(onePerStyle) => set({ onePerStyle })}
            trackColor={{ false: t.border, true: t.primary }}
            thumbColor={t.onPrimary}
          />
        </Row>
        <Txt size={13} color={t.muted}>
          {p.onePerStyle !== false
            ? "Select your dances for one video each. Advanced source mode offers one per chosen folder or playlist. Unrated videos count as 5★ until you rate them."
            : "Choose the total number of videos for your daily selection."}
        </Txt>
        {p.onePerStyle === false ? (
          <>
            <Txt size={13} weight="bold">
              Videos per day
            </Txt>
            <Row style={{ justifyContent: "center" }}>
              {[1, 2, 3].map((count) => (
                <Chip
                  key={count}
                  selected={p.count === count}
                  onPress={() => set({ count })}
                >
                  {count}
                </Chip>
              ))}
            </Row>
          </>
        ) : null}
        <Txt size={13} weight="bold">
          Minimum star rating for picks
        </Txt>
        <Row style={{ flexWrap: "wrap", justifyContent: "center" }}>
          {[1, 2, 3, 4, 5].map((minPickRating) => (
            <Chip
              key={minPickRating}
              selected={(p.minPickRating ?? 1) === minPickRating}
              onPress={() => set({ minPickRating })}
            >
              {minPickRating}★ or higher
            </Chip>
          ))}
        </Row>
        <Txt size={12} color={t.muted}>
          The daily mix and minimum rating apply immediately. Other rating or
          preference changes affect the next selection; update today’s picks to
          apply them now.
        </Txt>
        <Button
          variant="soft"
          disabled={!p.picksEnabled}
          onPress={() => {
            update((l) => refreshDailyPicks(l));
            setNotice("Today’s picks updated using your current ratings.");
          }}
        >
          Update today’s picks
        </Button>
      </Card>
      <Card>
        <Txt size={21} weight="display">
          Your weekly goal
        </Txt>
        <Row style={{ flexWrap: "wrap", justifyContent: "center" }}>
          {[30, 60, 90, 120].map((n) => (
            <Chip
              key={n}
              selected={p.weeklyMinutes === n}
              onPress={() => set({ weeklyMinutes: n })}
            >
              {n} min
            </Chip>
          ))}
        </Row>
      </Card>
      <Card>
        <Txt size={21} weight="display">
          A look that feels like you
        </Txt>
        <View style={layout.wrap}>
          {(["system", "light", "dark"] as const).map((theme) => (
            <Chip
              key={theme}
              selected={p.theme === theme}
              onPress={() => set({ theme })}
            >
              {theme === "system"
                ? "Match device"
                : theme === "light"
                  ? "Light"
                  : "Dark"}
            </Chip>
          ))}
        </View>
      </Card>
      <ReminderSettings
        library={library}
        update={update}
        reminderTime={reminderTime}
        setReminderTime={setReminderTime}
        quietStart={quietStart}
        setQuietStart={setQuietStart}
        quietEnd={quietEnd}
        setQuietEnd={setQuietEnd}
        setNotice={setNotice}
        t={t}
      />
      <Card>
        <DeviceLockSetting
          library={library}
          update={update}
          setNotice={setNotice}
        />
        <Txt size={12} color={t.muted}>
          Requires your phone’s fingerprint, face or screen lock when reopening
          BailaCue. Imported copies remain in the app’s private storage.
        </Txt>
      </Card>
      {notice ? (
        <Card>
          <Txt accessibilityRole="alert">{notice}</Txt>
        </Card>
      ) : null}
      <StorageAccountsSection t={t} library={library} />
      <Card>
        <PrivacyNote />
        <Txt color={t.muted}>
          Imported files are private copies inside BailaCue. Remove a video from
          its detail page to delete its local copy and notes. Your original file
          is preserved. Clips saved to Photos or shared outside BailaCue remain
          there until you remove them.
        </Txt>
        <Txt size={13} color={t.muted}>
          Uninstalling the mobile app removes its local library. Browser storage
          can be cleared by your browser. Keep a recovery copy in your own
          storage before uninstalling.
        </Txt>
      </Card>
      <Row style={{ justifyContent: "center" }}>
        <View
          style={{
            backgroundColor: t.brandBlack,
            borderRadius: 16,
            padding: 4,
          }}
        >
          <Mark size={42} />
        </View>
        <View>
          <Txt size={20} weight="display">
            BailaCue.
          </Txt>
          <Txt size={12} color={t.muted}>
            Watch. Practise. Repeat. · v{Constants.expoConfig?.version}
          </Txt>
        </View>
      </Row>
    </Screen>
  );
}
