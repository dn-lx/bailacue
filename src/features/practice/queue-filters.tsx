// Choices that decide which videos go into the practice queue.
import { Switch, View } from "react-native";
import { Txt, Chip, Row, layout } from "../../components/ui";
import { LabelPicker } from "../../components/label-picker";
import { useTheme } from "../../components/theme";
import { danceTypes } from "../../core/dances";
import { libraryLabels } from "../../core/labels";
import { type PracticeState } from "./use-practice-session";

export function QueueFilters({ practice }: { practice: PracticeState }) {
  const t = useTheme();
  const { library, preferences, change } = practice;
  return (
    <>
      <Txt weight="bold">Focus session</Txt>
      <View style={layout.wrap}>
        {[5, 10, 15, 20, 30].map((minutes) => (
          <Chip
            key={minutes}
            selected={preferences.minutes === minutes}
            onPress={() => change({ minutes })}
          >
            {minutes} min
          </Chip>
        ))}
      </View>
      <Txt weight="bold">Break between sessions</Txt>
      <View style={layout.wrap}>
        {[0, 1, 2, 5].map((breakMinutes) => (
          <Chip
            key={breakMinutes}
            selected={preferences.breakMinutes === breakMinutes}
            onPress={() => change({ breakMinutes })}
          >
            {breakMinutes ? `${breakMinutes} min` : "No break"}
          </Chip>
        ))}
      </View>
      <Txt weight="bold">Dance types</Txt>
      <View style={layout.wrap}>
        {danceTypes(library).map((d) => (
          <Chip
            key={d.id}
            selected={preferences.styles.includes(d.name)}
            onPress={() =>
              change({
                styles: preferences.styles.includes(d.name)
                  ? preferences.styles.filter((x) => x !== d.name)
                  : [...preferences.styles, d.name],
              })
            }
          >
            {d.name}
          </Chip>
        ))}
      </View>
      <Txt size={12}>No selected dance means all dances.</Txt>
      <Txt weight="bold">Sources</Txt>
      <View style={layout.wrap}>
        <Chip
          selected={!preferences.sourceIds.length}
          onPress={() => change({ sourceIds: [] })}
        >
          All sources
        </Chip>
        {[
          { id: "phone", name: "On my phone" },
          ...library.sources,
          ...(library.youtubeSources ?? []),
        ].map((s) => (
          <Chip
            key={s.id}
            selected={preferences.sourceIds.includes(s.id)}
            onPress={() =>
              change({
                sourceIds: preferences.sourceIds.includes(s.id)
                  ? preferences.sourceIds.filter((x) => x !== s.id)
                  : [...preferences.sourceIds, s.id],
              })
            }
          >
            {s.name}
          </Chip>
        ))}
      </View>
      <LabelPicker
        label="Practice keywords"
        value={preferences.labels}
        options={libraryLabels(library)}
        onChange={(labels) => change({ labels })}
      />
      <View style={layout.wrap}>
        {(["any", "all"] as const).map((labelMatch) => (
          <Chip
            key={labelMatch}
            selected={preferences.labelMatch === labelMatch}
            onPress={() => change({ labelMatch })}
          >
            Match {labelMatch} label
          </Chip>
        ))}
      </View>
      <Txt weight="bold">Minimum star rating</Txt>
      <View style={layout.wrap}>
        {[1, 2, 3, 4, 5].map((minRating) => (
          <Chip
            key={minRating}
            selected={preferences.minRating === minRating}
            onPress={() => change({ minRating })}
          >
            {minRating}★ or higher
          </Chip>
        ))}
      </View>
      <Row>
        <Txt>Phone copies only</Txt>
        <Switch
          accessibilityLabel="Phone copies only"
          value={preferences.offlineOnly}
          onValueChange={(offlineOnly) => change({ offlineOnly })}
          trackColor={{ true: t.primary, false: t.border }}
          thumbColor={t.onPrimary}
        />
      </Row>
      <Row>
        <Txt>Include YouTube videos online</Txt>
        <Switch
          accessibilityLabel="Include YouTube videos in Practice"
          value={!!preferences.includeYouTube}
          onValueChange={(includeYouTube) => change({ includeYouTube })}
          trackColor={{ true: t.primary, false: t.border }}
          thumbColor={t.onPrimary}
        />
      </Row>
    </>
  );
}
