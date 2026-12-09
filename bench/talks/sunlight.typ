// tier: complex
// from: E05 E27 E22 E37
// tags: topic=finance,science,history content=statement,headline,numbers,chart,timeline,table,quote,illustration,map anim=reveal,build,morph-shape,morph-scenes,counting,chart-morph,camera,distortion lang=en amount=one-word,normal,dense look=none,vague,exact,hard

#talk(
  look: "editorial data journalism, like a newspaper graphics desk; one serif family for words, its tabular figures for numbers; charts with direct labels, never a legend; muted greys with sun yellow #F5B700 as the only strong colour; a small sun disc recurs as the talk's mark",
)

#scene(look: "nearly empty: the sun disc low on the horizon, one word")[
  #span(look: "the sun disc")[] <sun>
  Sunlight.
] <open>

#chapter(
  look: "one giant chart canvas, years 1950 to 2025 across, a logarithmic value axis up; each scene is a viewport on it; between scenes the camera pans and zooms over the chart instead of cutting",
)[
  #scene[
    #state[
      = 25 April 1954
      Bell Labs shows the silicon solar cell
    ]
    #state(look: "the sun disc from the opening rises over the cell drawing")[
      #span(look: "the sun disc")[] <sun>
      #span(look: "number")[6 %] of sunlight turned into electricity
    ]
    #notes[Daryl Chapin, Calvin Fuller and Gerald Pearson at Bell Labs, public demonstration on 25 April 1954, about 6 % efficiency.]
  ] <bell-labs>

  #scene(
    look: "a tiny satellite drawn as a sphere with six antennas, orbiting slowly in the corner of the viewport",
  )[
    = Vanguard 1, 1958
    The first solar-powered satellite is still up there
    #notes[Vanguard 1, launched 17 March 1958, first satellite with solar cells; its radio fell silent in 1964, but it remains the oldest human-made object in orbit (NASA).]
  ] <vanguard>

  #scene[
    #state(
      look: "the price line draws from 1976 to 2023 on the log axis, falling; a counter at its tip counts the drop",
    )[
      #span(
        look: "the price line, sun yellow, carried through the chapter",
      )[module price per watt] <price-line>
      #span(look: "counter")[−99 %]
    ]
    #notes[Solar PV module prices fell by more than 99 % between 1976 and 2023 in inflation-adjusted dollars per watt (Our World in Data, after Nemet 2009, IRENA and LBNL).]
  ] <price>

  #scene(
    look: "the camera zooms into one stretch of the price line; a staircase of doublings appears under it",
  )[
    #state[
      #span(look: "the price line")[about 20 % cheaper with every doubling] <price-line>
    ]
    #state[
      = Swanson's law
      The more we build, the cheaper it gets
    ]
    #notes[Swanson's law: module prices fall about 20 % for each doubling of cumulative shipped volume, named after Richard Swanson, founder of SunPower.]
  ] <swanson>

  #scene[
    #state(
      look: "a second line, installed capacity, climbs on the same canvas; its tip counts up in terawatts",
    )[
      #span(look: "capacity line")[1 TW in 2022] <capacity-line>
    ]
    #state[
      #span(look: "capacity line")[2 TW in 2024] <capacity-line>
    ]
    #notes[Global installed solar PV passed 1 terawatt in 2022 and 2 terawatts in 2024 (SolarPower Europe, Global Market Outlook; IEA PVPS Snapshot).]
  ] <terawatt>

  #scene(
    look: "the price line and the capacity line morph into one crossing chart, an X across the canvas; then that chart morphs into a single bar comparison of cost",
  )[
    #state[
      #span(look: "the price line")[price down] <price-line>
      #span(look: "capacity line")[capacity up] <capacity-line>
    ]
    #state[
      The cheapest electricity in history, in the sunniest places.
    ]
    #notes[IEA World Energy Outlook 2020: solar PV in the best locations offers some of the lowest-cost electricity ever seen.]
  ] <crossing>
]

#chapter(
  look: "cartographic map pages, but painted in loose watercolour with bleeding edges and saturated pigments",
)[
  #scene(
    look: "a world map; China fills with colour while the rest stays paper; the share counts up",
  )[
    #state[
      = Where panels come from
      Every stage of the supply chain
    ]
    #state[
      #span(look: "share number on China")[over 80 %]
      of every manufacturing stage is in China
    ]
    #notes[IEA, Special Report on Solar PV Global Supply Chains (2022): China's share in all main manufacturing stages of solar panels exceeds 80 %.]
  ] <china>

  #scene(
    look: "the camera flies from China to Germany across the map; Germany is outlined and a document stamp lands on it",
  )[
    = 1 April 2000
    Germany's Renewable Energy Sources Act guarantees prices for 20 years
    #notes[Erneuerbare-Energien-Gesetz (EEG), in force 1 April 2000, fixed feed-in tariffs for 20 years.]
  ] <germany>

  #scene(
    look: "a timeline that fills the entire frame edge to edge, every row readable, the map faintly behind it; the rows reveal top to bottom, 80 ms apart",
  )[
    #table(
      columns: 2,
      [1839], [Edmond Becquerel observes the photovoltaic effect],
      [1883], [Charles Fritts builds a selenium cell, about 1 % efficient],
      [1954], [Bell Labs silicon cell, about 6 %],
      [1958], [Vanguard 1 in orbit on solar power],
      [1976], [modules cost over 100 dollars per watt in today's money],
      [2000], [Germany's EEG starts the mass market],
      [2022], [1 terawatt installed worldwide],
      [2024], [2 terawatts installed worldwide],
    )
    #notes[Becquerel 1839; Fritts 1883; Bell Labs 1954; Vanguard 1 1958; module price over 100 USD per watt in 1976 in 2023 dollars (Our World in Data); EEG 2000; capacity milestones as in the terawatt scene.]
  ] <milestones>
]

#chapter(look: "dusk; the palette darkens scene by scene")[
  #scene[
    #state(
      look: "the sun disc sets behind the horizon, and the scene goes dark except for a battery outline that fills",
    )[
      #span(look: "the sun disc")[] <sun>
      The sun sets every day.
    ]
    #state[
      Solar needs storage, or a grid that reaches where it is still day.
    ]
  ] <night>

  #scene[
    I'd put my money on the sun and solar energy. What a source of power! I hope we don't have to wait until oil and coal run out before we tackle that.
    #notes[Attributed to Thomas Edison in 1931, in conversation with Henry Ford and Harvey Firestone, as recalled by James Newton in Uncommon Friends (1987).]
  ] <edison>
]

#scene(look: "nearly empty; the sun disc rises again")[
  #span(
    look: "the sun disc, which here must be pitch black and still glow brighter than anything else on screen",
  )[] <sun>
  #span(
    look: "crooked, shaking, every letter at its own angle, but the words must stay perfectly calm and readable",
  )[Thank you.] <thanks>
] <end>
