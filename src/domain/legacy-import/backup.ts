import { mkdir, open, rename } from "node:fs/promises";
import { dirname, join } from "node:path";

/** Sessions are logins, not data. */
export const SKIPPED = /^(sessions|system\..+)$/;

export type BackupSource = {
  name: string;
  /** Documents as the raw bytes the server sent, so that no type changes. */
  documents: AsyncIterable<Uint8Array>;
};

/**
 * Writes the files `mongodump` would. The folder only gets its final name once
 * everything is in it, so an interrupted backup is never taken for a full one.
 */
export async function writeBackup(sources: BackupSource[], folder: string) {
  const partial = `${folder}.partial`;
  await mkdir(dirname(folder), { recursive: true });
  // It holds personal data: only the current user may read it.
  await mkdir(partial, { mode: 0o700 });

  const counts: { collection: string; documents: number }[] = [];
  for (const { name, documents } of sources) {
    if (SKIPPED.test(name)) {
      continue;
    }
    const file = await open(join(partial, `${name}.bson`), "wx", 0o600);
    let written = 0;
    try {
      for await (const document of documents) {
        await file.writeFile(document);
        written++;
      }
      await file.sync();
    } finally {
      await file.close();
    }
    counts.push({ collection: name, documents: written });
  }
  await rename(partial, folder);
  return counts;
}
