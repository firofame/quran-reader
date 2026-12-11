/** An eight-pointed star in rings: the ornament that turns behind the ayah video, drawn here in the accent colour. */
function Rosette() {
	const square = (size: number, angle: number) => <rect x={-size} y={-size} width={size * 2} height={size * 2} transform={`rotate(${angle})`} />;
	return (
		<svg viewBox="-100 -100 200 200" fill="none" stroke="currentColor" strokeWidth="0.5">
			<circle r="98" /><circle r="95" />
			{square(66, 0)}{square(66, 45)}<circle r="66" />
			{square(46, 22.5)}{square(46, 67.5)}<circle r="46" />
			<circle r="24" />
		</svg>
	);
}

/** The video's backdrop behind the reader: a dawn or night sky, a drifting glow, a slowly turning rosette and a soft vignette. */
export function Sky() {
	return (
		<div className="sky" aria-hidden="true">
			<div className="sky-glow" />
			<div className="sky-rosette"><Rosette /></div>
			<div className="sky-vignette" />
		</div>
	);
}
