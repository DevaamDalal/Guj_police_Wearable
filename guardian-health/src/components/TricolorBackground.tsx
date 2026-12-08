export const TricolorBackground = () => (
  <svg
    className="absolute inset-0 w-full h-full pointer-events-none"
    viewBox="0 0 1440 900"
    preserveAspectRatio="xMidYMid slice"
    xmlns="http://www.w3.org/2000/svg"
  >
    <defs>
      <pattern id="dots" x="0" y="0" width="20" height="20" patternUnits="userSpaceOnUse">
        <circle cx="2" cy="2" r="1" fill="rgba(255,255,255,0.1)"/>
      </pattern>
      <clipPath id="left-clip">
         <path d="M0,0 L540,0 C540,0 750,250 600,550 C450,850 500,900 500,900 L0,900 Z" />
      </clipPath>
    </defs>

    {/* Base Background */}
    <rect width="1440" height="900" fill="#F8FAFC" />

    {/* Dark Blue Left Curve Section */}
    <path
      d="M0,0 L540,0 C540,0 750,250 600,550 C450,850 500,900 500,900 L0,900 Z"
      fill="#2A2359"
    />
    
    {/* Dots Pattern Overlay on Left Section */}
    <rect width="1440" height="900" fill="url(#dots)" clipPath="url(#left-clip)" />

    {/* Saffron Ribbon */}
    <path
      d="M580,250 C700,250 850,350 1100,300 C1350,250 1440,320 1440,350 L1440,200 C1300,150 1100,100 850,150 C600,200 580,250 580,250 Z"
      fill="#FF9933"
    />

    {/* Green Ribbon */}
    <path
      d="M480,850 C600,800 900,600 1200,700 C1440,780 1440,900 1440,900 L500,900 Z"
      fill="#138808"
    />
    
    {/* White accent curve */}
    <path
      d="M600,550 C650,450 850,450 1100,400 C1350,350 1440,400 1440,400 L1440,350 C1250,300 900,350 600,550 Z"
      fill="#FFFFFF"
      opacity="0.6"
    />
  </svg>
);
