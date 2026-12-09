// tier: full
// tags: topic=teaching content=numbers,chart,illustration,diagram anim=counting,chart-morph,build lang=en amount=dense look=exact

#scene(
  look: "icon array of exactly 1,000 small person glyphs in a 40 × 25 grid, 12 px each, 4 px gap; ill #D7263D, healthy #C9CED6, positive test outlined 2 px #1B1B1E; numbers in 72 px tabular figures; all motion 500 ms ease-in-out",
)[
  #state(look: "the grid fills row by row in 1.5 s while the counter counts to 1,000")[
    #span(look: "counter")[1,000 women]
    screened for breast cancer
  ]
  #state(look: "10 glyphs turn red, scattered")[
    #span(look: "counter")[10] have cancer
  ]
  #state(
    look: "a natural frequency tree builds to the right: 1,000 splits into 10 and 990, each splits into positive and negative",
  )[
    #span(look: "tree node")[10 ill: 9 test positive]
    #span(look: "tree node")[990 healthy: 89 test positive]
  ]
  #state(
    look: "the icon array morphs into a bar chart of only the positive tests: one bar of 9 red, one bar of 89 grey",
  )[
    #span(look: "bar")[9] #span(look: "bar")[89]
  ]
  #state(look: "the two bars morph into one stacked bar; the red part's share counts up to 9 %")[
    A positive test means cancer in #span(look: "counter")[9 %] of cases
  ]
  #notes[Prevalence 1 %, sensitivity 90 %, false positive rate 9 %, the example used by Gerd Gigerenzer (Calculated Risks, 2002; Gigerenzer et al., Psychological Science in the Public Interest, 2007). 9 of 98 positives are true: 9.2 %.]
]
