// tier: full
// from: pdoom-mexicat
// tags: topic=finance content=chart,headline,numbers anim=camera,typo-motion,distortion,morph-scenes lang=en amount=normal look=hard
// tags: topic=finance content=diagram,list anim=morph-scenes,build lang=en amount=normal look=exact

#scene(
  look: "a hairline price chart on bone paper with a log price axis; one orange pen point draws the line from left to right and the text rides the line as type on a path, each word appearing as the pen reaches it",
)[
  #state(look: "the pen draws the calm autumn plateau, slightly nervous")[
    = Black Monday
    19 October 1987
  ]
  #state(
    look: "the line plunges off a cliff; the camera falls with the pen out of the bottom of the chart; the words on the line tumble after it and their letters break apart",
  )[508 points in one day]
  #state(
    look: "the fall stops dead; the number slams in cracked and shakes for 0.3 s, then holds still",
  )[
    #span(look: "giant, cracked")[−22.6 %]
    #span(look: "small mono under the number")[Dow Jones, 2,246.74 to 1,738.74]
  ]
  #state(
    look: "everything drains away except the line, which flattens into one horizontal hairline across the exact middle of the frame; the next scene starts on this line",
  )[]
  #notes[Dow Jones Industrial Average, close of 16 October 1987: 2,246.74; close of 19 October 1987: 1,738.74, a fall of 508 points or 22.6 %, the largest one-day percentage fall in its history.]
]

#scene(
  look: "starts on the exact hairline the previous scene ended on, which becomes the 0 % level of a fence diagram; three dashed fences lie below it at −7, −13 and −20 %, spaced to scale; a falling line enters from the left each time",
)[
  #state[
    = Circuit breakers
    US trading pauses when the S&P 500 falls
  ]
  #state(
    look: "the line runs into the first fence, throws sparks, stops; the fence glows and its label stamps on",
  )[−7 %: a 15-minute pause]
  #state(look: "the same against the second fence, harder")[−13 %: another 15-minute pause]
  #state(
    look: "the line breaks through nothing: the third fence slams shut like a gate and the whole diagram greys out",
  )[−20 %: closed for the rest of the day]
  #notes[After the 1987 crash the Brady Commission (Report of the Presidential Task Force on Market Mechanisms, 1988) recommended circuit breakers. Current market-wide levels (since 2013): 7 % and 13 % falls of the S&P 500 halt trading for 15 minutes if they happen before 3:25 pm Eastern; a 20 % fall halts trading for the rest of the day. Source: SEC, Investor Bulletin on market-wide circuit breakers.]
]
