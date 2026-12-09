// tier: full
// from: pdoom-mexicat
// tags: topic=personal content=numbers,illustration anim=build,counting lang=en amount=dense look=exact,hard

#scene(
  look: "a 60 by 24 grid of 1,440 cells, one per minute of a day, each row an hour; 14 px squares with 4 px gaps on near-black, the grid filling the left two thirds; the text sits in the right third",
)[
  #state(
    look: "the cells light one by one in reading order, a wave running down the rows in 1.5 s; each cell pulses once like a heartbeat as it lights and keeps a faint ember",
  )[
    = One cell per minute
    1,440 minutes in a day
  ]
  #state(
    look: "every cell now beats on its own phase so the grid shimmers; a counter in the right third counts the day's beats while the wave of beats sweeps the rows",
  )[
    #span(look: "big tabular digits, counting from 0")[100,800]
    #span(look: "small, under the number")[beats in a day at 70 per minute]
  ]
  #state(
    look: "the number leaves the right third and is spelled by the grid itself: cells inside the digit shapes burn bright orange, the others dim; no font drawn over the grid",
  )[100,800]
  #state(
    look: "the camera pulls back: the day's grid shrinks to one tile of a year of 365 tiles, then one row of 80 years; the counter keeps counting to the lifetime total and stops dead",
  )[
    #span(look: "big tabular digits")[2.9 billion]
    #span(look: "small, under the number")[beats in 80 years]
  ]
  #notes[A resting heart rate of 60 to 100 beats per minute is normal for adults (American Heart Association); 70 is a typical value. 70 × 1,440 = 100,800 beats a day; 100,800 × 365.25 × 80 ≈ 2.95 billion.]
]
