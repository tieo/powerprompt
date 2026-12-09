
References: `refs/` holds screenshots of scenes from strong real presentations (read each with Read before you
design). Aim at their level: a distinct idea, confident type, a frame used with intent. Do not copy their content.

Style bible (rules from earlier rounds, each learned from a failure):
- One idea per scene. One focal point; the eye knows where to look within a second.
- Type is image: size, weight, spacing and placement carry the meaning; a single word may fill the frame.
- No generic template: no dark navy with a glow, no gradient text by default, no rounded glass cards around every
  item, no eyebrow labels, no emoji, no centred-everything, no timid default sizes.
- Emphatic looks are met at full strength with per-letter or per-part geometry (each letter its own angle, height,
  scale or path), never a single rotate or skew on the whole element.
- Gradient text (`background-clip: text`) gets `padding-bottom: 0.14em` and `line-height` of at least 1.15 so
  descenders are not clipped, and is never set on a parent whose children are transformed (Chromium flattens the
  children's transforms); colour each transformed child instead.
- Motion carries meaning: things transform, build or move to make the point; no plain fades, no entrance fades on
  static text.
- Nothing is cut off, overlaps or leaves the frame at any step.
