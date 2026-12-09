// tier: full
// from: E45
// tags: topic=product content=list,numbers,headline,code,table,quote anim=build,typo-motion,distortion,camera lang=en amount=dense look=hard

#scene(
  look: "a bento grid of 7 tiles where every tile has a different shape, none of them rectangles, yet they must tile the 16:9 frame perfectly with 12 px gutters and no gaps; tiles enter staggered 70 ms apart; the camera then glides from tile to tile, one per click; the unsafe tile glitches for 300 ms every few seconds, and the glitch must never cover any other tile",
)[
  #state[
    = Rust 1.0
    15 May 2015
  ]
  #state[
    #span(
      look: "tile, largest",
    )[Today we are very proud to announce the 1.0 release of Rust, a new programming language aiming to make it easier to build reliable, efficient systems.]
    #span(look: "tile")[Memory safety without a garbage collector]
    #span(look: "tile")[Zero-cost abstractions]
    #span(look: "tile, glitching")[unsafe, when you mean it]
  ]
  #state(look: "code tile, the letters of the output type themselves in one by one")[
    ```rust
    fn main() {
        println!("Hello, world!");
    }
    ```
  ]
  #state(look: "tile with three release channels as a table")[
    #table(
      columns: 2,
      [stable], [every 6 weeks],
      [beta], [next stable],
      [nightly], [every night],
    )
  ]
  #state(look: "tile with a number, the digits slide in from below one at a time")[
    #span(look: "number")[9 years] most loved or admired language in the Stack Overflow survey
    - 2016 to 2023: most loved
    - 2024: most admired
  ]
  #notes[Rust 1.0 announced on the Rust blog, 15 May 2015; the quote opens that post. Six-week release train as documented in the Rust release process. Stack Overflow Developer Survey 2016 to 2024.]
]
