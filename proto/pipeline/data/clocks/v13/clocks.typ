// tier: complex
// from: E32 E34 E22
// tags: topic=engineering,science content=statement,headline,numbers,diagram,timeline,code,list,quote,illustration anim=reveal,build,morph-shape,morph-scenes,counting,camera,typo-motion,distortion lang=en amount=one-word,normal,dense look=vague,exact,hard

#talk(
  look: "flat, two colours only: ink #111111 on paper #F4F1EA, one accent #E4002B; gradients only where a scene or span asks for one; Inter for words, JetBrains Mono for every number; 16:9",
  lang: "en",
)

#chapter(
  look: "the four scenes of this chapter are one continuous horizontal canvas: a ruler of time from 10⁻¹⁰ s at the left to 10⁹ s at the right, logarithmic; the camera slides along the ruler between scenes and never cuts",
)[
  #scene(look: "almost nothing on screen; the ruler is a single hairline at 70 % height")[
    #span(look: "the ruler, carried through the chapter")[jetzt] <ruler>
    Jede Uhr lügt.
    #notes[Eröffnung. Ein Vortrag darüber, wie Computer die Zeit messen und wo dabei etwas schiefgeht.]
  ] <title>

  #scene(look: "camera at 10⁻¹⁰ s on the ruler")[
    #state[
      = Was ist eine Sekunde?
      Seit 1967 eine Zählung
    ]
    #state(look: "the number counts up from 0 in 2 s, digits in groups of three")[
      #span(look: "huge number")[9.192.631.770] <cesium-count>
      Perioden der Strahlung eines Caesium-133-Atoms
    ]
    #notes[Die SI-Sekunde wurde 1967 von der 13. CGPM als 9.192.631.770 Perioden der Strahlung des Hyperfeinstrukturübergangs von Caesium-133 definiert.]
  ] <cesium>

  #scene(
    look: "camera slides to 10⁻⁵ s on the ruler; a GPS satellite drawn as a line icon in orbit above a circle for Earth",
  )[
    #state(
      look: "two arrows build at the satellite clock: one up labelled gravity, one down labelled speed",
    )[
      #span(look: "arrow up")[+45 µs pro Tag, schwächere Gravitation]
      #span(look: "arrow down")[−7 µs pro Tag, Bahngeschwindigkeit]
    ]
    #state(look: "the arrows morph into one net arrow")[
      #span(look: "net arrow, twice as thick, accent colour, pulses once when it lands")[+38 µs pro Tag]
      Ohne Korrektur würde GPS täglich um etwa 10 km abdriften.
    ]
    #notes[Relativistische Korrekturen der GPS-Satellitenuhren: etwa +45 µs/Tag durch die Allgemeine Relativitätstheorie, etwa −7 µs/Tag durch die Spezielle Relativitätstheorie, netto etwa +38 µs/Tag; ohne Korrektur würden die Entfernungsfehler um rund 10 km pro Tag wachsen (Ashby, Living Reviews in Relativity, 2003).]
  ] <gps>

]

#chapter(
  look: "a warm gradient sky behind everything, sunrise orange to violet; a counter of Unix time sits top right in every scene of this chapter and ticks every second",
)[
  #scene[
    #state[
      = Unix-Zeit
      Sekunden seit dem 1. Januar 1970, 00:00:00 UTC
    ]
    #state(look: "the counter starts at 0 and runs fast forward to today")[
      #span(look: "the Unix counter")[0] <counter>
    ]
    #state(look: "code panel left")[
      ```c
      time_t now = time(NULL);
      ```
    ]
    #notes[POSIX-Zeit zählt die Sekunden seit der Epoche 1970-01-01T00:00:00Z und ignoriert Schaltsekunden.]
  ] <unix>

  #scene(look: "everything still except the Unix counter, which ticks every second")[
    #state[
      #span(look: "the Unix counter")[2.147.483.647] <counter>
      19. Januar 2038, 03:14:07 UTC
    ]
    #state(
      look: "the counter wraps: every digit flips at once to the negative number, the screen tears horizontally for 200 ms",
    )[
      #span(look: "the Unix counter")[−2.147.483.648] <counter>
      13. Dezember 1901, 20:45:52 UTC
    ]
    #notes[Ein vorzeichenbehaftetes 32-Bit-time_t läuft nach 2.147.483.647 Sekunden über, am 2038-01-19T03:14:07Z, und springt auf 1901-12-13T20:45:52Z.]
  ] <y2038>

  #scene[
    #state(
      look: "a digital clock face, the seconds go 58, 59, then 60, and the 60 wobbles as if it should not exist",
    )[
      #span(look: "clock")[23:59:60] <leap-clock>
    ]
    #state(look: "a timeline from 1972 to 2016 builds, one tick per leap second")[
      #span(look: "the Unix counter")[27 Schaltsekunden] <counter>
      1972 bis 2016
    ]
    #notes[Zwischen 1972 und dem 31. Dezember 2016 wurden 27 positive Schaltsekunden eingefügt (IERS Bulletin C).]
  ] <leap>

  #scene(look: "the 23:59:60 clock face stretches into a 24 hour band")[
    = Leap Smear
    Google verteilt die Schaltsekunde über 24 Stunden, von Mittag bis Mittag
    #notes[Google Public NTP verteilt eine Schaltsekunde linear über 24 Stunden, von Mittag bis Mittag UTC (Dokumentation von Google Public NTP).]
  ] <smear>

  #scene[
    #state[
      = 1. Januar 2017, 00:00:00 UTC
      Cloudflare DNS, eine Schaltsekunde später
    ]
    #state(look: "code panel; the subtraction line is highlighted in the accent colour")[
      ```go
      rtt := time.Now().Sub(start)
      rand.Int63n(int64(rtt)) // panics when rtt < 0
      ```
    ]
    #state(look: "the counter from the chapter runs backwards one second")[
      #span(look: "the Unix counter")[die Uhr ging rückwärts] <counter>
    ]
    #notes[Cloudflares Nachbetrachtung „How and why the leap second affected Cloudflare DNS“ (Januar 2017): Eine aus der Wanduhrzeit berechnete Dauer wurde während der Schaltsekunde negativ, und die Übergabe an rand.Int63n führte zu einer Panic.]
  ] <cloudflare>

  #scene(
    look: "a wall of text that fills the entire frame edge to edge, 15 lines, still readable at the back of the room; on each click one line is struck through in the accent colour",
  )[
    #state[
      - Ein Tag hat immer 24 Stunden.
      - Monate haben entweder 30 oder 31 Tage.
      - Jahre haben 365 Tage.
      - Der Februar hat immer 28 Tage.
      - Jeder 24-Stunden-Zeitraum beginnt und endet am selben Tag.
      - Eine Woche beginnt und endet immer im selben Monat.
      - Die Systemuhr ist immer auf die richtige Ortszeit eingestellt.
      - Die Systemuhr ist nie auf einen Zeitpunkt in ferner Vergangenheit oder Zukunft gestellt.
      - Die Zeit hat keinen Anfang und kein Ende.
      - Eine Minute auf der Systemuhr dauert genauso lange wie eine Minute auf jeder anderen Uhr.
      - Zeitzonen unterscheiden sich immer um ganze Stunden.
      - Die Abstände zwischen zwei Zeitzonen ändern sich nie.
      - Es ist einfach, die Dauer von x Stunden und Minuten ab einem bestimmten Zeitpunkt zu berechnen.
      - Die kleinste Zeiteinheit ist eine Sekunde.
      - Die Zeit läuft nur vorwärts.
    ]
    #state[
      Alles falsch.
    ]
    #notes[Nach Noah Sussman, Falsehoods programmers believe about time (2012), gekürzt. Die letzte Zeile ist die Lehre aus der Cloudflare-Szene.]
  ] <falsehoods>
]

#chapter(
  look: "diagrams only, ink lines on paper like the rest of the talk",
)[

  #scene(look: "a single horizontal interval bar that widens and narrows; words inside it")[
    #state[
      #span(look: "interval bar")[frühestens · spätestens] <interval>
      Google Spanner fragt nicht, wie spät es ist. Es fragt, wie falsch die Zeit sein könnte.
    ]
    #state(look: "the bar shrinks to its typical width, a number counts down from 7 to 1")[
      #span(look: "interval bar")[1 bis 7 ms] <interval>
      Die Unsicherheit abwarten, dann committen.
    ]
    #state(look: "a commit marker waits at the right edge of the interval bar until the bar has passed it")[
      Commit-Wartezeit: etwa das Doppelte der Unsicherheit.
    ]
    #notes[TrueTime in Spanner (Corbett et al., OSDI 2012) liefert ein Intervall; die Unsicherheit Epsilon lag typischerweise bei 1 bis 7 ms, und Commits warten, bis sie verstrichen ist.]
  ] <truetime>

  #scene[
    #state[
      = Einigkeit über die Zeit
      NTP, das Network Time Protocol, seit 1985
    ]
    #state(look: "a hierarchy builds top down, one stratum per beat")[
      - Stratum 0: Atomuhren, GPS-Empfänger
      - Stratum 1: Server, die direkt daran angeschlossen sind
      - Stratum 2: Server, die Stratum 1 fragen
      - Stratum 3: dein Laptop
    ]
    #notes[NTP stammt von David L. Mills und wurde erstmals in RFC 958 (1985) spezifiziert; die aktuelle Version ist RFC 5905 (2010).]
  ] <ntp>


  #scene[
    #state[
      = 2035
      Die letzte Schaltsekunde, spätestens
    ]
    #state(look: "the 23:59:60 clock from the leap scene returns and its 60 dissolves")[
      #span(look: "clock")[23:59:60] <leap-clock>
    ]
    #notes[Resolution 4 der 27. CGPM, November 2022: Die Toleranz zwischen UT1 und UTC soll bis spätestens 2035 vergrößert werden, womit Schaltsekunden in der heutigen Form enden.]
  ] <leap-end>
]

#scene(look: "almost empty; one word in the middle")[
  #span(
    look: "gold foil, embossed, a shimmering metallic gradient, the only gradient in the whole talk",
  )[UTC.] <last-word>
  #notes[Zeitpunkte in UTC speichern, an den Rändern mit der tz-Datenbank umrechnen.]
] <end>