// tier: full
// tags: topic=science content=chart,diagram,list,table anim=none lang=en amount=dense look=exact

#scene(
  look: "static poster, 16:9; background #05070D; scatter chart fills the left 62 %: x axis temperature from 40,000 K at the left to 2,500 K at the right (reversed, logarithmic), y axis luminosity 10⁻⁴ to 10⁶ suns, logarithmic; dots coloured by spectral class from #9BB0FF to #FFB46B; right column 38 % with the list and the table, 24 px, line height 1.4",
)[
  #span(look: "a diagonal band from top left to bottom right, labelled along it")[Main sequence]
  #span(look: "cluster top right")[Giants]
  #span(look: "cluster bottom left")[White dwarfs]
  #span(look: "one ringed dot at 5,772 K and 1 sun")[Sun]

  - O: hotter than 30,000 K
  - B: 10,000 to 30,000 K
  - A: 7,500 to 10,000 K
  - F: 6,000 to 7,500 K
  - G: 5,200 to 6,000 K
  - K: 3,700 to 5,200 K
  - M: 2,400 to 3,700 K

  #table(
    columns: 2,
    [Sun, class], [G2V],
    [Surface temperature], [5,772 K],
    [Age], [4.6 billion years],
  )
  #notes[Hertzsprung-Russell diagram, after Ejnar Hertzsprung (1911) and Henry Norris Russell (1913). Class temperature ranges and the Sun's values as in standard references (IAU 2015 nominal solar values: 5,772 K).]
]
