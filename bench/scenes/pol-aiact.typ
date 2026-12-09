// tier: full
// from: E23
// tags: topic=policy content=diagram,list,code anim=build,morph-shape,distortion lang=en amount=dense look=hard

#scene(
  look: "a four-tier pyramid that is also a shield; the shape must read as both at every moment; the top tier glitches and shakes as if it were being rejected by the screen, but its text must stay razor sharp; everything else perfectly still; dense, legal, readable at the back of a hall",
)[
  #state[
    = EU AI Act
    Regulation (EU) 2024/1689, in force since 1 August 2024
  ]
  #state(
    look: "the pyramid builds from the bottom tier up, one tier per click is wrong here: all four in one build, 150 ms apart",
  )[
    #span(look: "tier 4, widest")[Minimal risk: no new duties]
    #span(look: "tier 3")[Limited risk: tell people they deal with an AI]
    #span(look: "tier 2")[High risk: conformity assessment, logging, human oversight]
    #span(look: "tier 1, top, glitching")[Unacceptable risk: banned since 2 February 2025]
  ]
  #state(look: "list beside the top tier, small")[
    - social scoring by public or private actors
    - manipulation that exploits vulnerabilities
    - untargeted scraping of faces to build recognition databases
    - emotion recognition at work and in schools
  ]
  #state(look: "the pyramid morphs into a single bar for the highest fine")[
    Up to 35 million euros or 7 % of worldwide annual turnover
  ]
  #state(look: "code panel, as if a provider classified its own system")[
    ```python
    def risk_tier(system):
        if system.purpose in ARTICLE_5_PRACTICES:
            return "unacceptable"
        if system.purpose in ANNEX_III_AREAS:
            return "high"
        if system.interacts_with_people:
            return "limited"
        return "minimal"
    ```
  ]
  #notes[Regulation (EU) 2024/1689, published in the Official Journal 12 July 2024, in force 1 August 2024. Article 5 prohibitions apply from 2 February 2025. Fines: Article 99. Annex III lists the high-risk areas.]
]
