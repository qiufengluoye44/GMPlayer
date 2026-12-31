SF Pro Text / SF Pro Display (Regular, Medium, Semibold, Bold)

Source: https://github.com/sahibjotsaggu/San-Francisco-Pro-Fonts
(SF Pro is Apple's typeface and remains subject to Apple's font licence.)

The woff2 files here are subsets containing Latin, Latin Extended, Greek,
Cyrillic, punctuation, currency, arrows and maths glyphs only; CJK glyphs are
intentionally omitted so Chinese falls through to PingFang SC in the UI stack.
Subset command: pyftsubset input.otf --flavor=woff2 --layout-features='*'
with the unicode ranges listed in the project's font notes.

Loaded lazily via src/style/loadAppleFonts.ts (an async Vite chunk); excluded
from the PWA precache in vite.config.ts.
