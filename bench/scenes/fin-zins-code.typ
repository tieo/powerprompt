// tier: smoke
// tags: topic=finance content=code,chart,headline anim=chart-morph,build lang=en amount=normal look=none

#scene[
  #state[
    = Interest on interest
    1,000 at 7 % a year
  ]
  #state[
    ```python
    def balance(start, rate, years):
        return start * (1 + rate) ** years
    ```
  ]
  #state[
    10 years: 1,967
    20 years: 3,870
    30 years: 7,612
  ]
  #state[
    Without interest on interest, 30 years give 3,100.
  ]
  #notes[1000 × 1.07^n: 1,967.15 after 10, 3,869.68 after 20, 7,612.26 after 30 years. Simple interest: 1000 + 30 × 70 = 3,100.]
]
