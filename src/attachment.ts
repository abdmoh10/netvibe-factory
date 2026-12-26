import { z } from "zod";
export const attachmentLimit = 65536;
const starts = { pdf: "%PDF-", png: "\x89PNG\r\n\x1a\n", jpg: "\xff\xd8\xff" };
export const attachment = z
	.strictObject({
		type: z.enum(["pdf", "png", "jpg"]),
		data: z
			.string()
			.min(4)
			.max(4 * Math.ceil(attachmentLimit / 3)),
	})
	.refine(({ type, data }) => {
		if (data.length > 4 * Math.ceil(attachmentLimit / 3)) return false;
		try {
			const bytes = atob(data);
			return (
				bytes.length <= attachmentLimit &&
				bytes.startsWith(starts[type]) &&
				btoa(bytes) === data
			);
		} catch {
			return false;
		}
	});
export async function readAttachment(file: File) {
	if (!file.size || file.size > attachmentLimit) throw Error("invalidReport");
	const type = file.name.split(".").pop()?.toLowerCase();
	let bytes = "";
	for (const value of new Uint8Array(await file.arrayBuffer()))
		bytes += String.fromCharCode(value);
	const result = attachment.safeParse({
		type: type === "jpeg" ? "jpg" : type,
		data: btoa(bytes),
	});
	if (!result.success) throw Error("invalidReport");
	return result.data;
}
export function downloadAttachment(value: unknown, id: string) {
	const file = attachment.parse(value);
	const bytes = Uint8Array.from(atob(file.data), (s) => s.charCodeAt(0));
	const link = document.createElement("a");
	link.href = URL.createObjectURL(
		new Blob([bytes], { type: "application/octet-stream" }),
	);
	link.download = `report-${id}.${file.type}`;
	document.body.appendChild(link);
	link.click();
	link.remove();
	setTimeout(() => URL.revokeObjectURL(link.href), 60000);
}
