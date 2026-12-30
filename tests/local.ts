import { readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { api } from "../src/api";
export function local(db = new DatabaseSync(":memory:"), staff?: {uid:string;email:string}) {
	db.exec(readFileSync("migrations/0001_factory.sql", "utf8"));
	db.exec(readFileSync("migrations/0002_setup.sql", "utf8"));
	db.exec(readFileSync("migrations/0003_billing.sql", "utf8"));
	db.exec(
		"INSERT INTO reviewers VALUES ('reviewer'); INSERT INTO offers VALUES ('sample','Demo',1,10000,1)",
	);
	for (const industry of ["bakery", "mill", "dairy"]) {
		db.prepare("INSERT INTO sites VALUES (?,?,?)").run(
			"demo",
			industry,
			industry,
		);
		for (const role of ["owner", "store", "operator", "quality", "sales"])
			db.prepare("INSERT INTO members VALUES (?,?,?,?)").run(
				role,
				"demo",
				industry,
				role,
			);
	}
	db.exec(
		"INSERT INTO sites VALUES ('other','bakery','mill'),('demo','private','bakery');INSERT INTO members VALUES ('other','other','bakery','owner')",
	);
	return api(
		{
			async query(sql, ...args) {
				return db.prepare(sql).all(...args);
			},
		},
		async (auth) => {
			const uid = auth.replace(/^Bearer /, "");
			if(staff && uid===staff.uid)return {...staff,staff:true};
			return { uid, email: `${uid}@example.org` };
		},
	);
}
