// Minimal D1-compatible shim over node:sqlite for local testing
import { DatabaseSync } from 'node:sqlite';

export function makeD1(schemaSql, seedSql) {
  const db = new DatabaseSync(':memory:');
  db.exec(schemaSql);
  db.exec(seedSql);
  const conv = (args) => args.map((a) => (a === undefined ? null : typeof a === 'boolean' ? (a ? 1 : 0) : a));
  class Stmt {
    constructor(sql, args = []) { this.sql = sql; this.args = args; }
    bind(...args) { return new Stmt(this.sql, conv(args)); }
    async first() { const r = db.prepare(this.sql).get(...this.args); return r ? { ...r } : null; }
    async all() { return { results: db.prepare(this.sql).all(...this.args).map((r) => ({ ...r })) }; }
    async run() { const r = db.prepare(this.sql).run(...this.args); return { meta: r }; }
  }
  return {
    raw: db,
    prepare: (sql) => new Stmt(sql),
    batch: async (stmts) => Promise.all(stmts.map((s) => (/^\s*SELECT/i.test(s.sql) ? s.all() : s.run()))),
  };
}
