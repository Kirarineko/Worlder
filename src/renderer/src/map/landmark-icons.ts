export interface LandmarkIconDefinition {
  id: string;
  name: string;
  node: unknown[];
}

export interface LandmarkIconGroup {
  id: string;
  label: string;
  iconIds: string[];
}

export const LANDMARK_ICONS: Record<string, LandmarkIconDefinition> = {
  "castle": {
    id: "castle",
    name: "Castle",
    node: [["path",{"d":"M10 5V3","key":"1y54qe"}],["path",{"d":"M14 5V3","key":"m6isi"}],["path",{"d":"M15 21v-3a3 3 0 0 0-6 0v3","key":"lbp5hj"}],["path",{"d":"M18 3v8","key":"2ollhf"}],["path",{"d":"M18 5H6","key":"98imr9"}],["path",{"d":"M22 11H2","key":"1lmjae"}],["path",{"d":"M22 9v10a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V9","key":"1rly83"}],["path",{"d":"M6 3v8","key":"csox7g"}]]
  },
  "landmark": {
    id: "landmark",
    name: "Landmark",
    node: [["path",{"d":"M10 18v-7","key":"wt116b"}],["path",{"d":"M11.119 2.205a2 2 0 0 1 1.762 0l7.84 3.846A.5.5 0 0 1 20.5 7h-17a.5.5 0 0 1-.22-.949z","key":"yxxwt6"}],["path",{"d":"M14 18v-7","key":"vav6t3"}],["path",{"d":"M18 18v-7","key":"aexdmj"}],["path",{"d":"M3 22h18","key":"8prr45"}],["path",{"d":"M6 18v-7","key":"1ivflk"}]]
  },
  "mountain": {
    id: "mountain",
    name: "Mountain",
    node: [["path",{"d":"m8 3 4 8 5-5 5 15H2L8 3z","key":"otkl63"}]]
  },
  "mountain-snow": {
    id: "mountain-snow",
    name: "MountainSnow",
    node: [["path",{"d":"m8 3 4 8 5-5 5 15H2L8 3z","key":"otkl63"}],["path",{"d":"M4.14 15.08c2.62-1.57 5.24-1.43 7.86.42 2.74 1.94 5.49 2 8.23.19","key":"1pvmmp"}]]
  },
  "trees": {
    id: "trees",
    name: "Trees",
    node: [["path",{"d":"M10 10v.2A3 3 0 0 1 8.9 16H5a3 3 0 0 1-1-5.8V10a3 3 0 0 1 6 0Z","key":"1l6gj6"}],["path",{"d":"M7 16v6","key":"1a82de"}],["path",{"d":"M13 19v3","key":"13sx9i"}],["path",{"d":"M12 19h8.3a1 1 0 0 0 .7-1.7L18 14h.3a1 1 0 0 0 .7-1.7L16 9h.2a1 1 0 0 0 .8-1.7L13 3l-1.4 1.5","key":"1sj9kv"}]]
  },
  "tree-pine": {
    id: "tree-pine",
    name: "TreePine",
    node: [["path",{"d":"m17 14 3 3.3a1 1 0 0 1-.7 1.7H4.7a1 1 0 0 1-.7-1.7L7 14h-.3a1 1 0 0 1-.7-1.7L9 9h-.2A1 1 0 0 1 8 7.3L12 3l4 4.3a1 1 0 0 1-.8 1.7H15l3 3.3a1 1 0 0 1-.7 1.7H17Z","key":"cpyugq"}],["path",{"d":"M12 22v-3","key":"kmzjlo"}]]
  },
  "ship": {
    id: "ship",
    name: "Ship",
    node: [["path",{"d":"M12 2v2","key":"tus03m"}],["path",{"d":"M12 9.189V13","key":"yp40p3"}],["path",{"d":"M19 12V6a2 2 0 00-2-2H7a2 2 0 00-2 2v6","key":"1wcigf"}],["path",{"d":"M19.38 19A11.6 11.6 0 0021 13l-8.188-3.639a2 2 0 00-1.624 0L3 13.001a11.6 11.6 0 002.81 7.76","key":"1kdp0u"}],["path",{"d":"M2 20c.6.5 1.2 1 2.5 1 2.5 0 2.5-2 5-2 1.3 0 1.9.5 2.5 1s1.2 1 2.5 1c2.5 0 2.5-2 5-2 1.3 0 1.9.5 2.5 1","key":"1l8w7g"}]]
  },
  "anchor": {
    id: "anchor",
    name: "Anchor",
    node: [["path",{"d":"M12 6v16","key":"nqf5sj"}],["path",{"d":"m19 13 2-1a9 9 0 0 1-18 0l2 1","key":"y7qv08"}],["path",{"d":"M9 11h6","key":"1fldmi"}],["circle",{"cx":"12","cy":"4","r":"2","key":"muu5ef"}]]
  },
  "tent": {
    id: "tent",
    name: "Tent",
    node: [["path",{"d":"M3.5 21 14 3","key":"1szst5"}],["path",{"d":"M20.5 21 10 3","key":"1310c3"}],["path",{"d":"M15.5 21 12 15l-3.5 6","key":"1ddtfw"}],["path",{"d":"M2 21h20","key":"1nyx9w"}]]
  },
  "house": {
    id: "house",
    name: "House",
    node: [["path",{"d":"M15 21v-8a1 1 0 0 0-1-1h-4a1 1 0 0 0-1 1v8","key":"5wwlr5"}],["path",{"d":"M3 10a2 2 0 0 1 .709-1.528l7-6a2 2 0 0 1 2.582 0l7 6A2 2 0 0 1 21 10v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z","key":"r6nss1"}]]
  },
  "church": {
    id: "church",
    name: "Church",
    node: [["path",{"d":"M10 9h4","key":"u4k05v"}],["path",{"d":"M12 7v5","key":"ma6bk"}],["path",{"d":"M14 21v-3a2 2 0 0 0-4 0v3","key":"1rgiei"}],["path",{"d":"m18 9 3.52 2.147a1 1 0 0 1 .48.854V19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2v-6.999a1 1 0 0 1 .48-.854L6 9","key":"flvdwo"}],["path",{"d":"M6 21V7a1 1 0 0 1 .376-.782l5-3.999a1 1 0 0 1 1.249.001l5 4A1 1 0 0 1 18 7v14","key":"a5i0n2"}]]
  },
  "tower-control": {
    id: "tower-control",
    name: "TowerControl",
    node: [["path",{"d":"M18.2 12.27 20 6H4l1.8 6.27a1 1 0 0 0 .95.73h10.5a1 1 0 0 0 .96-.73Z","key":"1pledb"}],["path",{"d":"M8 13v9","key":"hmv0ci"}],["path",{"d":"M16 22v-9","key":"ylnf1u"}],["path",{"d":"m9 6 1 7","key":"dpdgam"}],["path",{"d":"m15 6-1 7","key":"ls7zgu"}],["path",{"d":"M12 6V2","key":"1pj48d"}],["path",{"d":"M13 2h-2","key":"mj6ths"}]]
  },
  "ferris-wheel": {
    id: "ferris-wheel",
    name: "FerrisWheel",
    node: [["circle",{"cx":"12","cy":"12","r":"2","key":"1c9p78"}],["path",{"d":"M12 2v4","key":"3427ic"}],["path",{"d":"m6.8 15-3.5 2","key":"hjy98k"}],["path",{"d":"m20.7 7-3.5 2","key":"f08gto"}],["path",{"d":"M6.8 9 3.3 7","key":"1aevh4"}],["path",{"d":"m20.7 17-3.5-2","key":"1liqo3"}],["path",{"d":"m9 22 3-8 3 8","key":"wees03"}],["path",{"d":"M8 22h8","key":"rmew8v"}],["path",{"d":"M18 18.7a9 9 0 1 0-12 0","key":"dhzg4g"}]]
  },
  "library": {
    id: "library",
    name: "Library",
    node: [["path",{"d":"m16 6 4 14","key":"ji33uf"}],["path",{"d":"M12 6v14","key":"1n7gus"}],["path",{"d":"M8 8v12","key":"1gg7y9"}],["path",{"d":"M4 4v16","key":"6qkkli"}]]
  },
  "school": {
    id: "school",
    name: "School",
    node: [["path",{"d":"M14 21v-3a2 2 0 0 0-4 0v3","key":"1rgiei"}],["path",{"d":"M18 4.933V21","key":"tjwmp4"}],["path",{"d":"m4 6 7.106-3.79a2 2 0 0 1 1.788 0L20 6","key":"zywc2d"}],["path",{"d":"m6 11-3.52 2.147a1 1 0 0 0-.48.854V19a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-5a1 1 0 0 0-.48-.853L18 11","key":"1d4ql0"}],["path",{"d":"M6 4.933V21","key":"1ufz1j"}],["circle",{"cx":"12","cy":"9","r":"2","key":"1092wv"}]]
  },
  "hospital": {
    id: "hospital",
    name: "Hospital",
    node: [["path",{"d":"M12 7v4","key":"xawao1"}],["path",{"d":"M14 21v-3a2 2 0 0 0-4 0v3","key":"1rgiei"}],["path",{"d":"M14 9h-4","key":"1w2s2s"}],["path",{"d":"M18 11h2a2 2 0 0 1 2 2v6a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2v-9a2 2 0 0 1 2-2h2","key":"1tthqt"}],["path",{"d":"M18 21V5a2 2 0 0 0-2-2H8a2 2 0 0 0-2 2v16","key":"dw4p4i"}]]
  },
  "factory": {
    id: "factory",
    name: "Factory",
    node: [["path",{"d":"M12 16h.01","key":"1drbdi"}],["path",{"d":"M16 16h.01","key":"1f9h7w"}],["path",{"d":"M3 19a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V8.5a.5.5 0 0 0-.769-.422l-4.462 2.844A.5.5 0 0 1 15 10.5v-2a.5.5 0 0 0-.769-.422L9.77 10.922A.5.5 0 0 1 9 10.5V5a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2z","key":"1iv0i2"}],["path",{"d":"M8 16h.01","key":"18s6g9"}]]
  },
  "warehouse": {
    id: "warehouse",
    name: "Warehouse",
    node: [["path",{"d":"M18 21V10a1 1 0 0 0-1-1H7a1 1 0 0 0-1 1v11","key":"pb2vm6"}],["path",{"d":"M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V8a2 2 0 0 1 1.132-1.803l7.95-3.974a2 2 0 0 1 1.837 0l7.948 3.974A2 2 0 0 1 22 8z","key":"doq5xv"}],["path",{"d":"M6 13h12","key":"yf64js"}],["path",{"d":"M6 17h12","key":"1jwigz"}]]
  },
  "store": {
    id: "store",
    name: "Store",
    node: [["path",{"d":"M15 21v-5a1 1 0 0 0-1-1h-4a1 1 0 0 0-1 1v5","key":"slp6dd"}],["path",{"d":"M17.774 10.31a1.12 1.12 0 0 0-1.549 0 2.5 2.5 0 0 1-3.451 0 1.12 1.12 0 0 0-1.548 0 2.5 2.5 0 0 1-3.452 0 1.12 1.12 0 0 0-1.549 0 2.5 2.5 0 0 1-3.77-3.248l2.889-4.184A2 2 0 0 1 7 2h10a2 2 0 0 1 1.653.873l2.895 4.192a2.5 2.5 0 0 1-3.774 3.244","key":"o0xfot"}],["path",{"d":"M4 10.95V19a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-8.05","key":"wn3emo"}]]
  },
  "hotel": {
    id: "hotel",
    name: "Hotel",
    node: [["path",{"d":"M10 22v-6.57","key":"1wmca3"}],["path",{"d":"M12 11h.01","key":"z322tv"}],["path",{"d":"M12 7h.01","key":"1ivr5q"}],["path",{"d":"M14 15.43V22","key":"1q2vjd"}],["path",{"d":"M15 16a5 5 0 0 0-6 0","key":"o9wqvi"}],["path",{"d":"M16 11h.01","key":"xkw8gn"}],["path",{"d":"M16 7h.01","key":"1kdx03"}],["path",{"d":"M8 11h.01","key":"1dfujw"}],["path",{"d":"M8 7h.01","key":"1vti4s"}],["rect",{"x":"4","y":"2","width":"16","height":"20","rx":"2","key":"1uxh74"}]]
  },
  "coffee": {
    id: "coffee",
    name: "Coffee",
    node: [["path",{"d":"M10 2v2","key":"7u0qdc"}],["path",{"d":"M14 2v2","key":"6buw04"}],["path",{"d":"M16 8a1 1 0 0 1 1 1v8a4 4 0 0 1-4 4H7a4 4 0 0 1-4-4V9a1 1 0 0 1 1-1h14a4 4 0 1 1 0 8h-1","key":"pwadti"}],["path",{"d":"M6 2v2","key":"colzsn"}]]
  },
  "utensils": {
    id: "utensils",
    name: "Utensils",
    node: [["path",{"d":"M3 2v7c0 1.1.9 2 2 2h4a2 2 0 0 0 2-2V2","key":"cjf0a3"}],["path",{"d":"M7 2v20","key":"1473qp"}],["path",{"d":"M21 15V2a5 5 0 0 0-5 5v6c0 1.1.9 2 2 2h3Zm0 0v7","key":"j28e5"}]]
  },
  "bridge": {
    id: "bridge",
    name: "Bridge",
    node: [["path",{"d":"M10 9.728V16","key":"o67grx"}],["path",{"d":"M14 9.728V16","key":"podb55"}],["path",{"d":"M18 20V4","key":"o2hl4u"}],["path",{"d":"m22 11-4-4A7.5 7.5 0 0 1 6 7l-4 4","key":"uc7s7"}],["path",{"d":"M22 16H2","key":"142mmy"}],["path",{"d":"M6 20V4","key":"1w1bmo"}]]
  },
  "dam": {
    id: "dam",
    name: "Dam",
    node: [["path",{"d":"M11 11.31c1.17.56 1.54 1.69 3.5 1.69 2.5 0 2.5-2 5-2 1.3 0 1.9.5 2.5 1","key":"157kva"}],["path",{"d":"M11.75 18c.35.5 1.45 1 2.75 1 2.5 0 2.5-2 5-2 1.3 0 1.9.5 2.5 1","key":"d7q6m6"}],["path",{"d":"M2 10h4","key":"l0bgd4"}],["path",{"d":"M2 14h4","key":"1gsvsf"}],["path",{"d":"M2 18h4","key":"1bu2t1"}],["path",{"d":"M2 6h4","key":"aawbzj"}],["path",{"d":"M7 3a1 1 0 0 0-1 1v16a1 1 0 0 0 1 1h4a1 1 0 0 0 1-1L10 4a1 1 0 0 0-1-1z","key":"pr6s65"}]]
  },
  "wind": {
    id: "wind",
    name: "Wind",
    node: [["path",{"d":"M12.8 19.6A2 2 0 1 0 14 16H2","key":"148xed"}],["path",{"d":"M17.5 8a2.5 2.5 0 1 1 2 4H2","key":"1u4tom"}],["path",{"d":"M9.8 4.4A2 2 0 1 1 11 8H2","key":"75valh"}]]
  },
  "snowflake": {
    id: "snowflake",
    name: "Snowflake",
    node: [["path",{"d":"m10 20-1.25-2.5L6 18","key":"18frcb"}],["path",{"d":"M10 4 8.75 6.5 6 6","key":"7mghy3"}],["path",{"d":"m14 20 1.25-2.5L18 18","key":"1chtki"}],["path",{"d":"m14 4 1.25 2.5L18 6","key":"1b4wsy"}],["path",{"d":"m17 21-3-6h-4","key":"15hhxa"}],["path",{"d":"m17 3-3 6 1.5 3","key":"11697g"}],["path",{"d":"M2 12h6.5L10 9","key":"kv9z4n"}],["path",{"d":"m20 10-1.5 2 1.5 2","key":"1swlpi"}],["path",{"d":"M22 12h-6.5L14 15","key":"1mxi28"}],["path",{"d":"m4 10 1.5 2L4 14","key":"k9enpj"}],["path",{"d":"m7 21 3-6-1.5-3","key":"j8hb9u"}],["path",{"d":"m7 3 3 6h4","key":"1otusx"}]]
  },
  "gem": {
    id: "gem",
    name: "Gem",
    node: [["path",{"d":"M10.5 3 8 9l4 13 4-13-2.5-6","key":"b3dvk1"}],["path",{"d":"M17 3a2 2 0 0 1 1.6.8l3 4a2 2 0 0 1 .013 2.382l-7.99 10.986a2 2 0 0 1-3.247 0l-7.99-10.986A2 2 0 0 1 2.4 7.8l2.998-3.997A2 2 0 0 1 7 3z","key":"7w4byz"}],["path",{"d":"M2 9h20","key":"16fsjt"}]]
  },
  "crown": {
    id: "crown",
    name: "Crown",
    node: [["path",{"d":"M11.562 3.266a.5.5 0 0 1 .876 0L15.39 8.87a1 1 0 0 0 1.516.294L21.183 5.5a.5.5 0 0 1 .798.519l-2.834 10.246a1 1 0 0 1-.956.734H5.81a1 1 0 0 1-.957-.734L2.02 6.02a.5.5 0 0 1 .798-.519l4.276 3.664a1 1 0 0 0 1.516-.294z","key":"1vdc57"}],["path",{"d":"M5 21h14","key":"11awu3"}]]
  },
  "flag": {
    id: "flag",
    name: "Flag",
    node: [["path",{"d":"M4 22V4a1 1 0 0 1 .4-.8A6 6 0 0 1 8 2c3 0 5 2 7.333 2q2 0 3.067-.8A1 1 0 0 1 20 4v10a1 1 0 0 1-.4.8A6 6 0 0 1 16 16c-3 0-5-2-8-2a6 6 0 0 0-4 1.528","key":"1jaruq"}]]
  },
  "theater": {
    id: "theater",
    name: "Theater",
    node: [["path",{"d":"M2 10s3-3 3-8","key":"3xiif0"}],["path",{"d":"M22 10s-3-3-3-8","key":"ioaa5q"}],["path",{"d":"M10 2c0 4.4-3.6 8-8 8","key":"16fkpi"}],["path",{"d":"M14 2c0 4.4 3.6 8 8 8","key":"b9eulq"}],["path",{"d":"M2 10s2 2 2 5","key":"1au1lb"}],["path",{"d":"M22 10s-2 2-2 5","key":"qi2y5e"}],["path",{"d":"M8 15h8","key":"45n4r"}],["path",{"d":"M2 22v-1a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v1","key":"1vsc2m"}],["path",{"d":"M14 22v-1a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v1","key":"hrha4u"}]]
  },
  "fuel": {
    id: "fuel",
    name: "Fuel",
    node: [["path",{"d":"M14 13h2a2 2 0 0 1 2 2v2a2 2 0 0 0 4 0v-6.998a2 2 0 0 0-.59-1.42L18 5","key":"1wtuz0"}],["path",{"d":"M14 21V5a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v16","key":"e09ifn"}],["path",{"d":"M2 21h13","key":"1x0fut"}],["path",{"d":"M3 9h11","key":"1p7c0w"}]]
  },
  "lighthouse": {
    id: "lighthouse",
    name: "Lighthouse",
    node: [["path",{"d":"M12 3V2","key":"ar7q03"}],["path",{"d":"M16.066 16.865 7 22l2-11V6a3 3 0 016 0v5l2 11","key":"1945zj"}],["path",{"d":"m19.792 4.5.866-.5","key":"nm0czm"}],["path",{"d":"m19.797 13.5.866.5","key":"1ywzlr"}],["path",{"d":"M21 9h1","key":"oh5ys"}],["path",{"d":"M3 9H2","key":"1fr1tj"}],["path",{"d":"m4.203 13.5-.866.5","key":"oyimbp"}],["path",{"d":"M4.208 4.5 3.342 4","key":"lkiptw"}],["path",{"d":"M5.5 22h13","key":"1mvt70"}],["path",{"d":"m7.932 16.875 7.377-4.178","key":"w78ch2"}],["path",{"d":"M8 11h8","key":"vwpz6n"}],["path",{"d":"M8 7h8","key":"i86dvs"}]]
  },
  "flower-2": {
    id: "flower-2",
    name: "Flower2",
    node: [["path",{"d":"M12 5a3 3 0 1 1 3 3m-3-3a3 3 0 1 0-3 3m3-3v1M9 8a3 3 0 1 0 3 3M9 8h1m5 0a3 3 0 1 1-3 3m3-3h-1m-2 3v-1","key":"3pnvol"}],["circle",{"cx":"12","cy":"8","r":"2","key":"1822b1"}],["path",{"d":"M12 10v12","key":"6ubwww"}],["path",{"d":"M12 22c4.2 0 7-1.667 7-5-4.2 0-7 1.667-7 5Z","key":"9hd38g"}],["path",{"d":"M12 22c-4.2 0-7-1.667-7-5 4.2 0 7 1.667 7 5Z","key":"ufn41s"}]]
  },
  "sun": {
    id: "sun",
    name: "Sun",
    node: [["circle",{"cx":"12","cy":"12","r":"4","key":"4exip2"}],["path",{"d":"M12 2v2","key":"tus03m"}],["path",{"d":"M12 20v2","key":"1lh1kg"}],["path",{"d":"m4.93 4.93 1.41 1.41","key":"149t6j"}],["path",{"d":"m17.66 17.66 1.41 1.41","key":"ptbguv"}],["path",{"d":"M2 12h2","key":"1t8f8n"}],["path",{"d":"M20 12h2","key":"1q8mjw"}],["path",{"d":"m6.34 17.66-1.41 1.41","key":"1m8zz5"}],["path",{"d":"m19.07 4.93-1.41 1.41","key":"1shlcs"}]]
  },
  "moon": {
    id: "moon",
    name: "Moon",
    node: [["path",{"d":"M20.985 12.486a9 9 0 1 1-9.473-9.472c.405-.022.617.46.402.803a6 6 0 0 0 8.268 8.268c.344-.215.825-.004.803.401","key":"kfwtm"}]]
  },
  "star": {
    id: "star",
    name: "Star",
    node: [["path",{"d":"M11.525 2.295a.53.53 0 0 1 .95 0l2.31 4.679a2.123 2.123 0 0 0 1.595 1.16l5.166.756a.53.53 0 0 1 .294.904l-3.736 3.638a2.123 2.123 0 0 0-.611 1.878l.882 5.14a.53.53 0 0 1-.771.56l-4.618-2.428a2.122 2.122 0 0 0-1.973 0L6.396 21.01a.53.53 0 0 1-.77-.56l.881-5.139a2.122 2.122 0 0 0-.611-1.879L2.16 9.795a.53.53 0 0 1 .294-.906l5.165-.755a2.122 2.122 0 0 0 1.597-1.16z","key":"r04s7s"}]]
  },
  "compass": {
    id: "compass",
    name: "Compass",
    node: [["circle",{"cx":"12","cy":"12","r":"10","key":"1mglay"}],["path",{"d":"m16.24 7.76-1.804 5.411a2 2 0 0 1-1.265 1.265L7.76 16.24l1.804-5.411a2 2 0 0 1 1.265-1.265z","key":"9ktpf1"}]]
  },
  "map-pin": {
    id: "map-pin",
    name: "MapPin",
    node: [["path",{"d":"M20 10c0 4.993-5.539 10.193-7.399 11.799a1 1 0 0 1-1.202 0C9.539 20.193 4 14.993 4 10a8 8 0 0 1 16 0","key":"1r0f0z"}],["circle",{"cx":"12","cy":"10","r":"3","key":"ilqhr7"}]]
  },
  "signpost": {
    id: "signpost",
    name: "Signpost",
    node: [["path",{"d":"M12 13v8","key":"1l5pq0"}],["path",{"d":"M12 3v3","key":"1n5kay"}],["path",{"d":"M2.354 10.354a1.207 1.207 0 0 1 0-1.708l2.06-2.06A2 2 0 0 1 5.828 6h12.344a2 2 0 0 1 1.414.586l2.06 2.06a1.207 1.207 0 0 1 0 1.708l-2.06 2.06a2 2 0 0 1-1.414.586H5.828a2 2 0 0 1-1.414-.586z","key":"1tm261"}]]
  },
  "binoculars": {
    id: "binoculars",
    name: "Binoculars",
    node: [["path",{"d":"M10 10h4","key":"tcdvrf"}],["path",{"d":"M19 7V4a1 1 0 0 0-1-1h-2a1 1 0 0 0-1 1v3","key":"3apit1"}],["path",{"d":"M20 21a2 2 0 0 0 2-2v-3.851c0-1.39-2-2.962-2-4.829V8a1 1 0 0 0-1-1h-4a1 1 0 0 0-1 1v11a2 2 0 0 0 2 2z","key":"rhpgnw"}],["path",{"d":"M 22 16 L 2 16","key":"14lkq7"}],["path",{"d":"M4 21a2 2 0 0 1-2-2v-3.851c0-1.39 2-2.962 2-4.829V8a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v11a2 2 0 0 1-2 2z","key":"104b3k"}],["path",{"d":"M9 7V4a1 1 0 0 0-1-1H6a1 1 0 0 0-1 1v3","key":"14fczp"}]]
  },
  "swords": {
    id: "swords",
    name: "Swords",
    node: [["path",{"d":"m13 19 6-6","key":"gj6q8g"}],["path",{"d":"M14.5 17.5 3.586 6.586A2 2 0 013 5.172V3h2.172a2 2 0 011.414.586L17.5 14.5","key":"uwfxh8"}],["path",{"d":"m14.828 6.172 2.586-2.586A2 2 0 0118.828 3H21v2.172a2 2 0 01-.586 1.414l-2.586 2.586","key":"1f17hx"}],["path",{"d":"m16 16 4 4","key":"up5ibb"}],["path",{"d":"m19 21 2-2","key":"1phfkn"}],["path",{"d":"m5 14 4 4","key":"1gk0qx"}],["path",{"d":"m5 21-2-2","key":"1kw20b"}],["path",{"d":"M7.5 16.5 4 20","key":"14nozp"}]]
  },
  "shield": {
    id: "shield",
    name: "Shield",
    node: [["path",{"d":"M20 13c0 5-3.5 7.5-7.66 8.95a1 1 0 0 1-.67-.01C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.24-2.72a1.17 1.17 0 0 1 1.52 0C14.51 3.81 17 5 19 5a1 1 0 0 1 1 1z","key":"oel41y"}]]
  },
  "key-round": {
    id: "key-round",
    name: "KeyRound",
    node: [["path",{"d":"M2.586 17.414A2 2 0 0 0 2 18.828V21a1 1 0 0 0 1 1h3a1 1 0 0 0 1-1v-1a1 1 0 0 1 1-1h1a1 1 0 0 0 1-1v-1a1 1 0 0 1 1-1h.172a2 2 0 0 0 1.414-.586l.814-.814a6.5 6.5 0 1 0-4-4z","key":"1s6t7t"}],["circle",{"cx":"16.5","cy":"7.5","r":".5","fill":"currentColor","key":"w0ekpg"}]]
  },
  "door-open": {
    id: "door-open",
    name: "DoorOpen",
    node: [["path",{"d":"M10 21H2","key":"1sthdo"}],["path",{"d":"M10 3H7a2 2 0 00-2 2v16","key":"15gt7x"}],["path",{"d":"M14 12h.01","key":"1jfl7z"}],["path",{"d":"M19 21V5a2 2 0 00-1.675-1.974l-6.163-1.013A1 1 0 0010 3v18a1 1 0 001.124.992z","key":"tyvg9a"}],["path",{"d":"M22 21h-3","key":"1ec3tr"}]]
  },
  "fence": {
    id: "fence",
    name: "Fence",
    node: [["path",{"d":"M4 3 2 5v15c0 .6.4 1 1 1h2c.6 0 1-.4 1-1V5Z","key":"1n2rgs"}],["path",{"d":"M6 8h4","key":"utf9t1"}],["path",{"d":"M6 18h4","key":"12yh4b"}],["path",{"d":"m12 3-2 2v15c0 .6.4 1 1 1h2c.6 0 1-.4 1-1V5Z","key":"3ha7mj"}],["path",{"d":"M14 8h4","key":"1r8wg2"}],["path",{"d":"M14 18h4","key":"1t3kbu"}],["path",{"d":"m20 3-2 2v15c0 .6.4 1 1 1h2c.6 0 1-.4 1-1V5Z","key":"dfd4e2"}]]
  },
  "leaf": {
    id: "leaf",
    name: "Leaf",
    node: [["path",{"d":"M11 20a10 10 0 0010-10 25.9 25.9 0 00-1.04-7.281 1 1 0 00-1.755-.325C15.833 5.5 13 5.5 9.8 6.1A7 7 0 0011 20","key":"1wjnjv"}],["path",{"d":"M2 21a5 5 0 012.911-4.544C7.613 15.212 8.351 15.24 11 13","key":"c1ejpn"}]]
  },
  "droplets": {
    id: "droplets",
    name: "Droplets",
    node: [["path",{"d":"M7 16.3c2.2 0 4-1.83 4-4.05 0-1.16-.57-2.26-1.71-3.19S7.29 6.75 7 5.3c-.29 1.45-1.14 2.84-2.29 3.76S3 11.1 3 12.25c0 2.22 1.8 4.05 4 4.05z","key":"1ptgy4"}],["path",{"d":"M12.56 6.6A10.97 10.97 0 0 0 14 3.02c.5 2.5 2 4.9 4 6.5s3 3.5 3 5.5a6.98 6.98 0 0 1-11.91 4.97","key":"1sl1rz"}]]
  },
  "ship-wheel": {
    id: "ship-wheel",
    name: "ShipWheel",
    node: [["circle",{"cx":"12","cy":"12","r":"8","key":"46899m"}],["path",{"d":"M12 2v7.5","key":"1e5rl5"}],["path",{"d":"m19 5-5.23 5.23","key":"1ezxxf"}],["path",{"d":"M22 12h-7.5","key":"le1719"}],["path",{"d":"m19 19-5.23-5.23","key":"p3fmgn"}],["path",{"d":"M12 14.5V22","key":"dgcmos"}],["path",{"d":"M10.23 13.77 5 19","key":"qwopd4"}],["path",{"d":"M9.5 12H2","key":"r7bup8"}],["path",{"d":"M10.23 10.23 5 5","key":"k2y7lj"}],["circle",{"cx":"12","cy":"12","r":"2.5","key":"ix0uyj"}]]
  },
  "antenna": {
    id: "antenna",
    name: "Antenna",
    node: [["path",{"d":"M2 12 7 2","key":"117k30"}],["path",{"d":"m7 12 5-10","key":"1tvx22"}],["path",{"d":"m12 12 5-10","key":"ev1o1a"}],["path",{"d":"m17 12 5-10","key":"1e4ti3"}],["path",{"d":"M4.5 7h15","key":"vlsxkz"}],["path",{"d":"M12 16v6","key":"c8a4gj"}]]
  },
  "anvil": {
    id: "anvil",
    name: "Anvil",
    node: [["path",{"d":"M7 10H6a4 4 0 0 1-4-4 1 1 0 0 1 1-1h4","key":"1hjpb6"}],["path",{"d":"M7 5a1 1 0 0 1 1-1h13a1 1 0 0 1 1 1 7 7 0 0 1-7 7H8a1 1 0 0 1-1-1z","key":"1qn45f"}],["path",{"d":"M9 12v5","key":"3anwtq"}],["path",{"d":"M15 12v5","key":"5xh3zn"}],["path",{"d":"M5 20a3 3 0 0 1 3-3h8a3 3 0 0 1 3 3 1 1 0 0 1-1 1H6a1 1 0 0 1-1-1","key":"1fi4x8"}]]
  },
  "aperture": {
    id: "aperture",
    name: "Aperture",
    node: [["circle",{"cx":"12","cy":"12","r":"10","key":"1mglay"}],["path",{"d":"m14.31 8 5.74 9.94","key":"1y6ab4"}],["path",{"d":"M9.69 8h11.48","key":"1wxppr"}],["path",{"d":"m7.38 12 5.74-9.94","key":"1grp0k"}],["path",{"d":"M9.69 16 3.95 6.06","key":"libnyf"}],["path",{"d":"M14.31 16H2.83","key":"x5fava"}],["path",{"d":"m16.62 12-5.74 9.94","key":"1vwawt"}]]
  },
  "apple": {
    id: "apple",
    name: "Apple",
    node: [["path",{"d":"M12 6.528V3a1 1 0 0 1 1-1h0","key":"11qiee"}],["path",{"d":"M18.237 21A15 15 0 0 0 22 11a6 6 0 0 0-10-4.472A6 6 0 0 0 2 11a15.1 15.1 0 0 0 3.763 10 3 3 0 0 0 3.648.648 5.5 5.5 0 0 1 5.178 0A3 3 0 0 0 18.237 21","key":"110c12"}]]
  },
  "armchair": {
    id: "armchair",
    name: "Armchair",
    node: [["path",{"d":"M19 9V6a2 2 0 0 0-2-2H7a2 2 0 0 0-2 2v3","key":"irtipd"}],["path",{"d":"M3 16a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-5a2 2 0 0 0-4 0v1.5a.5.5 0 0 1-.5.5h-9a.5.5 0 0 1-.5-.5V11a2 2 0 0 0-4 0z","key":"1qyhux"}],["path",{"d":"M5 18v2","key":"ppbyun"}],["path",{"d":"M19 18v2","key":"gy7782"}]]
  },
  "asterisk": {
    id: "asterisk",
    name: "Asterisk",
    node: [["path",{"d":"M12 5v14","key":"s699le"}],["path",{"d":"m18.065 8.496-12.125 7","key":"1h26g9"}],["path",{"d":"m5.94 8.504 12.125 7","key":"k77sdm"}]]
  },
  "astroid": {
    id: "astroid",
    name: "Astroid",
    node: [["path",{"d":"M12.983 21.186a1 1 0 0 1-1.966 0 10 10 0 0 0-8.203-8.203 1 1 0 0 1 0-1.966 10 10 0 0 0 8.203-8.203 1 1 0 0 1 1.966 0 10 10 0 0 0 8.203 8.203 1 1 0 0 1 0 1.966 10 10 0 0 0-8.203 8.203","key":"1tipus"}]]
  },
  "atom": {
    id: "atom",
    name: "Atom",
    node: [["circle",{"cx":"12","cy":"12","r":"1","key":"41hilf"}],["path",{"d":"M20.2 20.2c2.04-2.03.02-7.36-4.5-11.9-4.54-4.52-9.87-6.54-11.9-4.5-2.04 2.03-.02 7.36 4.5 11.9 4.54 4.52 9.87 6.54 11.9 4.5Z","key":"1l2ple"}],["path",{"d":"M15.7 15.7c4.52-4.54 6.54-9.87 4.5-11.9-2.03-2.04-7.36-.02-11.9 4.5-4.52 4.54-6.54 9.87-4.5 11.9 2.03 2.04 7.36.02 11.9-4.5Z","key":"1wam0m"}]]
  },
  "backpack": {
    id: "backpack",
    name: "Backpack",
    node: [["path",{"d":"M4 10a4 4 0 0 1 4-4h8a4 4 0 0 1 4 4v10a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2z","key":"1ol0lm"}],["path",{"d":"M8 10h8","key":"c7uz4u"}],["path",{"d":"M8 18h8","key":"1no2b1"}],["path",{"d":"M8 22v-6a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v6","key":"1fr6do"}],["path",{"d":"M9 6V4a2 2 0 0 1 2-2h2a2 2 0 0 1 2 2v2","key":"donm21"}]]
  },
  "baby": {
    id: "baby",
    name: "Baby",
    node: [["path",{"d":"M10 16c.5.3 1.2.5 2 .5s1.5-.2 2-.5","key":"1u7htd"}],["path",{"d":"M15 12h.01","key":"1k8ypt"}],["path",{"d":"M19.38 6.813A9 9 0 0 1 20.8 10.2a2 2 0 0 1 0 3.6 9 9 0 0 1-17.6 0 2 2 0 0 1 0-3.6A9 9 0 0 1 12 3c2 0 3.5 1.1 3.5 2.5s-.9 2.5-2 2.5c-.8 0-1.5-.4-1.5-1","key":"11xh7x"}],["path",{"d":"M9 12h.01","key":"157uk2"}]]
  },
  "award": {
    id: "award",
    name: "Award",
    node: [["path",{"d":"m15.477 12.89 1.515 8.526a.5.5 0 0 1-.81.47l-3.58-2.687a1 1 0 0 0-1.197 0l-3.586 2.686a.5.5 0 0 1-.81-.469l1.514-8.526","key":"1yiouv"}],["circle",{"cx":"12","cy":"8","r":"6","key":"1vp47v"}]]
  },
  "axe": {
    id: "axe",
    name: "Axe",
    node: [["path",{"d":"m14 12-8.381 8.38a1 1 0 0 1-3.001-3L11 9","key":"5z9253"}],["path",{"d":"M15 15.5a.5.5 0 0 0 .5.5A6.5 6.5 0 0 0 22 9.5a.5.5 0 0 0-.5-.5h-1.672a2 2 0 0 1-1.414-.586l-5.062-5.062a1.205 1.205 0 0 0-1.704 0L9.352 5.648a1.205 1.205 0 0 0 0 1.704l5.062 5.062A2 2 0 0 1 15 13.828z","key":"19zklq"}]]
  },
  "badge-japanese-yen": {
    id: "badge-japanese-yen",
    name: "BadgeJapaneseYen",
    node: [["path",{"d":"M3.85 8.62a4 4 0 0 1 4.78-4.77 4 4 0 0 1 6.74 0 4 4 0 0 1 4.78 4.78 4 4 0 0 1 0 6.74 4 4 0 0 1-4.77 4.78 4 4 0 0 1-6.75 0 4 4 0 0 1-4.78-4.77 4 4 0 0 1 0-6.76Z","key":"3c2336"}],["path",{"d":"m9 8 3 3v7","key":"17yadx"}],["path",{"d":"m12 11 3-3","key":"p4cfq1"}],["path",{"d":"M9 12h6","key":"1c52cq"}],["path",{"d":"M9 16h6","key":"8wimt3"}]]
  },
  "ban": {
    id: "ban",
    name: "Ban",
    node: [["circle",{"cx":"12","cy":"12","r":"10","key":"1mglay"}],["path",{"d":"M4.929 4.929 19.07 19.071","key":"196cmz"}]]
  },
  "battery": {
    id: "battery",
    name: "Battery",
    node: [["path",{"d":"M 22 14 L 22 10","key":"nqc4tb"}],["rect",{"x":"2","y":"6","width":"16","height":"12","rx":"2","key":"13zb55"}]]
  },
  "bike": {
    id: "bike",
    name: "Bike",
    node: [["circle",{"cx":"18.5","cy":"17.5","r":"3.5","key":"15x4ox"}],["circle",{"cx":"5.5","cy":"17.5","r":"3.5","key":"1noe27"}],["circle",{"cx":"15","cy":"5","r":"1","key":"19l28e"}],["path",{"d":"M12 17.5V14l-3-3 4-3 2 3h2","key":"1npguv"}]]
  },
  "bird": {
    id: "bird",
    name: "Bird",
    node: [["path",{"d":"M16 7h.01","key":"1kdx03"}],["path",{"d":"M3.4 18H12a8 8 0 0 0 8-8V7a4 4 0 0 0-7.28-2.3L2 20","key":"oj1oa8"}],["path",{"d":"m20 7 2 .5-2 .5","key":"12nv4d"}],["path",{"d":"M10 18v3","key":"1yea0a"}],["path",{"d":"M14 17.75V21","key":"1pymcb"}],["path",{"d":"M7 18a6 6 0 0 0 3.84-10.61","key":"1npnn0"}]]
  },
  "bookmark": {
    id: "bookmark",
    name: "Bookmark",
    node: [["path",{"d":"M17 3a2 2 0 0 1 2 2v15a1 1 0 0 1-1.496.868l-4.512-2.578a2 2 0 0 0-1.984 0l-4.512 2.578A1 1 0 0 1 5 20V5a2 2 0 0 1 2-2z","key":"oz39mx"}]]
  },
  "bot": {
    id: "bot",
    name: "Bot",
    node: [["path",{"d":"M12 8V4H8","key":"hb8ula"}],["rect",{"width":"16","height":"12","x":"4","y":"8","rx":"2","key":"enze0r"}],["path",{"d":"M2 14h2","key":"vft8re"}],["path",{"d":"M20 14h2","key":"4cs60a"}],["path",{"d":"M15 13v2","key":"1xurst"}],["path",{"d":"M9 13v2","key":"rq6x2g"}]]
  },
  "building": {
    id: "building",
    name: "Building",
    node: [["path",{"d":"M12 10h.01","key":"1nrarc"}],["path",{"d":"M12 14h.01","key":"1etili"}],["path",{"d":"M12 6h.01","key":"1vi96p"}],["path",{"d":"M16 10h.01","key":"1m94wz"}],["path",{"d":"M16 14h.01","key":"1gbofw"}],["path",{"d":"M16 6h.01","key":"1x0f13"}],["path",{"d":"M8 10h.01","key":"19clt8"}],["path",{"d":"M8 14h.01","key":"6423bh"}],["path",{"d":"M8 6h.01","key":"1dz90k"}],["path",{"d":"M9 22v-3a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v3","key":"cabbwy"}],["rect",{"x":"4","y":"2","width":"16","height":"20","rx":"2","key":"1uxh74"}]]
  },
  "building-complex": {
    id: "building-complex",
    name: "BuildingComplex",
    node: [["path",{"d":"M10 12h4","key":"a56b0p"}],["path",{"d":"M10 8h4","key":"1sr2af"}],["path",{"d":"M14 21v-3a2 2 0 0 0-4 0v3","key":"1rgiei"}],["path",{"d":"M6 10H4a2 2 0 0 0-2 2v7a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2h-2","key":"secmi2"}],["path",{"d":"M6 21V5a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v16","key":"16ra0t"}]]
  },
  "bus": {
    id: "bus",
    name: "Bus",
    node: [["path",{"d":"M8 6v6","key":"18i7km"}],["path",{"d":"M15 6v6","key":"1sg6z9"}],["path",{"d":"M2 12h19.6","key":"de5uta"}],["path",{"d":"M18 18h3s.5-1.7.8-2.8c.1-.4.2-.8.2-1.2 0-.4-.1-.8-.2-1.2l-1.4-5C20.1 6.8 19.1 6 18 6H4a2 2 0 0 0-2 2v10h3","key":"1wwztk"}],["circle",{"cx":"7","cy":"18","r":"2","key":"19iecd"}],["path",{"d":"M9 18h5","key":"lrx6i"}],["circle",{"cx":"16","cy":"18","r":"2","key":"1v4tcr"}]]
  },
  "cable-car": {
    id: "cable-car",
    name: "CableCar",
    node: [["path",{"d":"M10 3h.01","key":"lbucoy"}],["path",{"d":"M14 2h.01","key":"1k8aa1"}],["path",{"d":"m2 9 20-5","key":"1kz0j5"}],["path",{"d":"M12 12V6.5","key":"1vbrij"}],["rect",{"width":"16","height":"10","x":"4","y":"12","rx":"3","key":"if91er"}],["path",{"d":"M9 12v5","key":"3anwtq"}],["path",{"d":"M15 12v5","key":"5xh3zn"}],["path",{"d":"M4 17h16","key":"g4d7ey"}]]
  },
  "car": {
    id: "car",
    name: "Car",
    node: [["path",{"d":"M19 17h2c.6 0 1-.4 1-1v-3c0-.9-.7-1.7-1.5-1.9C18.7 10.6 16 10 16 10s-1.3-1.4-2.2-2.3c-.5-.4-1.1-.7-1.8-.7H5c-.6 0-1.1.4-1.4.9l-1.4 2.9A3.7 3.7 0 0 0 2 12v4c0 .6.4 1 1 1h2","key":"5owen"}],["circle",{"cx":"7","cy":"17","r":"2","key":"u2ysq9"}],["path",{"d":"M9 17h6","key":"r8uit2"}],["circle",{"cx":"17","cy":"17","r":"2","key":"axvx0g"}]]
  },
  "clock": {
    id: "clock",
    name: "Clock",
    node: [["circle",{"cx":"12","cy":"12","r":"10","key":"1mglay"}],["path",{"d":"M12 6v6l4 2","key":"mmk7yg"}]]
  },
  "construction": {
    id: "construction",
    name: "Construction",
    node: [["rect",{"x":"2","y":"6","width":"20","height":"8","rx":"1","key":"1estib"}],["path",{"d":"M17 14v7","key":"7m2elx"}],["path",{"d":"M7 14v7","key":"1cm7wv"}],["path",{"d":"M17 3v3","key":"1v4jwn"}],["path",{"d":"M7 3v3","key":"7o6guu"}],["path",{"d":"M10 14 2.3 6.3","key":"1023jk"}],["path",{"d":"m14 6 7.7 7.7","key":"1s8pl2"}],["path",{"d":"m8 6 8 8","key":"hl96qh"}]]
  },
  "database": {
    id: "database",
    name: "Database",
    node: [["ellipse",{"cx":"12","cy":"5","rx":"9","ry":"3","key":"msslwz"}],["path",{"d":"M3 5V19A9 3 0 0 0 21 19V5","key":"1wlel7"}],["path",{"d":"M3 12A9 3 0 0 0 21 12","key":"mv7ke4"}]]
  },
  "eye": {
    id: "eye",
    name: "Eye",
    node: [["path",{"d":"M2.062 12.348a1 1 0 0 1 0-.696 10.75 10.75 0 0 1 19.876 0 1 1 0 0 1 0 .696 10.75 10.75 0 0 1-19.876 0","key":"1nclc0"}],["circle",{"cx":"12","cy":"12","r":"3","key":"1v7zrd"}]]
  },
  "flask-conical": {
    id: "flask-conical",
    name: "FlaskConical",
    node: [["path",{"d":"M14 2v6a2 2 0 0 0 .245.96l5.51 10.08A2 2 0 0 1 18 22H6a2 2 0 0 1-1.755-2.96l5.51-10.08A2 2 0 0 0 10 8V2","key":"18mbvz"}],["path",{"d":"M6.453 15h11.094","key":"3shlmq"}],["path",{"d":"M8.5 2h7","key":"csnxdl"}]]
  },
  "flower": {
    id: "flower",
    name: "Flower",
    node: [["circle",{"cx":"12","cy":"12","r":"3","key":"1v7zrd"}],["path",{"d":"M12 16.5A4.5 4.5 0 1 1 7.5 12 4.5 4.5 0 1 1 12 7.5a4.5 4.5 0 1 1 4.5 4.5 4.5 4.5 0 1 1-4.5 4.5","key":"14wa3c"}],["path",{"d":"M12 7.5V9","key":"1oy5b0"}],["path",{"d":"M7.5 12H9","key":"eltsq1"}],["path",{"d":"M16.5 12H15","key":"vk5kw4"}],["path",{"d":"M12 16.5V15","key":"k7eayi"}],["path",{"d":"m8 8 1.88 1.88","key":"nxy4qf"}],["path",{"d":"M14.12 9.88 16 8","key":"1lst6k"}],["path",{"d":"m8 16 1.88-1.88","key":"h2eex1"}],["path",{"d":"M14.12 14.12 16 16","key":"uqkrx3"}]]
  },
  "globe": {
    id: "globe",
    name: "Globe",
    node: [["circle",{"cx":"12","cy":"12","r":"10","key":"1mglay"}],["path",{"d":"M12 2a14.5 14.5 0 0 0 0 20 14.5 14.5 0 0 0 0-20","key":"13o1zl"}],["path",{"d":"M2 12h20","key":"9i4pu4"}]]
  },
  "heart-handshake": {
    id: "heart-handshake",
    name: "HeartHandshake",
    node: [["path",{"d":"M19.414 14.414C21 12.828 22 11.5 22 9.5a5.5 5.5 0 0 0-9.591-3.676.6.6 0 0 1-.818.001A5.5 5.5 0 0 0 2 9.5c0 2.3 1.5 4 3 5.5l5.535 5.362a2 2 0 0 0 2.879.052 2.12 2.12 0 0 0-.004-3 2.124 2.124 0 1 0 3-3 2.124 2.124 0 0 0 3.004 0 2 2 0 0 0 0-2.828l-1.881-1.882a2.41 2.41 0 0 0-3.409 0l-1.71 1.71a2 2 0 0 1-2.828 0 2 2 0 0 1 0-2.828l2.823-2.762","key":"17lmqv"}]]
  },
  "hot-air-balloon": {
    id: "hot-air-balloon",
    name: "HotAirBalloon",
    node: [["path",{"d":"M11.5 18C10 15 9 12 9 9a3 7 0 0 1 6 0c0 3-1 6-2.5 9","key":"kp3qpo"}],["path",{"d":"M15 18c3-3 5-5 5-9A8 7 0 0 0 4 9c0 4 2 6 5 9","key":"dn6qp0"}],["path",{"d":"M15 18H9v3a1 1 0 0 0 1 1h4a1 1 0 0 0 1-1z","key":"j2zuhx"}]]
  },
  "houses": {
    id: "houses",
    name: "Houses",
    node: [["path",{"d":"m12.681 4.24.834-.715a1.45 1.45 0 011.88 0l5.09 4.364A1.45 1.45 0 0121 9v6.546a1.45 1.45 0 01-1 1.381","key":"1qphub"}],["path",{"d":"M15.485 11.889A1.45 1.45 0 0116 13v6.546A1.454 1.454 0 0114.546 21H4.364a1.454 1.454 0 01-1.454-1.454V13a1.45 1.45 0 01.515-1.111l5.09-4.364a1.45 1.45 0 011.88 0z","key":"11pwvt"}],["path",{"d":"M7.41 20.546v-4a1 1 0 011-1h2a1 1 0 011 1v4","key":"grn8bu"}]]
  },
  "luggage": {
    id: "luggage",
    name: "Luggage",
    node: [["path",{"d":"M6 20a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2","key":"1m57jg"}],["path",{"d":"M8 18V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v14","key":"1l99gc"}],["path",{"d":"M10 20h4","key":"ni2waw"}],["circle",{"cx":"16","cy":"20","r":"2","key":"1vifvg"}],["circle",{"cx":"8","cy":"20","r":"2","key":"ckkr5m"}]]
  },
  "mosque": {
    id: "mosque",
    name: "Mosque",
    node: [["path",{"d":"M12.268 2a2 2 0 003.465 2","key":"3in8xp"}],["path",{"d":"M14 5 L14 8","key":"1fhhfb"}],["path",{"d":"M16 22v-3a2 2 0 00-4 0v3","key":"1p6nbd"}],["path",{"d":"M21 13c-.662-1.497-1.666-2.753-2.9-3.63C16.825 8.47 15.422 8 14 8s-2.826.47-4.1 1.37C8.668 10.248 7.663 11.504 7 13z","key":"ck3r5y"}],["path",{"d":"M3 9h4","key":"rnfnj5"}],["path",{"d":"M7 22V6a5 5 0 00-2-4 5 5 0 00-2 4v14a2 2 0 002 2h14a2 2 0 002-2v-7","key":"28kgc3"}]]
  },
  "parasol": {
    id: "parasol",
    name: "Parasol",
    node: [["path",{"d":"M12.5 11.134 18.196 21","key":"gf58kt"}],["path",{"d":"M20.425 5.299a10 10 0 0 0-16.941 9.78c.183.563.843.774 1.355.478L20.16 6.711c.512-.296.66-.973.264-1.413","key":"znqfe4"}],["path",{"d":"M21 21H3","key":"oafrgs"}]]
  },
  "server": {
    id: "server",
    name: "Server",
    node: [["rect",{"width":"20","height":"8","x":"2","y":"2","rx":"2","ry":"2","key":"ngkwjq"}],["rect",{"width":"20","height":"8","x":"2","y":"14","rx":"2","ry":"2","key":"iecqi9"}],["line",{"x1":"6","x2":"6.01","y1":"6","y2":"6","key":"16zg32"}],["line",{"x1":"6","x2":"6.01","y1":"18","y2":"18","key":"nzw8ys"}]]
  },
  "sparkle": {
    id: "sparkle",
    name: "Sparkle",
    node: [["path",{"d":"M11.017 2.814a1 1 0 0 1 1.966 0l1.051 5.558a2 2 0 0 0 1.594 1.594l5.558 1.051a1 1 0 0 1 0 1.966l-5.558 1.051a2 2 0 0 0-1.594 1.594l-1.051 5.558a1 1 0 0 1-1.966 0l-1.051-5.558a2 2 0 0 0-1.594-1.594l-5.558-1.051a1 1 0 0 1 0-1.966l5.558-1.051a2 2 0 0 0 1.594-1.594z","key":"1s2grr"}]]
  },
  "sparkles": {
    id: "sparkles",
    name: "Sparkles",
    node: [["path",{"d":"M11.017 2.814a1 1 0 0 1 1.966 0l1.051 5.558a2 2 0 0 0 1.594 1.594l5.558 1.051a1 1 0 0 1 0 1.966l-5.558 1.051a2 2 0 0 0-1.594 1.594l-1.051 5.558a1 1 0 0 1-1.966 0l-1.051-5.558a2 2 0 0 0-1.594-1.594l-5.558-1.051a1 1 0 0 1 0-1.966l5.558-1.051a2 2 0 0 0 1.594-1.594z","key":"1s2grr"}],["path",{"d":"M20 2v4","key":"1rf3ol"}],["path",{"d":"M22 4h-4","key":"gwowj6"}],["circle",{"cx":"4","cy":"20","r":"2","key":"6kqj1y"}]]
  },
  "split": {
    id: "split",
    name: "Split",
    node: [["path",{"d":"M16 3h5v5","key":"1806ms"}],["path",{"d":"M8 3H3v5","key":"15dfkv"}],["path",{"d":"M12 22v-8.3a4 4 0 0 0-1.172-2.872L3 3","key":"1qrqzj"}],["path",{"d":"m15 9 6-6","key":"ko1vev"}]]
  },
  "stamp": {
    id: "stamp",
    name: "Stamp",
    node: [["path",{"d":"M14 13V8.5C14 7 15 7 15 5a3 3 0 0 0-6 0c0 2 1 2 1 3.5V13","key":"i9gjdv"}],["path",{"d":"M20 15.5a2.5 2.5 0 0 0-2.5-2.5h-11A2.5 2.5 0 0 0 4 15.5V17a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1z","key":"1vzg3v"}],["path",{"d":"M5 22h14","key":"ehvnwv"}]]
  },
  "sword": {
    id: "sword",
    name: "Sword",
    node: [["path",{"d":"m11 19-6-6","key":"s7kpr"}],["path",{"d":"m5 21-2-2","key":"1kw20b"}],["path",{"d":"m8 16-4 4","key":"1oqv8h"}],["path",{"d":"M9.5 17.5 20.414 6.586A2 2 0 0021 5.172V3h-2.172a2 2 0 00-1.414.586L6.5 14.5","key":"1pjndt"}]]
  },
  "university": {
    id: "university",
    name: "University",
    node: [["path",{"d":"M14 21v-3a2 2 0 0 0-4 0v3","key":"1rgiei"}],["path",{"d":"M18 12h.01","key":"yjnet6"}],["path",{"d":"M18 16h.01","key":"plv8zi"}],["path",{"d":"M22 7a1 1 0 0 0-1-1h-2a2 2 0 0 1-1.143-.359L13.143 2.36a2 2 0 0 0-2.286-.001L6.143 5.64A2 2 0 0 1 5 6H3a1 1 0 0 0-1 1v12a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2z","key":"1ogmi3"}],["path",{"d":"M6 12h.01","key":"c2rlol"}],["path",{"d":"M6 16h.01","key":"1pmjb7"}],["circle",{"cx":"12","cy":"10","r":"2","key":"1yojzk"}]]
  },
  "utility-pole": {
    id: "utility-pole",
    name: "UtilityPole",
    node: [["path",{"d":"M12 2v20","key":"t6zp3m"}],["path",{"d":"M2 5h20","key":"1fs1ex"}],["path",{"d":"M3 3v2","key":"9imdir"}],["path",{"d":"M7 3v2","key":"n0os7"}],["path",{"d":"M17 3v2","key":"1l2re6"}],["path",{"d":"M21 3v2","key":"1duuac"}],["path",{"d":"m19 5-7 7-7-7","key":"133zxf"}]]
  },
  "zap": {
    id: "zap",
    name: "Zap",
    node: [["path",{"d":"M15.914 4a1.5 1.5 0 00-2.474-1.561l-9 9A1.5 1.5 0 005.5 14h4.002a.5.5 0 01.471.666L8.086 20a1.5 1.5 0 002.475 1.56l9-9A1.5 1.5 0 0018.5 10h-3.997a.5.5 0 01-.472-.667z","key":"1v7up4"}]]
  },
  "baggage-claim": {
    id: "baggage-claim",
    name: "BaggageClaim",
    node: [["path",{"d":"M22 18H6a2 2 0 0 1-2-2V7a2 2 0 0 0-2-2","key":"4irg2o"}],["path",{"d":"M17 14V4a2 2 0 0 0-2-2h-1a2 2 0 0 0-2 2v10","key":"14fcyx"}],["rect",{"width":"13","height":"8","x":"8","y":"6","rx":"1","key":"o6oiis"}],["circle",{"cx":"18","cy":"20","r":"2","key":"t9985n"}],["circle",{"cx":"9","cy":"20","r":"2","key":"e5v82j"}]]
  },
};

export const LANDMARK_ICON_GROUPS: LandmarkIconGroup[] = [
  {
    id: "settlement",
    label: "建筑与聚落",
    iconIds: ["castle","landmark","building","building-complex","houses","house","church","mosque","university","school","hospital","hotel","factory","warehouse","construction","utility-pole","antenna","server","database","tower-control","ferris-wheel","theater","store","library","lighthouse"]
  },
  {
    id: "nature",
    label: "自然与地形",
    iconIds: ["mountain","mountain-snow","trees","tree-pine","flower","flower-2","leaf","globe","snowflake","wind","sun","moon","star","sparkle","sparkles","astroid","atom","bird","droplets"]
  },
  {
    id: "transport",
    label: "交通与设施",
    iconIds: ["car","bus","bike","cable-car","fuel","ship","anchor","ship-wheel","hot-air-balloon","bridge","dam","clock","battery","zap","luggage","baggage-claim","compass","map-pin","signpost"]
  },
  {
    id: "character",
    label: "人物与故事",
    iconIds: ["baby","bot","eye","heart-handshake","swords","sword","shield","crown","award","gem","stamp","bookmark","ban"]
  },
  {
    id: "object",
    label: "物品与符号",
    iconIds: ["anvil","axe","apple","armchair","backpack","flask-conical","coffee","utensils","tent","parasol","key-round","door-open","fence","flag","binoculars","aperture","asterisk","split","badge-japanese-yen"]
  },
];

export const LANDMARK_ICON_LIST = Object.values(LANDMARK_ICONS);
