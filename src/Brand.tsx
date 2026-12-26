import { logo } from "./logo";
export function Brand({ title }: { title: string }) {
	return (
		<div className="brand">
			<img
				width="448"
				height="448"
				src={logo}
				alt="NetVibe Digital Solutions"
			/>
			<span>{title}</span>
			<svg aria-hidden="true" viewBox="0 0 480 124" preserveAspectRatio="none">
				<defs>
					<pattern
						id="windows"
						width="18"
						height="16"
						patternUnits="userSpaceOnUse"
					>
						<path d="M3 4h10v7H3Z" fill="#31d8ff" opacity=".48" />
					</pattern>
					<linearGradient id="factory" x2="0" y2="1">
						<stop stopColor="#1568be" />
						<stop offset="1" stopColor="#072150" />
					</linearGradient>
				</defs>
				<circle cx="355" cy="76" r="62" fill="#0872de" opacity=".24" />
				<circle cx="355" cy="76" r="48" fill="#0c9bf9" opacity=".27" />
				<path
					fill="#0a315f"
					d="M0 71h30V45h32v26h34V29q21-22 42 0v45h17V52h30v29h47V35h21v34h94V54h25v19h32V36h12v39h64v49H0Z"
				/>
				<path
					fill="url(#factory)"
					stroke="#277fc6"
					d="M-1 125V91l76-32v32l79-32v32l80-32v32h49V44h10V11h15v33h9v47h15V35h12v56h19V73h76v20h42v32Z"
				/>
				<path fill="url(#windows)" d="M11 95h259v24H11zm364-14h55v36h-55z" />
				<path
					stroke="#37e4ff"
					strokeWidth="3"
					d="M293 13h15m24 24h12M0 91l75-32m0 32 79-32m0 32 80-32"
				/>
			</svg>
		</div>
	);
}
const paths: Record<string, string> = {
	archive: "M3 4h18v5H3ZM5 9v11h14V9M9 13h6",
	receive: "M3 14v6h18v-6M12 3v12m-5-5 5 5 5-5",
	make: "M3 21V4h4v9l7-5v5l7-5v13ZM7 17h1m4 0h1m4 0h1",
	release: "M3 12l6 6L21 5",
	reject: "M5 5l14 14M19 5 5 19",
	sell: "M3 4h3l3 12h10l2-9H7m3 13h1m7 0h1",
	expense: "M4 5h16v14H4ZM8 12h8",
	payment: "M3 5h18v14H3ZM3 10h18M7 15h3",
	recipe: "M5 3h14v18H5ZM9 8h6m-6 4h6m-6 4h3",
	pack: "M3 7l9-5 9 5v10l-9 5-9-5ZM3 7l9 5 9-5m-9 5v10",
};
export function ActionIcon({ name }: { name: string }) {
	return (
		<svg
			aria-hidden="true"
			width="22"
			height="22"
			viewBox="0 0 24 24"
			fill="none"
			stroke="currentColor"
			strokeWidth="1.9"
			strokeLinecap="round"
			strokeLinejoin="round"
		>
			<path d={paths[name]} />
		</svg>
	);
}
