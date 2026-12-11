// Where the app owner enters the public Dropbox app key.
import { Card, Txt, Button, Field } from "../../components/ui";
import { useTheme } from "../../components/theme";
import { type StorageState } from "./use-storage";

export function AppSetupCard({ storage }: { storage: StorageState }) {
  const t = useTheme();
  const {
    update,
    setError,
    setGoogleSetupError,
    setup,
    setSetup,
    appKey,
    setAppKey,
  } = storage;
  return (
    <Card>
      <Button variant="ghost" onPress={() => setSetup(!setup)}>
        App connection setup
      </Button>
      {setup ? (
        <>
          <Txt color={t.muted}>
            These public identifiers register BailaCue with the provider. They
            do not select a user’s account. Users always sign in themselves.
          </Txt>
          <Field
            label="Dropbox app key"
            value={appKey}
            autoCapitalize="none"
            onChangeText={setAppKey}
          />
          <Button
            variant="soft"
            onPress={() => {
              update((l) => ({
                ...l,
                cloudSettings: {
                  ...l.cloudSettings,
                  dropboxAppKey: appKey.trim(),
                },
              }));
              setError(
                "Dropbox app key saved. You can connect your own account above.",
              );
              setGoogleSetupError(false);
            }}
          >
            Save app key
          </Button>
          <Txt size={12} color={t.muted}>
            Register callback bailacue://oauth/dropbox in the Dropbox app
            console. Drive Android sign-in requires app.bailacue.mobile and the
            APK’s certificate fingerprint registered in Google Cloud. See
            docs/CLOUD-STORAGE.md for setup.
          </Txt>
        </>
      ) : null}
    </Card>
  );
}
