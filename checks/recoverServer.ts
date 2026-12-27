import {
	openSync,
	closeSync,
	fstatSync,
	readSync,
	readFileSync,
} from "node:fs";
import { recoverCopies, recoverServer } from "./serverRecovery";

import { maxBytes } from "../src/snapshots/format";

function loadArchive(path: string) {
	const fd = openSync(path, "r");
	try {
		const info = fstatSync(fd);
		if (!info.isFile() || info.size <= 28 || info.size > maxBytes + 28)
			throw Error("Invalid snapshot length or file type");
		const bytes = new Uint8Array(info.size);
		let offset = 0;
		while (offset < bytes.length) {
			const count = readSync(fd, bytes, offset, bytes.length - offset, null);
			if (!count) throw Error("Incomplete snapshot");
			offset += count;
		}
		if (fstatSync(fd).size !== info.size)
			throw Error("Snapshot changed while reading");
		return bytes;
	} finally {
		closeSync(fd);
	}
}

const [source, file, destination, replica, expected, ...extra] =
	process.argv.slice(2);
if (extra.length || (replica !== undefined && (!replica || !expected)))
	throw Error(
		"Supply a replica filename or --at followed by the expected UTC time",
	);
if (!source || !file || !destination || process.stdin.isTTY)
	throw Error(
		"Supply source, encrypted file and new local database. Pipe the key via stdin.",
	);
const key = readFileSync(0, "utf8").trim();
console.log(
	replica && replica !== "--at" && expected
		? await recoverCopies(
				source,
				key,
				expected,
				destination,
				() => loadArchive(file),
				() => loadArchive(replica),
			)
		: await recoverServer(
				loadArchive(file),
				key,
				source,
				destination,
				expected,
			),
);
