/** El gancho y las marcas viajan juntos. La cinta se recoge detrás de la carcasa. */
export function Flexometro() {
  return (
    <div className="flexometro" aria-hidden="true">
      <div className="flexometro-guia">
        <div className="flexometro-cinta">
          {Array.from({ length: 10 }, (_, i) => (
            <span key={i}>{10 - i}</span>
          ))}
        </div>
      </div>
      <svg width="60" height="54" viewBox="0 0 60 54" fill="none">
        <defs>
          <linearGradient id="goma" x2="0" y2="1">
            <stop stopColor="#425971" />
            <stop offset="1" stopColor="#091928" />
          </linearGradient>
          <linearGradient id="plastica" x2="0" y2="1">
            <stop stopColor="#ffec54" />
            <stop offset="1" stopColor="#f5ad00" />
          </linearGradient>
        </defs>
        <path d="M2 25Q2 2 26 2h6q20 0 23 19l3 24q0 7-7 7H10Q2 52 2 44Z" fill="url(#goma)" stroke="#647991" />
        <path d="M7 26C7-1 47-1 50 23l3 19q0 4-5 4H13q-6 0-6-6Z" fill="url(#plastica)" />
        <path d="M40 5q9 2 12 13l-5 1q-2-8-9-10Z" fill="#ed3b31" stroke="#102437" strokeWidth="1.5" />
        <circle cx="28" cy="26" r="15" fill="#132a43" stroke="#fff1a0" />
        <g className="flexometro-eje">
          <circle cx="28" cy="26" r="11.5" stroke="#f24d3c" strokeWidth="3" strokeDasharray="15 3.064" />
          <path d="M30 17 21 27h6l-2 8 10-11h-6Z" fill="#ffdf08" />
        </g>
        <path d="M8 47h34M56 32v10" stroke="#0b1828" strokeWidth="3" strokeLinecap="round" />
      </svg>
    </div>
  )
}
