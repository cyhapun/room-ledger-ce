import { MongoClient } from "mongodb";
import { type BackupSource, writeBackup } from "@/domain/legacy-import/backup";
import { readDump } from "@/domain/legacy-import/dump";

/** Only reads from the legacy database. */
async function main(uri: string, name: string) {
  const client = new MongoClient(uri, { serverSelectionTimeoutMS: 15_000 });
  try {
    const database = client.db(name);
    const collections = await database
      .listCollections({ type: "collection" }, { nameOnly: true })
      .toArray();
    if (collections.length === 0) {
      throw new Error(`The database "${name}" is empty or does not exist`);
    }
    const sources: BackupSource[] = collections.map((collection) => ({
      name: collection.name,
      documents: database
        .collection(collection.name)
        .find({}, { raw: true, sort: { _id: 1 } })
        .stream() as AsyncIterable<unknown> as AsyncIterable<Uint8Array>,
    }));

    const time = new Date().toISOString().slice(0, 19).replaceAll(":", "-");
    const folder = `migration/data/dump/${name}-${time}`;
    const counts = await writeBackup(sources, folder);
    // Reading it back proves that every document is whole.
    await readDump(folder);
    console.table(counts);
    console.log(`Backup: ${folder}`);
    console.log(`Next: npm run import-legacy -- "${folder}"`);
  } finally {
    await client.close();
  }
}

const { LEGACY_MONGO_URI: uri, LEGACY_MONGO_DB: name } = process.env;
if (uri && name) {
  main(uri, name).catch((error) => {
    // The address holds a password.
    console.error(String(error.message).replaceAll(uri, "LEGACY_MONGO_URI"));
    process.exitCode = 1;
  });
} else {
  console.error("Set LEGACY_MONGO_URI and LEGACY_MONGO_DB in .env.local");
  process.exitCode = 1;
}
