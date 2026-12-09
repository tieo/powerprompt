// tier: complex
// from: E32 E34 E22
// tags: topic=engineering,science content=statement,headline,numbers,diagram,timeline,code,list,quote,illustration anim=reveal,build,morph-shape,morph-scenes,counting,camera,typo-motion,distortion lang=en amount=one-word,normal,dense look=vague,exact,hard

#talk(
  look: "flat, two colours only: ink #111111 on paper #F4F1EA, one accent #E4002B; no gradients anywhere, ever; Inter for words, JetBrains Mono for every number; 16:9",
  lang: "en",
)

#chapter(
  look: "the four scenes of this chapter are one continuous horizontal canvas: a ruler of time from 10⁻¹⁰ s at the left to 10⁹ s at the right, logarithmic; the camera slides along the ruler between scenes and never cuts",
)[
  #scene(look: "almost nothing on screen; the ruler is a single hairline at 70 % height")[
    #span(look: "the ruler, carried through the chapter")[now] <ruler>
    Every clock lies.
    #notes[Opening. A talk about how computers keep time and where it goes wrong.]
  ] <title>

  #scene(look: "camera at 10⁻¹⁰ s on the ruler")[
    #state[
      = What is a second?
      Since 1967, a count
    ]
    #state(look: "the number counts up from 0 in 2 s, digits in groups of three")[
      #span(look: "huge number")[9,192,631,770] <cesium-count>
      periods of the radiation of a caesium-133 atom
    ]
    #notes[SI second defined in 1967 by the 13th CGPM as 9,192,631,770 periods of the radiation of the caesium-133 hyperfine transition.]
  ] <cesium>

  #scene(
    look: "camera slides to 10⁻⁵ s on the ruler; a GPS satellite drawn as a line icon in orbit above a circle for Earth",
  )[
    #state(
      look: "two arrows build at the satellite clock: one up labelled gravity, one down labelled speed",
    )[
      #span(look: "arrow up")[+45 µs a day, weaker gravity]
      #span(look: "arrow down")[−7 µs a day, orbital speed]
    ]
    #state(look: "the arrows morph into one net arrow")[
      #span(look: "net arrow, twice as thick, accent colour, pulses once when it lands")[+38 µs a day]
      Uncorrected, GPS would drift about 10 km a day.
    ]
    #notes[Relativistic corrections of GPS satellite clocks: about +45 µs/day from general relativity, about −7 µs/day from special relativity, net about +38 µs/day; uncorrected, ranging errors would grow by roughly 10 km per day (Ashby, Living Reviews in Relativity, 2003).]
  ] <gps>

  #scene(look: "camera zooms out until the whole ruler fits, from atoms to a lifetime")[
    #span(look: "the ruler")[10⁻¹⁰ s to 10⁹ s] <ruler>
    Every clock on this line disagrees with every other.
  ] <ruler-end>
]

#chapter(
  look: "a warm gradient sky behind everything, sunrise orange to violet; a counter of Unix time sits top right in every scene of this chapter and ticks every second",
)[
  #scene[
    #state[
      = Unix time
      Seconds since 1 January 1970, 00:00:00 UTC
    ]
    #state(look: "the counter starts at 0 and runs fast forward to today")[
      #span(look: "the Unix counter")[0] <counter>
    ]
    #state(look: "code panel left")[
      ```c
      time_t now = time(NULL);
      ```
    ]
    #notes[POSIX time counts seconds since the epoch 1970-01-01T00:00:00Z and ignores leap seconds.]
  ] <unix>

  #scene(look: "everything still except the Unix counter, which ticks every second")[
    #state[
      #span(look: "the Unix counter")[2,147,483,647] <counter>
      19 January 2038, 03:14:07 UTC
    ]
    #state(
      look: "the counter wraps: every digit flips at once to the negative number, the screen tears horizontally for 200 ms",
    )[
      #span(look: "the Unix counter")[−2,147,483,648] <counter>
      13 December 1901, 20:45:52 UTC
    ]
    #notes[A signed 32-bit time_t overflows after 2,147,483,647 seconds, at 2038-01-19T03:14:07Z, and wraps to 1901-12-13T20:45:52Z.]
  ] <y2038>

  #scene[
    #state(
      look: "a digital clock face, the seconds go 58, 59, then 60, and the 60 wobbles as if it should not exist",
    )[
      #span(look: "clock")[23:59:60] <leap-clock>
    ]
    #state(look: "a timeline from 1972 to 2016 builds, one tick per leap second")[
      #span(look: "the Unix counter")[27 leap seconds] <counter>
      1972 to 2016
    ]
    #notes[27 positive leap seconds were inserted between 1972 and 31 December 2016 (IERS Bulletin C).]
  ] <leap>

  #scene(look: "the 23:59:60 clock face stretches into a 24 hour band")[
    = Leap smear
    Google spreads the leap second over 24 hours, noon to noon
    #notes[Google public NTP smears a leap second linearly over 24 hours from noon to noon UTC (Google Public NTP documentation).]
  ] <smear>

  #scene[
    #state[
      = 1 January 2017, 00:00:00 UTC
      Cloudflare DNS, a leap second later
    ]
    #state(look: "code panel; the subtraction line is highlighted in the accent colour")[
      ```go
      rtt := time.Now().Sub(start)
      rand.Int63n(int64(rtt)) // panics when rtt < 0
      ```
    ]
    #state(look: "the counter from the chapter runs backwards one second")[
      #span(look: "the Unix counter")[time went backwards] <counter>
    ]
    #notes[Cloudflare's write-up, How and why the leap second affected Cloudflare DNS (January 2017): a duration computed from wall-clock time came out negative during the leap second, and passing it to rand.Int63n caused a panic.]
  ] <cloudflare>

  #scene(
    look: "a wall of text that fills the entire frame edge to edge, 15 lines, still readable at the back of the room; on each click one line is struck through in the accent colour",
  )[
    #state[
      - There are always 24 hours in a day.
      - Months have either 30 or 31 days.
      - Years have 365 days.
      - February is always 28 days long.
      - Any 24-hour period begins and ends on the same day.
      - A week always begins and ends in the same month.
      - The system clock is always set to the correct local time.
      - The system clock is never set to a time in the distant past or future.
      - Time has no beginning and no end.
      - One minute on the system clock lasts exactly as long as one minute on any other clock.
      - Time zones always differ by whole hours.
      - The offsets between two time zones never change.
      - It will be easy to calculate the duration of x number of hours and minutes from some point in time.
      - The smallest unit of time is one second.
      - Time only moves forward.
    ]
    #state[
      All false.
    ]
    #notes[After Noah Sussman, Falsehoods programmers believe about time (2012), shortened. The last line is the lesson of the Cloudflare scene.]
  ] <falsehoods>
]

#chapter(
  look: "diagrams only, ink lines on paper like the rest of the talk",
)[

  #scene(look: "a single horizontal interval bar that widens and narrows; words inside it")[
    #state[
      #span(look: "interval bar")[earliest · latest] <interval>
      Google Spanner does not ask what time it is. It asks how wrong it might be.
    ]
    #state(look: "the bar shrinks to its typical width, a number counts down from 7 to 1")[
      #span(look: "interval bar")[1 to 7 ms] <interval>
      Wait out the uncertainty, then commit.
    ]
    #state(look: "a commit marker waits at the right edge of the interval bar until the bar has passed it")[
      Commit wait: about twice the uncertainty.
    ]
    #notes[TrueTime in Spanner (Corbett et al., OSDI 2012) returns an interval; the uncertainty epsilon was typically 1 to 7 ms, and commits wait until it has passed.]
  ] <truetime>

  #scene[
    #state[
      = Agreeing on time
      NTP, the Network Time Protocol, since 1985
    ]
    #state(look: "a hierarchy builds top down, one stratum per beat")[
      - Stratum 0: atomic clocks, GPS receivers
      - Stratum 1: servers wired to them
      - Stratum 2: servers asking stratum 1
      - Stratum 3: your laptop
    ]
    #notes[NTP by David L. Mills, first specified in RFC 958 (1985); current version RFC 5905 (2010).]
  ] <ntp>


  #scene[
    #state[
      = 2035
      The last leap second, at the latest
    ]
    #state(look: "the 23:59:60 clock from the leap scene returns and its 60 dissolves")[
      #span(look: "clock")[23:59:60] <leap-clock>
    ]
    #notes[Resolution 4 of the 27th CGPM, November 2022: the tolerance between UT1 and UTC is to be increased by or before 2035, ending leap seconds as they are inserted today.]
  ] <leap-end>
]

#scene(look: "almost empty; one word in the middle")[
  #span(
    look: "gold foil, embossed, a shimmering metallic gradient, the only gradient in the whole talk",
  )[UTC.] <last-word>
  #notes[Store instants in UTC, convert at the edges with the tz database.]
] <end>
