
"use client";

export function AnimatedBrandLogo() {
  return (
    <div className="animated-brand">
      <svg
        className="animated-brand__svg"
        viewBox="0 0 620 190"
        role="img"
        aria-label="INtrack — Academic internship management"
        xmlns="http://www.w3.org/2000/svg"
      >
        <defs>
          <linearGradient id="intrack-pink" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#ff9bc8" />
            <stop offset="48%" stopColor="#f12d91" />
            <stop offset="100%" stopColor="#b80d68" />
          </linearGradient>

          <linearGradient id="intrack-ribbon" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#ffb1d5" />
            <stop offset="55%" stopColor="#ed278b" />
            <stop offset="100%" stopColor="#a90b61" />
          </linearGradient>

          <filter id="intrack-glow" x="-50%" y="-50%" width="200%" height="200%">
            <feGaussianBlur stdDeviation="5" result="blur" />
            <feMerge>
              <feMergeNode in="blur" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
        </defs>

        {/* Orbit */}
        <path
          className="animated-brand__orbit"
          d="M145 133 C65 177 8 147 54 91 C83 55 137 27 177 30"
          fill="none"
          stroke="url(#intrack-ribbon)"
          strokeWidth="8"
          strokeLinecap="round"
        />

        {/* Human figure */}
        <circle
          className="animated-brand__head"
          cx="91"
          cy="48"
          r="17"
          fill="url(#intrack-pink)"
        />

        <path
          className="animated-brand__body"
          d="M78 76 C66 78 61 90 61 105 L58 135 C57 146 72 150 79 140 L91 105"
          fill="url(#intrack-pink)"
        />

        {/* Flowing ribbon / N-inspired movement */}
        <path
          className="animated-brand__ribbon"
          d="M79 82 C107 91 120 133 145 132 C166 131 163 101 181 76"
          fill="none"
          stroke="url(#intrack-ribbon)"
          strokeWidth="20"
          strokeLinecap="round"
        />

        {/* Upper orbit sweep */}
        <path
          className="animated-brand__sweep"
          d="M119 55 C157 8 207 16 190 57"
          fill="none"
          stroke="url(#intrack-ribbon)"
          strokeWidth="5"
          strokeLinecap="round"
        />

        {/* Sparkle */}
        <path
          className="animated-brand__sparkle"
          d="M202 24 L208 38 L222 44 L208 50 L202 64 L196 50 L182 44 L196 38 Z"
          fill="#ff8bc1"
          filter="url(#intrack-glow)"
        />

        {/* Wordmark */}
        <g className="animated-brand__wordmark">
          <text
            x="235"
            y="112"
            fontSize="91"
            fontWeight="850"
            letterSpacing="-5"
            fill="url(#intrack-pink)"
          >
            IN
          </text>

          <text
            x="333"
            y="112"
            fontSize="91"
            fontWeight="750"
            letterSpacing="-5"
            fill="#fff7fb"
          >
            track
          </text>
        </g>

        {/* Underline */}
        <path
          className="animated-brand__underline"
          d="M237 130 H568 L580 122"
          fill="none"
          stroke="url(#intrack-pink)"
          strokeWidth="5"
          strokeLinecap="round"
        />

        <path
          className="animated-brand__underline-accent"
          d="M586 126 L594 120 M597 129 L605 123"
          stroke="#ec3a96"
          strokeWidth="4"
          strokeLinecap="round"
        />
      </svg>

      <p className="animated-brand__tagline">
        Academic internship management
      </p>
    </div>
  );
}
