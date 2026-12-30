import { DatabaseSync } from "node:sqlite";
import { pathToFileURL } from "node:url";
import { migrate } from "./serverRecovery";

// Emit a single read-only statement. The expected definitions are encoded so
// trigger bodies cannot be mistaken for standalone statements by a SQL console.
export function schemaPreflight() {
	const reference = new DatabaseSync(":memory:");
	try {
		migrate(reference);
		const rows = reference.prepare(
			"SELECT type, name, sql FROM sqlite_schema WHERE sql IS NOT NULL ORDER BY type, name",
		).all();
		if (rows.length === 0) throw Error("Missing Factory reference schema");
		const encoded = rows.map(({type, name, sql}) => {
			if (typeof sql !== "string" || !/^[a-z_]+$/.test(String(name)) ||
				!["index","table","trigger","view"].includes(String(type)))
				throw Error("Unexpected reference object");
			const hex = Buffer.from(sql.replaceAll("\r\n","\n")).toString("hex").toUpperCase();
			return `('${type}','${name}','${hex}')`;
		});
		return `WITH expected(kind,object_name,definition) AS (VALUES ${encoded.join(",")}),
actual AS (
 SELECT type AS kind, name AS object_name,
 hex(replace(sql,char(13)||char(10),char(10))) AS definition
 FROM sqlite_schema WHERE sql IS NOT NULL AND name NOT GLOB 'sqlite_*'
 AND NOT (type='table' AND name IN ('_cf_KV','_cf_METADATA','d1_migrations'))
),
comparison AS (
 SELECT e.kind, e.object_name,
 CASE WHEN a.object_name IS NULL THEN 'missing'
 WHEN e.definition=a.definition THEN 'match' ELSE 'changed' END AS result
 FROM expected e LEFT JOIN actual a USING(kind,object_name)
 UNION ALL
 SELECT a.kind,a.object_name,'unexpected' FROM actual a
 LEFT JOIN expected e USING(kind,object_name) WHERE e.object_name IS NULL
)
SELECT kind,object_name,result FROM comparison ORDER BY kind,object_name`.replaceAll("\n"," ");
	} finally {
		reference.close();
	}
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href)
	console.log(schemaPreflight());
