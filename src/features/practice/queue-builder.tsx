// Card to set up a new practice queue, or change the rest of a running one.
import { Card, Txt } from "../../components/ui";
import { QueueFilters } from "./queue-filters";
import { QueueStart } from "./queue-start";
import { type PracticeState } from "./use-practice-session";

export function QueueBuilder({ practice }: { practice: PracticeState }) {
  const { active, editing } = practice;
  return !active || editing ? (
    <Card>
      <Txt size={23} weight="display">
        Choose your practice
      </Txt>
      <QueueFilters practice={practice} />
      <QueueStart practice={practice} />
    </Card>
  ) : null;
}
