#!/usr/bin/env -S node
import { Migration, MigrationCLI, col, primaryKey } from '@prisma-next/postgres/migration';

export default class M extends Migration {
  override describe() {
    return {
      from: null,
      to: 'sha256:aa43ea4c381b5ed3d17e1c039ae07578e0d544e99b8f9a957acae96a4b58c214',
    };
  }

  override get operations() {
    return [
      this.createTable({
        schema: 'public',
        table: 'documents',
        columns: [
          col('content', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('embedding', 'vector(384)', {
            notNull: true,
            codecRef: { codecId: 'pg/vector@1', typeParams: { length: 384 } },
          }),
          col('id', 'character(36)', {
            notNull: true,
            codecRef: { codecId: 'sql/char@1', typeParams: { length: 36 } },
          }),
        ],
        constraints: [primaryKey(['id'])],
      }),
    ];
  }
}

MigrationCLI.run(import.meta.url, M);
