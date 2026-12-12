// Asks before deleting a practice video.
import { View, Modal } from "react-native";
import { Txt, Button, Card } from "../ui";
import type { Dispatch, SetStateAction } from "react";

export function DeleteDialog({
  deleteOpen,
  setDeleteOpen,
  deleteCopy,
}: {
  deleteOpen: boolean;
  setDeleteOpen: Dispatch<SetStateAction<boolean>>;
  deleteCopy: () => Promise<void>;
}) {
  return (
    <Modal
      visible={deleteOpen}
      transparent
      animationType="fade"
      onRequestClose={() => setDeleteOpen(false)}
    >
      <View
        style={{
          flex: 1,
          backgroundColor: "#080D18AA",
          justifyContent: "center",
          padding: 25,
        }}
      >
        <Card>
          <Txt size={23} weight="display">
            Remove this video?
          </Txt>
          <Txt>
            This removes the local copy, notes, bookmarks and saved sections
            from BailaCue.
          </Txt>
          <Button onPress={deleteCopy}>Remove local copy</Button>
          <Button variant="soft" onPress={() => setDeleteOpen(false)}>
            Keep video
          </Button>
        </Card>
      </View>
    </Modal>
  );
}
