// Simple line icons for the buttons under the board, in the button's own color. (Emoji look
// different on every phone, and get lost on the yellow buttons.)
//
// A label is written as it always was, "↶ Undo", and iconLabel() swaps the sign at the front for
// its drawing. A sign that isn't here ("✓ Play e4", "☆ Keep") stays as text.
const DOT = ' fill="currentColor" stroke="none"';
const ICONS = {
  "💡": '<path d="M9 18h6M10 21h4"/><path d="M12 3a6 6 0 0 0-3.5 10.900c.6.5.9 1.200.9 2h5.200c0-.8.3-1.500.9-2A6 6 0 0 0 12 3z"/>',
  "↶": '<path d="M8 5 4 9.500 8 14"/><path d="M4 9.500h10a5 5 0 0 1 0 10h-3"/>',
  "⋯": `<circle cx="5" cy="12" r="2"${DOT}/><circle cx="12" cy="12" r="2"${DOT}/><circle cx="19" cy="12" r="2"${DOT}/>`,
  "⇅": '<path d="M8 20V4M4 8l4-4 4 4M16 4v16M12 16l4 4 4-4"/>',
  "↺": '<path d="M5 5v5h5"/><path d="M5.500 10a7.500 7.500 0 1 1-1 4.500"/>',
  "🔁": '<path d="M17 3l3 3-3 3"/><path d="M4 11V9a3 3 0 0 1 3-3h13M7 21l-3-3 3-3"/><path d="M20 13v2a3 3 0 0 1-3 3H4"/>',
  "✨": '<path d="M12 5v14M5 12h14"/>',
  "🔍": '<circle cx="10.500" cy="10.500" r="6.500"/><path d="m15.500 15.500 5 5"/>',
  "🎯": `<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="4.500"/><circle cx="12" cy="12" r="1"${DOT}/>`,
  "🏠": '<path d="M4 11.500 12 4l8 7.500"/><path d="M6.500 10v10h11V10"/>',
  "🗒️": '<rect x="4" y="4.5" width="16" height="15" rx="3"/><path d="M8 9.500h8M8 13h8M8 16h4.500"/>', // the lesson's Tip card
  "📋": '<rect x="8" y="8" width="12" height="13" rx="2.500"/><path d="M16 8V5.500A2.500 2.500 0 0 0 13.500 3h-7A2.500 2.500 0 0 0 4 5.500v8A2.500 2.500 0 0 0 6.500 16H8"/>',
  "📤": '<path d="M12 15V3M7.500 7.500 12 3l4.500 4.500"/><path d="M5 12v6.500A2.500 2.500 0 0 0 7.500 21h9a2.500 2.500 0 0 0 2.500-2.500V12"/>',
  "🤝": '<circle cx="12" cy="12" r="9"/><path d="M8 10h8M8 14h8"/>', // a draw: equal
  "👤": '<circle cx="10" cy="8" r="4"/><path d="M3 20c.5-4 3.300-6 7-6s6.500 2 7 6M19 7v6M16 10h6"/>',
  "🏳️": '<path d="M6 21V4"/><path d="M6 5h13l-3 4 3 4H6"/>',
  "😊": '<circle cx="12" cy="12" r="9"/><path d="M8 14c1.300 2.300 6.700 2.300 8 0"/><path d="M9 9.500v.1M15 9.500v.1" stroke-width="3"/>',
  "⏭": '<path d="M5 5l9 7-9 7zM18.500 5v14"/>',
  "⏸": '<path d="M8.500 5v14M15.500 5v14" stroke-width="3.500"/>',
  "⏹": '<rect x="6" y="6" width="12" height="12" rx="2"/>',
  "▶": '<path d="M7 4.500v15l12-7.500z"/>',
  "◀": '<path d="M17 4.500v15L5 12z"/>',
  "🗑": '<path d="M4 7h16M9.500 7V4h5v3M6.500 7l1 13h9l1-13"/>',
  "👀": `<path d="M2.500 12S6 5.500 12 5.500 21.500 12 21.500 12 18 18.500 12 18.500 2.500 12 2.500 12z"/><circle cx="12" cy="12" r="2.500"${DOT}/>`,
  "💾": '<path d="M12 3v10M7.500 9 12 13.500 16.500 9"/><path d="M4 14v4.500A2.500 2.500 0 0 0 6.500 21h11a2.500 2.500 0 0 0 2.500-2.500V14"/>', // saved to a file
  "📂": '<path d="M3 18V6.500A1.500 1.500 0 0 1 4.500 5H9l2.500 3h7A1.500 1.500 0 0 1 20 9.500V11"/><path d="M3 18.500 6 11h16l-3 7.500a1.500 1.500 0 0 1-1.400 1H4.200A1.200 1.200 0 0 1 3 18.500z"/>',
  "📲": '<rect x="6" y="2.500" width="12" height="19" rx="2.500"/><path d="M12 7v7M9 11.500l3 3 3-3"/>',
  "🔒": '<rect x="4.500" y="10.500" width="15" height="10.500" rx="2.500"/><path d="M8 10.500V7a4 4 0 0 1 8 0v3.500M12 14.500v2.500"/>',
  "🔔": '<path d="M6 16.500V11a6 6 0 0 1 12 0v5.500l1.500 1.500h-15z"/><path d="M10 21h4M12 5V3"/>',
  "🔕": '<path d="M6 16.500V11c0-1 .2-1.900.6-2.700M9 5.800A6 6 0 0 1 18 11v4M4.500 18H16M10 21h4M3.500 3.500l17 17"/>',
  "☰": `<path d="M9 6h11M9 12h11M9 18h11"/><path d="M4 6h.1M4 12h.1M4 18h.1" stroke-width="3"/>`,
  "🗺️": `<circle cx="6" cy="19" r="2.200"/><circle cx="18" cy="5" r="2.200"/><path d="M8.200 19H15a3.500 3.500 0 0 0 0-7H9a3.500 3.500 0 0 1 0-7h6.800"/>`, // a path
  "🔀": '<path d="M3 7h3.500c5 0 6 10 11 10H21M3 17h3.500c1.700 0 2.900-1.200 3.900-2.700M13.500 9.700C14.500 8.200 15.800 7 17.500 7H21M18 4l3 3-3 3M18 14l3 3-3 3"/>',
  "🎨": `<rect x="4" y="4" width="16" height="16" rx="2.500"/><path d="M4 12h16M12 4v16"/><path d="M12 4h6a2 2 0 0 1 2 2v6h-8zM12 12v8H6a2 2 0 0 1-2-2v-6z"${DOT}/>`, // a board
  "✋": '<path d="M9 13V5.500a1.700 1.700 0 0 1 3.400 0V11"/><path d="M12.400 11.500a1.600 1.600 0 0 1 3.200 0v.7a1.600 1.600 0 0 1 3.200 0V16c0 3.300-2 5.500-5.300 5.500-2.500 0-3.900-1-5.100-3l-2.700-4.300c-.8-1.500 1-2.600 2.100-1.400L9 14.200"/>', // a hand tapping
  "↩︎": '<path d="M8 5 4 9.500 8 14"/><path d="M4 9.500h10a5 5 0 0 1 0 10h-3"/>',
  "↩": '<path d="M8 5 4 9.500 8 14"/><path d="M4 9.500h10a5 5 0 0 1 0 10h-3"/>',
};
const FIRST = Object.keys(ICONS).sort((a, b) => b.length - a.length);

/** One sign's drawing on its own, or nothing if it has none. */
export function lineIcon(sign) {
  const drawing = ICONS[sign] || ICONS[sign.replace("\uFE0F", "")];
  return drawing ? `<svg class="line-icon" viewBox="0 0 24 24" aria-hidden="true">${drawing}</svg>` : "";
}

/** Draws the signs of buttons written in index.html. */
export function drawLabels(selector) {
  for (const button of document.querySelectorAll(selector)) button.innerHTML = iconLabel(button.innerHTML.trim());
}

/** A button's label with its sign drawn. Labels that are HTML already are left alone. */
export function iconLabel(label) {
  const sign = FIRST.find((s) => label.startsWith(s));
  if (!sign) return label;
  const text = label.slice(sign.length).trim();
  return `<svg class="line-icon" viewBox="0 0 24 24" aria-hidden="true">${ICONS[sign]}</svg>${text ? `<span class="control-text">${text}</span>` : ""}`;
}
