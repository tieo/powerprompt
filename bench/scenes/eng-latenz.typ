// tier: full
// from: E22
// tags: topic=engineering content=table,numbers,chart,code anim=camera,counting,chart-morph lang=de amount=dense look=vague

#talk(lang: "de")

#scene(
  look: "eine einzige lange Zeitachse, logarithmisch, von Nanosekunden bis Sekunden; die Kamera fährt sie ab, als würde man aus einem Mikroskop in den Weltraum zoomen; kühl, technisch, viel Dunkelheit",
)[
  #state(look: "nur die erste Zeile, ganz nah")[
    #table(
      columns: 2,
      [L1-Cache-Zugriff], [0,5 ns],
      [Sprungvorhersage verfehlt], [5 ns],
      [L2-Cache-Zugriff], [7 ns],
      [Mutex sperren und freigeben], [25 ns],
      [Hauptspeicherzugriff], [100 ns],
    )
  ]
  #state(look: "Kamera zieht zurück, die Zeilen rücken als Punkte auf die Achse")[
    #table(
      columns: 2,
      [4 KB zufällig von SSD lesen], [150 µs],
      [Rundreise im selben Rechenzentrum], [500 µs],
      [Festplatte: Kopf positionieren], [10 ms],
      [Paket Kalifornien, Niederlande, Kalifornien], [150 ms],
    )
  ]
  #state(
    look: "die Tabelle wird zu einem Balkendiagramm in Menschenzeit: 1 ns entspricht 1 s; die Zahlen zählen von den echten Werten auf die Menschenzeit hoch",
  )[
    #span(look: "größte Zahl")[150 ms] wären #span(look: "größte Zahl")[4,8 Jahre]
  ]
  #state(look: "kleiner Codeblock unten rechts, Terminalgrün auf Schwarz")[
    ```rust
    let t = std::time::Instant::now();
    let _ = std::fs::read("daten.bin")?;
    println!("{:?}", t.elapsed());
    ```
  ]
  #notes[
    Werte aus „Latency Numbers Every Programmer Should Know“, Jeff Dean und Peter Norvig (Stand um 2012). Menschenzeit: 1 ns auf 1 s skaliert, 150 ms sind dann 1,5 × 10⁸ s, rund 4,8 Jahre.
  ]
]
