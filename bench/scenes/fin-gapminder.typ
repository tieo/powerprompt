// tier: full
// from: E27
// tags: topic=finance content=chart,numbers,map anim=chart-morph,camera,reveal,morph-scenes lang=en amount=normal look=exact
// tags: topic=finance content=chart,numbers,map anim=chart-morph,camera,reveal,morph-scenes lang=en amount=normal look=exact

#scene(
  look: "bubble chart, 16:9, white background; x axis income per person, logarithmic, 500 to 128,000 dollars; y axis life expectancy 20 to 90 years; bubbles sized by population, coloured by region: Africa #00D5E9, Americas #7FEB00, Asia #FF5872, Europe #FFE700; year as a 240 px watermark behind the chart at 8 % opacity",
)[
  #state(look: "all bubbles in the bottom left corner")[
    #span(look: "watermark")[1800]
    #span(look: "axis label")[Life expectancy] #span(look: "axis label")[Income per person]
  ]
  #state(
    look: "bubbles play forward to 2019 in 6 s with 1 px trails; the watermark counts the years",
  )[
    #span(look: "watermark")[2019]
  ]
  #state(look: "all bubbles dim to 15 % except two, which get labels")[
    #span(look: "label")[Japan 85 years] #span(look: "label")[Nigeria 54 years]
  ]
  #notes[Gapminder Tools, income versus life expectancy. World life expectancy about 29 years in 1800 and about 73 in 2019 (Gapminder and UN World Population Prospects). Japan and Nigeria 2019 values from UN World Population Prospects 2022, rounded.]
] <bubbles>

#scene(
  look: "same data, same colours; every bubble keeps its identity and glides to its country's place on a world map in 1.2 s, size kept",
)[
  #state[
    #span(look: "label")[Japan 85 years] #span(look: "label")[Nigeria 54 years]
  ]
  #state(
    look: "camera moves across the map from Lagos to Tokyo, 2 s, the two bubbles stay labelled",
  )[
    #span(look: "caption bottom left")[The same people, the same year, a different view]
  ]
  #state(
    look: "the map bubbles morph back into a ranked bar chart of life expectancy by region, longest bar on top",
  )[
    #span(look: "bar")[Europe] #span(look: "bar")[Americas] #span(look: "bar")[Asia] #span(
      look: "bar",
    )[Africa]
  ]
] <map>
