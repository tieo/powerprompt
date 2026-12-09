// tier: full
// from: E48
// tags: topic=personal content=code,quote,diagram anim=typo-motion,distortion lang=en amount=normal look=hard

#scene(
  look: "the code must be perfectly still and perfectly readable while every letter leaves a ghost trail behind it as if it were moving fast; a green phosphor CRT that is also clean, flat, modern design",
)[
  #state[
    ```basic
    10 PRINT "HELLO"
    20 GOTO 10
    ```
  ]
  #state(
    look: "HELLO fills the screen line by line and the whole screen starts to roll and tear like a bad signal; the loop diagram appears over it, sharp",
  )[
    #span(look: "loop diagram, two boxes and an arrow back")[PRINT, GOTO 10]
    My first program never ended.
  ]
  #state(
    look: "the quote cuts through the noise, set in a calm serif, and the noise stops at once",
  )[
    It is practically impossible to teach good programming to students that have had a prior exposure to BASIC.
  ]
  #state[
    I had a prior exposure to BASIC.
  ]
  #notes[Personal story. Quote: Edsger W. Dijkstra, How do we tell truths that might hurt? (EWD498, 1975).]
]
