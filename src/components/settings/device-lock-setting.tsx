// The device lock switch.
import { Switch } from "react-native";
import { Txt, Row } from "../ui";
import { unlock } from "../../services/lock";
import type { Library } from "../../core/types";
import type { Dispatch, SetStateAction } from "react";

export function DeviceLockSetting({
  library,
  update,
  setNotice,
}: {
  library: Library;
  update: (action: (l: Library) => Library) => void;
  setNotice: Dispatch<SetStateAction<string>>;
}) {
  return (
    <Row style={{ justifyContent: "space-between" }}>
      <Txt weight="bold" style={{ flex: 1 }}>
        Protect BailaCue with device lock
      </Txt>
      <Switch
        accessibilityLabel="Protect BailaCue with device lock"
        value={library.deviceLock}
        onValueChange={async (deviceLock) => {
          try {
            await unlock();
            update((l) => ({ ...l, deviceLock }));
          } catch (e) {
            setNotice((e as Error).message);
          }
        }}
      />
    </Row>
  );
}
