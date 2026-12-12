// Shows that the upload to the cloud folder is confirmed.
import { router } from "expo-router";
import { Card, Txt, Button, Badge } from "../ui";
import type { PendingUpload } from "../../services/cloud/upload-engine";

export function UploadResult({
  job,
  confirmedId,
}: {
  job: PendingUpload | undefined;
  confirmedId: string;
}) {
  return (
    <Card>
      <Badge tone="accent">UPLOAD CONFIRMED</Badge>
      <Txt>
        {job?.reusedDuplicate
          ? "This same video was already in this folder, so BailaCue reused the existing file."
          : "Your video is saved online in this folder."}{" "}
        Your notes, ratings and practice sections came along.
      </Txt>
      <Button
        onPress={() =>
          router.replace({
            pathname: "/video/[id]",
            params: { id: confirmedId },
          })
        }
      >
        Open video
      </Button>
    </Card>
  );
}
