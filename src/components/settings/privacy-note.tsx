// Explains that videos stay personal.
import { Txt, Row, Icon } from "../ui";

export function PrivacyNote() {
  return (
    <Row>
      <Icon name="lock" />
      <Txt size={21} weight="display">
        Your videos are personal
      </Txt>
    </Row>
  );
}
