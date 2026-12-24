import crypto from 'node:crypto';
import type { Pool, PoolClient, PoolConfig } from 'pg';
import {
  ValdevraDatabaseError,
  assertWritableConnection,
  normalizeDatabaseError,
  type DatabaseBackupRecord,
  type DatabaseCapabilities,
  type DatabaseConnectionConfig,
  type DatabaseConnectionHandle,
  type DatabaseExplorerSchema,
  type DatabaseHealth,
  type DatabaseMigrationStep,
  type DatabaseProvider,
  type DatabaseProviderManifest,
  type DatabaseQueryResult,
  type DatabaseValidationResult,
} from '../../valdevra/database.ts';
import {
  POSTGRES_CAPABILITIES,
  POSTGRES_PROVIDER_ID,
  getProviderManifestById,
} from '../../plugins/valdevra-multi-database/core/providerCatalog.ts';

interface PostgresHandle extends DatabaseConnectionHandle {
  readonly pool: Pool;
  readonly statementTimeoutMs: number;
}

const MUTATING_SQL_KEYWORD_PATTERN =
  /\b(insert|update|delete|drop|alter|create|truncate|grant|revoke|vacuum|reindex|comment|copy|call|do|merge|replace|into|lo_import|lo_export|lo_unlink|pg_terminate_backend|pg_cancel_backend|pg_reload_conf|pg_rotate_logfile|pg_read_file|pg_read_binary_file|pg_ls_dir|pg_stat_file|pg_sleep|pg_advisory_lock|pg_advisory_xact_lock|pg_try_advisory_lock|nextval|setval|set_config|dblink|dblink_exec)\b/i;

export function isSafeSqlReadQuery(query: string): boolean {
  const stripped = query
    .replace(/--[^\n]*/g, ' ')
    .replace(/\/\*[\s\S]*?\*\//g, ' ')
    .trim();
  if (!stripped) return false;
  // Block multi-statement queries in read-only explorer mode
  const withoutTrailingSemi = stripped.replace(/;\s*$/, '');
  if (withoutTrailingSemi.includes(';')) return false;
  if (!/^\s*(select|with|explain|show)\b/i.test(withoutTrailingSemi)) return false;
  // Strip single-quoted string literals (handling '' escapes) so values like 'updated' don't false-positive
  const withoutLiterals = withoutTrailingSemi.replace(/'(?:''|[^'])*'/g, "''");
  if (MUTATING_SQL_KEYWORD_PATTERN.test(withoutLiterals)) return false;
  return true;
}

function buildPoolConfig(
  config: DatabaseConnectionConfig,
  resolvedSecret?: string,
  statementTimeoutMs = 10_000
): PoolConfig {
  const sslMode = String(config.options.sslMode ?? 'require');
  const poolMax = Math.max(1, Math.min(30, Number(config.options.poolMax ?? 10) || 10));
  const ssl: PoolConfig['ssl'] =
    sslMode === 'disable'
      ? false
      : {
          rejectUnauthorized: sslMode === 'verify-full' || sslMode === 'require',
        };

  if (resolvedSecret && /^postgres(ql)?:\/\//i.test(resolvedSecret.trim())) {
    return {
      connectionString: resolvedSecret.trim(),
      ssl,
      max: poolMax,
      connectionTimeoutMillis: 5_000,
      idleTimeoutMillis: 30_000,
      statement_timeout: statementTimeoutMs,
      query_timeout: statementTimeoutMs,
      application_name: 'valdevracms-multi-db',
    };
  }

  const host = String(config.options.host ?? '').trim();
  const port = Number(config.options.port ?? 5432);
  const database = String(config.options.database ?? '').trim();
  const user = String(config.options.user ?? '').trim();

  return {
    host,
    port: Number.isFinite(port) && port > 0 && port <= 65535 ? port : 5432,
    database,
    user,
    password: resolvedSecret,
    ssl,
    max: poolMax,
    connectionTimeoutMillis: 5_000,
    idleTimeoutMillis: 30_000,
    statement_timeout: statementTimeoutMs,
    query_timeout: statementTimeoutMs,
    application_name: 'valdevracms-multi-db',
  };
}

export class PostgresDatabaseProvider implements DatabaseProvider {
  public readonly id = POSTGRES_PROVIDER_ID;
  public readonly version = '1.0.0';

  getManifest(): DatabaseProviderManifest {
    return getProviderManifestById(POSTGRES_PROVIDER_ID)!;
  }

  getCapabilities(): DatabaseCapabilities {
    return POSTGRES_CAPABILITIES;
  }

  async validateConfiguration(config: DatabaseConnectionConfig): Promise<DatabaseValidationResult> {
    const errors: string[] = [];
    const warnings: string[] = [];
    const host = String(config.options.host ?? '').trim();
    const database = String(config.options.database ?? '').trim();
    const port = Number(config.options.port ?? 5432);
    const sslMode = String(config.options.sslMode ?? 'require');

    if (!config.secretRef && (!host || !database)) {
      errors.push('Provide either a server secretRef (connection URL) or both host and database name.');
    }
    if (host && !/^[a-zA-Z0-9._:-]+$/.test(host)) {
      errors.push('PostgreSQL host contains invalid characters.');
    }
    if (!Number.isInteger(port) || port < 1 || port > 65535) {
      errors.push('PostgreSQL port must be an integer between 1 and 65535.');
    }
    if (!['require', 'verify-full', 'disable'].includes(sslMode)) {
      errors.push('PostgreSQL sslMode must be one of: require, verify-full, disable.');
    }
    if (config.options.poolMax !== undefined) {
      const poolMax = Number(config.options.poolMax);
      if (!Number.isInteger(poolMax) || poolMax < 1 || poolMax > 30) {
        errors.push('PostgreSQL poolMax must be an integer between 1 and 30.');
      }
    }
    if (sslMode === 'disable' && config.environment === 'production') {
      warnings.push('TLS is disabled on a production PostgreSQL connection. Enable "require" or "verify-full".');
    }
    if (!config.secretRef) {
      warnings.push('No secretRef configured; authentication will rely on passwordless/trust setup.');
    }
    return { valid: errors.length === 0, errors, warnings };
  }

  async createConnection(
    config: DatabaseConnectionConfig,
    resolvedSecret?: string
  ): Promise<DatabaseConnectionHandle> {
    const validation = await this.validateConfiguration(config);
    if (!validation.valid) {
      throw new ValdevraDatabaseError('DATA_VALIDATION_FAILURE', validation.errors.join(' '), {
        providerId: this.id,
      });
    }
    try {
      const pgModule = await import('pg');
      const PoolCtor = pgModule.Pool ?? pgModule.default?.Pool;
      if (!PoolCtor) {
        throw new ValdevraDatabaseError(
          'PROVIDER_UNAVAILABLE',
          'PostgreSQL driver (pg) is unavailable on this server runtime.',
          { providerId: this.id }
        );
      }
      const statementTimeoutMs = 10_000;
      const pool = new PoolCtor(buildPoolConfig(config, resolvedSecret, statementTimeoutMs));
      const handle: PostgresHandle = {
        id: config.id,
        projectId: config.projectId,
        providerId: this.id,
        environment: config.environment,
        role: config.role,
        readOnly: config.readOnly,
        connectedAt: new Date().toISOString(),
        pool,
        statementTimeoutMs,
        close: async () => {
          await pool.end();
        },
      };
      return handle;
    } catch (err) {
      throw normalizeDatabaseError(err, this.id);
    }
  }

  async healthCheck(connection: DatabaseConnectionHandle): Promise<DatabaseHealth> {
    const handle = connection as PostgresHandle;
    const start = Date.now();
    try {
      const result = await handle.pool.query<{ version: string }>('SELECT version() AS version');
      const latencyMs = Date.now() - start;
      return {
        status: 'healthy',
        latencyMs,
        checkedAt: new Date().toISOString(),
        serverVersion: result.rows[0]?.version,
        activeConnections: handle.pool.totalCount - handle.pool.idleCount,
        idleConnections: handle.pool.idleCount,
        waitingRequests: handle.pool.waitingCount,
        message: 'PostgreSQL reachable and responding.',
      };
    } catch (err) {
      const normalized = normalizeDatabaseError(err, this.id);
      return {
        status: 'unhealthy',
        latencyMs: Date.now() - start,
        checkedAt: new Date().toISOString(),
        activeConnections: handle.pool.totalCount - handle.pool.idleCount,
        idleConnections: handle.pool.idleCount,
        waitingRequests: handle.pool.waitingCount,
        message: normalized.message,
      };
    }
  }

  async disconnect(connection: DatabaseConnectionHandle): Promise<void> {
    await connection.close();
  }

  async executeQuery(
    connection: DatabaseConnectionHandle,
    query: string,
    params: readonly unknown[] = [],
    options?: { timeoutMs?: number; maxRows?: number; readOnly?: boolean }
  ): Promise<DatabaseQueryResult> {
    const handle = connection as PostgresHandle;
    const trimmed = query.trim();
    if (!trimmed) {
      throw new ValdevraDatabaseError('DATA_VALIDATION_FAILURE', 'SQL query must not be empty.', {
        providerId: this.id,
      });
    }
    const enforceReadOnly = Boolean(handle.readOnly || options?.readOnly);
    if (enforceReadOnly && !isSafeSqlReadQuery(trimmed)) {
      throw new ValdevraDatabaseError(
        'READ_ONLY_VIOLATION',
        'Only single read-only SELECT / WITH / EXPLAIN / SHOW queries are permitted on read-only connections.',
        { providerId: this.id }
      );
    }

    const maxRows = Math.max(1, Math.min(1_000, options?.maxRows ?? 200));
    const timeoutMs = Math.max(500, Math.min(60_000, options?.timeoutMs ?? handle.statementTimeoutMs));
    const started = Date.now();
    let client: PoolClient | null = null;
    try {
      client = await handle.pool.connect();
      if (enforceReadOnly) {
        await client.query('BEGIN READ ONLY');
        await client.query(`SET LOCAL statement_timeout = ${Math.trunc(timeoutMs)}`);
      } else {
        await client.query(`SET statement_timeout = ${Math.trunc(timeoutMs)}`);
      }
      const res = await client.query(trimmed, [...params]);
      if (enforceReadOnly) {
        await client.query('COMMIT');
      }
      const allRows = Array.isArray(res.rows) ? res.rows : [];
      const truncated = allRows.length > maxRows;
      const rows = truncated ? allRows.slice(0, maxRows) : allRows;
      const columns = Array.isArray(res.fields) ? res.fields.map((f) => f.name) : [];
      return {
        rows,
        rowCount: res.rowCount ?? rows.length,
        durationMs: Date.now() - started,
        truncated,
        columns,
      };
    } catch (err) {
      if (client && enforceReadOnly) {
        try {
          await client.query('ROLLBACK');
        } catch {
          // ignore rollback errors
        }
      }
      throw normalizeDatabaseError(err, this.id);
    } finally {
      if (client && !enforceReadOnly) {
        await client.query('RESET statement_timeout').catch(() => undefined);
      }
      client?.release();
    }
  }

  async inspectSchema(connection: DatabaseConnectionHandle): Promise<DatabaseExplorerSchema> {
    const handle = connection as PostgresHandle;
    try {
      const tablesRes = await handle.pool.query<{
        table_schema: string;
        table_name: string;
        column_name: string;
        data_type: string;
        is_nullable: string;
      }>(`
        SELECT c.table_schema, c.table_name, c.column_name, c.data_type, c.is_nullable
        FROM information_schema.columns c
        JOIN information_schema.tables t
          ON t.table_schema = c.table_schema AND t.table_name = c.table_name
        WHERE c.table_schema NOT IN ('pg_catalog', 'information_schema')
          AND t.table_type = 'BASE TABLE'
        ORDER BY c.table_schema, c.table_name, c.ordinal_position
        LIMIT 1000
      `);

      const indexRes = await handle.pool.query<{
        schemaname: string;
        tablename: string;
        indexname: string;
        indexdef: string;
      }>(`
        SELECT schemaname, tablename, indexname, indexdef
        FROM pg_indexes
        WHERE schemaname NOT IN ('pg_catalog', 'information_schema')
        ORDER BY schemaname, tablename, indexname
        LIMIT 500
      `);

      const pkRes = await handle.pool.query<{
        table_schema: string;
        table_name: string;
        column_name: string;
      }>(`
        SELECT tc.table_schema, tc.table_name, kcu.column_name
        FROM information_schema.table_constraints tc
        JOIN information_schema.key_column_usage kcu
          ON tc.constraint_name = kcu.constraint_name
          AND tc.table_schema = kcu.table_schema
        WHERE tc.constraint_type = 'PRIMARY KEY'
          AND tc.table_schema NOT IN ('pg_catalog', 'information_schema')
      `);
      const pkSet = new Set(pkRes.rows.map((r) => `${r.table_schema}.${r.table_name}.${r.column_name}`));

      const rowEstimateMap = new Map<string, number>();
      try {
        const estRes = await handle.pool.query<{
          table_schema: string;
          table_name: string;
          row_estimate: string | number;
        }>(`
          SELECT n.nspname AS table_schema, c.relname AS table_name, GREATEST(c.reltuples::bigint, 0) AS row_estimate
          FROM pg_class c
          JOIN pg_namespace n ON n.oid = c.relnamespace
          WHERE c.relkind = 'r'
            AND n.nspname NOT IN ('pg_catalog', 'information_schema')
        `);
        for (const r of estRes.rows) {
          const val = Number(r.row_estimate);
          if (Number.isFinite(val) && val >= 0) {
            rowEstimateMap.set(`${r.table_schema}.${r.table_name}`, Math.trunc(val));
          }
        }
      } catch {
        // Gracefully degrade to null rowEstimate if catalog stats are restricted
      }

      const schemaMap = new Map<
        string,
        Map<
          string,
          {
            name: string;
            rowEstimate: number | null;
            columns: Array<{ name: string; dataType: string; nullable: boolean; isPrimaryKey?: boolean }>;
            indexes: Array<{ name: string; columns: string[]; unique: boolean }>;
          }
        >
      >();

      for (const row of tablesRes.rows) {
        let tables = schemaMap.get(row.table_schema);
        if (!tables) {
          tables = new Map();
          schemaMap.set(row.table_schema, tables);
        }
        let table = tables.get(row.table_name);
        if (!table) {
          const key = `${row.table_schema}.${row.table_name}`;
          table = {
            name: row.table_name,
            rowEstimate: rowEstimateMap.has(key) ? rowEstimateMap.get(key)! : null,
            columns: [],
            indexes: [],
          };
          tables.set(row.table_name, table);
        }
        table.columns.push({
          name: row.column_name,
          dataType: row.data_type,
          nullable: row.is_nullable === 'YES',
          isPrimaryKey: pkSet.has(`${row.table_schema}.${row.table_name}.${row.column_name}`),
        });
      }

      for (const idx of indexRes.rows) {
        const table = schemaMap.get(idx.schemaname)?.get(idx.tablename);
        if (!table) continue;
        const colMatch = /\(([^)]+)\)/.exec(idx.indexdef);
        const columns = colMatch ? colMatch[1].split(',').map((s) => s.trim()) : [];
        table.indexes.push({
          name: idx.indexname,
          columns,
          unique: /\bUNIQUE\b/i.test(idx.indexdef),
        });
      }

      return {
        providerKind: 'relational',
        schemas: Array.from(schemaMap.entries()).map(([name, tables]) => ({
          name,
          tables: Array.from(tables.values()),
        })),
      };
    } catch (err) {
      throw normalizeDatabaseError(err, this.id);
    }
  }

  async applyMigration(
    connection: DatabaseConnectionHandle,
    step: DatabaseMigrationStep,
    options?: { dryRun?: boolean }
  ): Promise<{ applied: boolean; durationMs: number; note?: string }> {
    const handle = connection as PostgresHandle;
    if (!step.upStatement || !step.upStatement.trim()) {
      throw new ValdevraDatabaseError(
        'DATA_VALIDATION_FAILURE',
        'SQL migration upStatement must not be empty.',
        { providerId: this.id }
      );
    }
    const started = Date.now();
    if (options?.dryRun) {
      return {
        applied: false,
        durationMs: Date.now() - started,
        note: `Dry-run validated SQL migration ${step.version} (${step.name}). No statements executed.`,
      };
    }
    assertWritableConnection(handle);
    let client: PoolClient | null = null;
    try {
      client = await handle.pool.connect();
      await client.query('BEGIN');
      await client.query('SET LOCAL statement_timeout = 60000');
      await client.query(step.upStatement);
      await client.query('COMMIT');
      return {
        applied: true,
        durationMs: Date.now() - started,
        note: `Transactional SQL migration ${step.version} committed.`,
      };
    } catch (err) {
      if (client) {
        try {
          await client.query('ROLLBACK');
        } catch {
          // ignore rollback error
        }
      }
      throw normalizeDatabaseError(err, this.id);
    } finally {
      client?.release();
    }
  }

  async createBackup(
    connection: DatabaseConnectionHandle,
    meta: { label: string; scope: DatabaseBackupRecord['scope'] }
  ): Promise<{
    verified: boolean;
    integrityHash: string | null;
    sizeBytes: number | null;
    recordCount: number | null;
    payloadJson?: string;
    note?: string;
  }> {
    const schema = await this.inspectSchema(connection);
    const payload = JSON.stringify({
      providerId: this.id,
      projectId: connection.projectId,
      scope: meta.scope,
      label: meta.label,
      capturedAt: new Date().toISOString(),
      schema,
    });
    const hash = crypto.createHash('sha256').update(payload).digest('hex');
    const tableCount = (schema.schemas ?? []).reduce((sum, s) => sum + s.tables.length, 0);
    const scopeNote =
      meta.scope === 'schema'
        ? `Schema, column, and index metadata snapshot captured (${tableCount} table(s)).`
        : `Schema/index metadata snapshot captured for requested scope "${meta.scope}" (${tableCount} table(s)). Full row-level dumps require pg_dump/managed snapshots.`;
    return {
      verified: true,
      integrityHash: hash,
      sizeBytes: Buffer.byteLength(payload, 'utf8'),
      recordCount: tableCount,
      payloadJson: payload,
      note: scopeNote,
    };
  }
}

export const postgresDatabaseProvider = new PostgresDatabaseProvider();
