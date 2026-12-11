// Shows the last storage error, with help when Google Drive is not set up.
import { router } from "expo-router";
import * as WebBrowser from "expo-web-browser";
import { Card, Txt, Button } from "../../components/ui";
import { useTheme } from "../../components/theme";
import { type StorageState } from "./use-storage";

export function StorageError({ storage }: { storage: StorageState }) {
  const t = useTheme();
  const { error, googleSetupError, run } = storage;
  return error ? (
    <Card>
      {googleSetupError ? (
        <Txt size={22} weight="display">
          Google Drive needs app setup
        </Txt>
      ) : null}
      <Txt accessibilityRole="alert" color={t.primary}>
        {error}
      </Txt>
      {googleSetupError ? (
        <>
          <Button icon="folder" onPress={() => router.push("/upload")}>
            Import from Files
          </Button>
          <Button
            variant="soft"
            onPress={() =>
              run("setup-help", () =>
                WebBrowser.openBrowserAsync(
                  "https://github.com/dn-lx/BailaCue/blob/feat/bailacue-mobile-foundation/docs/CLOUD-STORAGE.md#google-drive-registration",
                ).then(() => undefined),
              )
            }
          >
            Connection setup help
          </Button>
        </>
      ) : null}
    </Card>
  ) : null;
}
