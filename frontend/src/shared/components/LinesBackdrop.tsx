// Liniile de fundal ca în videoul din hero: linii verticale punctate și arce mari, foarte discrete.
// `slice` păstrează arcele rotunde indiferent de forma ecranului.
export default function LinesBackdrop({ className = "" }: { className?: string }) {
    const line = "rgba(245,245,240,0.12)";
    return (
        <svg
            aria-hidden="true"
            viewBox="0 0 1000 600"
            preserveAspectRatio="xMidYMax slice"
            className={`pointer-events-none absolute inset-0 size-full ${className}`}
        >
            <g stroke={line} strokeWidth="1" fill="none" vectorEffect="non-scaling-stroke">
                {/* linii verticale punctate, la aceleași poziții ca în video */}
                {[34, 301, 692, 958].map(x => (
                    <line key={x} x1={x} y1="0" x2={x} y2="600" strokeDasharray="5 6" vectorEffect="non-scaling-stroke" />
                ))}
                {/* arce mari, centrate jos */}
                <circle cx="500" cy="640" r="430" vectorEffect="non-scaling-stroke" />
                <circle cx="500" cy="640" r="640" vectorEffect="non-scaling-stroke" strokeDasharray="2 7" />
                <circle cx="500" cy="640" r="860" vectorEffect="non-scaling-stroke" />
            </g>
        </svg>
    );
}
