// Firebase password accounts use this reserved, non-deliverable namespace.
export const staffSuffix = "@staff.netvibefactory.invalid";
export function staffAddress(username: string) {
	const name = username.trim().toLowerCase();
	if (!/^[a-z0-9][a-z0-9_-]{2,31}$/.test(name)) throw Error("staffName");
	return name + staffSuffix;
}
export function staffName(email: string) {
	if (!email.endsWith(staffSuffix)) return "";
	const name = email.slice(0, -staffSuffix.length);
	return /^[a-z0-9][a-z0-9_-]{2,31}$/.test(name) ? name : "";
}
