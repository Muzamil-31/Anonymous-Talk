import "server-only";

import mongoose, { type Connection } from "mongoose";
import { getMongoUri } from "../config/env";
import { databaseError } from "../utils/database-error";

type ConnectionCache = {
  connection?: Connection;
  pending?: Promise<Connection>;
};

// Next.js may reload this module while the first connection is still opening.
const runtime = globalThis as typeof globalThis & {
  anonymousTalkDatabase?: ConnectionCache;
};
const cache: ConnectionCache = (runtime.anonymousTalkDatabase ??= {});

export function connectDatabase(): Promise<Connection> {
  if (cache.pending) return cache.pending;
  if (cache.connection?.readyState === 1) return Promise.resolve(cache.connection);

  cache.pending = Promise.resolve()
    .then(async () => {
      const connection = mongoose.connection;
      if (connection.readyState === 3) throw new Error("Disconnecting");
      if (connection.readyState === 2) {
        await connection.asPromise();
      } else if (connection.readyState !== 1) {
        await mongoose.connect(getMongoUri(), {
          autoCreate: false,
          autoIndex: false,
          bufferCommands: false,
          serverSelectionTimeoutMS: 5000,
        });
      }
      if (connection.readyState !== 1) throw new Error("Disconnected");
      cache.connection = connection;
      return connection;
    })
    .catch((error: unknown) => {
      cache.connection = undefined;
      throw databaseError(error);
    })
    .finally(() => {
      cache.pending = undefined;
    });
  return cache.pending;
}
