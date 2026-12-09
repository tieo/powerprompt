// tier: full
// from: pdoom-mexicat
// tags: topic=engineering content=statement,numbers anim=typo-motion,counting lang=de amount=one-word,normal look=exact

#scene(
  look: "black field, heavy grotesk at weight 900; each state's word slams in at full frame width within 120 ms, with a two-frame inverted flash and a 12 px shake that dies in 200 ms; the word before it shrinks to 48 px and joins a running line top left",
)[
  #state[Latenz]
  #state[ist]
  #state[kein]
  #state(
    look: "the word is too wide for the frame: it condenses its letter width in three visible steps until it fits, letters straining against both edges",
  )[Durchschnitt.]
  #state(
    look: "the running line drops to the bottom edge; the number rolls up from 1 % like mechanical drums in 0.8 s and lands huge in signal orange",
  )[
    #span(look: "giant, digits on rolling drums")[63 %]
    #span(
      look: "small mono footnote under the number, left aligned to its first digit",
    )[der Anfragen warten auf mindestens einen langsamen Server, wenn sie 100 Server fragen und jeder in 1 % der Fälle trödelt]
  ]
  #notes[Dean, Barroso: The Tail at Scale. Communications of the ACM 56(2), 2013. Fragt eine Anfrage 100 Server, von denen jeder in 1 % der Fälle eine Sekunde braucht, trifft 1 − 0,99 hoch 100, also rund 63 % aller Anfragen, mindestens einen langsamen.]
]
