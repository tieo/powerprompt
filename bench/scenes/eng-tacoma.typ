// tier: full
// from: E32
// tags: topic=engineering content=illustration,timeline,numbers,headline anim=build,distortion,camera,typo-motion lang=en amount=normal look=exact

#scene(
  look: "16:9, cold steel blue on fog white; a side view of a suspension bridge across the full width, deck at 55 % height; the camera starts at the left tower and follows the deck to midspan over the states",
)[
  #state(look: "bridge drawn in 1.5 px ink lines, cables first, then the deck, 600 ms each")[
    = Tacoma Narrows Bridge
    Opened 1 July 1940
  ]
  #state(look: "a 853 m dimension line draws under the main span, the number sits centred on it")[
    #span(look: "numerals in tabular figures, 96 px")[853 m] main span
  ]
  #state(
    look: "deck starts to twist around its long axis, 0.2 Hz, amplitude grows each cycle; the headline letters sway with the deck, each letter following the deck height under it",
  )[
    #span(look: "wind arrows from the left, thin, 40 % opacity")[Wind 64 km/h]
    Galloping Gertie
  ]
  #state(
    look: "camera at midspan, close; the deck tears and falls out of frame in 1.2 s; a timeline along the bottom marks 1 July and 7 November 1940",
  )[
    #span(look: "red marker")[7 November 1940] Collapsed after 4 months
  ]
  #notes[
    Opened 1 July 1940, collapsed 7 November 1940 in a wind of about 64 km/h (40 mph). Main span 853 m (2,800 ft). Cause: aeroelastic flutter, a twisting motion the wind fed. Source: Washington State Department of Transportation, Tacoma Narrows Bridge history.
  ]
]
