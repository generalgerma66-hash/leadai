import "server-only";

import { createRepository, type SheetRepository } from "@/lib/google-sheets/repository";
import { getSheetsClient } from "@/lib/sheets/client";

import type { MediaRow, MediaStore } from "./media.types";

/** `Media` worksheet repository backed by the generic Sheets repository. */
export function createMediaRepository(
  api = getSheetsClient(),
): SheetRepository<MediaRow> {
  return createRepository<MediaRow>(api, {
    worksheet: "Media",
    idColumn: "id",
    options: { enableCache: false },
  });
}

export function createSheetMediaStore(
  repository: SheetRepository<MediaRow> = createMediaRepository(),
): MediaStore {
  return {
    create: (row) => repository.create(row),
    findById: (id) => repository.findById(id),
    findByKey: (key) => repository.findOne((row) => row.storage_key === key),
    list: () => repository.list(),
    archive: (id, at) =>
      repository.update(id, { status: "deleted", archived_at: at } as Partial<MediaRow>),
  };
}
